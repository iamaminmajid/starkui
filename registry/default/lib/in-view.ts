// What an agent could read at each step of a run. No React in here, so your server can use the same file.
// Being in view only means the agent could read it. Nothing in here can tell if it did.

export type ViewKind = "instruction" | "message" | "file" | "tool" | "memory"

export type ViewItem = {
  id: string
  kind: ViewKind
  /** What a person would call it, such as "Price list 2027". */
  name: string
  /** Who wrote it, or where it came from. */
  from?: string
  /** The whole text, or the start of it. */
  text?: string
  /** True if an answer should not be given without it. Instructions matter unless you set this to false. */
  matters?: boolean
}

export type ItemInView = {
  id: string
  /** How much room it took, in the same unit as `limit`. Leave it out when you don't know. */
  size?: number
  /** The size was worked out by a rule of thumb, not counted. */
  estimated?: boolean
  /** Only a part of it was left. */
  shortened?: boolean
  /** What was left of it. */
  text?: string
}

export type ItemRemoved = {
  id: string
  /** Such as "To make room for the price list." */
  reason?: string
  /** Id of the item that sums it up, such as a summary of the earlier talk. */
  into?: string
}

export type ViewStep = {
  id: string
  /** What the agent did, such as "Read the price list". */
  label: string
  /** The agent answered or did something for good, so what it had in view counts. */
  answer?: boolean
  /** Everything it was sent at this step, in order. Leave it out when nobody recorded it. */
  inView?: ItemInView[]
  /** The counted total, if your model reports one. Shows how much of the view is not explained by the items. */
  used?: number
  /** Why something is gone since the step before. */
  removed?: ItemRemoved[]
}

export type ViewRun = {
  items: ViewItem[]
  /** Oldest first. */
  steps: ViewStep[]
  /** The most the agent can have in view at once. */
  limit: number
}

/** A request to keep something, and the last step there was when a person asked. */
export type KeptItem = { id: string; after: string }

export type ViewState =
  /** It came in later. */
  | "before"
  | "whole"
  | "shortened"
  /** Gone, but another item in view sums it up. */
  | "summary"
  | "out"
  /** No recorded step had it. */
  | "never"
  /** Nobody recorded this step. */
  | "unknown"

export type ReadItem = { id: string; size: number; sizeKnown: boolean; estimated: boolean; shortened: boolean; text?: string }

export type ReadStep = {
  id: string
  label: string
  answer: boolean
  recorded: boolean
  items: ReadItem[]
  /** Counted total if there is one, else the sum of the items. */
  used: number
  /** Part of the counted total that no item explains. */
  unexplained: number
  /** Some of `used` is a guess. */
  estimated: boolean
  /** An item without a size, and no counted total to make up for it. */
  incomplete: boolean
  removed: ItemRemoved[]
}

export type ReadRun = {
  items: Map<string, ViewItem>
  steps: ReadStep[]
  limit: number
  /** What the drawing has to have room for. More than the limit if a step went over it. */
  scale: number
}

const amount = (value: number | undefined) => (value !== undefined && Number.isFinite(value) && value > 0 ? value : 0)

/** Cleans up what your app sent, and notices when something got smaller without anybody saying so. */
export function readRun({ items, steps, limit }: ViewRun): ReadRun {
  const byId = new Map(items.map((item) => [item.id, item]))
  const last = new Map<string, ReadItem>()

  const read = steps.map((step): ReadStep => {
    const found = new Map<string, ReadItem>()
    let nameless = 0
    for (const entry of step.inView ?? []) {
      const size = amount(entry.size)
      if (!byId.has(entry.id)) {
        nameless += size
        continue
      }
      const twice = found.get(entry.id)
      const before = last.get(entry.id)
      const counted = entry.size !== undefined && !entry.estimated
      const shrank = counted && before?.sizeKnown && !before.estimated && size < before.size * 0.98
      found.set(entry.id, {
        id: entry.id,
        size: size + (twice?.size ?? 0),
        sizeKnown: entry.size !== undefined && (twice?.sizeKnown ?? true),
        estimated: Boolean(entry.estimated || twice?.estimated),
        shortened: twice ? twice.shortened && Boolean(entry.shortened) : (entry.shortened ?? Boolean(shrank || (before?.shortened && size <= before.size))),
        text: entry.text ?? twice?.text,
      })
    }
    const inView = [...found.values()]
    for (const item of inView) last.set(item.id, item)
    const sum = inView.reduce((total, item) => total + item.size, 0)
    const counted = step.used !== undefined && Number.isFinite(step.used)
    return {
      id: step.id,
      label: step.label,
      answer: Boolean(step.answer),
      recorded: step.inView !== undefined,
      items: inView,
      used: counted ? amount(step.used) : sum + nameless,
      unexplained: counted ? Math.max(0, amount(step.used) - sum) : nameless,
      estimated: !counted && inView.some((item) => item.estimated),
      incomplete: !counted && inView.some((item) => !item.sizeKnown),
      removed: step.removed ?? [],
    }
  })

  const room = amount(limit)
  const drawn = read.map((step) => step.items.reduce((total, item) => total + item.size, step.unexplained))
  return { items: byId, steps: read, limit: room, scale: Math.max(room, ...drawn, 1) }
}

