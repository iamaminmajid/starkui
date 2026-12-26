/** One thing every attempt is measured on, such as cost or distance. */
export type Measure = {
  id: string
  label: string
  /** Which direction is good. */
  better: "less" | "more"
  /** Also used for the difference between two values, so it has to work for any positive number. */
  format: (value: number) => string
  /** A value past this breaks a rule the person set. */
  limit?: number
}

export type AttemptValue = {
  value: number
  /** `false` when it is an estimate that nobody confirmed. It never counts as the best. */
  checked?: boolean
}

export type Attempt = {
  id: string
  name: string
  /** How this attempt goes about the task, in a few words. */
  approach?: string
  status: "working" | "done" | "failed" | "stopped"
  /** What it does right now. */
  now?: string
  /** Why it failed. */
  reason?: string
  /** Values by measure id. While the attempt works, these are the values so far. */
  values: Record<string, AttemptValue | undefined>
  /** What the attempt could not verify. */
  unchecked?: string[]
}

export type Difference = {
  measure: Measure
  /** How far apart the two values are. Always positive. */
  by: number
  direction: "less" | "more"
  /** The attempt it is compared with. */
  than: Attempt
  /** At least one of the two values is an estimate. */
  estimate: boolean
}

const isBetter = (measure: Measure, a: number, b: number) => (measure.better === "less" ? a < b : a > b)

export function breaksLimit(measure: Measure, value: number) {
  return measure.limit !== undefined && isBetter(measure, measure.limit, value)
}

/**
 * The attempts that are best on one measure. Only finished attempts with a checked value inside the limit can be.
 * Empty when there is nothing to compare yet, or when all of them are the same.
 */
export function bestOn(measure: Measure, attempts: Attempt[]): string[] {
  const finished = attempts.flatMap((attempt) => {
    const entry = attempt.values[measure.id]
    return attempt.status === "done" && entry ? [{ id: attempt.id, ...entry }] : []
  })
  const able = finished.filter((entry) => entry.checked !== false && !breaksLimit(measure, entry.value))
  if (finished.length < 2 || able.length === 0) return []
  if (finished.every((entry) => entry.value === finished[0]!.value)) return []
  const top = able.reduce((best, entry) => (isBetter(measure, entry.value, best) ? entry.value : best), able[0]!.value)
  return able.filter((entry) => entry.value === top).map((entry) => entry.id)
}

/** Everything about an attempt that nobody confirmed: what it said itself, and its estimated values. */
export function uncheckedIn(attempt: Attempt, measures: Measure[]): string[] {
  const estimates = measures.filter((measure) => attempt.values[measure.id]?.checked === false)
  return [...(attempt.unchecked ?? []), ...estimates.map((measure) => `${measure.label} is an estimate`)]
}

/**
 * What a person gains and gives up by picking this attempt instead of another finished one.
 * Each measure is compared with the strongest other attempt, so a gain is never overstated.
 */
export function tradeOffs(attempt: Attempt, attempts: Attempt[], measures: Measure[]) {
  const gains: Difference[] = []
  const losses: Difference[] = []
  for (const measure of measures) {
    const own = attempt.values[measure.id]
    if (!own) continue
    let rival: { than: Attempt; entry: AttemptValue } | undefined
    for (const than of attempts) {
      const entry = than.values[measure.id]
      if (than.id === attempt.id || than.status !== "done" || !entry) continue
      if (!rival || isBetter(measure, entry.value, rival.entry.value)) rival = { than, entry }
    }
    if (!rival || rival.entry.value === own.value) continue
    const difference: Difference = {
      measure,
      by: Math.abs(own.value - rival.entry.value),
      direction: own.value < rival.entry.value ? "less" : "more",
      than: rival.than,
      estimate: own.checked === false || rival.entry.checked === false,
    }
    ;(isBetter(measure, own.value, rival.entry.value) ? gains : losses).push(difference)
  }
  return { gains, losses }
}

/** The top of the scale for one measure, shared by all attempts so that the bars can be compared. */
export function scaleOf(measure: Measure, attempts: Attempt[]) {
  const values = attempts.map((attempt) => attempt.values[measure.id]?.value ?? 0)
  return Math.max(...values, measure.limit ?? 0) || 1
}
