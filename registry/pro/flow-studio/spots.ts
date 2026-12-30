// Finds a free place for a floating card: close to what it is about, and on top of as little as possible.
export type Rect = { x: number; y: number; width: number; height: number }

const across = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y))
export const grow = (rect: Rect, by: number): Rect => ({ x: rect.x - by, y: rect.y - by, width: rect.width + by * 2, height: rect.height + by * 2 })
const apart = (a: Rect, b: Rect) => Math.hypot(Math.max(0, b.x - a.x - a.width, a.x - b.x - b.width), Math.max(0, b.y - a.y - a.height, a.y - b.y - b.height))

export type Space = {
  /** The card may not leave this. */
  inside: Rect
  /** What it should not cover. A higher weight matters more. */
  avoid: { rect: Rect; weight: number }[]
}

/** `covered` is the part of the card that lies on something, weighted. 0 is a free place. `pull` says how much being close matters. */
export function findSpot(size: { width: number; height: number }, near: Rect, { inside, avoid }: Space, pull = 2, step = 14): { x: number; y: number; covered: number } {
  const area = size.width * size.height
  const own = grow(near, 14)
  const reach = Math.hypot(inside.width, inside.height)
  const [right, bottom] = [Math.max(inside.x, inside.x + inside.width - size.width), Math.max(inside.y, inside.y + inside.height - size.height)]
  let best = { x: inside.x, y: inside.y, covered: Infinity }
  let lowest = Infinity
  for (let x = inside.x; ; x = Math.min(right, x + step)) {
    for (let y = inside.y; ; y = Math.min(bottom, y + step)) {
      const card = { x, y, ...size }
      const covered = avoid.reduce((sum, one) => sum + (one.weight * across(card, one.rect)) / area, 0)
      const score = covered + (across(card, own) / area) * 50 + (apart(card, near) / reach) * pull + (Math.abs(y + size.height / 2 - near.y - near.height / 2) / reach) * 0.4
      if (score < lowest - 1e-9) {
        lowest = score
        best = { x, y, covered }
      }
      if (y >= bottom) break
    }
    if (x >= right) break
  }
  return best
}
