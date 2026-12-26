// The rails that requests travel on. The same points draw the line and move the request, so they always match.

export type Point = { x: number; y: number }

/** The line every way shares: across when places sit side by side, down when they sit below each other. */
export type Rail = { across: boolean; at: number }

/** The corners on the way from one point to another, over the shared line. */
export function corners(from: Point, to: Point, rail: Rail): Point[] {
  return rail.across
    ? [from, { x: from.x, y: rail.at }, { x: to.x, y: rail.at }, to]
    : [from, { x: rail.at, y: from.y }, { x: rail.at, y: to.y }, to]
}

const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y)

const toward = (from: Point, to: Point, length: number): Point => {
  const total = distance(from, to)
  return { x: from.x + ((to.x - from.x) * length) / total, y: from.y + ((to.y - from.y) * length) / total }
}

/** Rounds the corners. Returns points close enough together to look like a curve. */
export function roundCorners(points: Point[], radius = 10): Point[] {
  const path = points.filter((point, index) => index === 0 || distance(point, points[index - 1]!) > 0.5)
  return path.flatMap((point, index) => {
    const [before, after] = [path[index - 1], path[index + 1]]
    if (!before || !after) return [point]
    const size = Math.min(radius, distance(before, point) / 2, distance(point, after) / 2)
    const [start, end] = [toward(point, before, size), toward(point, after, size)]
    return [0, 0.25, 0.5, 0.75, 1].map((t) => ({
      x: (1 - t) ** 2 * start.x + 2 * t * (1 - t) * point.x + t ** 2 * end.x,
      y: (1 - t) ** 2 * start.y + 2 * t * (1 - t) * point.y + t ** 2 * end.y,
    }))
  })
}

export const toPath = (points: Point[]) =>
  points.map(({ x, y }, index) => `${index ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("")

/** The points as steps of an animation that ends where the element already is, at an even speed. */
export function toKeyframes(points: Point[]): { length: number; frames: { translate: string; offset: number }[] } {
  const end = points.at(-1)
  if (!end) return { length: 0, frames: [] }
  let length = 0
  const lengths = points.map((point, index) => (length += index ? distance(points[index - 1]!, point) : 0))
  if (length === 0) return { length, frames: [] }
  return {
    length,
    frames: points.map((point, index) => ({
      translate: `${(point.x - end.x).toFixed(1)}px ${(point.y - end.y).toFixed(1)}px`,
      offset: Math.min(1, lengths[index]! / length),
    })),
  }
}
