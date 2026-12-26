// The rules for comparing what several agents answered. No React in here, so your server can use the same file.
// Agents that agree are not proof. What counts is the evidence, and one passage counts once, however many agents read it.

export type AnsweringAgent = {
  id: string
  name: string
  /** What this agent looked at, or which model it is. */
  detail?: string
  /** Leave it out when the agent has finished. */
  status?: "working" | "done" | "failed"
}

/** What one agent said about one point. */
export type AgentPosition = {
  agentId: string
  /** The passages it relied on. Use the same id when two agents read the same passage. */
  sourceIds?: string[]
  /** The agent's own words, so a person can see if the answers were grouped correctly. */
  words?: string
}

export type PointAnswer = {
  id: string
  /** The answer in a few words, such as "30 June 2027". */
  text: string
  /** Every agent that gave this answer. */
  positions: AgentPosition[]
}

/** One thing the agents can agree or differ on. */
export type ComparedPoint = {
  id: string
  label: string
  answers: PointAnswer[]
  /** Why the answers may differ. Shown as a possible reason, not as a fact. */
  possibleReason?: string
  /** Why an agent has no answer here. An agent that is missing without a reason is still named. */
  noAnswer?: { agentId: string; reason: string }[]
}

/** What the person decided. `answerId` is null when they wrote their own answer. */
export type Settlement = { answerId: string | null; text: string }
/** By point id. */
export type Settlements = Record<string, Settlement>

/** Only what the rules need to know about a source. */
export type EvidenceSource = { id: string; checked?: boolean }

/** Answers that at least one agent gave. */
export const givenAnswers = (point: ComparedPoint) => point.answers.filter((answer) => answer.positions.length > 0)

/** differs: at least two answers. agrees: one answer from several agents. single: only one agent answered. */
export function compare(point: ComparedPoint): "differs" | "agrees" | "single" | "none" {
  const answers = givenAnswers(point)
  if (answers.length > 1) return "differs"
  if (answers.length === 0) return "none"
  return new Set(answers[0]!.positions.map((position) => position.agentId)).size > 1 ? "agrees" : "single"
}

/** What an answer rests on. A source that is unknown or was not checked is no evidence. */
export function evidenceOf<S extends EvidenceSource>(answer: PointAnswer, sources: S[]) {
  const used = sources.filter((source) => answer.positions.some((position) => position.sourceIds?.includes(source.id)))
  const checked = used.filter((source) => source.checked !== false)
  return {
    checked,
    unchecked: used.filter((source) => source.checked === false),
    /** Agents that gave this answer without any checked source. */
    withoutSource: answer.positions
      .filter((position) => !checked.some((source) => position.sourceIds?.includes(source.id)))
      .map((position) => position.agentId),
  }
}

/** Agents without an answer to this point. */
export function silentAgents(point: ComparedPoint, agents: AnsweringAgent[]) {
  return agents
    .filter((agent) => !point.answers.some((answer) => answer.positions.some((position) => position.agentId === agent.id)))
    .map((agent) => ({ agent, reason: point.noAnswer?.find((entry) => entry.agentId === agent.id)?.reason }))
}

/**
 * The person's decision, if it still holds.
 * A picked answer that is gone or now says something else was never approved by anyone, so it no longer counts.
 */
export function settlementOf(point: ComparedPoint, settlements: Settlements): Settlement | null {
  const settlement = settlements[point.id]
  if (!settlement) return null
  if (settlement.answerId === null) return settlement.text.trim() ? settlement : null
  const answer = givenAnswers(point).find((entry) => entry.id === settlement.answerId)
  return answer?.text === settlement.text ? settlement : null
}

/** Points where agents differ and no person has decided. */
export const openDifferences = (points: ComparedPoint[], settlements: Settlements) =>
  points.filter((point) => compare(point) === "differs" && !settlementOf(point, settlements))

export type FinalAnswer = {
  pointId: string
  /** Null while agents differ and nobody has decided, or when no agent answered. */
  text: string | null
  decidedBy: "person" | "agents" | null
  /** False when no checked source backs this answer. A person's own answer has none either. */
  hasSource: boolean
}

/** The answers to carry on with. There is no majority vote: an open difference has no answer. */
export function finalAnswers(points: ComparedPoint[], settlements: Settlements, sources: EvidenceSource[]): FinalAnswer[] {
  return points.map((point) => {
    const settlement = settlementOf(point, settlements)
    const answers = givenAnswers(point)
    const answer = settlement
      ? answers.find((entry) => entry.id === settlement.answerId)
      : answers.length === 1
        ? answers[0]
        : undefined
    return {
      pointId: point.id,
      text: settlement?.text ?? answer?.text ?? null,
      decidedBy: settlement ? "person" : answer ? "agents" : null,
      hasSource: answer !== undefined && evidenceOf(answer, sources).checked.length > 0,
    }
  })
}

/**
 * Points that end in an answer without a checked source, or in no answer at all.
 * Open differences are not in here. A person's own answer isn't either, because they know where they have it from.
 */
export const pointsWithoutSource = (points: ComparedPoint[], settlements: Settlements, sources: EvidenceSource[]) =>
  finalAnswers(points, settlements, sources)
    .filter((answer, index) => {
      if (answer.hasSource) return false
      if (answer.text === null) return compare(points[index]!) === "none"
      return settlementOf(points[index]!, settlements)?.answerId !== null
    })
    .map((answer) => answer.pointId)
