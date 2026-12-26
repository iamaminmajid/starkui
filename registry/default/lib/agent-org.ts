/** Rules for who answers for which agent. No React in here, so a server can use them too. */

export type OrgPerson = {
  id: string
  name: string
  role?: string
  /** The person above them. Left out: they are at the top. */
  managerId?: string
  /** How many results they can really check in a day. Left out: nobody said, so the chart never calls it too much. */
  canCheck?: number
  /** Set while they are away. It ends by itself once `until` has passed. */
  away?: {
    until?: string | Date
    /** Who answers in the meantime. Left out: nobody does. */
    coverId?: string
  }
}

export type OrgQuestion = { id: string; text: string; askedAt?: string | Date }

export type OrgAgent = {
  id: string
  name: string
  /** The person who answers for this agent. Left out: nobody. */
  ownerId?: string
  /** What it does at this moment, such as "Sorting 14 emails". Left out: no work. */
  now?: string
  stopped?: boolean
  /** What it waits for a person to answer. */
  questions?: OrgQuestion[]
  /** Results a person has to check in a day. Left out: not known, and the chart says so. */
  checks?: number
  /** `false` when it was handed to its owner, who has not said yes yet. */
  accepted?: boolean
}

export type OrgMove = {
  agentId: string
  /** Who had it when the move was planned. */
  from?: string
  to: string
}

export type OrgLoad = {
  /** Results that reach this person in a day, including from people they cover. */
  checks: number
  /** Agents that don't say how much there is to check. */
  unknown: OrgAgent[]
  over: boolean
}

export type AgentPlace = {
  agent: OrgAgent
  owner: OrgPerson | null
  /** Who gets its questions right now: the owner, whoever covers for them, or nobody. */
  answers: OrgPerson | null
}

export type PersonPlace = {
  person: OrgPerson
  away: boolean
  /** Who answers for their agents right now. */
  answers: OrgPerson | null
  agents: OrgAgent[]
  /** People whose agents they answer for right now, next to their own. */
  covers: OrgPerson[]
  load: OrgLoad
  /** Questions that wait for this person. */
  questions: number
}

export type OrgProblem =
  /** `left` are the ones whose owner is not in the list of people anymore. */
  | { type: "nobody"; agents: OrgAgent[]; left: OrgAgent[]; questions: number }
  | { type: "away"; person: OrgPerson; agents: OrgAgent[]; questions: number }
  | { type: "over"; person: OrgPerson; load: OrgLoad }
  | { type: "unconfirmed"; person: OrgPerson; agents: OrgAgent[] }

export type Org = {
  people: Map<string, PersonPlace>
  agents: Map<string, AgentPlace>
  /** What nobody can answer comes first. */
  problems: OrgProblem[]
}

export type OrgEffect =
  | { type: "load"; person: OrgPerson; before: OrgLoad; after: OrgLoad }
  /** Someone answers for these now, and nobody did before. */
  | { type: "answered"; person: OrgPerson; agents: OrgAgent[]; questions: number }
  /** Nobody would answer for these. */
  | { type: "unanswered"; person: OrgPerson; agents: OrgAgent[] }
  /** These questions would wait for someone else than now. */
  | { type: "redirected"; person: OrgPerson; questions: number }
  | { type: "unknown"; agents: OrgAgent[] }
  /** Someone else changed the owner after the move was planned. */
  | { type: "changed"; agent: OrgAgent; owner: OrgPerson | null }

/** Stands for the place in the chart where agents without a responsible person are. */
export const NOBODY = "nobody"

