// The rules behind stopping and retrying a run. No React in here, so your server can use the same file.
// Retrying takes nothing back. It runs steps again, so everything they already did could happen twice.

/** Something a step did outside the run, such as an email, a payment or a changed record. */
export type RunEffect = {
  /** Unique in the whole run. If a step does the same thing again, give that a new id. */
  id: string
  /** What happened, such as "Emailed 84 customers". */
  label: string
  /** Whether someone could still take it back. */
  undo: "yes" | "no" | "unknown"
  /** Leave it out to go by the step: a finished step did it, and for one that was cut off nobody knows. */
  happened?: "yes" | "no" | "unknown"
  /** Set this only if doing it twice changes nothing, such as setting the same date again. */
  safeToRepeat?: boolean
  note?: string
}

export type RunControlStep = {
  id: string
  label: string
  detail?: string
  /** waiting: has not run yet. interrupted: it was running when the run was stopped. */
  status: "waiting" | "running" | "done" | "failed" | "interrupted"
  seconds?: number
  effects?: RunEffect[]
}

/**
 * pausing and stopping: the request arrived, but the agent has not stopped working yet.
 * paused: waits between two steps. stopped: ended by a person. failed: ended by a problem.
 */
export type RunState = "running" | "pausing" | "paused" | "stopping" | "stopped" | "failed" | "done"

/** An effect that happened, or may have happened. */
export type KnownEffect = RunEffect & {
  happened: "yes" | "unknown"
  /** Its step is still running, so it is not a problem yet that nobody knows. */
  underway: boolean
}

export type RetryChoice = "leave" | "again"

/** What the person decided. Your server has to follow both lists. */
export type RetryRequest = {
  fromStepId: string
  /** Ids of effects the agent must not repeat. */
  leaveOut: string[]
  /** Ids of effects the person wants a second time. */
  again: string[]
}

export type RetryPlan = {
  from: RunControlStep
  /** Steps before it. They keep their result. */
  kept: number
  /** Steps that already ran and run again. */
  repeated: number
  /** Steps that have not run yet and follow after that. */
  upcoming: number
  /** Effects that could happen twice, so someone has to decide. */
  decide: KnownEffect[]
  safe: KnownEffect[]
}

/** What a step did, or may have done. Leaves out what certainly didn't happen. */
export function effectsSoFar(step: RunControlStep): KnownEffect[] {
  return (step.effects ?? []).flatMap((effect) => {
    const happened = effect.happened ?? (step.status === "done" ? "yes" : step.status === "waiting" ? "no" : "unknown")
    return happened === "no" ? [] : [{ ...effect, happened, underway: step.status === "running" && !effect.happened }]
  })
}

export function summarizeEffects(steps: RunControlStep[]) {
  const effects = steps.flatMap(effectsSoFar)
  const happened = effects.filter((effect) => effect.happened === "yes")
  return {
    happened: happened.length,
    permanent: happened.filter((effect) => effect.undo === "no").length,
    unconfirmed: effects.filter((effect) => effect.happened === "unknown" && !effect.underway).length,
  }
}

/** A run can only start again from a step while the agent isn't working, and only from one that has run. */
export function canRetryFrom(state: RunState, step: RunControlStep) {
  const resting = state === "paused" || state === "stopped" || state === "failed" || state === "done"
  return resting && (step.status === "done" || step.status === "failed" || step.status === "interrupted")
}

/** Works out what retrying from a step would do. Returns null if the step doesn't exist. */
export function planRetry(steps: RunControlStep[], fromStepId: string): RetryPlan | null {
  const index = steps.findIndex((step) => step.id === fromStepId)
  const from = steps[index]
  if (!from) return null
  const rest = steps.slice(index)
  const effects = rest.flatMap(effectsSoFar)
  const upcoming = rest.filter((step) => step.status === "waiting").length
  return {
    from,
    kept: index,
    repeated: rest.length - upcoming,
    upcoming,
    decide: effects.filter((effect) => !effect.safeToRepeat),
    safe: effects.filter((effect) => effect.safeToRepeat),
  }
}

/** Leaves out what already happened. If nobody knows whether it happened, there is no safe guess. */
export const defaultChoice = (effect: KnownEffect): RetryChoice | undefined =>
  effect.happened === "yes" ? "leave" : undefined

/** The steps as they are right after a retry starts. What was already done stays on record. */
export function applyRetry(steps: RunControlStep[], fromStepId: string): RunControlStep[] {
  const index = steps.findIndex((step) => step.id === fromStepId)
  if (index < 0) return steps
  return steps.map((step, i) =>
    i < index
      ? step
      : {
          id: step.id,
          label: step.label,
          status: "waiting",
          effects: effectsSoFar(step).map(({ underway: _, ...effect }) => effect),
        }
  )
}
