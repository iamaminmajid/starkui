// What rewinding a run does. No React in here, so your server can use the same file.
// This only works out what can be put back. Your server has to do it, and report what really worked.

/** Something a step changed outside the run, such as an order, a record or someone's inbox. */
export type CheckpointEffect = {
  id: string
  /** What happened, such as "Emailed 212 customers". */
  label: string
  /** yes: rewinding puts it back. no: it stays as it is. unknown: nobody could tell. */
  undo: "yes" | "no" | "unknown"
  /** Why, or what the person can do about it, such as "They already have it. Send a correction instead." */
  note?: string
}

/** Fits the steps of `AgentSteps`, plus what each one changed. */
export type CheckpointStep = {
  id: string
  label: string
  detail?: string
  status: "running" | "done" | "failed"
  seconds?: number
  effects?: CheckpointEffect[]
}

/** What an earlier rewind left behind. Tell your agent about `stays` and `unconfirmed`, or it may do them twice. */
export type RewindRecord = {
  time?: string
  /** How many steps were dropped. */
  steps: number
  undone: CheckpointEffect[]
  stays: CheckpointEffect[]
  unconfirmed: CheckpointEffect[]
}

/** A point in the run that a person can go back to. */
export type Checkpoint = {
  id: string
  label: string
  time?: string
  /** What the agent did after this point, up to the next one. */
  steps: CheckpointStep[]
  /** Set by `applyRewind` once someone went back to this point. */
  rewound?: RewindRecord
}

export type RewindPlan = {
  to: Checkpoint
  /** How many steps are dropped. */
  steps: number
  undoes: CheckpointEffect[]
  stays: CheckpointEffect[]
  unknown: CheckpointEffect[]
}

/** What a step changed. If the step didn't finish, it's unclear whether the change happened, so nothing is promised. */
export function effectsOf(step: CheckpointStep): CheckpointEffect[] {
  return (step.effects ?? []).map((effect) => {
    if (step.status !== "done") {
      return { ...effect, undo: "unknown", note: "This step didn’t finish, so it may or may not have happened." }
    }
    return effect.undo === "yes" || effect.undo === "no" ? effect : { ...effect, undo: "unknown" }
  })
}

/** Works out what going back to a checkpoint would do. Returns null if there is nothing after it. */
export function planRewind(checkpoints: Checkpoint[], id: string): RewindPlan | null {
  const index = checkpoints.findIndex((checkpoint) => checkpoint.id === id)
  const to = checkpoints[index]
  if (!to) return null
  const steps = checkpoints.slice(index).flatMap((checkpoint) => checkpoint.steps)
  const later = checkpoints.slice(index + 1)
  if (steps.length === 0 && later.length === 0) return null

  const effects = steps.flatMap(effectsOf)
  // An earlier rewind may have left things behind at a later checkpoint. They don't go away by rewinding further.
  const left = later.flatMap((checkpoint) => checkpoint.rewound ?? [])
  return {
    to,
    steps: steps.length,
    undoes: effects.filter((effect) => effect.undo === "yes"),
    stays: [...left.flatMap((record) => record.stays), ...effects.filter((effect) => effect.undo === "no")],
    unknown: [...left.flatMap((record) => record.unconfirmed), ...effects.filter((effect) => effect.undo === "unknown")],
  }
}

export type RewindResult = {
  /** Ids of the effects that are confirmed to be put back. Anything missing here is shown as not confirmed. */
  undone: string[]
  time?: string
}

/** The run after rewinding. Keeps a record of everything that is still out there. */
export function applyRewind(checkpoints: Checkpoint[], id: string, { undone, time }: RewindResult): Checkpoint[] {
  const plan = planRewind(checkpoints, id)
  if (!plan) return checkpoints
  const confirmed = new Set(undone)
  const tried = [...(plan.to.rewound?.unconfirmed ?? []), ...plan.unknown, ...plan.undoes]
  return [
    ...checkpoints.slice(0, checkpoints.indexOf(plan.to)),
    {
      ...plan.to,
      steps: [],
      rewound: {
        time,
        steps: plan.steps,
        undone: tried.filter((effect) => confirmed.has(effect.id)),
        stays: [...(plan.to.rewound?.stays ?? []), ...plan.stays],
        unconfirmed: tried
          .filter((effect) => !confirmed.has(effect.id))
          // The old note may promise that this gets put back, which is exactly what isn't certain now.
          .map((effect) =>
            effect.undo === "yes" ? { ...effect, undo: "unknown", note: "This should be put back, but nothing confirms that it was." } : effect
          ),
      },
    },
  ]
}
