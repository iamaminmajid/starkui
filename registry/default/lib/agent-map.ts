// The rules behind the agent map. No React in here, so your server can use the same file.
// A piece of work can't say that it is stuck. That is worked out from where it was last seen, and for how long.

/** Use this as the id of the person who looks at the screen. Work that reaches them needs them. */
export const YOU = "you"

export type MapAgent = {
  id: string
  name: string
  /** A person, not an agent. */
  person?: boolean
  /** What it is doing right now. Left out: the title of the work it has. */
  now?: string
  /** It ended or broke down. Work that is there, or on its way there, is stuck. */
  stopped?: boolean
  /** A full sentence on why it stopped. */
  note?: string
  /** Seconds work may wait here before it counts as stuck. Defaults to 300. */
  waitLimit?: number
  /** Seconds it may work on one piece before that counts as stuck. Defaults to 600. */
  workLimit?: number
}

/** One handover. */
export type MapHop = {
  /** Left out: the work came in from outside. */
  from?: string
  to: string
  sentAt: string | Date
  /** Set this only when the receiver confirmed that it got the work. */
  arrivedAt?: string | Date
  startedAt?: string | Date
}

export type MapWork = {
  id: string
  title: string
  /** Every handover so far, oldest first. The last one says where the work is. */
  hops: MapHop[]
  finishedAt?: string | Date
  /** What nobody could verify, such as "The photo is too dark to see the crack". Remove an entry once it was checked. */
  unchecked?: string[]
}

export type MapRoute = { from: string; to: string }

export type StuckReason =
  | { type: "needs-you" }
  /** It was sent to an agent that is not in the list. */
  | { type: "gone" }
  | { type: "stopped" }
  /** It was sent, but the receiver never confirmed it. */
  | { type: "lost" }
  /** The same two agents keep passing it back and forth. */
  | { type: "circling"; times: number }
  | { type: "waiting"; limit: number }
  | { type: "slow"; limit: number }

export type WorkPlace = {
  work: MapWork
  hop: MapHop
  state: "moving" | "waiting" | "working" | "finished"
  /** Since when it is in this state. Empty if that is not known. */
  since: Date | null
  stuck: StuckReason | null
}

/** One place where work is stuck, for one reason. */
export type MapJam = {
  agent: MapAgent
  reason: StuckReason
  /** Longest wait first. When a queue is stuck, this is the whole queue, also what has not waited too long yet. */
  places: WorkPlace[]
}

export type MapReview = {
  /** Your agents, and any that work was sent to but that you did not list. */
  agents: MapAgent[]
  /** Ids of agents that are not in your list. */
  gone: string[]
  places: WorkPlace[]
  /** What needs you comes first, then what is stuck the longest. */
  jams: MapJam[]
  /** Everything with something nobody verified, also when it is finished. */
  unchecked: WorkPlace[]
}

export type MapOptions = {
  now?: Date
  /** The last time you heard from the server. Nothing after that is known, so nothing after that is judged. */
  heardUntil?: string | Date
  /** Seconds until an unconfirmed handover counts as lost. Defaults to 60. */
  arriveLimit?: number
  /** Handovers of the same work between the same two agents that count as going in circles. Defaults to 4. */
  circleLimit?: number
}

