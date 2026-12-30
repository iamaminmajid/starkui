// The shape of the paper building. One flat projection, no 3D engine: every face is a polygon, drawn from far to near.
// x runs along the front, y goes into the building, z goes up. The viewer stands in front, a little to the right.

export type Point = [x: number, y: number, z: number]
export type Flat = [x: number, y: number]
export type Bounds = { left: number; top: number; right: number; bottom: number }
export type Camera = { x: number; y: number; scale: number }

const turn = (22 * Math.PI) / 180
const tilt = (27 * Math.PI) / 180

export const ROOM = { width: 4, depth: 3.4, height: 2.5, slab: 0.56 }
/** The open strip in front of the rooms, where work is carried along. */
export const WALK = 1
export const LIFT = 1.5
const STOREY = ROOM.height + ROOM.slab
/** Desks that fit in a room. The rest is only counted. */
export const MAX_DESKS = 6
/** Sheets that are drawn in one pile. The label always has the full number. */
export const MAX_SHEETS = 40
export const SHEET = { width: 0.72, depth: 0.52, height: 0.09 }
/** A tall pile gets thinner sheets, so it never goes through the ceiling. */
export const sheetHeight = (count: number) => Math.min(SHEET.height, 1.7 / Math.max(1, Math.min(count, MAX_SHEETS)))

export const project = ([x, y, z]: Point): Flat => [
  x * Math.cos(turn) + y * Math.sin(turn),
  -(z * Math.cos(tilt) + (y * Math.cos(turn) - x * Math.sin(turn)) * Math.sin(tilt)),
]

/** How the front of the building runs on screen. */
export const front = {
  x: Math.cos(turn),
  up: Math.cos(tilt),
  angle: (Math.atan2(Math.sin(turn) * Math.sin(tilt), Math.cos(turn)) * 180) / Math.PI,
}

export const polygon = (...points: Point[]) => points.map((point) => project(point).map((n) => n.toFixed(3)).join(",")).join(" ")

/** The three sides of a box that can be seen. */
export function box([x, y, z]: Point, width: number, depth: number, height: number) {
  const [r, b, t] = [x + width, y + depth, z + height]
  return {
    top: polygon([x, y, t], [r, y, t], [r, b, t], [x, b, t]),
    front: polygon([x, y, z], [r, y, z], [r, y, t], [x, y, t]),
    side: polygon([r, y, z], [r, b, z], [r, b, t], [r, y, t]),
  }
}

export type Building = {
  columns: number
  storeys: number
  /** Where each room starts: its front left corner, on top of its floor. In the order the rooms were given. */
  rooms: Point[]
  bounds: Bounds
}

export function boundsOf(points: Point[]): Bounds {
  const flat = points.map(project)
  const [xs, ys] = [flat.map(([x]) => x), flat.map(([, y]) => y)]
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) }
}

const corners = ([x, y, z]: Point, width: number, depth: number, height: number): Point[] =>
  [x, x + width].flatMap((a) => [y, y + depth].flatMap((b) => [z, z + height].map((c): Point => [a, b, c])))

/** The first rooms are at the top. A storey that isn't full goes on the roof, so nothing hangs in the air. */
export function build(count: number, columns: number): Building {
  const storeys = Math.max(1, Math.ceil(count / columns))
  const short = count - (storeys - 1) * columns
  const rooms = Array.from({ length: count }, (_, index): Point => {
    const row = index < short ? 0 : 1 + Math.floor((index - short) / columns)
    const column = index < short ? index : (index - short) % columns
    return [column * ROOM.width, 0, (storeys - 1 - row) * STOREY]
  })
  const width = (storeys > 1 ? columns : Math.max(1, count)) * ROOM.width
  const start = -LIFT
  return {
    columns,
    storeys,
    rooms,
    bounds: boundsOf([
      ...corners([start - 0.7, -0.9, -ROOM.slab - 0.1], width - start + 1.3, ROOM.depth + 1.5, 0),
      ...corners([start, 0, 0], short * ROOM.width - start, ROOM.depth, storeys * STOREY - ROOM.slab),
      ...corners([start, 0, 0], width - start, ROOM.depth, Math.max(1, storeys - 1) * STOREY - (storeys > 1 ? 0 : ROOM.slab)),
    ]),
  }
}

export function fit(bounds: Bounds, width: number, height: number, padding = 0): Camera {
  const scale = Math.max(1, Math.min((width - padding * 2) / (bounds.right - bounds.left), (height - padding * 2) / (bounds.bottom - bounds.top)))
  return { scale, x: (bounds.left + bounds.right) / 2, y: (bounds.top + bounds.bottom) / 2 }
}

