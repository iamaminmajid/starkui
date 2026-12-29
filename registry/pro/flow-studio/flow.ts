// A workflow, the edits people make to it, and a test that sends past work through it without doing anything for real.
// No React in here, so your server can use the same rules.

export type Value = string | number | boolean
export type Values = Record<string, Value>

export type Way = {
  id: string
  /** Such as "Yes". Leave it out when there is only one way on. */
  label?: string
}

type SettingBase = {
  id: string
  label: string
  /** Hide it when it makes no sense with the other settings. A hidden setting is never missing. */
  show?: (settings: Values) => boolean
}

export type Setting = SettingBase &
  (
    | {
        type: "number"
        range: (settings: Values) => { min: number; max: number; step?: number }
        format?: (value: number, settings: Values) => string
        /** The number this setting is held against. Past work then shows as marks above the slider. */
        reads?: (data: Values, settings: Values) => number | undefined
      }
    | { type: "text"; long?: boolean; hint?: string; optional?: boolean }
    | { type: "choice"; options: { value: string; label: string }[] }
  )

export type Effect = {
  /** What kind of thing it is, such as "Refund". Results are grouped by it. */
  label: string
  /** Exactly what it would do, such as "Refund €24.00 to Mara Lind". Two results are the same only if these are the same. */
  text: string
}

export type StepResult = {
  /** Id of the way it goes on. Leave it out when there is only one. */
  way?: string
  /** What later steps can read. */
  set?: Values
  does?: Effect[]
  /** Why it went this way, such as "€62.00 is more than €40.00". */
  note?: string
  /** Set this when the answer may be wrong, such as "Only 54% sure". The work goes on, but is marked as not checked. */
  doubt?: string
}

/** One kind of step that people can put in their workflow. You write these. */
export type StepKind = {
  id: string
  label: string
  /** One sentence for the list of steps to add. */
  about: string
  settings?: Setting[]
  /** The settings of a new step. */
  start?: Values
  /** Leave it out for one way on. An empty list ends the workflow. */
  ways?: (settings: Values) => Way[]
  /** A few words below its name, such as "At most €40". */
  summary?: (settings: Values) => string
  /**
   * What the step decides and would do. It runs in the browser on every edit, so it must not change anything,
   * and it must always say the same for the same data.
   */
  run?: (data: Values, settings: Values) => StepResult
  /**
   * For a step that has to ask something else, such as an AI model. It only runs when a person asks for it, once per
   * piece of work and wording. It must not change anything either.
   */
  ask?: (data: Values, settings: Values) => Promise<StepResult>
  /** Which data the step looks at. Without it, any difference in the data makes an old answer useless. */
  reads?: (settings: Values) => string[]
  /** For a step without `run` and `ask`, such as a person who decides: why the test can't know the answer. */
  unknown?: string
  /** What the test can never show about this step, such as "Whether the email arrives". */
  blind?: string
}

export type Step = {
  id: string
  /** Id of a StepKind. */
  kind: string
  name: string
  settings: Values
  /** Where each way leads, by way id. Nothing there means that the work ends. */
  next: Record<string, string | null | undefined>
}

export type Flow = {
  name: string
  /** Such as "Request comes in". */
  trigger: string
  first: string | null
  steps: Step[]
}

export type PastWork = {
  id: string
  label: string
  /** A short second line, such as "€62.00". */
  detail?: string
  data: Values
  /** What really happened to it. Without this, the test can't say if it is close to the truth. */
  past?: {
    /** What people and AI models answered, by step id. */
    answers?: Record<string, StepResult>
    /** The texts of everything it did. */
    did?: string[]
  }
}

export type Hop = StepResult & { stepId: string; data: Values; does: Effect[] }

export type Trace = {
  itemId: string
  hops: Hop[]
  did: Effect[]
  end:
    | { type: "done" }
    /** `waiting` can still be asked. `unknown` can't. `failed` is what would really go wrong. */
    | { type: "waiting" | "unknown" | "failed"; stepId: string; why: string; data: Values; key?: string }
}

/** The start of the workflow, or one of the ways out of a step. */
export type Spot = { from: string; way: string }
export const START = "start"
const oneWay: Way[] = [{ id: "next" }]

export const kindOf = (kinds: StepKind[], step: Step) => kinds.find((kind) => kind.id === step.kind)
export const waysOf = (kinds: StepKind[], step: Step): Way[] => {
  const kind = kindOf(kinds, step)
  return kind?.ways ? kind.ways(step.settings) : oneWay
}
export const stepAt = (flow: Flow, id: string | null | undefined) => flow.steps.find((step) => step.id === id)
export const nextAt = (flow: Flow, spot: Spot) => {
  const to = spot.from === START ? flow.first : stepAt(flow, spot.from)?.next[spot.way]
  return stepAt(flow, to) ? to! : null
}

