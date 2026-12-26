// The rules behind the run timeline. No React in here, so your server can use the same file.
// Times and costs that were not reported are never filled in. They stay unknown, and totals say "at least".

export type DateValue = string | number | Date

export type TimelineStep = {
  id: string
  /** Such as "Compare trains". */
  label: string
  /** What came out of it, or why it failed. */
  detail?: string
  /** Who did it, such as the name of an agent. Steps with the same name share a lane. */
  lane?: string
  status: "running" | "done" | "failed"
  /** person: the run waited for someone. It counts as time, but not as work. */
  kind?: "work" | "person"
  /** Leave it out if nobody reported it. The step then can't be placed on the timeline, and the screen says so. */
  startedAt?: DateValue
  /** Leave it out while it runs, or if nobody reported it. */
  endedAt?: DateValue
  /** When it was tried again. */
  retriedAt?: DateValue[]
  /** The steps it had to wait for. Needed to tell which steps held the run up. */
  after?: string[]
  /** How long this usually takes. Without it, the step is never called slow. */
  usualSeconds?: number
  /** What it cost, or has cost so far. Use 0 if it was free. Leave it out if nobody reported it. */
  cost?: number
}

/** A step on the axis. `from` and `to` are seconds since the run started. */
export type PlacedStep = {
  step: TimelineStep
  from: number
  /** For an unknown end, this is the latest it can have ended. */
  to: number
  end: "known" | "running" | "unknown"
  /** Seconds since the run started. */
  retries: number[]
}

export type Timeline = {
  /** When the run started, in milliseconds. */
  zero: number
  /** How long the run took, or has taken so far, in seconds. */
  seconds: number
  /** False if the run is over, but nobody reported when. `seconds` is then the least it can be. */
  endKnown: boolean
  running: boolean
  /** In order of their start. */
  placed: PlacedStep[]
  /** Nobody reported when these started. */
  unplaced: TimelineStep[]
}

const toTime = (value: DateValue | undefined) => (value === undefined ? NaN : new Date(value).getTime())
const isKnown = (value: number | undefined): value is number => value !== undefined && Number.isFinite(value) && value >= 0

export type TimelineOptions = {
  running: boolean
  startedAt?: DateValue
  endedAt?: DateValue
  now?: DateValue
}

/** Puts the steps on one time axis. */
export function readTimeline(steps: TimelineStep[], { running, startedAt, endedAt, now = Date.now() }: TimelineOptions): Timeline {
  const timed = steps.map((step) => ({ step, start: toTime(step.startedAt), stop: toTime(step.endedAt) }))
  const starts = [toTime(startedAt), ...timed.map(({ start }) => start)].filter(Number.isFinite)
  const zero = starts.length > 0 ? Math.min(...starts) : toTime(now)
  const since = (time: number) => (time - zero) / 1000

  // An end before the start is a wrong clock, not a very fast step.
  const known = timed.map((item) => ({ ...item, stop: item.step.status !== "running" && item.stop >= item.start ? item.stop : NaN }))
  const reported = running ? toTime(now) : toTime(endedAt)
  const last = [zero, reported, ...known.flatMap(({ start, stop }) => [start, stop])].filter(Number.isFinite)
  const seconds = since(Math.max(...last))

  const placed = known
    .filter(({ start }) => Number.isFinite(start))
    .sort((a, b) => a.start - b.start)
    .map(({ step, start, stop }): PlacedStep => {
      const from = since(start)
      const retries = (step.retriedAt ?? []).map((time) => since(toTime(time))).filter((time) => time >= from && time <= seconds)
      if (Number.isFinite(stop)) return { step, from, to: since(stop), end: "known", retries }
      if (running && step.status === "running") return { step, from, to: seconds, end: "running", retries }
      // Whatever waited for this step shows when it was over at the latest.
      const next = known.filter((other) => other.step.after?.includes(step.id) && other.start >= start).map((other) => since(other.start))
      return { step, from, to: Math.min(seconds, ...next), end: "unknown", retries }
    })

  return {
    zero,
    seconds,
    endKnown: running || Number.isFinite(reported),
    running,
    placed,
    unplaced: known.filter(({ start }) => !Number.isFinite(start)).map(({ step }) => step),
  }
}

/** How long a step took, or null if nobody knows. */
export const secondsOf = (item: PlacedStep) => (item.end === "unknown" ? null : item.to - item.from)

/** Slow means half as long again as usual, and never less than a second. Without a usual time, nobody can say. */
export function isSlow(item: PlacedStep) {
  const usual = item.step.usualSeconds
  const seconds = secondsOf(item)
  if (item.step.kind === "person" || seconds === null || !isKnown(usual)) return false
  return seconds >= usual * 1.5 && seconds - usual >= 1
}

const isWork = (item: PlacedStep) => item.step.kind !== "person"

/** How many steps are known to have been working at this moment. */
export const workingAt = (timeline: Timeline, second: number) =>
  timeline.placed.filter((item) => isWork(item) && item.end !== "unknown" && item.from <= second && second < item.to).length

export function summarizeTime(timeline: Timeline) {
  const work = timeline.placed.filter(isWork)
  return {
    /** The time of all steps together. More than the run took if some ran at the same time. */
    work: work.reduce((sum, item) => sum + (secondsOf(item) ?? 0), 0),
    /** The most steps that ran at the same time. */
    most: Math.max(0, ...work.map((item) => workingAt(timeline, item.from))),
    /** False if a time is missing. The two numbers above are then the least it can be. */
    complete: timeline.unplaced.length === 0 && work.every((item) => item.end !== "unknown"),
  }
}

