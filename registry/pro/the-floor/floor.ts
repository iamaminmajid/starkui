// The rules behind The Floor. No React in here, so your server can use the same file.
// Everything is read from the times of the handovers, so the same rules answer "how is it now" and "how was it at 13:10".
import { toDate, YOU } from "@/registry/default/lib/agent-map"

export { toDate, YOU }

type DateValue = string | Date

export type FloorRoom = {
  /** Use `YOU` for the room of the person who looks at the screen. Work that reaches it needs them. */
  id: string
  name: string
  /** Seconds work may wait here before it counts as stuck. Defaults to 900. */
  waitLimit?: number
  /** Seconds one piece may be worked on before that counts as stuck. Defaults to 1800. */
  workLimit?: number
}

export type FloorStop = {
  at: DateValue
  /** When it ran again. Left out: it is still stopped. */
  until?: DateValue
  /** A full sentence on why it stopped. */
  note?: string
}

export type FloorAgent = {
  id: string
  name: string
  /** The id of the room it works in. */
  room: string
  /** What it is doing right now. Not used in the past, because nobody recorded it. */
  now?: string
  /** Every time it ended or broke down, oldest first. */
  stops?: FloorStop[]
}

/** One handover to a room. */
export type FloorMove = {
  /** The room it came from. Left out: it came in from outside. */
  from?: string
  to: string
  sentAt: DateValue
  /** Set this only when the room confirmed that it got the work. */
  arrivedAt?: DateValue
  startedAt?: DateValue
  /** The agent that picked it up. */
  agent?: string
}

export type FloorDoubt = {
  /** What nobody could verify, such as "Whether the lock in the photo is the insured one". */
  text: string
  since?: DateValue
  /** When somebody checked it. */
  checkedAt?: DateValue
}

export type FloorWork = {
  id: string
  title: string
  /** Every handover so far, oldest first. The last one says where the work is. */
  moves: FloorMove[]
  finishedAt?: DateValue
  /** A plain text has no time, so it shows at every moment of the day. */
  unchecked?: (string | FloorDoubt)[]
}

export type StuckType =
  | "needs-you"
  /** It was sent to a room that is not in the list. */
  | "gone"
  /** The agent that has it stopped, or no agent in the room runs. */
  | "stopped"
  /** It was sent, but the room never confirmed it. */
  | "lost"
  /** Two rooms keep passing it back and forth. */
  | "circling"
  | "waiting"
  | "slow"

export type FloorPlace = {
  work: FloorWork
  move: FloorMove
  /** Which handover this is. */
  index: number
  state: "moving" | "waiting" | "working" | "finished"
  since: Date | null
  stuck: StuckType | null
  doubts: { text: string; undated: boolean }[]
}

/** One room where work is stuck, for one reason. */
export type FloorJam = {
  room: FloorRoom
  type: StuckType
  /** Longest wait first. For a queue this is the whole queue, also what has not waited too long yet. */
  places: FloorPlace[]
  /** The agent that stopped, when one agent is the reason. */
  agent?: FloorAgent
  /** Every agent in this room that is stopped now, also when others still work. Often this is why a pile grows. */
  down: { agent: FloorAgent; stop: FloorStop }[]
  /** When this began, as far as the times say. For a room with a stopped agent, that is when it stopped. */
  began: Date | null
}

export type FloorReading = {
  clock: Date
  /** Your rooms, and any that work was sent to but that you did not list. */
  rooms: FloorRoom[]
  places: FloorPlace[]
  jams: FloorJam[]
  unchecked: FloorPlace[]
  /** Ids of agents that are stopped at this time, with the stop. */
  stopped: Map<string, FloorStop>
  /** Work without any usable time. It can't be placed in the past, so it is left out there. */
  undated: number
}

export type FloorOptions = {
  now?: Date
  /** The moment to look at. Left out: now. */
  at?: Date
  /** The last time you heard from the server. Nothing after that is judged. */
  heardUntil?: DateValue
  /** Seconds until an unconfirmed handover counts as lost. Defaults to 120. */
  arriveLimit?: number
  /** Handovers of the same work between the same two rooms that count as going in circles. Defaults to 4. */
  circleLimit?: number
}

