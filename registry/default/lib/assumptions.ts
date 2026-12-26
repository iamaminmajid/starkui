// The rules behind the assumptions list. No React in here, so your server can use the same file.

export type Assumption = {
  id: string
  /** What it is about, such as "Customers pay after". */
  label: string
  /** The value the answer uses right now. */
  value: string
  /** Why the agent took this value. */
  reason?: string
  /** What in the answer depends on it. */
  affects?: string
  /** Where a person can find the real value. */
  whereToCheck?: string
  /** Likely values, in the order to show them. The agent's own value is added if it is missing. */
  options?: string[]
  /** Shown after the value and in the text field, such as "days". */
  unit?: string
}

export type AssumptionAnswer = {
  /** The value the person wants the answer to use. */
  value: string
  /** What the agent had assumed when the person first answered. */
  assumed: string
  /** True after the person only took a change back. The value then still counts as not checked. */
  open?: boolean
}

/** What the person said, by assumption id. An assumption without an entry is not checked. */
export type AssumptionAnswers = Record<string, AssumptionAnswer>

/** A main result of the answer, such as { label: "Lowest balance", value: "€41,000" }. */
export type AssumptionResult = { label: string; value: string }

export type AssumptionStatus =
  /** Nobody checked it. */
  | "assumed"
  /** The person said the agent was right. */
  | "confirmed"
  /** The person set another value, and the answer uses it. */
  | "changed"
  /** The person wants another value, but the answer doesn't use it. */
  | "waiting"

export const sameValue = (a: string, b: string) => tidy(a) === tidy(b)
const tidy = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase()

export function findAnswer(id: string, answers: AssumptionAnswers) {
  return Object.hasOwn(answers, id) ? answers[id] : undefined
}

export function assumptionStatus(assumption: Assumption, answers: AssumptionAnswers): AssumptionStatus {
  const answer = findAnswer(assumption.id, answers)
  if (!answer) return "assumed"
  // Compared with what the answer really uses, so an answer that ignores the person is never shown as updated.
  if (!sameValue(answer.value, assumption.value)) return "waiting"
  if (answer.open) return "assumed"
  return sameValue(answer.value, answer.assumed) ? "confirmed" : "changed"
}

export const withStatus = (assumptions: Assumption[], answers: AssumptionAnswers, status: AssumptionStatus) =>
  assumptions.filter((assumption) => assumptionStatus(assumption, answers) === status)

/** Records a value the person picked. Going back to the agent's own value is not the same as checking it. */
export function answerAssumption(assumption: Assumption, answers: AssumptionAnswers, value: string): AssumptionAnswers {
  const assumed = findAnswer(assumption.id, answers)?.assumed ?? assumption.value
  const back = sameValue(value, assumed)
  return { ...answers, [assumption.id]: { value: back ? assumed : value.trim(), assumed, ...(back && { open: true }) } }
}

/** Records that the person checked the value the answer uses now. */
export function confirmAssumption(assumption: Assumption, answers: AssumptionAnswers): AssumptionAnswers {
  return { ...answers, [assumption.id]: { value: assumption.value, assumed: assumption.value } }
}

/**
 * Every value the next answer has to use: what the person said, and the rest as it is now.
 * Also holds what the person said about assumptions that are not listed right now, because they can come back.
 */
export function valuesToUse(assumptions: Assumption[], answers: AssumptionAnswers): Record<string, string> {
  return Object.fromEntries([
    ...Object.entries(answers).flatMap(([id, answer]) => (answer.open ? [] : [[id, answer.value]])),
    ...assumptions.map(({ id, value }) => [id, findAnswer(id, answers)?.value ?? value]),
  ])
}

export type AssumptionSnapshot = { assumptions: Assumption[]; results?: AssumptionResult[] }

export type AssumptionUpdate = {
  /** What the person changed, and what the new answer uses. */
  asked: { assumption: Assumption; before: string; after: string }[]
  /** Main results that are different now. */
  results: { label: string; before?: string; after?: string }[]
  /** Assumptions that only came with the new answer. */
  added: Assumption[]
  /** Assumptions the new answer no longer needs. */
  removed: Assumption[]
  /** The person changed these, but the new answer doesn't list them. It may have ignored the change. */
  lost: Assumption[]
  /** The agent changed these although nobody asked it to. */
  moved: { assumption: Assumption; before: string; after: string }[]
}

/** Compares two answers. `values` is what was sent for the new one. */
export function compareAnswers(before: AssumptionSnapshot, after: AssumptionSnapshot, values: Record<string, string>): AssumptionUpdate {
  const update: AssumptionUpdate = { asked: [], results: [], added: [], removed: [], lost: [], moved: [] }
  const old = new Map(before.assumptions.map((item) => [item.id, item]))
  const now = new Map(after.assumptions.map((item) => [item.id, item]))

  for (const [id, assumption] of old) {
    const next = now.get(id)
    const asked = Object.hasOwn(values, id) && !sameValue(values[id]!, assumption.value)
    if (!next) update[asked ? "lost" : "removed"].push(assumption)
    else if (sameValue(next.value, assumption.value)) continue
    else update[asked ? "asked" : "moved"].push({ assumption: next, before: assumption.value, after: next.value })
  }
  for (const [id, assumption] of now) if (!old.has(id)) update.added.push(assumption)

  const oldResults = new Map(before.results?.map((item) => [item.label, item.value]))
  const newResults = new Map(after.results?.map((item) => [item.label, item.value]))
  for (const label of new Set([...newResults.keys(), ...oldResults.keys()])) {
    const [from, to] = [oldResults.get(label), newResults.get(label)]
    if (from !== to) update.results.push({ label, before: from, after: to })
  }
  return update
}