/** Picks the number of rooms side by side that shows them the largest. A phone gets a tower. */
export function planBuilding(count: number, width: number, maxHeight: number): { building: Building; height: number } {
  const options = Array.from({ length: Math.min(6, Math.max(1, count)) }, (_, index) => build(count, index + 1))
  const scaleOf = ({ bounds }: Building) => fit(bounds, width, maxHeight).scale
  const building = options.reduce((best, next) => (scaleOf(next) > scaleOf(best) + 0.01 ? next : best))
  const { bounds } = building
  return { building, height: Math.ceil(Math.min(maxHeight, (bounds.bottom - bounds.top) * scaleOf(building))) }
}

export type Desk = { at: Point; width: number; person: Point }

/** Desks in a room, seen from its front left corner. */
export function placeDesks([x, , z]: Point, agents: number): Desk[] {
  const shown = Math.min(agents, MAX_DESKS)
  const rows = shown > 3 ? 2 : 1
  const perRow = Math.ceil(shown / rows)
  const width = perRow > 2 ? 0.66 : 0.95
  const centers = perRow === 1 ? [2.3] : perRow === 2 ? [1.8, 3.05] : [1.55, 2.4, 3.25]
  return Array.from({ length: shown }, (_, index) => {
    const y = rows === 1 ? 1.7 : index < perRow ? 2.45 : 1.25
    const center = x + centers[index % perRow]!
    return { width, at: [center - width / 2, y, z], person: [center, y + 0.68, z] }
  })
}

/** Where waiting work piles up. */
export const pileAt = ([x, , z]: Point): Point => [x + 0.3, 1.25, z]
/** Where work lies that nobody took in. */
export const doorAt = ([x, , z]: Point, index = 0): Point => [x + 0.7 + (index % 4) * 0.85, 0.5, z]

const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/** The way through the building: along the front, and up or down in the lift. */
export function walkBetween(from: Point | null, to: Point): Point[] {
  const y = 0.5
  const start: Point[] = from ? [[from[0] + 1.6, 1.35, from[2]], [from[0] + 1.3, y, from[2]]] : [[-LIFT / 2, -0.8, -ROOM.slab], [-LIFT / 2, y, -ROOM.slab]]
  const floor = from?.[2] ?? -ROOM.slab
  const lift: Point[] = floor === to[2] ? [] : [[-LIFT / 2, y, floor], [-LIFT / 2, y, to[2]]]
  return [...start, ...lift, [to[0] + 0.7, y, to[2]], [to[0] + 0.66, 1.15, to[2]]].filter(
    (point, index, all) => index === 0 || distance(point as Point, all[index - 1] as Point) > 0.001
  ) as Point[]
}

/** The point at a part of the way, from 0 to 1. */
export function pointOn(path: Point[], part: number): Point {
  const lengths = path.slice(1).map((point, index) => distance(path[index]!, point))
  let left = Math.min(1, Math.max(0, part)) * lengths.reduce((a, b) => a + b, 0)
  for (const [index, length] of lengths.entries()) {
    if (left > length) {
      left -= length
      continue
    }
    const [a, b] = [path[index]!, path[index + 1]!]
    const t = length === 0 ? 0 : left / length
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
  }
  return path.at(-1)!
}

export const roomBounds = ([x, y, z]: Point) => boundsOf(corners([x, y, z - ROOM.slab], ROOM.width, ROOM.depth, STOREY))
export const deskBounds = ({ at: [x, y, z], width }: Desk) => boundsOf(corners([x - 0.5, y - 0.4, z - 0.1], width + 1, 1.4, 1.5))

/** The outline of some points on screen, without the points inside. */
function hull(points: Flat[]): Flat[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const half = (list: Flat[]) => {
    const line: Flat[] = []
    for (const point of list) {
      while (line.length > 1) {
        const [a, b] = [line.at(-2)!, line.at(-1)!]
        if ((b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0]) > 0) break
        line.pop()
      }
      line.push(point)
    }
    return line.slice(0, -1)
  }
  return [...half(sorted), ...half(sorted.reverse())]
}

export const roomOutline = ([x, y, z]: Point) => hull(corners([x, y, z - ROOM.slab], ROOM.width, ROOM.depth, STOREY).map(project))
export const deskOutline = ({ at: [x, y, z], width }: Desk) => hull(corners([x - 0.15, y - 0.2, z], width + 0.3, 1.1, 1.3).map(project))
/** Everything that stands on the ground: the rooms, the lift and the plate below them. */
export function buildingOutlines({ rooms, storeys }: Building): Flat[][] {
  const right = Math.max(0, ...rooms.map(([x]) => x)) + ROOM.width
  return [
    ...rooms.map(roomOutline),
    hull(corners([-LIFT, 0, -ROOM.slab], LIFT, WALK, (storeys - 1) * STOREY + ROOM.height * 0.55 + ROOM.slab).map(project)),
    hull(corners([-LIFT - 0.6, -0.9, -ROOM.slab - 0.1], right + LIFT + 1.1, ROOM.depth + 1.4, 0.1).map(project)),
  ]
}
