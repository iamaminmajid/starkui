import type { AgentStep } from "@/registry/default/components/agent-steps"

/** Use this as `by` when the person using the screen checked a part. Never use it as the id of an agent. */
export const YOU = "you"

export type PartCheck = {
  /** Id of the agent that checked it, `YOU`, or the name of a person. */
  by: string
  /** What was done to check it, such as "Compared with all 3 price lists". */
  how?: string
  /** Set to false when the check found something wrong. Say what in `how`. */
  passed?: boolean
}

/** Something an agent handed over. If you change its content, remove its checks. */
export type TeamPart<Content = unknown> = {
  id: string
  title: string
  /** Id of the agent that received it. Left out: the lead, or the person if the lead made it. */
  to?: string
  content?: Content
  /** Oldest first. */
  checks?: PartCheck[]
  /** Ids of the parts this was made from. */
  uses?: string[]
}

export type TeamAgent<Content = unknown> = {
  id: string
  name: string
  /** What this agent was asked to do. */
  task: string
  status: "waiting" | "working" | "done" | "failed" | "needs-you"
  /** What it is doing right now. Left out: the step that is running. */
  now?: string
  /** A full sentence on why it waits, failed or needs the person. */
  note?: string
  steps?: AgentStep[]
  parts?: TeamPart<Content>[]
}

export type PartState = {
  /** Only a check by someone other than the maker counts. The newest one decides. */
  state: "checked" | "unchecked" | "problem"
  check?: PartCheck
  /** The maker checked its own work and nobody else did. */
  selfChecked: boolean
}

export function partState(part: TeamPart, makerId: string): PartState {
  const checks = part.checks ?? []
  const check = checks.findLast((item) => item.by !== makerId)
  return {
    state: !check ? "unchecked" : check.passed === false ? "problem" : "checked",
    check,
    selfChecked: !check && checks.length > 0,
  }
}

const isOver = (agent: TeamAgent) => agent.status === "done" || agent.status === "failed"

/** Agents that ended without handing anything over. An agent that only checked the work of others is not one of them. */
function isMissing(agent: TeamAgent, agents: TeamAgent[]) {
  if (!isOver(agent) || (agent.parts?.length ?? 0) > 0) return false
  if (agent.status === "failed") return true
  return !agents.some((other) => other.id !== agent.id && other.parts?.some((part) => part.checks?.some((check) => check.by === agent.id)))
}

export type TeamReview = {
  /** Every agent is done or has failed. */
  finished: boolean
  unchecked: string[]
  problems: string[]
  /** Ids of agents whose work never arrived. */
  missing: string[]
  needsYou: string[]
}

/** What a person still has to look at. Has no React in it, so a server can use it too, for example to block an action. */
export function reviewTeam(agents: TeamAgent[]): TeamReview {
  const ids = (state: PartState["state"]) =>
    agents.flatMap((agent) => (agent.parts ?? []).filter((part) => partState(part, agent.id).state === state).map((part) => part.id))
  return {
    finished: agents.every(isOver),
    unchecked: ids("unchecked"),
    problems: ids("problem"),
    missing: agents.filter((agent) => isMissing(agent, agents)).map((agent) => agent.id),
    needsYou: agents.filter((agent) => agent.status === "needs-you").map((agent) => agent.id),
  }
}

/**
 * Ids of all parts under this one that were not checked or have a problem, also when they are several handovers away.
 * An id that is in no agent's list counts as not checked.
 */
export function weakBasis(partId: string, agents: TeamAgent[]): string[] {
  const all = new Map(agents.flatMap((agent) => (agent.parts ?? []).map((part) => [part.id, { part, maker: agent.id }] as const)))
  const seen = new Set([partId])
  const weak: string[] = []
  const queue = [...(all.get(partId)?.part.uses ?? [])]
  for (const id of queue) {
    if (seen.has(id)) continue
    seen.add(id)
    const found = all.get(id)
    if (!found || partState(found.part, found.maker).state !== "checked") weak.push(id)
    queue.push(...(found?.part.uses ?? []))
  }
  return weak
}
