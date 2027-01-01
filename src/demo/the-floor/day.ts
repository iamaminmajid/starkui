// Made-up data: a day in an office that handles bike insurance claims. Nothing here is a real person or a real claim.
// It is a small simulation, so the piles are caused by something: one agent stops at 13:08, and work keeps coming in.
import { YOU, type FloorAgent, type FloorDoubt, type FloorMove, type FloorRoom, type FloorWork } from "@/registry/default/lib/the-floor/floor"

export const rooms: FloorRoom[] = [
  { id: "post", name: "Post room", waitLimit: 900 },
  { id: "records", name: "Records", waitLimit: 1200 },
  { id: "photos", name: "Photo check", waitLimit: 1500, workLimit: 2400 },
  { id: "estimates", name: "Estimates", waitLimit: 1200 },
  { id: "decisions", name: "Decisions", waitLimit: 1200 },
  { id: YOU, name: "Your office" },
  { id: "payments", name: "Payments", waitLimit: 1200 },
  { id: "letters", name: "Letters", waitLimit: 1200 },
]

const team: FloorAgent[] = [
  { id: "post-1", name: "Post reader", room: "post" },
  { id: "records-1", name: "Policy finder", room: "records" },
  { id: "records-2", name: "History finder", room: "records" },
  { id: "photos-1", name: "Photo reader 1", room: "photos" },
  { id: "photos-2", name: "Photo reader 2", room: "photos" },
  { id: "estimates-1", name: "Repair prices", room: "estimates" },
  { id: "estimates-2", name: "Bike values", room: "estimates" },
  { id: "decisions-1", name: "Claim decider", room: "decisions" },
  { id: "payments-1", name: "Payer", room: "payments" },
  { id: "letters-1", name: "Letter writer", room: "letters" },
]

const effort: Record<string, [number, number]> = { post: [2, 4], records: [6, 12], photos: [9, 15], estimates: [6, 11], decisions: [2, 5], payments: [2, 5], letters: [3, 5] }
const people = ["Ida Sommer", "Otto Reis", "Mara Vogt", "Jan Brandt", "Eva Lorenz", "Deniz Kaya", "Nils Holm", "Clara Weiss", "Tom Adler", "Lea Fuchs", "Omar Said", "Pia Roth", "Finn Berg", "Rosa Klein", "Emil Hahn", "Yara Nasser", "Karl Busch", "Nora Lind"]
const causes = ["stolen bike", "bent frame", "stolen wheel", "broken fork", "crash damage", "stolen battery"]
const doubts = ["Whether the lock in the photo is the insured one", "If the frame number matches, because the photo is blurred", "Whether the receipt is for this bike", "If the damage is older than the policy"]

export type Office = {
  now: Date
  seed: number
  agents: FloorAgent[]
  work: FloorWork[]
  /** Minutes of work left, by the id of the work. */
  left: Record<string, number>
  untilNext: number
  number: number
}

const minutes = (count: number) => count * 60_000

function random(office: Office) {
  office.seed = (office.seed * 48271) % 2147483647
  return office.seed / 2147483647
}

function routeOf(number: number) {
  const large = number % 6 === 0
  return ["post", "records", ...(number % 4 === 3 ? [] : ["photos"]), "estimates", "decisions", ...(large ? [YOU] : []), "payments", "letters"]
}

const running = (agent: FloorAgent) => !agent.stops?.some((stop) => stop.until === undefined)

