// The rules for a vote between agents that can change their minds. No React in here, so your server can use the same file.
// Votes are not evidence. Agents that rely on the same source are one voice, however many of them there are.

import type { AnsweringAgent, ComparedPoint, EvidenceSource } from "@/registry/default/lib/agent-answers"

export type VoteAnswer = {
  id: string
  /** The answer in a few words, such as "Tuesday 6 January". */
  text: string
}

/** What the rules need to know about a source. */
export type VoteEvidence = EvidenceSource & {
  /** Id of the source this one repeats, such as an email that quotes a web page. Both count as one. */
  basedOn?: string
}

/** One agent takes a position, or changes the one it had. */
export type VoteMove = {
  agentId: string
  /** Null when the agent has no answer yet, or gave its answer up. */
  answerId: string | null
  /** The sources it relies on from now on. Use the same id when two agents read the same one. */
  sourceIds?: string[]
  /** Why it took this position, or why it has no answer. */
  reason?: string
}

/** A moment in the vote. Agents that are not in `moves` keep the position they had. */
export type VoteRound = {
  id: string
  /** Leave it out for "Start", "Round 2" and so on. */
  label?: string
  moves: VoteMove[]
}

export type VotePosition = VoteMove & {
  /** Index of the round in which the agent took this position. */
  since: number
}

/** Agents with the same answer that share at least one source. They count as one voice. */
export type VoteGroup = {
  agentIds: string[]
  /** The original sources behind this group. Empty when nothing was checked. */
  sourceIds: string[]
}

export type VoteTally = {
  answer: VoteAnswer
  agentIds: string[]
  groups: VoteGroup[]
  /** Different original sources that were checked. */
  sources: number
  /** Agents that gave this answer without any checked source. */
  withoutSource: string[]
}

/** Where every agent stands after a round. An agent that has not said anything yet has no answer. */
export function positionsAt(rounds: VoteRound[], index: number, agents: Pick<AnsweringAgent, "id">[]): VotePosition[] {
  const last = new Map<string, VotePosition>()
  rounds.slice(0, index + 1).forEach((round, since) => {
    for (const move of round.moves) last.set(move.agentId, { ...move, since })
  })
  return agents.map(({ id }) => last.get(id) ?? { agentId: id, answerId: null, since: 0 })
}

/** Follows a repeated source back to where it came from. `checked` is false if any step on the way was not checked. */
export function originOf(sourceId: string, sources: VoteEvidence[]) {
  const seen = new Set<string>()
  let id = sourceId
  // An unknown source is no evidence. An original that is not in the list may still be a real one.
  let checked = sources.some((source) => source.id === sourceId)
  while (!seen.has(id)) {
    seen.add(id)
    const source = sources.find((entry) => entry.id === id)
    if (source?.checked === false) checked = false
    if (source?.basedOn === undefined) return { id, checked }
    id = source.basedOn
  }
  // Two sources that quote each other. Pick the same one from either side.
  return { id: [...seen].sort()[0]!, checked }
}

/** The checked original sources behind a position. */
export const originsOf = (position: Pick<VoteMove, "sourceIds">, sources: VoteEvidence[]) => [
  ...new Set((position.sourceIds ?? []).map((id) => originOf(id, sources)).filter((origin) => origin.checked).map((origin) => origin.id)),
]

/** Puts agents that share a source together. An agent without a checked source always stands alone. */
export function groupBySource(positions: VotePosition[], sources: VoteEvidence[]): VoteGroup[] {
  let groups: VoteGroup[] = []
  for (const position of positions) {
    const origins = originsOf(position, sources)
    const shared = groups.filter((group) => group.sourceIds.some((id) => origins.includes(id)))
    const merged: VoteGroup = {
      agentIds: [...shared.flatMap((group) => group.agentIds), position.agentId],
      sourceIds: [...new Set([...shared.flatMap((group) => group.sourceIds), ...origins])],
    }
    const first = groups.indexOf(shared[0]!)
    groups = groups.flatMap((group, index) => (index === first ? [merged] : shared.includes(group) ? [] : [group]))
    if (first === -1) groups.push(merged)
  }
  return groups
}

export function tally(answers: VoteAnswer[], positions: VotePosition[], sources: VoteEvidence[]): VoteTally[] {
  return answers.map((answer) => {
    const own = positions.filter((position) => position.answerId === answer.id)
    const groups = groupBySource(own, sources)
    return {
      answer,
      agentIds: own.map((position) => position.agentId),
      groups,
      sources: new Set(groups.flatMap((group) => group.sourceIds)).size,
      withoutSource: groups.filter((group) => group.sourceIds.length === 0).flatMap((group) => group.agentIds),
    }
  })
}

/**
 * How the vote stands. `leading` has more than one entry when agents are split evenly.
 * `strongerElsewhere` names answers with fewer agents but more sources than the leading one.
 */
export function readVote(tallies: VoteTally[]) {
  const most = Math.max(0, ...tallies.map((entry) => entry.agentIds.length))
  const leading = most === 0 ? [] : tallies.filter((entry) => entry.agentIds.length === most)
  const strongerElsewhere =
    leading.length === 1 ? tallies.filter((entry) => entry !== leading[0] && entry.sources > leading[0]!.sources) : []
  return { leading, strongerElsewhere }
}

/**
 * True when an agent moved to another answer but relies on nothing that was new to the group.
 * It may simply have followed the others.
 */
export function followedOthers(rounds: VoteRound[], index: number, move: VoteMove, agents: Pick<AnsweringAgent, "id">[], sources: VoteEvidence[]) {
  if (index === 0 || move.answerId === null) return false
  const before = positionsAt(rounds, index - 1, agents)
  if (before.find((position) => position.agentId === move.agentId)?.answerId === move.answerId) return false
  if (!before.some((position) => position.answerId === move.answerId)) return false
  const known = new Set(
    rounds.slice(0, index).flatMap((round) => round.moves).flatMap((earlier) => originsOf(earlier, sources))
  )
  return originsOf(move, sources).every((id) => known.has(id))
}

/** The end of the vote as a point for `AgentsDisagree`, where a person settles it. */
export function toComparedPoint(
  point: Pick<ComparedPoint, "id" | "label" | "possibleReason">,
  answers: VoteAnswer[],
  rounds: VoteRound[],
  agents: AnsweringAgent[]
): ComparedPoint {
  const positions = positionsAt(rounds, rounds.length - 1, agents)
  return {
    ...point,
    answers: answers.map((answer) => ({
      ...answer,
      positions: positions
        .filter((position) => position.answerId === answer.id)
        .map(({ agentId, sourceIds, reason }) => ({ agentId, sourceIds, words: reason })),
    })),
    noAnswer: positions.flatMap(({ answerId, agentId, reason }) => (answerId === null && reason ? [{ agentId, reason }] : [])),
  }
}
