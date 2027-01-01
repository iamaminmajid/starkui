// Where the floating cards go: next to the building, as close to their pile as they can, and never on top of anything.
import type { Flat } from "@/registry/default/lib/the-floor/model"

export const CARD = { width: 228, height: 104, gap: 12, margin: 16, distance: 26 }

export type CardSpot = { x: number; y: number; side: "left" | "right" }
export type CardRequest = { key: string; /** The pile, in pixels. */ x: number; y: number; height: number }
export type CardSpace = {
  width: number
  top: number
  bottom: number
  sides: ("left" | "right")[]
  /** Outlines in pixels that cards have to stay beside. */
  outlines: Flat[][]
}

/** How far an outline reaches to one side, between two heights. */
function reach(outline: Flat[], from: number, to: number, side: "left" | "right") {
  const pick = side === "left" ? Math.min : Math.max
  let best = side === "left" ? Infinity : -Infinity
  outline.forEach(([ax, ay], index) => {
    const [bx, by] = outline[(index + 1) % outline.length]!
    const [low, high] = [Math.max(from, Math.min(ay, by)), Math.min(to, Math.max(ay, by))]
    if (low > high) return
    for (const y of [low, high]) best = pick(best, ay === by ? pick(ax, bx) : ax + ((bx - ax) * (y - ay)) / (by - ay))
  })
  return best
}

/** Give the most important card first. Cards that don't fit are left out. */
export function placeCards(requests: CardRequest[], { width, top, bottom, sides, outlines }: CardSpace): Map<string, CardSpot> {
  const room = bottom - top
  const columns = new Map(sides.map((side) => [side, [] as CardRequest[]]))
  const free = (side: "left" | "right", height: number) =>
    columns.has(side) && columns.get(side)!.reduce((sum, card) => sum + card.height + CARD.gap, 0) + height <= room
  const all = outlines.flat().map(([x]) => x)
  const middle = all.length > 0 ? (Math.min(...all) + Math.max(...all)) / 2 : width / 2
  for (const card of requests) {
    const near = card.x < middle ? "left" : "right"
    const side = [near, near === "left" ? "right" : "left"].find((one) => free(one as "left" | "right", card.height)) as "left" | "right" | undefined
    if (side) columns.get(side)!.push(card)
  }

  const spots = new Map<string, CardSpot>()
  for (const [side, cards] of columns) {
    cards.sort((a, b) => a.y - b.y || a.x - b.x)
    const ys: number[] = []
    let next = top
    for (const card of cards) {
      const y = Math.max(next, card.y - card.height / 2)
      ys.push(y)
      next = y + card.height + CARD.gap
    }
    let limit = bottom
    for (let index = cards.length - 1; index >= 0; index--) {
      ys[index] = Math.min(ys[index]!, limit - cards[index]!.height)
      limit = ys[index]! - CARD.gap
    }
    cards.forEach((card, index) => {
      const y = ys[index]!
      const edges = outlines.map((outline) => reach(outline, y - CARD.gap, y + card.height + CARD.gap, side)).filter(Number.isFinite)
      const x =
        side === "left"
          ? Math.max(CARD.margin, Math.min(...edges, card.x) - CARD.distance - CARD.width)
          : Math.min(width - CARD.margin - CARD.width, Math.max(...edges, card.x) + CARD.distance)
      spots.set(card.key, { x, y, side })
    })
  }
  return spots
}
