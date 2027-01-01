// The station: where the halls are, and how people walk through them. No React and no canvas in here.
//
// Everything is measured along the way through the station (`a`) and across it (`b`), so the same station can lie
// on its side on a wide screen and stand upright on a phone.
//
// Where someone belongs always comes from the results. Walking only decides how they get there.

import { placeAt, type Crowd, type CrowdPerson, type CrowdPlace } from "@/registry/default/lib/crowd-test/crowd"

export type Spot = { a: number; b: number }
type Span = { from: number; to: number }

export type Floor = {
  upright: boolean
  /** Along and across, in pixels. */
  length: number
  breadth: number
  /** One for each step, and the way out as the last one. */
  halls: Span[]
  /** Where people walk. */
  lane: Span
  /** The openings in the walls. */
  gate: { at: number; half: number }
  /** Where those who get stuck are left standing. */
  pool: Span
  /** The way to a person of your team. */
  corridor: Span
  /** How much room one person needs. */
  size: number
  /** For each hall, where to stand: the first ones next to the wall they couldn't get past. */
  piles: Spot[][]
  laneSpots: Spot[][]
}

/** Room before the first wall and after the last one, so you see people come in and leave. */
const outside = (upright: boolean) => (upright ? 12 : 30)

function lattice(from: Spot, to: Spot, gap: number): Spot[] {
  const spots: Spot[] = []
  for (let row = 0, b = from.b; b <= to.b; row++, b += gap * 0.87)
    for (let a = to.a - (row % 2) * gap * 0.5; a >= from.a; a -= gap) spots.push({ a, b })
  return spots
}

export function planFloor(options: { width: number; height: number; upright: boolean; steps: number; biggestPile: number }): Floor {
  const { width, height, upright, steps, biggestPile } = options
  const length = upright ? height : width
  const breadth = upright ? width : height
  const entrance = outside(upright)
  const hallLength = (length - entrance * 2) / (steps + 1)
  const laneEnd = breadth * (upright ? 0.34 : 0.32)
  const pool = { from: laneEnd, to: breadth - Math.min(34, breadth * 0.12) }
  // On a phone the name of the hall stands in a corner of the pool.
  const sign = upright ? { a: 28, b: Math.min(130, (pool.to - pool.from) * 0.7) } : { a: 0, b: 0 }
  const area = Math.max(1, (hallLength - 8) * (pool.to - pool.from - 8) - sign.a * sign.b)
  const size = Math.max(3, Math.min(upright ? 13 : 20, Math.sqrt((area * 0.72) / (0.87 * Math.max(1, biggestPile)))))
  const halls = Array.from({ length: steps + 1 }, (_, index) => ({ from: entrance + index * hallLength, to: entrance + (index + 1) * hallLength }))
  const middle = pool.from + (pool.to - pool.from) * 0.52

  return {
    upright,
    length,
    breadth,
    halls,
    lane: { from: 0, to: laneEnd },
    gate: { at: laneEnd * 0.5, half: Math.max(9, Math.min(17, laneEnd * 0.17)) },
    pool,
    corridor: { from: pool.to, to: breadth },
    size,
    piles: halls.map((hall) => {
      const spots = lattice({ a: hall.from + size * 0.6, b: pool.from + size * 0.6 }, { a: hall.to - size * 0.75, b: pool.to - size * 0.6 }, size)
      const far = ({ a, b }: Spot) => Math.hypot(hall.to - a, b - middle) + (a < hall.from + sign.a && b < pool.from + sign.b ? 1000 : 0)
      return spots.sort((x, y) => far(x) - far(y))
    }),
    laneSpots: halls.map((hall) => lattice({ a: hall.from + size * 1.4, b: size }, { a: hall.to - size * 1.6, b: laneEnd - size * 0.8 }, size * 1.35)),
  }
}

/** From the station to the screen. */
export const toScreen = (floor: Floor, { a, b }: Spot) => (floor.upright ? { x: b, y: a } : { x: a, y: b })
export const fromScreen = (floor: Floor, { x, y }: { x: number; y: number }): Spot => (floor.upright ? { a: y, b: x } : { a: x, b: y })

/** Where the door to your team is, along the hall. */
export function doorOf(floor: Floor, hall: number) {
  const { from, to } = floor.halls[hall]!
  return from + (to - from) * 0.24
}
export const doorHalf = 10

