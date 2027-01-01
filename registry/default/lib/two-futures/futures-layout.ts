// Where everything stands: the steps on both lines, the result each line ends in, and the card next to a step. In pixels.
export type Side = "left" | "right"
export type Spot = { x: number; y: number }

export const END = { width: 312, small: 268, margin: 20, gap: 16, top: 62, bottom: 16 }
/** Below this width the results stand under the lines instead of at their ends. */
export const WIDE = 860

export type FuturesLayout = {
  wide: boolean
  width: number
  height: number
  middle: number
  /** Room for one step. */
  step: number
  labels: boolean
  /** How far a line can move away from the middle. */
  reach: number
  end: { x: number; width: number; left: number; right: number; /** The most a result can be high. */ limit: number }
  /** Takes parts of a column too, for something that is on its way. */
  x: (column: number) => number
  y: (side: Side, column: number) => number
}

export type LayoutInput = {
  width: number
  height: number
  /** How far apart both lines are at each step, from 0 to 1. Null where they are one line. */
  apart: (number | null)[]
  forked: boolean
  /** How different the results are, for the narrow layout. */
  resultApart: number
  /** Real heights of the two results. */
  ends: { left: number; right: number }
}

export function layoutFutures({ width, height, apart, forked, resultApart, ends }: LayoutInput): FuturesLayout {
  const wide = width >= WIDE
  const count = apart.length
  const half = (from: number, reach: number) => apart.map((part) => (part === null || !forked ? 0 : from + part * (reach - from)))
  const make = (rest: Omit<FuturesLayout, "x" | "y">, halves: number[]): FuturesLayout => {
    const { step, end, middle } = rest
    const node = (column: number) => (column + 0.5) * step
    return {
      ...rest,
      x: (column) => {
        if (column >= count) return end.x
        const last = count - 1
        return column <= last ? node(column) : node(last) + (end.x - node(last)) * (column - last)
      },
      y: (side, column) => (column >= count ? end[side] : middle + (side === "left" ? -1 : 1) * (halves[column] ?? 0)),
    }
  }

  if (!wide) {
    const step = Math.max(34, width / (count + 1))
    const [middle, reach] = [96, 62]
    const by = forked ? 12 + resultApart * (reach - 12) : 0
    return make(
      { wide, width: step * (count + 1), height: 192, middle, step, labels: step >= 84, reach, end: { x: (count + 0.5) * step, width: 0, left: middle - by, right: middle + by, limit: 0 } },
      half(12, reach)
    )
  }

  const endWidth = width < 1120 ? END.small : END.width
  const x = width - END.margin - endWidth
  const room = height - END.top - END.bottom
  const limit = forked ? (room - END.gap) / 2 : room
  const [a, b] = [Math.min(ends.left, limit), Math.min(ends.right, limit)]
  // The bar floats below the lines, so they stand a little higher than the results.
  const middle = END.top + (height - END.top - 88) / 2
  // Two results share the height, so a short one doesn't leave a hole. A single one stands at its line.
  const top = forked ? END.top + Math.max(0, (room - a - END.gap - b) / 2) : Math.max(END.top, Math.min(height - END.bottom - a, middle - a / 2))
  const reach = Math.max(40, Math.min(170, middle - END.top - 76))
  return make(
    { wide, width, height, middle, step: (x - 36) / Math.max(1, count), labels: (x - 36) / Math.max(1, count) >= 84, reach, end: { x, width: endWidth, left: top + a / 2, right: top + a + END.gap + b / 2, limit } },
    half(20, reach)
  )
}

/** Puts a card outside of its step. Without room there, it goes next to the step, so the step stays in sight. */
export function placeBeside(node: Spot, outward: "up" | "down", card: { width: number; height: number }, area: { left: number; top: number; right: number; bottom: number }, away = 60): Spot {
  const keep = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))
  const y = keep(outward === "up" ? node.y - away - card.height : node.y + away, area.top, Math.max(area.top, area.bottom - card.height))
  const covers = y < node.y + 18 && y + card.height > node.y - 18
  if (!covers) return { x: keep(node.x - card.width / 2, area.left, area.right - card.width), y }
  const right = node.x + 30
  return { x: right + card.width <= area.right ? right : Math.max(area.left, node.x - 30 - card.width), y }
}
