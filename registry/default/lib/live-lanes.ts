// The rules behind the live lanes. No React in here, so your server can use the same file.
// Waiting and silence are worked out from what was reported, and when. An agent that hangs can't say so itself.

export type DateValue = string | number | Date

export type LaneCheck = {
  /** Who looked at it: the id of an agent, or the name of a person. An agent that checks itself doesn't count. */
  by: string
  /** false: whoever checked it found a problem. */
  passed?: boolean
}

export type LaneStep = {
  type: "step"
  id: string
  /** Such as "Crop 12 photos". */
  label: string
  startedAt: DateValue
  /** Leave it out while it runs. */
  endedAt?: DateValue
  /** Why it failed. */
  failed?: string
  /** Leave it out if nobody checked the result. "not-needed" is for steps with nothing to check, such as opening a file. */
  check?: LaneCheck | "not-needed"
}

export type LaneWait = {
  type: "wait"
  id: string
  /** The id of an agent, the person who looks at the screen, or anything else, such as { thing: "the bank" }. */
  on: { agent: string } | "you" | { thing: string }
  /** What it needs, such as "Needs the price list". */
  reason: string
  startedAt: DateValue
  /** Leave it out while it waits. */
  endedAt?: DateValue
  /** What a yes means, and what a no means. Only used when it waits for you. */
  yes?: string
  no?: string
}

export type Lane = {
  id: string
  /** Such as "Photos". */
  name: string
  /** What it did, does and waits for. The order does not matter. */
  spans: (LaneStep | LaneWait)[]
  /** Every time the agent did or said anything. The last few minutes are enough. */
  signals?: DateValue[]
  /** Seconds a step may be quiet before the lane says so. Defaults to 120. Raise it for slow steps. */
  quietLimit?: number
  /** Set this when the agent has nothing left to do. */
  finished?: boolean
}

/** Work that went from one agent to another. */
export type LaneHandoff = {
  id: string
  from: string
  to: string
  /** What was handed over, such as "12 photos". */
  label: string
  at: DateValue
  /** The id of the step that made it. Without it, nobody can say if it was checked. */
  step?: string
}

export type LaneState =
  | { kind: "working"; step: LaneStep; since: Date }
  /** It should be working, but nothing was heard for longer than its limit. */
  | { kind: "quiet"; step: LaneStep; since: Date; limit: number }
  | { kind: "needs-you"; wait: LaneWait; since: Date }
  | {
      kind: "waiting"
      wait: LaneWait
      since: Date
      /** Empty if it waits for something that is not an agent. */
      on: Lane | null
      /** The agent at the end of the chain. It is the one to look at. */
      root: Lane | null
      /** What is wrong at the end of the chain, if anything. */
      trouble: "needs-you" | "quiet" | "gone" | "circle" | null
    }
  | { kind: "idle" }
  | { kind: "finished" }

export type LaneView = {
  lane: Lane
  state: LaneState
  /** Everyone who waits for this agent, also through others. */
  holdsUp: Lane[]
  /** The last time it did or said anything. */
  heard: Date | null
  /** Finished steps that nobody else checked. Oldest first. */
  unchecked: LaneStep[]
  /** The step that finished last. */
  latest: LaneStep | null
}