/** What still has to be filled in. */
export const missingIn = (kinds: StepKind[], step: Step): string[] => {
  const kind = kindOf(kinds, step)
  if (!kind) return ["This kind of step no longer exists"]
  return (kind.settings ?? [])
    .filter((setting) => {
      if (setting.show?.(step.settings) === false) return false
      const value = step.settings[setting.id]
      if (setting.type === "number") return typeof value !== "number" || !Number.isFinite(value)
      if (setting.type === "choice") return !setting.options.some((option) => option.value === value)
      return !setting.optional && (typeof value !== "string" || !value.trim())
    })
    .map((setting) => setting.label)
}

/** Every step the work can get to from the start, or from another step. */
export function reachable(flow: Flow, from: string | null = flow.first): Set<string> {
  const seen = new Set<string>()
  const todo = [from]
  while (todo.length) {
    const step = stepAt(flow, todo.pop())
    if (!step || seen.has(step.id)) continue
    seen.add(step.id)
    todo.push(...Object.values(step.next).map((id) => id ?? null))
  }
  return seen
}

/* Edits. Each returns a new workflow, or the same one if the edit is not possible. */

const withStep = (flow: Flow, id: string, change: (step: Step) => Step): Flow => ({ ...flow, steps: flow.steps.map((step) => (step.id === id ? change(step) : step)) })
const point = (flow: Flow, spot: Spot, to: string | null): Flow =>
  spot.from === START ? { ...flow, first: to } : withStep(flow, spot.from, (step) => ({ ...step, next: { ...step.next, [spot.way]: to } }))

/** False if the work could go round in circles. */
export const canConnect = (flow: Flow, spot: Spot, to: string) => spot.from !== to && !!stepAt(flow, to) && (spot.from === START || !reachable(flow, to).has(spot.from))

export const connect = (flow: Flow, spot: Spot, to: string | null): Flow =>
  nextAt(flow, spot) === to || (to !== null && !canConnect(flow, spot, to)) ? flow : point(flow, spot, to)

export function addStep(flow: Flow, kinds: StepKind[], spot: Spot, kind: StepKind, id: string): Flow {
  if (stepAt(flow, id) || (spot.from !== START && !stepAt(flow, spot.from))) return flow
  const step: Step = { id, kind: kind.id, name: kind.label, settings: { ...kind.start }, next: {} }
  const way = waysOf(kinds, step)[0]
  if (way) step.next[way.id] = nextAt(flow, spot)
  return point({ ...flow, steps: [...flow.steps, step] }, spot, id)
}

/** Where the work goes when this step is gone: down its first way that leads anywhere. */
const after = (flow: Flow, kinds: StepKind[], step: Step) =>
  waysOf(kinds, step)
    .map((way) => nextAt(flow, { from: step.id, way: way.id }))
    .find((id) => id !== null) ?? null

function bypass(flow: Flow, kinds: StepKind[], step: Step): Flow {
  const to = after(flow, kinds, step)
  return {
    ...flow,
    first: flow.first === step.id ? to : flow.first,
    steps: flow.steps.map((other) => ({ ...other, next: Object.fromEntries(Object.entries(other.next).map(([way, id]) => [way, id === step.id ? to : id])) })),
  }
}

export function removeStep(flow: Flow, kinds: StepKind[], id: string): Flow {
  const step = stepAt(flow, id)
  if (!step) return flow
  const without = bypass(flow, kinds, step)
  return { ...without, steps: without.steps.filter((other) => other.id !== id) }
}

/** Takes a step out and puts it somewhere else. Its other ways keep leading where they did. */
export function moveStep(flow: Flow, kinds: StepKind[], id: string, spot: Spot): Flow {
  const step = stepAt(flow, id)
  if (!step || spot.from === id || nextAt(flow, spot) === id) return flow
  const out = bypass(flow, kinds, step)
  const way = waysOf(kinds, step)[0]
  const cleared = way ? point(out, { from: id, way: way.id }, null) : out
  const then = nextAt(cleared, spot)
  const placed = point(cleared, spot, id)
  if (reachable(cleared, id).has(spot.from)) return flow
  if (!way || !then) return placed
  // Another way of the moved step may already lead back to what follows, which is fine. A circle is not.
  return canConnect(placed, { from: id, way: way.id }, then) ? point(placed, { from: id, way: way.id }, then) : flow
}

export function setSetting(flow: Flow, kinds: StepKind[], id: string, setting: string, value: Value): Flow {
  return withStep(flow, id, (step) => {
    const settings = { ...step.settings, [setting]: value }
    // Another choice can bring another range, and the old number may be outside it.
    for (const other of kindOf(kinds, step)?.settings ?? []) {
      const now = settings[other.id]
      if (other.type !== "number" || typeof now !== "number") continue
      const { min, max } = other.range(settings)
      settings[other.id] = Math.min(max, Math.max(min, now))
    }
    return { ...step, settings }
  })
}

