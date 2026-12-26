// The rules behind changing a plan before the agent starts. No React in here, so your server can use the same file.

/** Plain data, so an agent can write it as JSON and a server can store it. */
export type PlanStep = {
  id: string
  /** What the agent will do, such as "Refund the shipping". */
  label: string
  /**
   * What this changes outside the run, such as "Sends 38 emails". Use null if it only reads.
   * Leave it out when that isn't known; the person is then told so.
   */
  changes?: string | null
  /** Whether it can be taken back. Leave it out when that isn't known. Ignored for steps that only read. */
  canUndo?: boolean
  /** True if the agent stops and asks right before this step. */
  asksFirst?: boolean
  /** Ids of the steps whose result this one uses. */
  needs?: string[]
  /** What the agent could not check while planning, as the end of "Not checked: …". */
  unchecked?: string
  /** What happens if a person takes this step out, such as "Some people could be refunded twice." */
  ifRemoved?: string
}

/** Everything the person decided about the plan. The agent's own steps stay as they are. */
export type PlanEdits = {
  /** Ids of steps that are taken out. */
  removed: string[]
  /** The person's own words, by step id. */
  labels: Record<string, string>
  /** Ids of steps the person wants to be asked about first. */
  askFirst: string[]
  /** Steps that should run although steps they use were taken out: step id to the ids they do without. */
  without: Record<string, string[]>
}

export const noEdits: PlanEdits = { removed: [], labels: {}, askFirst: [], without: {} }

/** A step as the agent should carry it out. */
export type FinalStep = Pick<PlanStep, "id" | "label" | "changes" | "canUndo" | "unchecked"> & {
  asksFirst: boolean
  /** True if the person rewrote it. What it changes is then unknown, because the agent only described its own version. */
  changed: boolean
  /** Ids of steps it was meant to use, but that won't run. */
  without: string[]
}

const isRemoved = (id: string, edits: PlanEdits) => edits.removed.includes(id)

/** Puts steps back. Later steps use them again, so nothing runs without them anymore. */
export function putBack(edits: PlanEdits, ids: string[]): PlanEdits {
  return {
    ...edits,
    removed: edits.removed.filter((id) => !ids.includes(id)),
    without: Object.fromEntries(
      Object.entries(edits.without)
        .map(([id, needs]) => [id, needs.filter((need) => !ids.includes(need))] as const)
        .filter(([, needs]) => needs.length > 0)
    ),
  }
}

export function isChanged(step: PlanStep, edits: PlanEdits): boolean {
  const label = edits.labels[step.id]
  return label !== undefined && label.trim() !== step.label.trim()
}

/** Steps this one uses that were taken out, and that nobody said it can do without. */
export function missingSteps(step: PlanStep, edits: PlanEdits): string[] {
  if (isRemoved(step.id, edits)) return []
  const accepted = edits.without[step.id] ?? []
  return (step.needs ?? []).filter((id) => isRemoved(id, edits) && !accepted.includes(id))
}

/** Steps that can't run like this: something they use is gone, or their text is empty. Don't start before this is empty. */
export function blockedSteps(steps: PlanStep[], edits: PlanEdits): PlanStep[] {
  return steps.filter(
    (step) =>
      !isRemoved(step.id, edits) &&
      (missingSteps(step, edits).length > 0 || !(edits.labels[step.id] ?? step.label).trim())
  )
}

/** The plan to carry out, in the agent's order: without removed steps, and with the person's words. */
export function finalPlan(steps: PlanStep[], edits: PlanEdits): FinalStep[] {
  const known = new Set(steps.map((step) => step.id))
  return steps
    .filter((step) => !isRemoved(step.id, edits))
    .map((step) => {
      const changed = isChanged(step, edits)
      return {
        id: step.id,
        label: changed ? edits.labels[step.id]!.trim() : step.label,
        changes: changed ? undefined : step.changes,
        canUndo: changed ? undefined : step.canUndo,
        unchecked: step.unchecked,
        asksFirst: step.asksFirst === true || edits.askFirst.includes(step.id),
        changed,
        without: (step.needs ?? []).filter((id) => isRemoved(id, edits) || !known.has(id)),
      }
    })
}

/** False while a step is blocked, and when no step is left. */
export function canStart(steps: PlanStep[], edits: PlanEdits): boolean {
  return blockedSteps(steps, edits).length === 0 && finalPlan(steps, edits).length > 0
}

export function planCounts(plan: FinalStep[]) {
  const acting = plan.filter((step) => typeof step.changes === "string")
  return {
    steps: plan.length,
    /** Steps that are known to change something. */
    acting: acting.length,
    /** Those of them that can't be taken back. */
    permanent: acting.filter((step) => step.canUndo === false).length,
    /** Steps where nobody knows what they change. */
    unclear: plan.filter((step) => step.changes === undefined).length,
  }
}

/** How many steps the person removed, rewrote, wants to be asked about, or runs without something they use. */
export function countEdits(steps: PlanStep[], edits: PlanEdits): number {
  return steps.filter(
    (step) =>
      isRemoved(step.id, edits) ||
      isChanged(step, edits) ||
      (edits.askFirst.includes(step.id) && !step.asksFirst) ||
      (step.needs ?? []).some((id) => isRemoved(id, edits) && edits.without[step.id]?.includes(id))
  ).length
}
