// Works out where each agent and each line goes. Plain numbers, no browser needed.
// Work flows from left to right, or from top to bottom when there is not enough width.

import { routeKey, type MapRoute } from "@/registry/default/lib/agent-map"

export const NODE_HEIGHT = 60
const NODE_MIN = 120
const NODE_MAX = 172
/** The least space for the lines between two columns, or two rows on a phone. */
const LINES_MIN = 60
const LINES_MAX = 132
const ROW_LINES = 54
const BETWEEN = 26
/** On a phone, agents get narrower than this only if there is one in each row already. */
const NODE_TIGHT = 100
const BETWEEN_TIGHT = 8
/** Space for a line that passes an agent without stopping there. */
const LANE = 16
const PORT = 16

export type Box = { x: number; y: number; width: number; height: number }
export type Line = {
  /** An SVG path in the direction the work goes. */
  d: string
  length: number
  end: [number, number]
  /** Where the line points when it ends, in degrees. 0 is to the right. */
  angle: number
}
export type MapLayout = { width: number; height: number; vertical: boolean; boxes: Map<string, Box>; lines: Map<string, Line> }

type Point = [number, number]
/** An agent, or a lane for a line that passes by. */
type Slot = { id: string; lane: boolean; layer: number; at: number }

/** In a loop, the order of the agents decides which line goes back: the one to an agent that is listed earlier. */
function findBackward(ids: string[], routes: MapRoute[]) {
  const reaches = (from: string, to: string) => {
    const seen = new Set([from])
    for (const id of seen) for (const route of routes) if (route.from === id) seen.add(route.to)
    return seen.has(to)
  }
  return new Set(routes.filter(({ from, to }) => ids.indexOf(to) < ids.indexOf(from) && reaches(to, from)).map(routeKey))
}

function findLayers(ids: string[], edges: { a: string; b: string }[]) {
  const layer = new Map(ids.map((id) => [id, 0]))
  // The edges have no loops, so this settles after at most one round per agent.
  for (let round = 0; round < ids.length; round++) {
    let moved = false
    for (const { a, b } of edges) {
      if (layer.get(b)! > layer.get(a)!) continue
      layer.set(b, layer.get(a)! + 1)
      moved = true
    }
    if (!moved) break
  }
  const layers: string[][] = []
  for (const id of ids) (layers[layer.get(id)!] ??= []).push(id)
  return layers
}

function curve(points: Point[], vertical: boolean) {
  let d = `M${points[0]!.join(" ")}`
  let length = 0
  for (let i = 1; i < points.length; i++) {
    const [p, q] = [points[i - 1]!, points[i]!]
    const half = (vertical ? q[1] - p[1] : q[0] - p[0]) / 2
    const c1: Point = vertical ? [p[0], p[1] + half] : [p[0] + half, p[1]]
    const c2: Point = vertical ? [q[0], q[1] - half] : [q[0] - half, q[1]]
    d += `C${[c1, c2, q].map((point) => point.map((n) => Math.round(n * 10) / 10).join(" ")).join(" ")}`
    let last = p
    for (let step = 1; step <= 16; step++) {
      const t = step / 16
      const mix = (k: 0 | 1) => (1 - t) ** 3 * p[k] + 3 * (1 - t) ** 2 * t * c1[k] + 3 * (1 - t) * t ** 2 * c2[k] + t ** 3 * q[k]
      const next: Point = [mix(0), mix(1)]
      length += Math.hypot(next[0] - last[0], next[1] - last[1])
      last = next
    }
  }
  return { d, length }
}

export function layoutMap(ids: string[], routes: MapRoute[], width: number): MapLayout {
  return tryLayout(ids, routes, width, Math.max(1, Math.floor((width + BETWEEN) / (NODE_MIN + BETWEEN))))
}