export const renameStep = (flow: Flow, id: string, name: string) => withStep(flow, id, (step) => ({ ...step, name }))

/* The test. */

export type Answers = ReadonlyMap<string, StepResult>

const inOrder = (values: Values) => Object.entries(values).sort(([a], [b]) => (a < b ? -1 : 1))

/** The same question gets the same answer, even if the step moved. */
export function answerKey(kind: StepKind, settings: Values, data: Values, itemId: string) {
  const reads = kind.reads?.(settings)
  return JSON.stringify([kind.id, itemId, inOrder(settings), inOrder(data).filter(([name]) => !reads || reads.includes(name))])
}

/** Sends one piece of past work through the workflow. Nothing happens for real. */
export function traceWork(flow: Flow, kinds: StepKind[], item: PastWork, answers: Answers): Trace {
  const hops: Hop[] = []
  let data = item.data
  let at = stepAt(flow, flow.first)
  const stop = (type: "waiting" | "unknown" | "failed", stepId: string, why: string, key?: string): Trace => ({
    itemId: item.id,
    hops,
    did: hops.flatMap((hop) => hop.does),
    end: { type, stepId, why, data, key },
  })

  while (at) {
    const step: Step = at
    const kind = kindOf(kinds, step)
    if (hops.some((hop) => hop.stepId === step.id)) return stop("failed", step.id, "The work would go round in circles.")
    if (!kind) return stop("failed", step.id, "This kind of step no longer exists.")
    if (missingIn(kinds, step).length) return stop("unknown", step.id, "This step is not filled in yet.")

    let result: StepResult | undefined
    if (kind.run) {
      try {
        result = kind.run(data, step.settings)
      } catch (error) {
        return stop("failed", step.id, error instanceof Error ? error.message : String(error))
      }
    } else {
      const key = answerKey(kind, step.settings, data, item.id)
      result = answers.get(key)
      if (!result) return kind.ask ? stop("waiting", step.id, "Not asked again since you changed it.", key) : stop("unknown", step.id, kind.unknown ?? "The test can’t know what happens here.", key)
    }

    const ways = waysOf(kinds, step)
    const way = result.way ?? ways[0]?.id
    if (ways.length && !ways.some((one) => one.id === way)) return stop("failed", step.id, `It answered “${way}”, and no way out is called that.`)
    hops.push({ ...result, way, stepId: step.id, data, does: result.does ?? [] })
    data = { ...data, ...result.set }
    at = ways.length ? stepAt(flow, step.next[way!]) : undefined
  }
  return { itemId: item.id, hops, did: hops.flatMap((hop) => hop.does), end: { type: "done" } }
}

/** Turns what people and AI models said in the past into answers that an edited workflow can use again. */
export function pastAnswers(published: Flow, kinds: StepKind[], work: PastWork[]): Map<string, StepResult> {
  const answers = new Map<string, StepResult>()
  for (const item of work) {
    for (let round = 0; round <= published.steps.length; round++) {
      const { end } = traceWork(published, kinds, item, answers)
      const said = end.type !== "done" && end.key ? item.past?.answers?.[end.stepId] : undefined
      if (end.type === "done" || !end.key || !said) break
      answers.set(end.key, said)
    }
  }
  return answers
}

export type ResultState = "same" | "different" | "untested" | "failed"

export type Result = {
  item: PastWork
  before: Trace
  after: Trace
  state: ResultState
  /** Why it could not be tested, or what would go wrong. */
  why?: string
  stepId?: string
  /** Answers on the way that may be wrong. */
  doubts: { stepId: string; text: string }[]
  /** Everything that matters about how it ends. A person's verdict counts only for this. */
  ending: string
  /** The test of the published version came out differently from what really happened. */
  offRecord: boolean
}

const endingOf = ({ end, did }: Trace) => JSON.stringify([end.type === "failed" ? end.why : end.type, did.map((effect) => effect.text)])
const unsettled = (trace: Trace) => trace.end.type === "waiting" || trace.end.type === "unknown"

export function compareWork(item: PastWork, before: Trace, after: Trace): Result {
  const doubts = after.hops.flatMap((hop) => (hop.doubt ? [{ stepId: hop.stepId, text: hop.doubt }] : []))
  const offRecord = !!item.past?.did && !unsettled(before) && JSON.stringify(before.did.map((effect) => effect.text)) !== JSON.stringify(item.past.did)
  const result = { item, before, after, doubts, offRecord, ending: endingOf(after) }
  const { end } = after
  if (end.type === "waiting" || end.type === "unknown") return { ...result, state: "untested", why: end.why, stepId: end.stepId }
  if (end.type === "failed") return { ...result, state: "failed", why: end.why, stepId: end.stepId }
  if (unsettled(before)) return { ...result, state: "untested", why: "There is no record of how the published version ended." }
  return { ...result, state: endingOf(before) === endingOf(after) ? "same" : "different" }
}