export const waitLimitOf = (room: FloorRoom) => room.waitLimit ?? 900
export const workLimitOf = (room: FloorRoom) => room.workLimit ?? 1800

const age = (place: FloorPlace) => place.since?.getTime() ?? 0

/** The stop an agent is in at a moment, if any. */
function stopAt(agent: FloorAgent, clock: Date) {
  return agent.stops?.findLast((stop) => {
    const [at, until] = [toDate(stop.at), toDate(stop.until)]
    return (at === null || at <= clock) && (until === null || until > clock)
  })
}

/** Where every piece of work is at one moment, and what is stuck. */
export function readFloor(listed: FloorRoom[], agents: FloorAgent[], work: FloorWork[], options: FloorOptions = {}): FloorReading {
  const now = options.now ?? new Date()
  const heard = toDate(options.heardUntil)
  const latest = heard && heard < now ? heard : now
  const past = options.at !== undefined && options.at < latest
  const clock = past ? options.at! : latest
  /** In the present, a broken time still counts as "it happened". In the past nobody can say if it had. */
  const happened = (value: DateValue | undefined) => {
    if (value === undefined) return false
    const date = toDate(value)
    return date ? !past || date <= clock : !past
  }

  const rooms = new Map(listed.map((room) => [room.id, room]))
  const stopped = new Map(agents.flatMap((agent) => {
    const stop = stopAt(agent, clock)
    return stop ? [[agent.id, stop] as const] : []
  }))
  const staff = new Map<string, FloorAgent[]>()
  for (const agent of agents) staff.set(agent.room, [...(staff.get(agent.room) ?? []), agent])

  let undated = 0
  const places = work.flatMap((item): FloorPlace[] => {
    if (past && item.moves.length > 0 && !item.moves.some((move) => toDate(move.sentAt))) {
      undated++
      return []
    }
    const index = item.moves.findLastIndex((move) => happened(move.sentAt))
    const move = item.moves[index]
    if (!move) return []
    const [state, time] = happened(item.finishedAt)
      ? (["finished", item.finishedAt] as const)
      : happened(move.startedAt)
        ? (["working", move.startedAt] as const)
        : happened(move.arrivedAt)
          ? (["waiting", move.arrivedAt] as const)
          : (["moving", move.sentAt] as const)
    const since = toDate(time)
    const doubts = (item.unchecked ?? []).flatMap((doubt) => {
      if (typeof doubt === "string") return [{ text: doubt, undated: true }]
      if (happened(doubt.checkedAt) || (doubt.since !== undefined && !happened(doubt.since))) return []
      return [{ text: doubt.text, undated: toDate(doubt.since) === null }]
    })

    const room = rooms.get(move.to)
    const over = (limit: number) => since !== null && (clock.getTime() - since.getTime()) / 1000 > limit
    const crew = staff.get(move.to) ?? []
    const passes = item.moves.slice(0, index + 1).filter(({ from, to }) => (from === move.from && to === move.to) || (from === move.to && to === move.from)).length
    const why = (): StuckType | null => {
      if (state === "finished") return null
      if (!room) return "gone"
      if (state === "moving") return over(options.arriveLimit ?? 120) ? "lost" : null
      if (room.id === YOU) return "needs-you"
      if (state === "working" && move.agent !== undefined && stopped.has(move.agent)) return "stopped"
      if (crew.length > 0 && crew.every((agent) => stopped.has(agent.id))) return "stopped"
      if (move.from !== undefined && passes >= (options.circleLimit ?? 4)) return "circling"
      if (state === "waiting") return over(waitLimitOf(room)) ? "waiting" : null
      return over(workLimitOf(room)) ? "slow" : null
    }
    return [{ work: item, move, index, state, since, stuck: why(), doubts }]
  })

  for (const { move } of places) if (!rooms.has(move.to)) rooms.set(move.to, { id: move.to, name: move.to })

  const jams = new Map<string, FloorJam>()
  for (const place of places.filter((item) => item.stuck).sort((a, b) => age(a) - age(b))) {
    const type = place.stuck!
    const holder = type === "stopped" && place.state === "working" ? place.move.agent : undefined
    const key = JSON.stringify([place.move.to, type, holder ?? null])
    const jam = jams.get(key)
    if (jam) {
      jam.places.push(place)
      continue
    }
    const crew = staff.get(place.move.to) ?? []
    const agent = holder === undefined ? undefined : agents.find((item) => item.id === holder)
    const down = crew.flatMap((one) => (stopped.has(one.id) ? [{ agent: one, stop: stopped.get(one.id)! }] : []))
    const causes = type === "stopped" || type === "waiting" ? down.filter((one) => !agent || one.agent === agent) : []
    const began = [...causes.flatMap(({ stop }) => toDate(stop.at) ?? []), ...(place.since && type !== "stopped" ? [place.since] : [])]
    jams.set(key, {
      room: rooms.get(place.move.to)!,
      type,
      places: [place],
      agent,
      down,
      began: began.length > 0 ? new Date(Math.min(...began.map(Number))) : null,
    })
  }
  for (const jam of jams.values()) {
    if (jam.type !== "waiting") continue
    jam.places = places
      .filter(({ move, state, stuck }) => move.to === jam.room.id && state === "waiting" && (!stuck || stuck === "waiting"))
      .sort((a, b) => age(a) - age(b))
  }

  return {
    clock,
    rooms: [...rooms.values()],
    places,
    jams: [...jams.values()].sort(
      (a, b) => Number(b.type === "needs-you") - Number(a.type === "needs-you") || b.places.length - a.places.length || age(a.places[0]!) - age(b.places[0]!)
    ),
    unchecked: places.filter((place) => place.doubts.length > 0),
    stopped,
    undated,
  }
}

