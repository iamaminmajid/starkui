// The rules behind the mistake trace. No React in here, so your server can use the same file.
// Anything that is missing counts as not known. A step nobody checked is never treated as right.

export type StepCheck = "right" | "wrong"

export type MistakeStep = {
  id: string
  /** What the step did, such as "Read the price". For a result: what it is, such as "Quote for Halden". */
  label: string
  /** What came out of it, such as "€150 a desk". */
  value?: string
  /** What should have come out. */
  expected?: string
  /** What was found out about it. */
  check?: StepCheck
  /** Who or what the check comes from, such as "Lea Brandt" or "Price list 2026". Without it, the check doesn't count. */
  checkedBy?: string
  /** What the agent itself thinks. It is shown, but it never counts as a check. */
  agentSays?: StepCheck
  /** What went wrong, or how it was checked. */
  note?: string
  /**
   * The steps whose results it used. An empty list means that it used none.
   * Left out: not recorded, so a mistake can never be pinned on this step for certain.
   */
  from?: string[]
  /** Something people see or use outside the run: an email, a saved record, a booking. */
  result?: boolean
}

export type StepState = StepCheck | "unchecked"

export type MistakeCause = {
  step: MistakeStep
  /** True only when everything the step was given is known to be right. */
  certain: boolean
  /** Earlier steps that nobody checked. The mistake may have started in one of them. */
  unchecked: MistakeStep[]
  /** True when it isn't fully recorded what this step, or an unchecked one before it, was given. */
  unrecorded: boolean
}

export type MistakeTrace = {
  start: MistakeStep
  /** Usually one. More when separate mistakes ended up in the same answer. */
  causes: MistakeCause[]
  /** Ids of the steps between a cause and the answer, with both ends. */
  path: Set<string>
  /** Steps before the answer that nobody checked and that could have added to the mistake. */
  unchecked: MistakeStep[]
  /** Everything else that used the wrong result. Results that people see come first. */
  reached: { step: MistakeStep; state: "wrong" | "unchecked" }[]
  /** They used something wrong, but a check shows that they are right. */
  unharmed: MistakeStep[]
  /** Would also be in doubt if the mistake started in a step that nobody checked. */
  mayReach: MistakeStep[]
}

export function stepState(step: MistakeStep): StepState {
  return step.check && step.checkedBy?.trim() ? step.check : "unchecked"
}

/** The inputs of every step. A step can only use what ran before it, so list steps in the order they ran. */
export function readInputs(steps: MistakeStep[]) {
  const seen = new Set<string>()
  const inputs = new Map<string, { ids: string[]; unrecorded: boolean }>()
  for (const step of steps) {
    const named = [...new Set(step.from ?? [])]
    const ids = named.filter((id) => seen.has(id))
    inputs.set(step.id, { ids, unrecorded: step.from === undefined || ids.length < named.length })
    seen.add(step.id)
  }
  return inputs
}

/** Follows a wrong answer back to where it started, and from there to everything else that used it. */
export function traceMistake(steps: MistakeStep[], startId: string): MistakeTrace | null {
  const start = steps.find((step) => step.id === startId)
  if (!start) return null

  const inputs = readInputs(steps)
  const byId = new Map(steps.map((step) => [step.id, step]))
  // Someone reported the answer, so it counts as wrong whatever its own entry says.
  const stateOf = (id: string): StepState => (id === startId ? "wrong" : stepState(byId.get(id)!))
  const inOrder = (ids: Set<string>) => steps.filter((step) => ids.has(step.id))

  /** Earlier steps a mistake can have come from. A step that is right lets nothing through. */
  const before = (id: string, found = new Set<string>()) => {
    for (const input of inputs.get(id)!.ids) {
      if (found.has(input) || stateOf(input) === "right") continue
      found.add(input)
      before(input, found)
    }
    return found
  }

  /** Later steps that used it, directly or through others. */
  const after = (ids: Iterable<string>) => {
    const from = new Set(ids)
    const found = new Set<string>()
    const unharmed = new Set<string>()
    for (const step of steps) {
      if (from.has(step.id) || !inputs.get(step.id)!.ids.some((id) => from.has(id) || found.has(id))) continue
      ;(stateOf(step.id) === "right" ? unharmed : found).add(step.id)
    }
    return { found, unharmed }
  }

  const suspects = before(startId)
  const causes = [...inOrder(suspects), start].flatMap((step): MistakeCause[] => {
    if (stateOf(step.id) !== "wrong") return []
    const earlier = before(step.id)
    // It was given something wrong, so the mistake is older than this step.
    if ([...earlier].some((id) => stateOf(id) === "wrong")) return []
    const unrecorded = [step.id, ...earlier].some((id) => inputs.get(id)!.unrecorded)
    return [{ step, certain: earlier.size === 0 && !unrecorded, unchecked: inOrder(earlier), unrecorded }]
  })

  const causeIds = causes.map((cause) => cause.step.id)
  const { found, unharmed } = after(causeIds)
  const path = new Set([startId, ...causeIds, ...[...suspects].filter((id) => found.has(id))])
  const others = inOrder(found).filter((step) => !path.has(step.id))
  const possible = after(causes.flatMap((cause) => cause.unchecked.map((step) => step.id))).found

  return {
    start,
    causes,
    path,
    unchecked: inOrder(suspects).filter((step) => stateOf(step.id) === "unchecked"),
    reached: [...others.filter((step) => step.result), ...others.filter((step) => !step.result)].map((step) => ({
      step,
      state: stateOf(step.id) === "wrong" ? "wrong" : "unchecked",
    })),
    unharmed: inOrder(unharmed),
    mayReach: inOrder(possible).filter((step) => !path.has(step.id) && !found.has(step.id) && !suspects.has(step.id)),
  }
}

/** Writes down what a person found out about a step. Without a check, it takes the last one back. */
export function checkStep(steps: MistakeStep[], id: string, check: StepCheck | undefined, person: string): MistakeStep[] {
  return steps.map((step) =>
    step.id === id ? { ...step, check, checkedBy: check && person } : step
  )
}