/** Steps that ran at the same time as this one. Only counts what is known. */
export const alongside = (timeline: Timeline, item: PlacedStep) =>
  item.end === "unknown"
    ? []
    : timeline.placed.filter((other) => other !== item && isWork(other) && other.end !== "unknown" && other.from < item.to && item.from < other.to)

export type HoldUp = {
  /** First to last. If one of these had been faster, the run could have been faster. */
  ids: string[]
  /** Steps with no end time. Because of them, nobody can be sure. */
  unsure: TimelineStep[]
}

/** Which steps decided how long the run took. Null while it runs, or if no step says what it waited for. */
export function findHoldUp({ placed, seconds, running, endKnown }: Timeline): HoldUp | null {
  if (running || !placed.some((item) => item.step.after?.length)) return null
  const latest = (items: PlacedStep[]) => items.reduce<PlacedStep | undefined>((last, item) => (last && last.to >= item.to ? last : item), undefined)
  const unsure = new Set<TimelineStep>()
  let current = latest(placed.filter((item) => item.end === "known"))
  if (!current) return null
  // If the run went on after the last known step, one without an end time may have kept it going.
  if (!endKnown || seconds - current.to > 0.5) {
    for (const item of placed) if (item.end === "unknown" && item.to > current.to) unsure.add(item.step)
  }
  const path: string[] = []
  while (current && !path.includes(current.step.id)) {
    const { step } = current
    path.unshift(step.id)
    const before = placed.filter((item) => step.after?.includes(item.step.id))
    const open = before.filter((item) => item.end === "unknown")
    for (const item of open) unsure.add(item.step)
    current = latest(open.length > 0 ? open : before)
  }
  return { ids: path, unsure: [...unsure] }
}

/** Whether a finished step never said what it cost. */
export const isCostMissing = (step: TimelineStep, running: boolean) =>
  step.kind !== "person" && !(running && step.status === "running") && !isKnown(step.cost)

// Added up in whole billionths, so 0.1 + 0.2 stays 0.3.
const scale = 1e9

export function readCosts(timeline: Timeline) {
  const all = [
    ...timeline.placed.map(({ step, to }) => ({ step, at: to })),
    ...timeline.unplaced.map((step) => ({ step, at: timeline.seconds })),
  ].sort((a, b) => a.at - b.at)
  let units = 0
  const points: { at: number; total: number }[] = []
  for (const { step, at } of all) {
    if (!isKnown(step.cost)) continue
    units += Math.round(step.cost * scale)
    points.push({ at, total: units / scale })
  }
  return {
    /** What was reported. The least the run cost if something is missing. */
    total: units / scale,
    /** The total after each step. A cost counts from the moment its step ended. */
    points,
    missing: all.filter(({ step }) => isCostMissing(step, timeline.running)),
    reported: points.length > 0,
  }
}

const spans = [10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 300, 450, 600, 900, 1200, 1800, 2700, 3600]

/** How many seconds the axis shows. While the run goes on it leaves some room, and only grows now and then. */
export function axisSpan(seconds: number, running: boolean) {
  if (!running) return Math.max(seconds, 1)
  const needed = seconds * 1.1
  const found = spans.find((span) => span >= needed)
  if (found) return found
  let span = 3600
  while (span < needed) span *= 1.5
  return span
}

const intervals = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14400, 21600, 43200]

/** Where the axis gets a label. Never closer together than `gap` pixels. */
export function axisTicks(span: number, width: number, gap = 72) {
  const fits = (interval: number) => (interval / span) * width >= gap
  let interval = intervals.find(fits) ?? 86400
  while (!fits(interval) && interval < span) interval *= 2
  const ticks: number[] = []
  for (let tick = 0; tick <= span; tick += interval) ticks.push(tick)
  return ticks
}

export type RowItem = {
  id: string
  /** Pixels from the left. */
  from: number
  to: number
  labelWidth: number
}
export type RowPlace = { row: number; left: number; right: number }

/**
 * Finds a row for every step, so that no bar or label covers another one. Expects them in order of their start.
 * `before` has the rows of the last time. A step stays in its row if it can, so nothing jumps while the run goes on.
 */
export function arrangeRows(items: RowItem[], width: number, before?: ReadonlyMap<string, number>, gap = 10) {
  const rows: RowPlace[][] = []
  const places = new Map<string, RowPlace>()
  for (const { id, from, to, labelWidth } of items) {
    const left = Math.max(0, Math.min(from, width - labelWidth))
    const right = Math.max(to, left + Math.min(labelWidth, width))
    const isFree = (row: number) => (rows[row] ?? []).every((other) => left >= other.right + gap || right + gap <= other.left)
    let row = before?.get(id) ?? 0
    if (!isFree(row)) for (row = 0; !isFree(row); row++);
    const place = { row, left, right }
    while (rows.length <= row) rows.push([])
    rows[row]!.push(place)
    places.set(id, place)
  }
  const used = rows.map((row, index) => (row.length > 0 ? index : -1)).filter((index) => index >= 0)
  for (const place of places.values()) place.row = used.indexOf(place.row)
  return { places, rows: used.length }
}