/** The middle of a pile's edge, where a line can point at it without covering anybody. */
export function pileEdge(floor: Floor, hall: number, people: number): Spot {
  const middle = floor.pool.from + (floor.pool.to - floor.pool.from) * 0.52
  const radius = Math.sqrt((2 * 0.87 * people) / Math.PI) * floor.size
  return { a: floor.halls[hall]!.to - Math.min(radius * 0.4, 30) - 6, b: Math.min(floor.pool.to - 6, middle + radius + 4) }
}

const OUTSIDE = -1
const CORRIDOR = -2
const GONE = -3

export type Walker = Spot & {
  id: string
  person: CrowdPerson
  /** Their place in the pile, if they are left standing. */
  rank: number
  /** Where the results say they are. On screen they may still be on the way there. */
  place: CrowdPlace
  /** The hall they are in on screen, or one of the numbers above. */
  hall: number
  /** Speed along and across. */
  va: number
  vb: number
  heading: number
  /** How far they walked, which moves the feet. */
  walked: number
  settled: boolean
  /** From 0, not there, to 1. */
  shown: number
  /** A fixed number between 0 and 1 for each person, so they don't all walk the same way. */
  own: number
  laneSpot: number
  /** Seconds since they were sent somewhere else. */
  since: number
}

function numberOf(id: string) {
  let hash = 2166136261
  for (let index = 0; index < id.length; index++) hash = Math.imul(hash ^ id.charCodeAt(index), 16777619)
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507)
  return ((hash ^ (hash >>> 13)) >>> 0) / 4294967296
}

const samePlace = (x: CrowdPlace, y: CrowdPlace) => x.type === y.type && ("hall" in x ? x.hall : 0) === ("hall" in y ? y.hall : 0)
const within = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

/** With more people than about this, only some of them are drawn. The numbers still count everyone. */
export const mostWalkers = 1500
export const drawnShare = (crowd: Crowd) => Math.min(1, mostWalkers / Math.max(1, crowd.people.length))

export class CrowdWalk {
  floor: Floor
  walkers: Walker[] = []
  private known = new Map<string, Walker>()
  private grid = new Map<number, Walker[]>()

  constructor(floor: Floor) {
    this.floor = floor
  }

  /** Takes over new results. Whoever is already in the station goes on from where they are. */
  load(crowd: Crowd) {
    const share = drawnShare(crowd)
    const next = new Map<string, Walker>()
    for (const person of crowd.people) {
      // The same share of every pile, and at least one of each, so a large run looks the same as a small one.
      const rank = Math.ceil(person.rank * share)
      if (Math.ceil((person.rank + 1) * share) === rank) continue
      const { id } = person.customer
      const own = numberOf(id)
      const walker: Walker = this.known.get(id) ?? {
        id, person, own, rank: 0, a: 0, b: 0, place: { type: "outside" }, hall: OUTSIDE, va: 0, vb: 0, heading: 0,
        walked: own * 10, settled: false, shown: 0, laneSpot: 0, since: 0,
      }
      walker.person = person
      walker.rank = rank
      next.set(id, walker)
    }
    this.known = next
    this.walkers = [...next.values()]
  }

  find(id: string | undefined) {
    return id === undefined ? undefined : this.known.get(id)
  }

  /** Puts everyone where they belong at once, such as after a jump in time. */
  jump(time: number) {
    for (const walker of this.walkers) walker.place = placeAt(walker.person, time)
    for (const walker of this.walkers) {
      this.pickLaneSpot(walker)
      const goal = this.goalOf(walker)
      walker.va = walker.vb = walker.since = 0
      walker.shown = goal ? 1 : 0
      walker.settled = goal !== null
      walker.hall = goal ? this.hallOf(walker) : walker.place.type === "outside" ? OUTSIDE : GONE
      if (goal) Object.assign(walker, goal)
    }
  }

  private pickLaneSpot(walker: Walker) {
    const { place } = walker
    if (place.type !== "in") return
    const { length } = this.floor.laneSpots[place.hall]!
    const taken = new Set<number>()
    for (const other of this.walkers) if (other !== walker && other.place.type === "in" && other.place.hall === place.hall) taken.add(other.laneSpot)
    let spot = Math.floor(numberOf(`${walker.id} ${place.hall}`) * length)
    for (let tries = 0; tries < length && taken.has(spot); tries++) spot = (spot + 1) % length
    walker.laneSpot = spot
  }

