// The rules behind the spending limit. No React in here, so your server can use the same file.
// A step only starts if the most it can cost still fits. A cost that is missing is never treated as zero.

export type StepCost = {
  id: string
  label: string
  /** Where the cost comes from, such as "3 web searches". */
  detail?: string
  status: "waiting" | "running" | "done"
  /** What it has cost so far. Leave it out if nobody reported it. */
  cost?: number
  /** The most it can cost, for example from your token limits. Leave it out if you don't know. */
  maxCost?: number
  /** A person let it go on although nobody knows what it can cost. */
  allowedUnknown?: boolean
}

// Added up in whole billionths. Otherwise 0.1 + 0.2 would not fit a limit of 0.3.
const scale = 1e9
const toUnits = (amount: number) => Math.round(amount * scale)
const known = (amount: number | undefined): amount is number => amount !== undefined && Number.isFinite(amount) && amount >= 0

/** The most a step can still end up costing in total, or null if nobody knows. */
function mostUnits(step: StepCost) {
  if (step.status === "done" && known(step.cost)) return toUnits(step.cost)
  if (!known(step.maxCost)) return null
  return Math.max(toUnits(step.maxCost), known(step.cost) ? toUnits(step.cost) : 0)
}

/** Whether a finished step never got a cost. It may still have a maximum. */
export const isUnreported = (step: StepCost) => step.status === "done" && !known(step.cost)

/** Whether nothing at all limits what this step can cost or has cost. */
export const isUnlimited = (step: StepCost) => mostUnits(step) === null

export function summarizeSpending(costs: StepCost[]) {
  let spent = 0
  let most = 0
  for (const step of costs) {
    if (step.status === "waiting") continue
    const reported = known(step.cost) ? toUnits(step.cost) : 0
    spent += reported
    most += mostUnits(step) ?? reported
  }
  return {
    /** What was reported so far. */
    spent: spent / scale,
    /** What it can add up to once running and unreported steps are in. Leaves out steps without a maximum. */
    most: most / scale,
    unreported: costs.filter(isUnreported),
    /** Started steps that nothing limits. With one of these, `most` is too low. */
    unlimited: costs.filter((step) => step.status !== "waiting" && isUnlimited(step)),
  }
}

export type SpendingCheck =
  | { ok: true }
  /** The step may go over the limit. `needed` is the lowest limit that lets it start. */
  | { ok: false; reason: "limit"; step: StepCost; needed: number }
  /** Nobody knows what these steps cost, so the limit can't be kept. A person has to allow them. */
  | { ok: false; reason: "unknown"; step: StepCost; unknown: StepCost[] }

function check(limit: number, costs: StepCost[], step: StepCost): SpendingCheck {
  const { most, unlimited } = summarizeSpending(costs)
  const needed = toUnits(most) + (mostUnits(step) ?? 0)
  // A limit that makes no sense lets nothing through.
  if (!known(limit) || needed > toUnits(limit)) return { ok: false, reason: "limit", step, needed: needed / scale }
  const unknown = [...unlimited, ...(isUnlimited(step) ? [step] : [])].filter((item) => !item.allowedUnknown)
  return unknown.length > 0 ? { ok: false, reason: "unknown", step, unknown } : { ok: true }
}

/** Asks if the next waiting step may start. Run it on your server before every step. */
export function checkNextStep(limit: number, costs: StepCost[]): SpendingCheck {
  const next = costs.find((step) => step.status === "waiting")
  return next ? check(limit, costs, next) : { ok: true }
}

/** Looks ahead, as if every step cost its maximum. Returns the first step the run may have to pause before. */
export function findNextPause(limit: number, costs: StepCost[]): Extract<SpendingCheck, { ok: false }> | null {
  let ahead = costs
  for (const step of costs) {
    if (step.status !== "waiting") continue
    const result = check(limit, ahead, step)
    if (!result.ok) return result
    ahead = ahead.map((item) => (item === step ? { ...item, status: "running" as const } : item))
  }
  return null
}

/** The limit that is enough for every step, or null if one of them has no maximum. */
export function limitToFinish(costs: StepCost[]) {
  if (costs.some(isUnlimited)) return null
  return costs.reduce((sum, step) => sum + mostUnits(step)!, 0) / scale
}

/** Rounds to what can be shown or typed, such as cents. Round up what is needed, and down what is left. */
export function roundAmount(amount: number, digits: number, direction: "up" | "down") {
  const size = 10 ** digits
  const exact = toUnits(amount) / (scale / size)
  return (direction === "up" ? Math.ceil(exact) : Math.floor(exact)) / size
}