export function toDate(value: string | Date | undefined) {
  if (value === undefined) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

export function isAway(person: OrgPerson, now: Date) {
  if (!person.away) return false
  const until = toDate(person.away.until)
  return until === null || until > now
}

/** Follows the cover, also when that person is away too and named someone else. */
export function findAnswerer(person: OrgPerson, people: Map<string, OrgPerson>, now: Date): OrgPerson | null {
  const seen = new Set<string>()
  let current: OrgPerson | undefined = person
  while (current && !seen.has(current.id)) {
    if (!isAway(current, now)) return current
    seen.add(current.id)
    current = current.away?.coverId === undefined ? undefined : people.get(current.away.coverId)
  }
  return null
}

const countQuestions = (agents: OrgAgent[]) => agents.reduce((sum, agent) => sum + (agent.questions?.length ?? 0), 0)

export function readOrg(people: OrgPerson[], agents: OrgAgent[], now: Date): Org {
  const byId = new Map(people.map((person) => [person.id, person]))
  const places = new Map<string, AgentPlace>()
  for (const agent of agents) {
    const owner = (agent.ownerId !== undefined && byId.get(agent.ownerId)) || null
    places.set(agent.id, { agent, owner, answers: owner && findAnswerer(owner, byId, now) })
  }

  const all = [...places.values()]
  const persons = new Map<string, PersonPlace>()
  for (const person of byId.values()) {
    const reaching = all.filter((place) => place.answers?.id === person.id)
    const checks = reaching.reduce((sum, { agent }) => sum + (agent.checks ?? 0), 0)
    persons.set(person.id, {
      person,
      away: isAway(person, now),
      answers: findAnswerer(person, byId, now),
      agents: all.filter((place) => place.owner?.id === person.id).map((place) => place.agent),
      covers: [...new Set(reaching.flatMap(({ owner }) => (owner && owner.id !== person.id ? [owner] : [])))],
      load: {
        checks,
        unknown: reaching.filter(({ agent }) => agent.checks === undefined).map(({ agent }) => agent),
        over: person.canCheck !== undefined && checks > person.canCheck,
      },
      questions: countQuestions(reaching.map(({ agent }) => agent)),
    })
  }

  const problems: OrgProblem[] = []
  const alone = all.filter((place) => !place.owner).map((place) => place.agent)
  if (alone.length > 0) {
    problems.push({ type: "nobody", agents: alone, left: alone.filter((agent) => agent.ownerId !== undefined), questions: countQuestions(alone) })
  }
  for (const { person, answers, agents: own, load } of persons.values()) {
    if (!answers && own.length > 0) problems.push({ type: "away", person, agents: own, questions: countQuestions(own) })
    if (load.over) problems.push({ type: "over", person, load })
    const open = own.filter((agent) => agent.accepted === false)
    if (open.length > 0) problems.push({ type: "unconfirmed", person, agents: open })
  }
  const rank = (problem: OrgProblem) => {
    if ("questions" in problem) return problem.questions > 0 ? 0 : 1
    return problem.type === "over" ? 2 : 3
  }
  return { people: persons, agents: places, problems: problems.sort((a, b) => rank(a) - rank(b)) }
}

/** The agents as they would be after the moves. Nobody has said yes to them yet. */
export function applyMoves(agents: OrgAgent[], moves: OrgMove[]): OrgAgent[] {
  const target = new Map(moves.map((move) => [move.agentId, move.to]))
  return agents.map((agent) => {
    const to = target.get(agent.id)
    return to === undefined || to === agent.ownerId ? agent : { ...agent, ownerId: to, accepted: false }
  })
}

/** What handing agents over changes, for better and for worse. */
export function compareOrg(before: Org, after: Org, moves: OrgMove[]): OrgEffect[] {
  const effects: OrgEffect[] = []
  const pairs = moves.flatMap((move) => {
    const [was, is] = [before.agents.get(move.agentId), after.agents.get(move.agentId)]
    return was && is?.owner ? [{ move, was, is, target: is.owner }] : []
  })

  for (const { move, was } of pairs) {
    if (was.agent.ownerId !== move.from) effects.push({ type: "changed", agent: was.agent, owner: was.owner })
  }
  for (const target of new Set(pairs.map((pair) => pair.target))) {
    const mine = pairs.filter((pair) => pair.target === target)
    const answers = mine[0]!.is.answers
    if (!answers) {
      effects.push({ type: "unanswered", person: target, agents: mine.map((pair) => pair.was.agent) })
      continue
    }
    const rescued = mine.filter((pair) => !pair.was.answers).map((pair) => pair.was.agent)
    if (rescued.length > 0) effects.push({ type: "answered", person: answers, agents: rescued, questions: countQuestions(rescued) })
    const others = countQuestions(mine.filter((pair) => pair.was.answers && pair.was.answers.id !== answers.id).map((pair) => pair.was.agent))
    if (others > 0) effects.push({ type: "redirected", person: answers, questions: others })
  }
  for (const [id, { person, load }] of after.people) {
    const old = before.people.get(id)?.load
    if (old && (old.checks !== load.checks || old.over !== load.over)) effects.push({ type: "load", person, before: old, after: load })
  }
  const unknown = pairs.filter((pair) => pair.was.agent.checks === undefined).map((pair) => pair.was.agent)
  if (unknown.length > 0) effects.push({ type: "unknown", agents: unknown })
  return effects
}
