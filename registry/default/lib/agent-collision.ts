/** What one agent wants to do to a thing that another agent wants to change too. */
export type PlannedChange = {
  id: string
  /** Name of the agent, such as "Winter sale". */
  agent: string
  /** What the agent wants to do, such as "Set the price to €99.00". */
  action: string
  reason?: string
  /** What the agent could not check about its own change. */
  unchecked?: string
  /** True only if the agent really stopped and can't write until a person decides. */
  held: boolean
  /** What happens if this agent goes first. Leave it out if you can't work it out; it then shows as not known. */
  ifFirst?: {
    /** The value after this change alone. */
    value: string
    /** The value once the other agent went too. */
    end: string
    /** True if nothing of this change is left once the other agent went. */
    lost?: boolean
    note?: string
    /** What nobody could check about this order. */
    unchecked?: string
  }
}

/** Plain data, so a server can build it and store it. */
export type Collision = {
  /** The thing both agents want to change, such as "Price of the oak storage set". */
  thing: string
  /** The value now, before either of them changed it. */
  now: string
  changes: [PlannedChange, PlannedChange]
}

export type CollisionDecision = {
  firstId: string
  /** True if the other agent should not make its change at all. */
  skipSecond: boolean
  /** What the person saw when they decided. Compare it with `collisionKey()` on your server. */
  seen: string
}

/** How far each agent is after the decision, by change id. */
export type CollisionProgress = Record<
  string,
  {
    status: "waiting" | "working" | "done" | "failed"
    /** The value you read back after the change. Leave it out if you did not read it. */
    value?: string
  }
>

/** Changes when anything changes that the decision depends on. */
export function collisionKey({ thing, now, changes }: Collision) {
  return JSON.stringify([
    thing,
    now,
    ...changes.map(({ id, agent, action, unchecked, ifFirst }) => [
      id,
      agent,
      action,
      unchecked ?? null,
      ifFirst ? [ifFirst.value, ifFirst.end, ifFirst.lost ?? false, ifFirst.unchecked ?? null] : null,
    ]),
  ])
}

/** True if the person decided about exactly this. Check it on your server before you let an agent go. */
export function isCurrent(collision: Collision, decision: CollisionDecision) {
  return decision.seen === collisionKey(collision) && collision.changes.some(({ id }) => id === decision.firstId)
}

export type CollisionStep = {
  change: PlannedChange
  /** The expected value after this step. Null if nobody could work it out. */
  value: string | null
  skipped: boolean
  /** True if the next step overwrites this one completely. */
  lost: boolean
}

/** Both changes in the picked order, with the value expected after each. */
export function planSteps({ changes }: Collision, { firstId, skipSecond }: Pick<CollisionDecision, "firstId" | "skipSecond">) {
  const first = changes.find(({ id }) => id === firstId)
  const second = changes.find(({ id }) => id !== firstId)
  if (!first || !second) return []
  const result = first.ifFirst
  const steps: CollisionStep[] = [
    { change: first, value: result?.value ?? null, skipped: false, lost: !skipSecond && result?.lost === true },
    { change: second, value: skipSecond ? null : (result?.end ?? null), skipped: skipSecond, lost: false },
  ]
  return steps
}

export type StepProblem = "failed" | "unconfirmed" | "different"

/** Compares what really happened with what the person was told. Returns null if there is nothing to look at. */
export function findProblem(step: CollisionStep, progress: CollisionProgress = {}): StepProblem | null {
  const now = progress[step.change.id]
  if (step.skipped || !now) return null
  if (now.status === "failed") return "failed"
  if (now.status !== "done") return null
  if (now.value === undefined) return "unconfirmed"
  return step.value !== null && now.value !== step.value ? "different" : null
}
