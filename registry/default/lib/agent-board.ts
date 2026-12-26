// The rules behind the agent board. No React in here, so your server can use the same file.
// An agent that hangs can't say so. That is why "stuck" is worked out from what it last did, not from what it says.

export type BoardAgent = {
  id: string
  /** What it is working on. */
  task: string
  /** Who is working on it, such as "Billing". */
  agent: string
  startedAt?: string | Date
  /** What it is doing right now. */
  step?: string
  /** When the agent did or said anything. Send the ones from the last 5 minutes, or at least the last one. */
  signals?: (string | Date)[]
  /** How many seconds this step may be quiet before it counts as stuck. Defaults to 120. Raise it for slow steps. */
  quietLimit?: number
  /** How often it has tried the current step. */
  attempts?: number
  /** The last thing that went wrong. */
  problem?: string
  /** Set this while it waits for a person. */
  asks?: {
    question: string
    since?: string | Date
    /** Text of the button, such as "Review". */
    action?: string
  }
  /** The id of the agent it waits for. */
  waitsFor?: string
  /** What it could not verify so far. */
  unchecked?: string[]
  /** A person gave it more time. Until then it does not count as stuck. */
  givenUntil?: string | Date
}

export type StuckReason =
  /** Nothing heard for longer than its limit. `since` is empty if it never reported at all. */
  | { type: "quiet"; since: Date | null; limit: number }
  /** It keeps trying the same step. */
  | { type: "repeating"; attempts: number }
  /** It waits for an agent that is not running. */
  | { type: "gone" }
  /** Agents wait for each other. `others` is empty if it waits for itself. */
  | { type: "circle"; others: BoardAgent[] }

export type AgentState =
  | { kind: "needs-you"; since: Date | null }
  | { kind: "stuck"; reason: StuckReason }
  | { kind: "working"; givenUntil: Date | null }
  /** `root` is the agent at the end of the chain. It is the one to look at. */
  | { kind: "waiting"; on: BoardAgent; root: BoardAgent; rootKind: "needs-you" | "stuck" | "working" }

export type BoardGroup = AgentState["kind"]

export type BoardEntry = {
  agent: BoardAgent
  state: AgentState
  /** Every agent that can't go on before this one does. */
  holdsUp: BoardAgent[]
}

export const groupOrder: BoardGroup[] = ["needs-you", "stuck", "working", "waiting"]

export type BoardOptions = {
  /** Seconds. Used when an agent has no `quietLimit`. */
  quietLimit?: number
  /** Trying a step this many times counts as stuck. */
  attemptLimit?: number
}

/** Reads a date. Broken and missing dates are both "not known". */
export function toDate(value: string | Date | undefined | null) {
  if (value === undefined || value === null) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

export function lastSignal(agent: BoardAgent) {
  const times = (agent.signals ?? []).flatMap((signal) => toDate(signal)?.getTime() ?? [])
  return times.length > 0 ? new Date(times.reduce((a, b) => Math.max(a, b))) : null
}

/** The agents this one waits for, nearest first. Stops at an agent that is missing, or that is already in the chain. */
function chainFrom(agent: BoardAgent, byId: Map<string, BoardAgent>) {
  const chain: BoardAgent[] = []
  const seen = new Set([agent.id])
  let current = agent
  // An agent that asks a person waits for that person, whatever else it says.
  while (current.waitsFor !== undefined && !current.asks) {
    const next = byId.get(current.waitsFor)
    if (!next) return { chain, end: "gone" as const }
    if (seen.has(next.id)) return { chain, end: next.id === agent.id ? ("circle" as const) : ("other-circle" as const) }
    seen.add(next.id)
    chain.push(next)
    current = next
  }
  return { chain, end: "agent" as const }
}

function ownState(agent: BoardAgent, heardUntil: Date | null, now: Date, options: BoardOptions): AgentState {
  if (agent.asks) return { kind: "needs-you", since: toDate(agent.asks.since) }

  const until = toDate(agent.givenUntil)
  const givenUntil = until && until > now ? until : null
  if (givenUntil) return { kind: "working", givenUntil }

  if ((agent.attempts ?? 0) >= (options.attemptLimit ?? 4)) {
    return { kind: "stuck", reason: { type: "repeating", attempts: agent.attempts! } }
  }
  // Without news from the server, silence says nothing about the agent.
  if (heardUntil) {
    const limit = agent.quietLimit ?? options.quietLimit ?? 120
    const signal = lastSignal(agent)
    const from = signal ?? toDate(agent.startedAt)
    if (!from || (heardUntil.getTime() - from.getTime()) / 1000 > limit) {
      return { kind: "stuck", reason: { type: "quiet", since: signal, limit } }
    }
  }
  return { kind: "working", givenUntil: null }
}

/**
 * Works out how every agent is doing, most urgent first.
 * `updatedAt` is when this list last came from the server. Silence after that is the board's, not the agent's.
 */
export function readBoard(agents: BoardAgent[], updatedAt: Date | null, now: Date, options: BoardOptions = {}): BoardEntry[] {
  const byId = new Map(agents.map((agent) => [agent.id, agent]))
  const heardUntil = updatedAt && updatedAt < now ? updatedAt : updatedAt && now
  const chains = new Map(agents.map((agent) => [agent.id, chainFrom(agent, byId)]))

  const stateOf = (agent: BoardAgent): AgentState => {
    const { chain, end } = chains.get(agent.id)!
    if (end === "circle") return { kind: "stuck", reason: { type: "circle", others: chain } }
    if (chain.length === 0) return end === "gone" ? { kind: "stuck", reason: { type: "gone" } } : ownState(agent, heardUntil, now, options)
    const root = chain[chain.length - 1]!
    const rootKind = end === "agent" ? (ownState(root, heardUntil, now, options).kind as "needs-you" | "stuck" | "working") : "stuck"
    return { kind: "waiting", on: chain[0]!, root, rootKind }
  }

  const holdsUp = new Map<string, BoardAgent[]>(agents.map((agent) => [agent.id, []]))
  for (const agent of agents) for (const other of chains.get(agent.id)!.chain) holdsUp.get(other.id)!.push(agent)

  const since = ({ agent, state }: BoardEntry) => {
    const date =
      state.kind === "needs-you" ? state.since : state.kind === "stuck" ? (lastSignal(agent) ?? toDate(agent.startedAt)) : toDate(agent.startedAt)
    // An unknown time could be very long ago, so it goes first.
    return date?.getTime() ?? 0
  }

  return agents
    .map((agent): BoardEntry => ({ agent, state: stateOf(agent), holdsUp: holdsUp.get(agent.id)! }))
    .map((entry) => ({ entry, group: groupOrder.indexOf(entry.state.kind), since: since(entry) }))
    .sort((a, b) => {
      if (a.group !== b.group) return a.group - b.group
      // What blocks the most agents goes first. Working agents keep their place, so the list stays calm.
      const blocked = a.group < 2 ? b.entry.holdsUp.length - a.entry.holdsUp.length : 0
      return blocked || a.since - b.since
    })
    .map(({ entry }) => entry)
}