/** `perRow` is how many agents fit next to each other when work flows from top to bottom. */
function tryLayout(ids: string[], routes: MapRoute[], width: number, perRow: number): MapLayout {
  const known = routes.filter(({ from, to }) => from !== to && ids.includes(from) && ids.includes(to))
  const backward = findBackward(ids, known)
  // For the layout, every line goes forward. Lines that go back are turned around again at the end.
  const edges = known.map((route) => {
    const key = routeKey(route)
    const turned = backward.has(key)
    return { key, turned, a: turned ? route.to : route.from, b: turned ? route.from : route.to }
  })

  let layers = findLayers(ids, edges)
  const count = Math.max(1, layers.length)
  const vertical = count > 1 ? (width - (count - 1) * LINES_MIN) / count < NODE_MIN : false
  if (vertical) {
    layers = layers.flatMap((layer) =>
      Array.from({ length: Math.ceil(layer.length / perRow) }, (_, row) => layer.slice(row * perRow, (row + 1) * perRow))
    )
  }

  const slots: Slot[][] = layers.map((layer, index) => layer.map((id, at) => ({ id, lane: false, layer: index, at })))
  const byId = new Map(slots.flat().map((slot) => [slot.id, slot]))
  const chains = edges.map((edge) => {
    const [a, b] = [byId.get(edge.a)!, byId.get(edge.b)!]
    const lanes = Array.from({ length: b.layer - a.layer - 1 }, (_, i): Slot => {
      const slot = { id: `${edge.key}/${i}`, lane: true, layer: a.layer + i + 1, at: 0 }
      slot.at = slots[slot.layer]!.push(slot) - 1
      return slot
    })
    return { ...edge, slots: [a, ...lanes, b] }
  })

  // Puts everything close to what it is connected to, so fewer lines cross.
  const links = chains.flatMap((chain) => chain.slots.slice(1).map((slot, i) => [chain.slots[i]!, slot] as const))
  const middle = (slot: Slot) => slot.at - (slots[slot.layer]!.length - 1) / 2
  for (let round = 0; round < 6; round++) {
    const forward = round % 2 === 0
    for (const layer of forward ? slots.slice(1) : slots.slice(0, -1).reverse()) {
      const wanted = new Map(
        layer.map((slot) => {
          const near = links.flatMap(([a, b]) => (forward ? (b === slot ? [a] : []) : a === slot ? [b] : []))
          return [slot, near.length > 0 ? near.reduce((sum, other) => sum + middle(other), 0) / near.length : middle(slot)]
        })
      )
      layer.sort((a, b) => wanted.get(a)! - wanted.get(b)! || a.at - b.at).forEach((slot, at) => (slot.at = at))
    }
  }

  // `main` is the direction the work flows in, `cross` is the other one.
  const rowOf = (layer: Slot[]) => ({ nodes: layer.filter((slot) => !slot.lane).length, lanes: layer.filter((slot) => slot.lane).length })
  const space = !vertical
    ? BETWEEN
    : slots.map(rowOf).reduce((least, { nodes, lanes }) => {
        const free = (width - lanes * LANE - nodes * NODE_TIGHT) / Math.max(1, nodes + lanes - 1)
        return Math.min(least, Math.max(BETWEEN_TIGHT, free))
      }, BETWEEN)
  const across = !vertical
    ? NODE_HEIGHT
    : slots.map(rowOf).reduce((least, { nodes, lanes }) => {
        return nodes === 0 ? least : Math.min(least, (width - (nodes + lanes - 1) * space - lanes * LANE) / nodes)
      }, NODE_MAX)
  // Lines that pass by can take so much space that fewer agents fit.
  if (vertical && across < NODE_TIGHT && perRow > 1) return tryLayout(ids, routes, width, perRow - 1)
  const along = vertical ? NODE_HEIGHT : Math.min(NODE_MAX, (width - (count - 1) * LINES_MIN) / count)
  const between = vertical ? ROW_LINES : count > 1 ? Math.min(LINES_MAX, (width - count * along) / (count - 1)) : 0
  const sizeOf = (layer: Slot[]) => layer.reduce((sum, slot) => sum + (slot.lane ? LANE : across), 0) + (layer.length - 1) * space
  const crossSize = vertical ? width : Math.max(NODE_HEIGHT, ...slots.map(sizeOf))
  const mainSize = slots.length * along + Math.max(0, slots.length - 1) * between
  const mainStart = vertical ? 0 : Math.max(0, (width - mainSize) / 2)

  const place = new Map<Slot, { main: number; cross: number }>()
  slots.forEach((layer, index) => {
    let cross = (crossSize - sizeOf(layer)) / 2
    for (const slot of layer) {
      const size = slot.lane ? LANE : across
      place.set(slot, { main: mainStart + index * (along + between), cross: cross + size / 2 })
      cross += size + space
    }
  })

  const boxes = new Map<string, Box>()
  for (const [id, slot] of byId) {
    const { main, cross } = place.get(slot)!
    const [x, y] = vertical ? [cross - across / 2, main] : [main, cross - across / 2]
    boxes.set(id, { x, y, width: vertical ? across : along, height: NODE_HEIGHT })
  }

  // Lines that share a side of an agent get their own spot on it, in the order of where they go.
  const spots = new Map<string, number>()
  for (const slot of byId.values()) {
    for (const side of ["out", "in"] as const) {
      const here = chains
        .filter((chain) => (side === "out" ? chain.slots[0] : chain.slots.at(-1)) === slot)
        .map((chain) => ({ chain, other: place.get(side === "out" ? chain.slots[1]! : chain.slots.at(-2)!)!.cross }))
        .sort((p, q) => p.other - q.other || Number(p.chain.turned) - Number(q.chain.turned))
      const room = Math.min(PORT, (across - 16) / Math.max(1, here.length - 1))
      here.forEach(({ chain }, i) => spots.set(`${side}${chain.key}`, place.get(slot)!.cross + (i - (here.length - 1) / 2) * room))
    }
  }

  const lines = new Map<string, Line>()
  for (const chain of chains) {
    const points: Point[] = []
    const add = (main: number, cross: number) => points.push(vertical ? [cross, main] : [main, cross])
    chain.slots.forEach((slot, i) => {
      const { main, cross } = place.get(slot)!
      if (i === 0) add(main + along, spots.get(`out${chain.key}`)!)
      else if (i === chain.slots.length - 1) add(main, spots.get(`in${chain.key}`)!)
      else {
        add(main, cross)
        add(main + along, cross)
      }
    })
    if (chain.turned) points.reverse()
    lines.set(chain.key, { ...curve(points, vertical), end: points.at(-1)!, angle: (vertical ? 90 : 0) + (chain.turned ? 180 : 0) })
  }

  return { width, height: vertical ? mainSize : crossSize, vertical, boxes, lines }
}
