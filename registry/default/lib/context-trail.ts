export type TrailAgent = {
  id: string
  /** Short, because it is a column title: "Planning" rather than "Delivery planning agent". */
  name: string
  status: "waiting" | "working" | "done" | "failed"
  /** The exact message this agent got from the one before it. */
  message?: string
}

/** What one agent got of a fact. */
export type FactReceived = {
  text: string
  /** Set to true when it was passed on together with the doubt. */
  unchecked?: boolean
  /** Different words, same meaning. Name who compared them: a person, or an agent whose job that is. */
  sameMeaning?: string
  /** Who gave it to the agent again after it was lost. */
  givenBy?: string
}

export type TrailFact = {
  id: string
  /** In the words of the agent that found it. */
  text: string
  /** Id of the agent that found it. */
  foundBy: string
  /** Left out: the fact counts as not checked. */
  source?: { title: string; meta?: string }
  /** Why the agent was not sure. */
  unchecked?: string
  /**
   * By id of each later agent. Use `null` when it did not get the fact, and `leftOut` when
   * the agent before it gave a reason. Leave the agent out when you don't know.
   */
  received: Record<string, FactReceived | { leftOut: string } | null>
  /** What the loss led to, such as "The van comes at 08:00." */
  effect?: string
  /** Who said a loss is fine, by id of the agent where it happened. */
  accepted?: Record<string, string>
}

/** Plain data, in the order the agents worked. */
export type Trail = { agents: TrailAgent[]; facts: TrailFact[] }

export type PassState =
  /** Not found yet at this point. */
  | "before"
  | "found"
  | "kept"
  /** Other words, and someone compared the meaning. */
  | "reworded"
  | "changed"
  /** Same content, but the next agent was not told that it is unsure. */
  | "doubt-lost"
  | "left-out"
  | "lost"
  /** Nobody recorded if it arrived. */
  | "unknown"
  /** The agent before it did not have it either. */
  | "gone"
  /** This agent has not run yet. */
  | "waiting"

export type FactPass = {
  agentId: string
  state: PassState
  text?: string
  unchecked?: boolean
  sameMeaning?: string
  givenBy?: string
  leftOut?: string
  /** It went wrong right here, not further up. */
  isNew: boolean
  /** Nobody said yet that this is fine. */
  open: boolean
}

export function isUnchecked(fact: TrailFact) {
  return fact.unchecked !== undefined || !fact.source
}

const clean = (text: string) => text.trim().replace(/\s+/g, " ")
const isWrong = (state: PassState) => state === "changed" || state === "doubt-lost" || state === "lost" || state === "unknown"

/** What happened to one fact at every agent. Compares the words itself, so an agent can't hide a change. */
export function followFact(fact: TrailFact, agents: TrailAgent[]): FactPass[] {
  const start = agents.findIndex((agent) => agent.id === fact.foundBy)
  const sameWords = new Map<string, string | undefined>([[clean(fact.text), undefined]])
  let last: FactPass | undefined

  return agents.map((agent, index) => {
    if (index < start) return { agentId: agent.id, state: "before", isNew: false, open: false }
    if (index === start) {
      return (last = { agentId: agent.id, state: "found", text: fact.text, unchecked: isUnchecked(fact), isNew: false, open: false })
    }

    const got = fact.received[agent.id]
    const senderHadNone = last?.state === "lost" || last?.state === "left-out" || last?.state === "gone"
    const pass: FactPass = { agentId: agent.id, state: "kept", isNew: false, open: false }

    if (got === undefined) {
      const pending = agent.status === "waiting" || agent.status === "working"
      pass.state = senderHadNone ? "gone" : pending ? "waiting" : "unknown"
    } else if (got === null) {
      pass.state = senderHadNone ? "gone" : "lost"
    } else if ("leftOut" in got) {
      pass.state = senderHadNone ? "gone" : "left-out"
      pass.leftOut = got.leftOut
    } else {
      const words = clean(got.text)
      if (got.sameMeaning && !sameWords.has(words)) sameWords.set(words, got.sameMeaning)
      pass.text = got.text
      pass.unchecked = got.unchecked
      pass.givenBy = got.givenBy
      pass.sameMeaning = sameWords.get(words)
      if (!sameWords.has(words)) pass.state = "changed"
      else if (isUnchecked(fact) && !got.unchecked) pass.state = "doubt-lost"
      else if (words !== clean(fact.text)) pass.state = "reworded"
    }

    if (isWrong(pass.state)) {
      const carriedOn =
        last?.state === pass.state &&
        clean(last.text ?? "") === clean(pass.text ?? "") &&
        // A change that was passed on with its doubt can still lose the doubt later.
        !(isUnchecked(fact) && last.unchecked && !pass.unchecked)
      pass.isNew = !carriedOn
      pass.open = carriedOn ? last!.open : fact.accepted?.[agent.id] === undefined
    } else if (pass.state === "gone") {
      pass.open = last?.open ?? false
    }
    return (last = pass)
  })
}

