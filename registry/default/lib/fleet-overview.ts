// The rules behind the fleet overview. No React in here, so your server can use the same file.
// Agents start helpers, and helpers start their own. A lead that says "done" doesn't know what went wrong three levels
// down, and an agent that died can't say so. Both are worked out here from what was last heard, not from what they claim.

/** Use this as `checkedBy` when the person who looks at the screen checked it. */
export const YOU = "you"

export type FleetAgent = {
  id: string
  /** Short, such as "Photo check". It has to fit in a circle. */
  name: string
  /** The id of the agent that started it. Left out: a person or a schedule did. */
  startedBy?: string
  /** What the agent says about itself. "stopped" means that a person or another agent ended it on purpose. */
  status: "working" | "done" | "failed" | "stopped"
  /** What it is doing right now, or what it handed over. */
  now?: string
  /** When it last did or said anything. A working agent without this is shown as not reporting. */
  lastSeenAt?: string | Date
  /** Seconds it may be quiet before nobody can say how it is. Defaults to 60. Raise it for slow steps. */
  quietLimit?: number
  startedAt?: string | Date
  endedAt?: string | Date
  /** What it cost by itself, without its helpers. Left out: shown as not known, never as zero. */
  cost?: number
  /** Set this while it waits for a person. */
  asks?: { question: string; since?: string | Date; options?: string[] }
  /** A full sentence on why it failed or stopped. */
  problem?: string
  /** What it could not verify, such as "if the 2019 prices include tax". */
  unchecked?: string[]
  /** Who checked the result: the id of another agent, or `YOU`. An agent can't check itself. */
  checkedBy?: string
  /** The id of the agent that took over its work. Then the failure is no longer a problem, unless that one fails too. */
  replacedBy?: string
}

/** Something under a finished agent that doesn't fit with being finished. */
export type FleetGap = {
  node: FleetNode
  reason: "needs-you" | "failed" | "unknown" | "working" | "stopped" | "unchecked"
}

export type FleetKind =
  | "working"
  | "needs-you"
  | "failed"
  /** Not heard from for longer than its limit. It may be fine, or gone. Nobody knows. */
  | "unknown"
  /** It says it is done, but something under it failed, still runs or was never checked. */
  | "doubtful"
  | "done"
  | "stopped"

export type FleetNode = {
  agent: FleetAgent
  parent: FleetNode | null
  helpers: FleetNode[]
  /** 0 for the agents that no other agent started. */
  depth: number
  kind: FleetKind
  /** Only for finished agents. */
  gaps: FleetGap[]
  /** Someone has to look at this one. */
  trouble: boolean
  /** Every agent below this one, however deep, that someone has to look at. */
  troubleBelow: FleetNode[]
  /** Someone else checked it, or checked the finished agent above it, or another agent took over. */
  settled: boolean
  /** A finished agent above it rests on it, although it is not in order. */
  blamed: boolean
  /** It was started by an agent that is not in the list. */
  orphan: boolean
  /** How many agents are below this one, however deep. */
  size: number
  /** With all helpers. `missing` is how many of them never said what they cost. */
  cost: { total: number; missing: number }
  lastSeen: Date | null
}

export type Fleet = {
  /** The agents that no other agent started, in the order you gave them. */
  tops: FleetNode[]
  byId: Map<string, FleetNode>
  /** What to look at, most urgent first. Problems that a finished agent already gets the blame for are not repeated. */
  look: FleetNode[]
  counts: Record<FleetKind, number>
  cost: { total: number; missing: number }
  /** Set when not one of the running agents reports. Then the connection is a likelier cause than the agents. */
  silentSince: Date | null
}

export const kindOrder: FleetKind[] = ["needs-you", "failed", "doubtful", "unknown", "working", "done", "stopped"]