/** The first time anything happened. */
export function firstTime(work: FloorWork[]): Date | null {
  const times = work.flatMap((item) => item.moves.flatMap((move) => toDate(move.sentAt)?.getTime() ?? []))
  return times.length > 0 ? new Date(times.reduce((a, b) => Math.min(a, b))) : null
}

export type FloorLoad = { at: Date; waiting: number; stuck: number }

/** How much work was waiting, and how much was stuck, through the day. */
export function readDay(rooms: FloorRoom[], agents: FloorAgent[], work: FloorWork[], from: Date, to: Date, count: number, options: FloorOptions = {}): FloorLoad[] {
  const span = to.getTime() - from.getTime()
  if (span <= 0) return []
  return Array.from({ length: count }, (_, index) => {
    const at = new Date(from.getTime() + (span * (index + 1)) / count)
    const { places } = readFloor(rooms, agents, work, { ...options, now: to, at })
    const stuck = places.filter((place) => place.stuck).length
    return { at, stuck, waiting: places.filter((place) => !place.stuck && place.state === "waiting").length }
  })
}

export type FloorVisit = { move: FloorMove; waited: number | null; worked: number | null; open: boolean }

/** How long a piece of work waited and was worked on in each room, up to a moment. Null means that nobody recorded it. */
export function readVisits(place: FloorPlace, clock: Date): FloorVisit[] {
  return place.work.moves.slice(0, place.index + 1).map((move, index) => {
    const last = index === place.index
    const left = last ? (place.state === "finished" ? toDate(place.work.finishedAt) : clock) : toDate(place.work.moves[index + 1]!.sentAt)
    const [arrived, started] = [toDate(move.arrivedAt), toDate(move.startedAt)].map((date) => (date && date <= clock ? date : null))
    const span = (a: Date | null | undefined, b: Date | null | undefined) => (a && b ? Math.max(0, (b.getTime() - a.getTime()) / 1000) : null)
    return { move, waited: span(arrived, started ?? left), worked: span(started, left), open: last && place.state !== "finished" }
  })
}

/** 5400 becomes "1 hr 30 min". */
export function formatSpan(seconds: number) {
  if (seconds < 60) return `${Math.max(0, Math.round(seconds))}s`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} min`
  const rest = minutes % 60
  return `${Math.floor(minutes / 60)} hr${rest ? ` ${rest} min` : ""}`
}