export type TrailProblem = { factId: string; agentId: string; state: PassState }

export type TrailReview = {
  /** No agent is working or about to. After a failed one, the rest never starts. */
  finished: boolean
  /** Everything that got lost, changed or is not known, and that nobody called fine. */
  open: TrailProblem[]
  /** How many facts the last agent got with nothing lost. */
  arrived: number
}

/** Has no React in it, so a server can use it too, for example to stop an action while something is lost. */
export function reviewTrail({ agents, facts }: Trail): TrailReview {
  const trails = facts.map((fact) => ({ fact, passes: followFact(fact, agents) }))
  return {
    finished:
      !agents.some((agent) => agent.status === "working") &&
      (agents.some((agent) => agent.status === "failed") || !agents.some((agent) => agent.status === "waiting")),
    open: trails.flatMap(({ fact, passes }) =>
      passes.filter((pass) => pass.isNew && pass.open).map(({ agentId, state }) => ({ factId: fact.id, agentId, state }))
    ),
    arrived: trails.filter(({ passes }) => ["found", "kept", "reworded"].includes(passes.at(-1)?.state ?? "")).length,
  }
}

export type Rerun = {
  /** Start again with this agent. */
  from: string
  /** This agent and all after it. */
  agentIds: string[]
  /** What to add to the message each agent gets. In the first words, with the doubt. */
  give: { factId: string; agentId: string; text: string; unchecked?: string }[]
}

/** Each fact goes back to the agent where it was first lost. `null` when none of them is. */
export function planRerun(trail: Trail, factIds: string[]): Rerun | null {
  const open = reviewTrail(trail).open
  const give = trail.facts.flatMap((fact) => {
    const problem = factIds.includes(fact.id) && open.find((item) => item.factId === fact.id)
    if (!problem) return []
    const unchecked = isUnchecked(fact) ? (fact.unchecked ?? "No source was given.") : undefined
    return [{ factId: fact.id, agentId: problem.agentId, text: fact.text, unchecked }]
  })
  if (give.length === 0) return null
  const ids = trail.agents.map((agent) => agent.id)
  const from = Math.min(...give.map((item) => ids.indexOf(item.agentId)))
  return { from: ids[from]!, agentIds: ids.slice(from), give }
}

/** The trail while the agents run again: the facts are given, and all later results are cleared. */
export function startRerun(trail: Trail, rerun: Rerun, by: string): Trail {
  const later = rerun.agentIds.slice(1)
  const without = <Value,>(record: Record<string, Value>, ids: string[]) =>
    Object.fromEntries(Object.entries(record).filter(([id]) => !ids.includes(id)))

  return {
    agents: trail.agents.map((agent) =>
      later.includes(agent.id)
        ? { ...agent, status: "waiting", message: undefined }
        : agent.id === rerun.from
          ? { ...agent, status: "working" }
          : agent
    ),
    facts: trail.facts.map((fact) => {
      const received = without(fact.received, later)
      const given = rerun.give.find((item) => item.factId === fact.id)
      if (given) received[given.agentId] = { text: given.text, unchecked: given.unchecked !== undefined, givenBy: by }
      return {
        ...fact,
        received,
        effect: given ? undefined : fact.effect,
        accepted: fact.accepted && without(fact.accepted, given ? [...later, given.agentId] : later),
      }
    }),
  }
}