/** Reads a date. Broken and missing dates are both "not known". */
export function toDate(value: string | Date | undefined | null) {
  if (value === undefined || value === null) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

export const quietLimitOf = (agent: FleetAgent, fallback = 60) => agent.quietLimit ?? fallback

/** The node itself and everything below it, from the top down. */
export function withHelpers(node: FleetNode): FleetNode[] {
  return [node, ...node.helpers.flatMap(withHelpers)]
}

/** From the top down to the node itself. */
export function pathTo(node: FleetNode): FleetNode[] {
  return node.parent ? [...pathTo(node.parent), node] : [node]
}

/** Still running, as far as anybody knows. */
export const isRunning = (node: FleetNode) => node.agent.status === "working"

export function readFleet(list: FleetAgent[], { now = new Date(), quietLimit = 60 }: { now?: Date; quietLimit?: number } = {}): Fleet {
  // If an id is in the list twice, the last one counts.
  const agents = new Map(list.map((agent) => [agent.id, agent]))

  const parentOf = (agent: FleetAgent) => (agent.startedBy === undefined ? undefined : agents.get(agent.startedBy))
  /** Agents that started each other in a circle would never show up. The first one in the list becomes the top. */
  const cut = new Set<string>()
  for (const agent of agents.values()) {
    const seen = new Set([agent.id])
    for (let up = parentOf(agent); up && !cut.has(up.id); up = parentOf(up)) {
      if (up.id === agent.id) {
        cut.add(agent.id)
        break
      }
      if (seen.has(up.id)) break
      seen.add(up.id)
    }
  }

  /** Follows the chain of agents that took over. A chain that goes in a circle replaced nothing. */
  const isReplaced = (agent: FleetAgent) => {
    if (agent.status === "done") return false
    const seen = new Set([agent.id])
    let next = agent.replacedBy === undefined ? undefined : agents.get(agent.replacedBy)
    if (!next) return false
    while (next) {
      if (seen.has(next.id)) return false
      seen.add(next.id)
      next = next.replacedBy === undefined ? undefined : agents.get(next.replacedBy)
    }
    return true
  }
  const isChecked = (agent: FleetAgent) => agent.status === "done" && agent.checkedBy !== undefined && agent.checkedBy !== agent.id

  const byId = new Map<string, FleetNode>()
  const childrenOf = new Map<string, FleetAgent[]>()
  const roots: FleetAgent[] = []
  for (const agent of agents.values()) {
    const parent = cut.has(agent.id) ? undefined : parentOf(agent)
    if (parent) childrenOf.set(parent.id, [...(childrenOf.get(parent.id) ?? []), agent])
    else roots.push(agent)
  }

  const build = (agent: FleetAgent, parent: FleetNode | null, accepted: boolean): FleetNode => {
    const lastSeen = toDate(agent.lastSeenAt)
    const quiet = lastSeen === null || now.getTime() - lastSeen.getTime() > quietLimitOf(agent, quietLimit) * 1000
    const kind: FleetKind =
      agent.status !== "working" ? agent.status : agent.asks ? "needs-you" : quiet ? "unknown" : "working"
    const node: FleetNode = {
      agent,
      parent,
      helpers: [],
      depth: parent ? parent.depth + 1 : 0,
      kind,
      gaps: [],
      trouble: false,
      troubleBelow: [],
      // Something that still runs can't be settled by a check from before it ended.
      settled: isReplaced(agent) || isChecked(agent) || (accepted && agent.status !== "working"),
      blamed: false,
      orphan: !parent && agent.startedBy !== undefined && !agents.has(agent.startedBy),
      size: 0,
      cost: { total: agent.cost ?? 0, missing: agent.cost === undefined ? 1 : 0 },
      lastSeen,
    }
    byId.set(agent.id, node)
    node.helpers = (childrenOf.get(agent.id) ?? []).map((helper) => build(helper, node, accepted || isChecked(agent)))
    for (const helper of node.helpers) {
      node.size += helper.size + 1
      node.cost.total += helper.cost.total
      node.cost.missing += helper.cost.missing
    }

    if (kind === "done") {
      for (const below of node.helpers.flatMap(withHelpers)) {
        if (below.settled) continue
        below.blamed = true
        node.gaps.push({ node: below, reason: below.agent.status === "done" ? "unchecked" : (below.kind as FleetGap["reason"]) })
      }
      const ownDoubt = !node.settled && (agent.unchecked?.length ?? 0) > 0
      // Someone above it may still check it. With nobody above, this was the last chance.
      if (ownDoubt || (!parent && !node.settled)) node.gaps.push({ node, reason: "unchecked" })
      if (node.gaps.length > 0) node.kind = "doubtful"
    }

    const alarming = node.kind !== "working" && node.kind !== "done" && node.kind !== "stopped"
    node.trouble = alarming && (!node.settled || node.kind === "doubtful")
    node.troubleBelow = node.helpers.flatMap((helper) => [...(helper.trouble ? [helper] : []), ...helper.troubleBelow])
    return node
  }
  const tops = roots.map((agent) => build(agent, null, false))

  const counts = Object.fromEntries(kindOrder.map((kind) => [kind, 0])) as Record<FleetKind, number>
  for (const node of byId.values()) counts[node.kind]++

  const urgency = (node: FleetNode) => kindOrder.indexOf(node.kind)
  const waitingSince = (node: FleetNode) => (toDate(node.agent.asks?.since) ?? now).getTime()
  const look = tops
    .flatMap(withHelpers)
    .filter((node) => node.trouble)
    // A question can be answered right away, so it always gets its own line.
    .filter((node) => node.kind === "needs-you" || !pathTo(node).some((above) => above !== node && above.kind === "doubtful"))
    .sort((a, b) => urgency(a) - urgency(b) || (a.kind === "needs-you" ? waitingSince(a) - waitingSince(b) : 0))

  const running = [...byId.values()].filter((node) => isRunning(node) && node.kind !== "needs-you")
  const heard = running.flatMap((node) => node.lastSeen?.getTime() ?? [])
  const silent = running.length > 1 && running.every((node) => node.kind === "unknown") && heard.length > 0

  return {
    tops,
    byId,
    look,
    counts,
    cost: {
      total: tops.reduce((sum, node) => sum + node.cost.total, 0),
      missing: tops.reduce((sum, node) => sum + node.cost.missing, 0),
    },
    silentSince: silent ? new Date(heard.reduce((a, b) => Math.max(a, b))) : null,
  }
}

/** "40 sec", "12 min", "3 hr" or "2 days". */
export function formatTime(from: Date, to: Date) {
  const seconds = Math.max(0, Math.round((to.getTime() - from.getTime()) / 1000))
  if (seconds < 60) return `${seconds} sec`
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} hr`
  const days = Math.floor(seconds / 86400)
  return `${days} day${days === 1 ? "" : "s"}`
}

/** One gap as the end of a sentence, such as "Blur check failed". */
export function explainGap({ node, reason }: FleetGap, self?: FleetNode) {
  const name = node === self ? "it" : node.agent.name
  switch (reason) {
    case "needs-you":
      return `${name} still waits for you`
    case "failed":
      return `${name} failed`
    case "unknown":
      return `${name} stopped reporting`
    case "working":
      return `${name} is still working`
    case "stopped":
      return `${name} was stopped before it finished`
    case "unchecked":
      return node === self ? "nobody checked it" : `nobody checked ${name}`
  }
}

/** How an agent is, in full sentences. */
export function explain(node: FleetNode, now: Date): string {
  const { agent } = node
  switch (node.kind) {
    case "needs-you":
      return agent.asks!.question
    case "failed":
      return `${agent.problem ?? "It failed and did not say why."}${agent.replacedBy !== undefined && node.settled ? " Another agent took over." : ""}`
    case "unknown":
      return node.lastSeen
        ? `Nothing heard for ${formatTime(node.lastSeen, now)}. It may still work, or it may be gone.`
        : "It never reported. It may still work, or it may never have started."
    case "doubtful": {
      const [first, ...rest] = node.gaps
      const more = rest.length > 0 ? `, and ${rest.length} more ${rest.length === 1 ? "thing is" : "things are"} open` : ""
      return `Says it is done, but ${explainGap(first!, node)}${more}.`
    }
    case "working":
      return agent.now ?? "Working"
    case "stopped":
      return agent.problem ?? "It was stopped before it finished."
    case "done":
      return node.settled ? (agent.now ?? "Finished and checked.") : `${agent.now ? `${agent.now.replace(/\.$/, "")}. ` : ""}Not checked yet.`
  }
}