/** Lets time pass. `pace` is how many minutes of work get done in it. */
export function step(before: Office, now: Date, pace: number): Office {
  const office: Office = { ...before, now, work: [...before.work], left: { ...before.left } }
  const change = (index: number, move: Partial<FloorMove>, more: Partial<FloorWork> = {}) => {
    const item = office.work[index]!
    office.work[index] = { ...item, ...more, moves: [...item.moves.slice(0, -1), { ...item.moves.at(-1)!, ...move }] }
  }

  office.untilNext -= pace
  if (office.untilNext <= 0) {
    const number = office.number++
    office.untilNext = 4 + random(office) * 3
    const title = `${4400 + number}, ${causes[number % causes.length]}, ${people[(number * 5) % people.length]}`
    office.work.push({ id: `claim-${number}`, title, moves: [{ to: "post", sentAt: now }] })
  }

  office.work.forEach((item, index) => {
    if (item.finishedAt) return
    const move = item.moves.at(-1)!
    const number = Number(item.id.slice(6))
    if (!move.arrivedAt) {
      // One handover gets lost, and nobody notices.
      if (number === 29 && move.to === "letters" && item.moves.filter(({ to }) => to === "letters").length === 1) return
      if (now.getTime() > new Date(move.sentAt).getTime()) change(index, { arrivedAt: now })
      return
    }
    if (move.to === YOU || !move.startedAt) return
    if (!running(office.agents.find((agent) => agent.id === move.agent)!)) return
    office.left[item.id] = office.left[item.id]! - pace
    if (office.left[item.id]! > 0) return
    if (move.to === "photos" && number % 5 === 1) {
      const doubt: FloorDoubt = { text: doubts[number % doubts.length]!, since: now }
      office.work[index] = item = { ...item, unchecked: [doubt] }
    }
    const route = routeOf(number)
    const next = route[route.indexOf(move.to) + 1]
    office.work[index] = next ? { ...item, moves: [...item.moves, { from: move.to, to: next, sentAt: now }] } : { ...item, finishedAt: now }
  })

  for (const agent of office.agents) {
    if (!running(agent) || office.work.some((item) => !item.finishedAt && item.moves.at(-1)!.agent === agent.id)) continue
    const waiting = office.work.findIndex(({ moves, finishedAt }) => !finishedAt && moves.at(-1)!.to === agent.room && moves.at(-1)!.arrivedAt && !moves.at(-1)!.startedAt)
    if (waiting < 0) continue
    const [least, most] = effort[agent.room]!
    office.left[office.work[waiting]!.id] = least + random(office) * (most - least)
    change(waiting, { startedAt: now, agent: agent.id })
  }
  return office
}

const stopNote = "The photo service no longer accepts its key."

/** The day from 9:00 until 15:20. */
export function startOffice(): Office {
  const open = new Date("2026-12-29T09:00:00").getTime()
  let office: Office = { now: new Date(open), seed: 41, agents: team, work: [], left: {}, untilNext: 0, number: 1 }
  for (let minute = 0; minute <= 380; minute++) {
    const now = new Date(open + minutes(minute))
    // You worked through your own pile in the morning, and then left.
    if (minute === 150 || minute === 215) office = decideAll({ ...office, now })
    if (minute === 248) office = { ...office, agents: office.agents.map((agent) => (agent.id === "photos-2" ? { ...agent, stops: [{ at: now, note: stopNote }] } : agent)) }
    office = step(office, now, 1)
  }
  return office
}

/** You approve everything on your desk. */
export function decideAll(office: Office): Office {
  return {
    ...office,
    work: office.work.map((item) => {
      const last = item.moves.at(-1)!
      return item.finishedAt || last.to !== YOU || !last.arrivedAt ? item : { ...item, moves: [...item.moves, { from: YOU, to: "payments", sentAt: office.now }] }
    }),
  }
}

export function restart(office: Office, room: string): Office {
  return { ...office, agents: office.agents.map((agent) => (agent.room === room && !running(agent) ? { ...agent, stops: agent.stops!.map((stop) => ({ ...stop, until: stop.until ?? office.now })) } : agent)) }
}

/** Sends lost work again, from the room that had it last. */
export function sendAgain(office: Office, ids: string[]): Office {
  return {
    ...office,
    work: office.work.map((item) => {
      if (!ids.includes(item.id)) return item
      const { from, to } = item.moves.at(-1)!
      return { ...item, moves: [...item.moves, { from, to, sentAt: office.now }] }
    }),
  }
}
