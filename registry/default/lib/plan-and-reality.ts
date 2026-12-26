// Compares what an agent planned with what it did. No React in here, so your server can use the same file.

/** One step of the plan. What `finalPlan` from plan review returns fits as it is. */
export type PlannedStep = { id: string; label: string }

/** One thing the agent really did. Plain data, so an agent can report it as JSON. */
export type RealStep = {
  id: string
  /**
   * The id of the planned step this belongs to. Use null for something that wasn't in the plan.
   * Leave it out when nobody said; the person is then told so.
   */
  planned?: string | null
  /** What it really did, such as "Import 212 contacts". */
  label: string
  status: "running" | "done" | "failed"
  /** What came out, such as "12 invited". */
  detail?: string
  /**
   * Whether it did what the plan says. Use false if it did something else.
   * Leave it out when nobody compared them. Only the same wording then counts as the same step.
   */
  matches?: boolean
  /** Why this is different from the plan, in the agent's words. */
  reason?: string
  /** True if the agent only gave the reason after a person asked. */
  reasonOnRequest?: boolean
  /** What it changed outside the run. Use null if it only read. Leave it out when that isn't known. */
  changes?: string | null
  /** Whether that can be taken back. Leave it out when that isn't known. */
  canUndo?: boolean
  /** Who agreed to do it differently, such as "Jonas". */
  agreedBy?: string
  /** What nobody could check, as the end of "Not checked: …". */
  unchecked?: string
}

/** A planned step the agent says it left out. */
export type SkippedStep = Pick<RealStep, "reason" | "reasonOnRequest" | "agreedBy"> & { id: string }

export type RunState = "running" | "done" | "stopped"

export type Difference = "added" | "changed" | "early" | "late" | "again" | "failed" | "skipped"

/** Something a person should know that the agent never reported. */
export type Gap =
  /** Different from the plan, without a reason. */
  | "reason"
  /** Nobody said which planned step this belongs to, or if it was planned at all. */
  | "link"
  /** The wording is different, and nobody said if it is still the same step. */
  | "match"
  /** Not planned like this, and nobody said if it changed anything. */
  | "changes"
  /** Not planned like this, and nobody said if it can be taken back. */
  | "undo"
  /** Not planned like this, it changed something, and nobody is known to have agreed. */
  | "agreed"
  /** The run is over, but this step never reported a result. */
  | "result"

/** One stop on the way: a step, or several in a row that belong to the same planned step. */
export type Visit = { order: number; row: string; steps: RealStep[] }

export type ComparedRow = {
  key: string
  /** Missing for a step that wasn't in the plan. */
  planned?: PlannedStep & { number: number }
  /** Each time the agent worked on it. Empty if it didn't, or not yet. */
  visits: Visit[]
  /** "passed" means that the agent went on to later steps, and may still come back. */
  status: "waiting" | "passed" | "running" | "over" | "skipped" | "not-reached"
  /** Empty if everything went as planned. */
  differences: Difference[]
  /** For "early" and "late": the number of the planned step it changed places with. */
  movedPast?: number
  reasons: { text: string; onRequest: boolean }[]
  agreedBy: string[]
  gaps: Gap[]
  unchecked: string[]
}