  private hallOf({ place }: Walker) {
    return "hall" in place ? place.hall : this.floor.halls.length - 1
  }

  /** Where they stand in the end. Null for those who leave. */
  private goalOf(walker: Walker): Spot | null {
    const { floor } = this
    const { place, rank, own } = walker
    const hall = this.hallOf(walker)
    if (place.type === "in") return floor.laneSpots[hall]![walker.laneSpot] ?? { a: floor.halls[hall]!.from + 8, b: floor.gate.at }
    if (place.type !== "stuck" && place.type !== "unchecked") return null
    const spot = floor.piles[hall]![rank] ?? floor.piles[hall]!.at(-1) ?? { a: floor.halls[hall]!.to - 4, b: floor.pool.from + 4 }
    // Nobody stands exactly in line.
    return { a: spot.a - own * floor.size * 0.2, b: spot.b + (((own * 7) % 1) - 0.5) * floor.size * 0.24 }
  }

  /** The next point to walk to, on the way through the gates. */
  private nextPoint(walker: Walker, goal: Spot | null): Spot {
    const { floor } = this
    const target = this.hallOf(walker)
    const side = walker.own - 0.5
    if (walker.hall === CORRIDOR) return { a: floor.length + 20, b: (floor.corridor.from + floor.corridor.to) / 2 + side * 8 }
    if (walker.hall !== target) {
      const forward = target > walker.hall
      const wall = walker.hall === OUTSIDE ? floor.halls[0]!.from : forward ? floor.halls[walker.hall]!.to : floor.halls[walker.hall]!.from
      const through = Math.abs(walker.b - floor.gate.at) < floor.gate.half * 0.8
      return { a: wall + (forward ? 1 : -1) * (through ? 8 : -floor.size), b: floor.gate.at + side * floor.gate.half * 1.1 }
    }
    if (walker.place.type === "handed-over") {
      const door = doorOf(floor, target)
      const through = Math.abs(walker.a - door) < doorHalf * 0.7
      return { a: door + side * 6, b: floor.corridor.from + (through ? 9 : -8) }
    }
    return goal ?? { a: floor.length + 20, b: floor.gate.at + side * floor.gate.half }
  }

  /** `hurry` makes them walk faster when the run plays faster. */
  step(seconds: number, time: number, hurry = 1) {
    const { floor, grid } = this
    const cell = Math.max(4, floor.size)
    const key = (x: number, y: number) => (x + 8) * 4096 + y + 8
    grid.clear()
    for (const walker of this.walkers) {
      if (walker.shown <= 0) continue
      const at = key(Math.floor(walker.a / cell), Math.floor(walker.b / cell))
      const list = grid.get(at)
      if (list) list.push(walker)
      else grid.set(at, [walker])
    }
    const pace = (floor.halls[0]!.to - floor.halls[0]!.from) * hurry

    for (const walker of this.walkers) {
      const place = placeAt(walker.person, time)
      if (!samePlace(place, walker.place)) {
        walker.place = place
        walker.settled = false
        walker.since = 0
        this.pickLaneSpot(walker)
      }
      walker.since += seconds * hurry
      if (place.type === "outside") {
        walker.shown = Math.max(0, walker.shown - seconds * 3)
        if (walker.shown === 0) walker.hall = OUTSIDE
        continue
      }
      const leaves = place.type === "helped" || place.type === "handed-over"
      if (walker.hall === GONE && leaves) {
        // They walk on while they fade.
        walker.a += Math.max(0, walker.va) * seconds
        walker.shown = walker.a > floor.length + floor.size ? 0 : Math.max(0, walker.shown - seconds * 2.5)
        continue
      }
      const goal = this.goalOf(walker)
      if ((walker.hall === GONE || walker.hall === CORRIDOR) && goal) {
        // A corrected result brings them back.
        Object.assign(walker, goal, { hall: this.hallOf(walker), shown: 0, settled: true })
      } else if (walker.hall === OUTSIDE && walker.shown === 0) {
        walker.a = -floor.size * (0.5 + walker.own)
        walker.b = floor.gate.at + (walker.own - 0.5) * floor.gate.half
        walker.va = walker.vb = walker.heading = 0
      }
      walker.shown = Math.min(1, walker.shown + seconds * 4)

      const target = this.hallOf(walker)
      const point = this.nextPoint(walker, goal)
      let da = point.a - walker.a
      let db = point.b - walker.b
      const distance = Math.hypot(da, db)
      if (goal !== null && walker.hall === target && (walker.settled || distance < floor.size * 0.35)) {
        walker.settled = true
        const ease = Math.min(1, seconds * 7)
        walker.a += da * ease
        walker.b += db * ease
        walker.va = walker.vb = 0
        continue
      }
      walker.settled = false
      const behind = walker.hall >= 0 ? Math.abs(target - walker.hall) : walker.hall === CORRIDOR ? 1 : 0
      const speed = pace * (0.42 + walker.own * 0.22) * (1 + behind * 0.5)
      da /= distance || 1
      db /= distance || 1

      // Makes room for others, but not forever: nobody may be held up by the crowd itself.
      let pushA = 0
      let pushB = 0
      const patience = Math.max(0, 1 - walker.since / 9)
      const room = floor.size * 0.95
      const cellA = Math.floor(walker.a / cell)
      const cellB = Math.floor(walker.b / cell)
      for (let x = cellA - 1; x <= cellA + 1; x++)
        for (let y = cellB - 1; y <= cellB + 1; y++)
          for (const other of grid.get(key(x, y)) ?? []) {
            const apartA = walker.a - other.a
            const apartB = walker.b - other.b
            const apart = Math.hypot(apartA, apartB)
            if (other === walker || apart >= room || apart === 0) continue
            const push = 1 - apart / room
            pushA += (apartA / apart) * push
            pushB += (apartB / apart) * push
          }
      const turn = Math.min(1, seconds * 9)
      walker.va += ((da + pushA * patience) * speed - walker.va) * turn
      walker.vb += ((db + pushB * patience) * speed - walker.vb) * turn
      const now = Math.hypot(walker.va, walker.vb)
      const slow = Math.min(1, (speed * 1.4) / (now || 1))
      walker.va *= slow
      walker.vb *= slow
      walker.a += walker.va * seconds
      walker.b += walker.vb * seconds
      walker.walked += now * slow * seconds
      if (now > 2) {
        const swing = Math.atan2(walker.vb, walker.va) - walker.heading
        walker.heading += Math.atan2(Math.sin(swing), Math.cos(swing)) * Math.min(1, seconds * 10)
      }
      this.keepInside(walker, target)
    }
  }