export const testFlow = (published: Flow, draft: Flow, kinds: StepKind[], work: PastWork[], answers: Answers): Result[] =>
  work.map((item) => compareWork(item, traceWork(published, kinds, item, answers), traceWork(draft, kinds, item, answers)))

/** Such as "Refund, Email". */
export const endingName = (trace: Trace) => {
  if (trace.end.type === "failed") return "Error"
  if (unsettled(trace)) return "Not known"
  return trace.did.map((effect) => effect.label).join(", ") || "Nothing"
}

export type ResultGroup = { key: string; state: ResultState; title: string; from?: string; to?: string; stepId?: string; results: Result[] }

/** Results that changed in the same way, or could not be tested for the same reason. Largest first. */
export function groupResults(results: Result[]): ResultGroup[] {
  const groups = new Map<string, ResultGroup>()
  for (const result of results) {
    if (result.state === "same") continue
    const [from, to] = [endingName(result.before), endingName(result.after)]
    const same = result.state === "different" && from === to
    const key = JSON.stringify(result.state === "different" ? [from, to] : [result.state, result.stepId, result.why])
    const group = groups.get(key) ?? { key, state: result.state, title: result.why ?? (same ? `${to}, with other details` : `${from} becomes ${to}`), from, to, stepId: result.stepId, results: [] }
    group.results.push(result)
    groups.set(key, group)
  }
  const rank = { failed: 0, different: 1, untested: 2, same: 3 }
  return [...groups.values()].sort((a, b) => rank[a.state] - rank[b.state] || b.results.length - a.results.length)
}

/** What a person said about one result. It counts until the work ends in another way. */
export type Verdict = { right: boolean; ending: string }
export type Verdicts = Record<string, Verdict>
export const verdictOn = (result: Result, verdicts: Verdicts) => {
  const verdict = verdicts[result.item.id]
  return verdict?.ending === result.ending ? verdict : undefined
}

/** A step that no past work reached and got through, so the test says nothing about it. */
export const untriedSteps = (flow: Flow, results: Result[]) => {
  const tried = new Set(results.flatMap((result) => result.after.hops.map((hop) => hop.stepId)))
  const reached = reachable(flow)
  return flow.steps.filter((step) => reached.has(step.id) && !tried.has(step.id))
}

export type FlowEdit = { stepId: string; name: string; what: "added" | "removed" | "changed"; details: string[] }

const showValue = (setting: Setting | undefined, value: Value | undefined, settings: Values) => {
  if (value === undefined || value === "") return "empty"
  if (setting?.type === "number" && typeof value === "number") return setting.format?.(value, settings) ?? String(value)
  if (setting?.type === "choice") return setting.options.find((option) => option.value === value)?.label ?? String(value)
  return `“${value}”`
}

/** What the person changed, step by step. */
export function editsBetween(before: Flow, after: Flow, kinds: StepKind[]): FlowEdit[] {
  const edits: FlowEdit[] = []
  const nameOf = (flow: Flow, id: string | null) => (id ? stepAt(flow, id)!.name : "the end")
  if (before.first !== after.first) edits.push({ stepId: START, name: after.trigger, what: "changed", details: [`Goes to ${nameOf(after, nextAt(after, { from: START, way: "next" }))}`] })
  for (const step of after.steps) {
    const old = stepAt(before, step.id)
    if (!old) {
      edits.push({ stepId: step.id, name: step.name, what: "added", details: [] })
      continue
    }
    const details: string[] = []
    const kind = kindOf(kinds, step)
    if (old.name !== step.name) details.push(`Was called ${old.name}`)
    for (const id of new Set([...Object.keys(old.settings), ...Object.keys(step.settings)])) {
      if (old.settings[id] === step.settings[id]) continue
      const setting = kind?.settings?.find((one) => one.id === id)
      if (setting?.show?.(step.settings) === false) continue
      details.push(`${setting?.label ?? id}: ${showValue(setting, old.settings[id], old.settings)} to ${showValue(setting, step.settings[id], step.settings)}`)
    }
    for (const way of waysOf(kinds, step)) {
      const [was, is] = [nextAt(before, { from: step.id, way: way.id }), nextAt(after, { from: step.id, way: way.id })]
      if (was !== is) details.push(`${way.label ? `${way.label} goes` : "Goes"} to ${nameOf(after, is)}`)
    }
    if (details.length) edits.push({ stepId: step.id, name: step.name, what: "changed", details })
  }
  for (const step of before.steps) if (!stepAt(after, step.id)) edits.push({ stepId: step.id, name: step.name, what: "removed", details: [] })
  return edits
}