export type Comparison = {
  /** In the order of the plan. Steps that weren't planned stand after the step they followed. */
  rows: ComparedRow[]
  /** In the order things really happened. */
  visits: Visit[]
  counts: { asPlanned: number; different: number; open: number }
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/**
 * Which steps changed places. The longest part that kept its order counts as kept, so one late step is one difference,
 * not one for every step after it. If either of two could be the one that moved, it is the one with a reason.
 */
function findMoved(order: number[], hasReason: (index: number) => boolean) {
  const score: number[] = []
  const from: number[] = []
  let best = -1
  order.forEach((step, i) => {
    let before = -1
    for (let j = 0; j < i; j++) if (order[j]! < step && (before < 0 || score[j]! > score[before]!)) before = j
    from[i] = before
    score[i] = (before < 0 ? 0 : score[before]!) + order.length + 1 - (hasReason(step) ? 1 : 0)
    if (best < 0 || score[i]! > score[best]!) best = i
  })
  const kept = new Set<number>()
  for (let i = best; i >= 0; i = from[i]!) kept.add(order[i]!)

  const moved = new Map<number, { way: "early" | "late"; past: number }>()
  order.forEach((step, i) => {
    if (kept.has(step)) return
    const ahead = Math.max(-1, ...order.slice(0, i).filter((other) => other > step))
    const behind = Math.min(Infinity, ...order.slice(i + 1).filter((other) => other < step))
    const late = ahead >= 0 && (behind === Infinity || ahead - step >= step - behind)
    moved.set(step, late ? { way: "late", past: ahead } : { way: "early", past: behind })
  })
  return moved
}

export function comparePlan(plan: PlannedStep[], real: RealStep[], skipped: SkippedStep[] = [], state: RunState = "running"): Comparison {
  const position = new Map(plan.map((step, index) => [step.id, index]))
  const planKey = (id: string) => `plan:${id}`

  const visits: Visit[] = []
  const keys = plan.map((step) => planKey(step.id))
  for (const step of real) {
    const known = typeof step.planned === "string" && position.has(step.planned)
    const last = visits.at(-1)
    const row = known ? planKey(step.planned!) : `added:${step.id}`
    if (last?.row === row) {
      last.steps.push(step)
      continue
    }
    if (!known) keys.splice(last ? keys.indexOf(last.row) + 1 : 0, 0, row)
    visits.push({ order: visits.length + 1, row, steps: [step] })
  }

  const visitsOf = (row: string) => visits.filter((visit) => visit.row === row)
  const wasSkipped = new Map(skipped.map((skip) => [skip.id, skip]))
  const visited = [...new Set(visits.flatMap((visit) => visit.steps[0]!.planned ?? []))].flatMap((id) => position.get(id) ?? [])
  const furthest = Math.max(-1, ...visited)
  // While it runs, the rest is expected in the order of the plan.
  const rest = state !== "running" ? [] : plan.map((_, i) => i).filter((i) => !visited.includes(i) && !wasSkipped.has(plan[i]!.id))
  const moved = findMoved([...visited, ...rest], (index) =>
    visitsOf(planKey(plan[index]!.id)).some((visit) => visit.steps.some((step) => step.reason && step.matches !== false))
  )

  const rows = keys.map((key): ComparedRow => {
    const own = visitsOf(key)
    const steps = own.flatMap((visit) => visit.steps)
    const index = plan.findIndex((step) => planKey(step.id) === key)
    const planned = index < 0 ? undefined : { ...plan[index]!, number: index + 1 }
    const base = { key, planned, visits: own, differences: [], reasons: [], agreedBy: [], gaps: [], unchecked: [] }

    if (planned && steps.length === 0) {
      const skip = wasSkipped.get(planned.id)
      if (!skip && state === "running") return { ...base, status: index < furthest ? "passed" : "waiting" }
      if (!skip && state === "stopped" && index > furthest) return { ...base, status: "not-reached" }
      return {
        ...base,
        status: "skipped",
        differences: ["skipped"],
        reasons: skip?.reason ? [{ text: skip.reason, onRequest: skip.reasonOnRequest === true }] : [],
        agreedBy: skip?.agreedBy ? [skip.agreedBy] : [],
        gaps: skip?.reason ? [] : ["reason"],
      }
    }

    const last = steps.at(-1)!
    const open = last.status === "running"
    const move = planned && visited.includes(index) ? moved.get(index) : undefined
    const other = steps.filter((step) => !planned || step.matches === false)
    const differences: Difference[] = [
      ...(!planned ? ["added" as const] : other.length > 0 ? ["changed" as const] : []),
      ...(move ? [move.way] : []),
      ...(own.length > 1 ? ["again" as const] : []),
      ...(last.status === "failed" ? ["failed" as const] : []),
    ]
    const reasons = steps.flatMap((step) => (step.reason ? [{ text: step.reason, onRequest: step.reasonOnRequest === true }] : []))
    // What came out of a failed step says why it failed, but not why anything else is different.
    const explained = reasons.length > 0 || differences.every((difference) => difference === "failed" && last.detail)
    const over = other.filter((step) => step.status !== "running")
    const acted = over.filter((step) => typeof step.changes === "string")
    const gaps: Gap[] = [
      ...(!explained ? ["reason" as const] : []),
      ...(!planned && last.planned !== null ? ["link" as const] : []),
      ...(planned && steps.some((step) => step.matches === undefined && !same(step.label, planned.label)) ? ["match" as const] : []),
      ...(over.some((step) => step.changes === undefined) ? ["changes" as const] : []),
      ...(acted.some((step) => step.canUndo === undefined) ? ["undo" as const] : []),
      ...(acted.some((step) => !step.agreedBy) ? ["agreed" as const] : []),
      ...(open && state !== "running" ? ["result" as const] : []),
    ]
    return {
      ...base,
      status: open && state === "running" ? "running" : "over",
      differences,
      movedPast: move && move.past + 1,
      reasons,
      agreedBy: [...new Set(steps.flatMap((step) => step.agreedBy ?? []))],
      gaps,
      unchecked: steps.flatMap((step) => step.unchecked ?? []),
    }
  })

  return {
    rows,
    visits,
    counts: {
      asPlanned: rows.filter((row) => row.status === "over" && row.differences.length === 0 && !row.gaps.some((gap) => gap === "match" || gap === "result")).length,
      different: rows.filter((row) => row.differences.length > 0).length,
      open: rows.filter((row) => row.gaps.length > 0 || row.unchecked.length > 0).length,
    },
  }
}