  /** Walls are walls, except at a gate or a door. */
  private keepInside(walker: Walker, target: number) {
    const { floor } = this
    const edge = floor.size * 0.4
    if (walker.hall === CORRIDOR) {
      walker.b = within(walker.b, floor.corridor.from + edge, floor.corridor.to - edge)
      if (walker.a > floor.length) walker.hall = GONE
      return
    }
    if (walker.hall === OUTSIDE) {
      const half = floor.gate.half - edge
      walker.b = within(walker.b, floor.gate.at - half, floor.gate.at + half)
      if (walker.a > floor.halls[0]!.from) walker.hall = 0
      return
    }
    const last = floor.halls.length - 1
    const { from, to } = floor.halls[walker.hall]!
    const atGate = Math.abs(walker.b - floor.gate.at) < floor.gate.half
    const goesOn = atGate && (target > walker.hall || (walker.hall === last && walker.place.type === "helped"))
    const goesBack = atGate && target < walker.hall
    if (!goesOn) walker.a = Math.min(walker.a, to - edge)
    if (!goesBack) walker.a = Math.max(walker.a, from)
    walker.b = Math.max(edge, walker.b)

    if (walker.a > to) walker.hall = walker.hall === last ? GONE : walker.hall + 1
    else if (walker.a < from) walker.hall--
    else if (walker.b > floor.corridor.from - edge) {
      const atDoor = walker.place.type === "handed-over" && walker.hall === target && Math.abs(walker.a - doorOf(floor, target)) < doorHalf
      if (!atDoor) walker.b = floor.corridor.from - edge
      else if (walker.b > floor.corridor.from) walker.hall = CORRIDOR
    }
  }

  /** The person closest to a point, or nobody if they are all further away than `reach`. */
  nearest(point: Spot, reach: number, matches: (walker: Walker) => boolean = () => true) {
    let best: Walker | undefined
    let closest = reach
    for (const walker of this.walkers) {
      if (walker.shown < 0.3 || !matches(walker)) continue
      const distance = Math.hypot(walker.a - point.a, walker.b - point.b)
      if (distance < closest) [best, closest] = [walker, distance]
    }
    return best
  }
}