/** Reads a date. Broken and missing dates are both "not known". */
export function toDate(value: string | Date | undefined) {
  if (value === undefined) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

export const routeKey = ({ from, to }: MapRoute) => JSON.stringify([from, to])

const reasonOrder: StuckReason["type"][] = ["needs-you", "gone", "stopped", "lost", "circling", "waiting", "slow"]

function whyStuck(place: Omit<WorkPlace, "stuck">, agent: MapAgent, gone: boolean, clock: Date, options: MapOptions): StuckReason | null {
  const { hop, state, since, work } = place
  if (state === "finished") return null
  const over = (limit: number) => since !== null && (clock.getTime() - since.getTime()) / 1000 > limit
  if (gone) return { type: "gone" }
  if (agent.stopped) return { type: "stopped" }
  if (state === "moving") return over(options.arriveLimit ?? 60) ? { type: "lost" } : null
  if (agent.id === YOU) return { type: "needs-you" }
  const times = work.hops.filter(({ from, to }) => (from === hop.from && to === hop.to) || (from === hop.to && to === hop.from)).length
  if (hop.from !== undefined && times >= (options.circleLimit ?? 4)) return { type: "circling", times }
  if (state === "waiting") {
    const limit = agent.waitLimit ?? 300
    return over(limit) ? { type: "waiting", limit } : null
  }
  const limit = agent.workLimit ?? 600
  return over(limit) ? { type: "slow", limit } : null
}

/** Where every piece of work is, and what is stuck. */
export function readMap(listed: MapAgent[], work: MapWork[], options: MapOptions = {}): MapReview {
  const now = options.now ?? new Date()
  const heard = toDate(options.heardUntil)
  const clock = heard && heard < now ? heard : now

  const agents = new Map(listed.map((agent) => [agent.id, agent]))
  const gone: string[] = []
  for (const id of work.flatMap(({ hops }) => hops.flatMap((hop) => (hop.from === undefined ? [hop.to] : [hop.from, hop.to])))) {
    if (agents.has(id)) continue
    agents.set(id, { id, name: id })
    gone.push(id)
  }

  const places = work.flatMap((item): WorkPlace[] => {
    const hop = item.hops.at(-1)
    if (!hop) return []
    const [state, time] =
      item.finishedAt !== undefined
        ? (["finished", item.finishedAt] as const)
        : hop.startedAt !== undefined
          ? (["working", hop.startedAt] as const)
          : hop.arrivedAt !== undefined
            ? (["waiting", hop.arrivedAt] as const)
            : (["moving", hop.sentAt] as const)
    const place = { work: item, hop, state, since: toDate(time) }
    return [{ ...place, stuck: whyStuck(place, agents.get(hop.to)!, gone.includes(hop.to), clock, options) }]
  })

  // Work without a known time goes first. It could have been there the longest.
  const age = (place: WorkPlace) => place.since?.getTime() ?? 0
  const jams = new Map<string, MapJam>()
  for (const place of places.filter((item) => item.stuck).sort((a, b) => age(a) - age(b))) {
    const key = JSON.stringify([place.hop.to, place.stuck!.type])
    const jam = jams.get(key)
    if (jam) jam.places.push(place)
    else jams.set(key, { agent: agents.get(place.hop.to)!, reason: place.stuck!, places: [place] })
  }
  for (const jam of jams.values()) {
    if (jam.reason.type !== "waiting") continue
    const queue = places.filter(({ hop, state, stuck }) => hop.to === jam.agent.id && state === "waiting" && (!stuck || stuck.type === "waiting"))
    jam.places = queue.sort((a, b) => age(a) - age(b))
  }

  return {
    agents: [...agents.values()],
    gone,
    places,
    jams: [...jams.values()].sort(
      (a, b) =>
        Number(b.reason.type === "needs-you") - Number(a.reason.type === "needs-you") ||
        age(a.places[0]!) - age(b.places[0]!) ||
        reasonOrder.indexOf(a.reason.type) - reasonOrder.indexOf(b.reason.type)
    ),
    unchecked: places.filter((place) => (place.work.unchecked?.length ?? 0) > 0),
  }
}

/** Every way work can go: the ones you expect, and the ones it really took. */
export function findRoutes(work: MapWork[], expected: MapRoute[] = []): (MapRoute & { used: boolean })[] {
  const routes = new Map(expected.map(({ from, to }) => [routeKey({ from, to }), { from, to, used: false }]))
  for (const { from, to } of work.flatMap((item) => item.hops)) {
    if (from !== undefined && from !== to) routes.set(routeKey({ from, to }), { from, to, used: true })
  }
  return [...routes.values()].filter(({ from, to }) => from !== to)
}
