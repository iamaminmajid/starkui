// Places the agents of the fleet overview. No React and no measuring of the page, so it can be tested on its own.
// Every agent sits among the helpers it started, and a ring holds them together. Rings hold rings.

import type { FleetNode } from "@/registry/default/lib/fleet-overview"

export type Circle = { x: number; y: number; r: number }

export type FleetSpot = {
  /** The agent with all its helpers. The same as `core` when it has none. */
  ring: Circle
  /** The agent itself. */
  core: Circle
}

export type FleetLayout = {
  spots: Map<string, FleetSpot>
  height: number
}

const GAP = 2.5
const PADDING = 4
/** An agent with helpers is a rounded square. Its corners reach out a little further than a circle would. */
const CORNER = 1.12
export const LABEL_HEIGHT = 40
const ROW_GAP = 20

/** The smallest circle around all circles, or as good as. It moves towards the farthest one in smaller and smaller steps. */
export function enclose(circles: Circle[]): Circle {
  let x = 0
  let y = 0
  const reach = (circle: Circle) => Math.hypot(circle.x - x, circle.y - y) + circle.r
  for (let step = 0.5; step > 0.0005; step *= 0.94) {
    const far = circles.reduce((a, b) => (reach(b) > reach(a) ? b : a))
    x += (far.x - x) * step
    y += (far.y - y) * step
  }
  return { x, y, r: Math.max(...circles.map(reach)) }
}

/**
 * Puts circles next to each other in the order they came, each as close to the first one and to the middle of all as it can get.
 * A new one at the end never moves the ones before it, so the picture stays calm while agents start helpers.
 */
export function pack(radii: number[]): Circle[] {
  const placed: Circle[] = []
  for (const r of radii) {
    if (placed.length === 0) {
      placed.push({ x: 0, y: 0, r })
      continue
    }
    if (placed.length === 1) {
      const reach = placed[0]!.r + GAP + r
      placed.push({ x: reach * 0.87, y: -reach * 0.5, r })
      continue
    }
    const middle = enclose(placed)
    let best: Circle | null = null
    let bestDistance = Infinity
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i]!
        const b = placed[j]!
        const dx = b.x - a.x
        const dy = b.y - a.y
        const between = Math.hypot(dx, dy)
        const fromA = a.r + r + GAP
        const fromB = b.r + r + GAP
        if (between > fromA + fromB || between === 0) continue
        // The two places where the new circle touches both.
        const along = (fromA ** 2 - fromB ** 2 + between ** 2) / (2 * between)
        const aside = Math.sqrt(Math.max(0, fromA ** 2 - along ** 2))
        for (const side of [1, -1]) {
          const x = a.x + (along * dx + side * aside * -dy) / between
          const y = a.y + (along * dy + side * aside * dx) / between
          const distance = Math.hypot(x - middle.x, y - middle.y) + Math.hypot(x, y) * 0.6
          if (distance > bestDistance - 0.01) continue
          if (placed.some((other) => Math.hypot(other.x - x, other.y - y) < other.r + r + GAP - 0.01)) continue
          best = { x, y, r }
          bestDistance = distance
        }
      }
    }
    placed.push(best ?? { x: Math.max(...placed.map((circle) => circle.x + circle.r)) + r + GAP, y: 0, r })
  }
  return placed
}

type Packed = { node: FleetNode; r: number; core: Circle; helpers: { packed: Packed; x: number; y: number }[] }

/** All places are from the middle of the ring. */
function packNode(node: FleetNode, sizeOf: (node: FleetNode) => number): Packed {
  const own = sizeOf(node)
  if (node.helpers.length === 0) return { node, r: own, core: { x: 0, y: 0, r: own }, helpers: [] }
  const helpers = node.helpers.map((helper) => packNode(helper, sizeOf))
  const circles = pack([own * CORNER, ...helpers.map((helper) => helper.r)])
  const ring = enclose(circles)
  const [core, ...rest] = circles.map((circle) => ({ x: circle.x - ring.x, y: circle.y - ring.y, r: circle.r }))
  return { node, r: ring.r + PADDING, core: { ...core!, r: own }, helpers: helpers.map((packed, index) => ({ packed, x: rest[index]!.x, y: rest[index]!.y })) }
}

/** Fills rows from left to right. */
function toRows(widths: number[], limit: number) {
  const rows: number[][] = []
  let used = Infinity
  widths.forEach((width, index) => {
    if (used + width > limit) {
      rows.push([])
      used = 0
    }
    rows.at(-1)!.push(index)
    used += width
  })
  return rows
}

/**
 * Agents that nobody started stand in rows with room for a name below each. They are drawn as large as `maxHeight` allows.
 * With very many agents it gets higher than that, sooner than too small to see.
 */
export function layoutFleet(
  tops: FleetNode[],
  {
    width,
    maxHeight,
    labelWidth = 132,
    minScale = 0.8,
    maxScale = 2.2,
    sizeOf,
  }: { width: number; maxHeight: number; labelWidth?: number; minScale?: number; maxScale?: number; sizeOf: (node: FleetNode) => number }
): FleetLayout {
  const packed = tops.map((node) => packNode(node, sizeOf))
  const spots = new Map<string, FleetSpot>()
  if (packed.length === 0) return { spots, height: 0 }

  const biggest = Math.max(...packed.map((item) => item.r))
  const measure = (scale: number) => {
    const widths = packed.map((item) => Math.min(width, Math.max(item.r * 2 * scale + 16, labelWidth)))
    let rows = toRows(widths, width)
    // The same number of rows, but none of them almost empty.
    let low = Math.max(...widths)
    let high = width
    while (high - low > 4) {
      const middle = (low + high) / 2
      if (toRows(widths, middle).length > rows.length) low = middle
      else high = middle
    }
    rows = toRows(widths, high)
    const heights = rows.map((row) => Math.max(...row.map((index) => packed[index]!.r * 2 * scale)) + LABEL_HEIGHT)
    return { widths, rows, heights, height: heights.reduce((a, b) => a + b, 0) + (rows.length - 1) * ROW_GAP }
  }

  // A ring that is wider than the page would be cut off.
  const top = Math.min(maxScale, (width - 16) / (biggest * 2))
  let scale = Math.min(minScale, top)
  for (let next = top; next > scale; next -= 0.05) {
    if (measure(next).height <= maxHeight) {
      scale = next
      break
    }
  }

  const { widths, rows, heights, height } = measure(scale)
  const place = (item: Packed, x: number, y: number) => {
    spots.set(item.node.agent.id, {
      ring: { x, y, r: item.r * scale },
      core: { x: x + item.core.x * scale, y: y + item.core.y * scale, r: item.core.r * scale },
    })
    for (const helper of item.helpers) place(helper.packed, x + helper.x * scale, y + helper.y * scale)
  }
  let y = 0
  rows.forEach((row, index) => {
    const used = row.reduce((sum, item) => sum + widths[item]!, 0)
    const space = Math.min(40, (width - used) / row.length)
    let x = (width - used - space * (row.length - 1)) / 2
    // They stand on the same line, so the names below can be read across.
    const floor = y + heights[index]! - LABEL_HEIGHT
    for (const item of row) {
      place(packed[item]!, x + widths[item]! / 2, floor - packed[item]!.r * scale)
      x += widths[item]! + space
    }
    y += heights[index]! + ROW_GAP
  })
  return { spots, height }
}