export const mattersOf = (item: ViewItem) => item.matters ?? item.kind === "instruction"

const inViewAt = (run: ReadRun, id: string, index: number) => run.steps[index]?.items.find((item) => item.id === id)

/** Why it left, if it was gone at this step. Looks back to the step where it went. */
export function removalOf(run: ReadRun, id: string, index: number): ItemRemoved | undefined {
  for (let at = index; at >= 0; at--) {
    if (inViewAt(run, id, at)) return undefined
    const removed = run.steps[at]?.removed.find((entry) => entry.id === id)
    if (removed) return removed
  }
  return undefined
}

export function stateAt(run: ReadRun, id: string, index: number): ViewState {
  const step = run.steps[index]
  if (!step?.recorded) return "unknown"
  const there = inViewAt(run, id, index)
  if (there) return there.shortened ? "shortened" : "whole"
  const first = run.steps.findIndex((_, at) => inViewAt(run, id, at))
  if (first < 0) return "never"
  if (first > index) return "before"
  // A summary can be summed up again, so follow it to the one that is in view now.
  const seen = new Set([id])
  let into = removalOf(run, id, index)?.into
  while (into && !seen.has(into)) {
    if (inViewAt(run, into, index)) return "summary"
    seen.add(into)
    into = removalOf(run, into, index)?.into
  }
  return "out"
}

export type ViewChange = {
  kind: "in" | "shortened" | "whole" | "out" | "back"
  /** The step it shows at. */
  index: number
  /** The first step it can have happened at. Earlier than `index` if steps before it were not recorded. */
  from: number
  reason?: string
  /** Id of the item that sums it up. */
  into?: string
}

/** Everything that happened to one item, oldest first. */
export function changesOf(run: ReadRun, id: string): ViewChange[] {
  const changes: ViewChange[] = []
  let before: "none" | "whole" | "shortened" | "out" = "none"
  let from = 0
  run.steps.forEach((step, index) => {
    if (!step.recorded) return
    const there = inViewAt(run, id, index)
    const now = there ? (there.shortened ? "shortened" : "whole") : before === "none" ? "none" : "out"
    if (now !== before) {
      const removal = now === "out" ? removalOf(run, id, index) : undefined
      if (before === "none" || before === "out") changes.push({ kind: before === "none" ? "in" : "back", index, from })
      if (now === "shortened") changes.push({ kind: "shortened", index, from })
      if (now === "whole" && before === "shortened") changes.push({ kind: "whole", index, from })
      if (now === "out") changes.push({ kind: "out", index, from, reason: removal?.reason, into: removal?.into })
    }
    before = now
    from = index + 1
  })
  return changes
}

export type ViewMiss = { itemId: string; index: number; state: "shortened" | "summary" | "out" | "never" }

/** Times the agent answered while something that matters was not in view, or not all of it. */
export function findMisses(run: ReadRun): ViewMiss[] {
  const important = [...run.items.values()].filter(mattersOf)
  return run.steps.flatMap((step, index) =>
    step.answer
      ? important.flatMap((item) => {
          const state = stateAt(run, item.id, index)
          return state === "whole" || state === "before" || state === "unknown" ? [] : [{ itemId: item.id, index, state }]
        })
      : []
  )
}

/** The size of the whole item, as far as anybody recorded it. */
export function wholeSize(run: ReadRun, id: string): { size: number; estimated: boolean } | undefined {
  let largest: ReadItem | undefined
  for (const step of run.steps) {
    const item = step.items.find((entry) => entry.id === id)
    if (item?.sizeKnown && !item.shortened && (!largest || item.size > largest.size)) largest = item
  }
  return largest && { size: largest.size, estimated: largest.estimated }
}

/** Whether a request to keep something was followed. */
export function keptState(run: ReadRun, kept: KeptItem): "asked" | "kept" | "ignored" | "unknown" {
  const after = run.steps.findIndex((step) => step.id === kept.after)
  if (after < 0) return "unknown"
  const later = run.steps.slice(after + 1)
  if (later.length === 0) return "asked"
  const states = later.map((_, at) => stateAt(run, kept.id, after + 1 + at))
  if (states.some((state) => state !== "whole" && state !== "unknown")) return "ignored"
  return states.includes("unknown") ? "unknown" : "kept"
}

export type NextFit = {
  /** What the kept items add to the last step. */
  adds: number
  free: number
  /** Undefined when a size or the last step is not known. */
  fits?: boolean
}

/** Whether everything a person wants to keep fits next to what is in view now. */
export function fitNext(run: ReadRun, kept: KeptItem[]): NextFit {
  const last = run.steps.at(-1)
  let known = Boolean(last?.recorded && !last.incomplete)
  let adds = 0
  for (const id of new Set(kept.map((entry) => entry.id))) {
    const now = last?.items.find((item) => item.id === id)
    if (now && !now.shortened) continue
    const whole = wholeSize(run, id)
    if (whole) adds += Math.max(0, whole.size - (now?.size ?? 0))
    else known = false
  }
  const free = run.limit - (last?.used ?? 0)
  return { adds, free, fits: known ? adds <= free : undefined }
}