/** Reads a date. Broken and missing dates are both "not known". */
export function toDate(value: DateValue | undefined | null) {
  if (value === undefined || value === null) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

const time = (value: DateValue | undefined | null) => toDate(value)?.getTime() ?? NaN

export type CheckState = "running" | "failed" | "checked" | "problem" | "unchecked" | "self-checked" | "not-needed"

/** Only a check by someone else counts. */
export function checkState(step: LaneStep, lane: Lane): CheckState {
  if (step.endedAt === undefined) return "running"
  if (step.failed !== undefined) return "failed"
  if (step.check === "not-needed") return "not-needed"
  if (!step.check) return "unchecked"
  if (step.check.passed === false) return "problem"
  return step.check.by === lane.id || step.check.by === lane.name ? "self-checked" : "checked"
}

export const isUnchecked = (step: LaneStep, lane: Lane) => ["unchecked", "self-checked"].includes(checkState(step, lane))

/** What the agent does or waits for now. If several were left open, the newest one counts. */
export function currentSpan(lane: Lane) {
  const open = lane.spans.filter((span) => span.endedAt === undefined && Number.isFinite(time(span.startedAt)))
  return open.reduce<LaneStep | LaneWait | null>((last, span) => (last && time(last.startedAt) > time(span.startedAt) ? last : span), null)
}

/** The last thing that is known to have happened in this lane. */
export function lastHeard(lane: Lane) {
  const times = [...(lane.signals ?? []), ...lane.spans.flatMap((span) => [span.startedAt, span.endedAt])].map(time).filter(Number.isFinite)
  return times.length > 0 ? new Date(times.reduce((a, b) => Math.max(a, b))) : null
}

const waitsFor = (lane: Lane) => {
  const span = currentSpan(lane)
  return span?.type === "wait" && typeof span.on === "object" && "agent" in span.on ? span.on.agent : null
}

/** The agents this one waits for, nearest first. */
function chainFrom(lane: Lane, byId: Map<string, Lane>) {
  const chain: Lane[] = []
  const seen = new Set([lane.id])
  let next = waitsFor(lane)
  while (next !== null) {
    const other = byId.get(next)
    if (!other) return { chain, end: "gone" as const }
    if (seen.has(other.id)) return { chain, end: "circle" as const }
    seen.add(other.id)
    chain.push(other)
    next = waitsFor(other)
  }
  return { chain, end: "agent" as const }
}

export type LaneOptions = {
  now: Date
  /** When you last heard from the server. Silence after that is the connection's, not the agent's. */
  updatedAt?: DateValue
  /** Seconds. Used when a lane has no `quietLimit`. */
  quietLimit?: number
}

/** Works out how every agent is doing right now. Keeps your order, so lanes never change places. */
export function readLanes(lanes: Lane[], { now, updatedAt, quietLimit = 120 }: LaneOptions): LaneView[] {
  const byId = new Map(lanes.map((lane) => [lane.id, lane]))
  const chains = new Map(lanes.map((lane) => [lane.id, chainFrom(lane, byId)]))
  const updated = time(updatedAt)
  const heardUntil = updated < now.getTime() ? updated : now.getTime()

  const ownState = (lane: Lane): LaneState => {
    const span = currentSpan(lane)
    if (!span) return { kind: lane.finished ? "finished" : "idle" }
    const since = toDate(span.startedAt)!
    if (span.type === "wait") {
      return span.on === "you"
        ? { kind: "needs-you", wait: span, since }
        : { kind: "waiting", wait: span, since, on: null, root: null, trouble: null }
    }
    const heard = lastHeard(lane)!
    const limit = lane.quietLimit ?? quietLimit
    return (heardUntil - heard.getTime()) / 1000 > limit
      ? { kind: "quiet", step: span, since: heard, limit }
      : { kind: "working", step: span, since }
  }

  const stateOf = (lane: Lane): LaneState => {
    const state = ownState(lane)
    if (state.kind !== "waiting" || waitsFor(lane) === null) return state
    const { chain, end } = chains.get(lane.id)!
    const root = chain.at(-1) ?? null
    const last = root && end === "agent" ? ownState(root).kind : null
    return { ...state, on: chain[0] ?? null, root, trouble: end !== "agent" ? end : last === "needs-you" || last === "quiet" ? last : null }
  }

  return lanes.map((lane) => {
    const ended = lane.spans
      .filter((span): span is LaneStep => span.type === "step" && Number.isFinite(time(span.endedAt)))
      .sort((a, b) => time(a.endedAt) - time(b.endedAt))
    return {
      lane,
      state: stateOf(lane),
      holdsUp: lanes.filter((other) => other !== lane && chains.get(other.id)!.chain.includes(lane)),
      heard: lastHeard(lane),
      unchecked: ended.filter((step) => isUnchecked(step, lane)),
      latest: ended.at(-1) ?? null,
    }
  })
}

/** Whether what was handed over had been checked by someone other than its maker. Unknown counts as no. */
export function isHandoffChecked(handoff: LaneHandoff, lanes: Lane[]) {
  const lane = lanes.find((item) => item.id === handoff.from)
  const step = lane?.spans.find((span): span is LaneStep => span.type === "step" && span.id === handoff.step)
  return Boolean(lane && step && ["checked", "not-needed"].includes(checkState(step, lane)))
}
