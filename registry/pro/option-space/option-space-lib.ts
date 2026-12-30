/** One way across the map, such as from "safe" to "bold". */
export type Direction = { from: string; to: string }
export type Directions = { across: Direction; up: Direction }

/** Where the AI thinks an idea sits, from 0 (all the way at `from`) to 1 (all the way at `to`). */
export type Judgment = {
  at: number
  /** How far off it could be to either side, from 0 to 1, if the AI says so. */
  give?: number
  why?: string
}

/** An idea's place on one direction. */
export type Placement = Direction & {
  /** Null when the AI was asked and could not say. Leave it out when it was never asked. */
  ai?: Judgment | null
  /** Where a person put it. This always wins. */
  yours?: number
}

/** A spot on the map, from 0 to 1 on both directions. */
export type Spot = { across: number; up: number }

export type Idea = {
  id: string
  /** The idea itself, or what a picture shows. */
  text: string
  note?: string
  /** An image address. The map then shows the picture instead of the text. */
  picture?: string
  by: "ai" | "person"
  places?: Placement[]
  kept?: boolean
  /** The empty spot it was made for. */
  asked?: { spot: Spot; directions: Directions }
  /** What nobody checked about this idea. */
  unchecked?: string
}

const plain = (text: string) => text.trim().toLowerCase()
const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value))

/** 1 for the same direction, -1 for the same one the other way round, 0 for another one. */
export function compareDirections(a: Direction, b: Direction): 1 | -1 | 0 {
  const [from, to] = [plain(a.from), plain(a.to)]
  if (from === plain(b.from) && to === plain(b.to)) return 1
  return from === plain(b.to) && to === plain(b.from) ? -1 : 0
}

export type Seen = { ai?: Judgment | null; yours?: number; /** Null when it has no place on this direction. */ at: number | null }

/** Reads an idea's place on a direction, whichever way round it was judged. */
export function readPlace(idea: Idea, direction: Direction): Seen {
  for (const place of idea.places ?? []) {
    const way = compareDirections(direction, place)
    if (way === 0) continue
    const turn = (at: number) => (way === 1 ? at : 1 - at)
    const ai = place.ai && { ...place.ai, at: turn(place.ai.at) }
    const yours = place.yours === undefined ? undefined : turn(place.yours)
    return { ai, yours, at: yours ?? ai?.at ?? null }
  }
  return { at: null }
}

/** Returns the idea with a new judgment, or with the place a person gave it. */
export function writePlace(idea: Idea, direction: Direction, change: { ai?: Judgment | null; yours?: number }): Idea {
  const { ai, yours } = { ...readPlace(idea, direction), ...change }
  const place: Placement = { from: direction.from, to: direction.to }
  if (ai !== undefined) place.ai = ai && { ...ai, at: clamp(ai.at) }
  if (yours !== undefined) place.yours = clamp(yours)
  return { ...idea, places: [...(idea.places ?? []).filter((entry) => compareDirections(direction, entry) === 0), place] }
}

/** The spot an idea was made for, if the map still shows those two directions. */
export function askedSpot(asked: Idea["asked"], directions: Directions): Spot | null {
  if (!asked) return null
  const find = (direction: Direction) => {
    for (const side of ["across", "up"] as const) {
      const way = compareDirections(direction, asked.directions[side])
      if (way !== 0) return way === 1 ? asked.spot[side] : 1 - asked.spot[side]
    }
    return null
  }
  const [across, up] = [find(directions.across), find(directions.up)]
  return across === null || up === null ? null : { across, up }
}

/** A place in words, such as "very bold". */
export function describePlace(at: number, { from, to }: Direction): string {
  const off = Math.abs(at - 0.5)
  if (off <= 0.07) return `between ${from} and ${to}`
  const end = at < 0.5 ? from : to
  return off > 0.36 ? `very ${end}` : off > 0.19 ? end : `a little ${end}`
}

export function describeSpot(spot: Spot, directions: Directions): string {
  const words = `${describePlace(spot.across, directions.across)}, ${describePlace(spot.up, directions.up)}`
  return words[0]!.toUpperCase() + words.slice(1)
}

export type Point = { x: number; y: number }
export type Size = { width: number; height: number }

/** Distance on the map as it is drawn, in parts of its width. */
export const spotDistance = (a: Spot, b: Spot, aspect: number) => Math.hypot(a.across - b.across, (a.up - b.up) / aspect)

/** The middle of the largest hole. The edge counts too, or it would always be a corner. */
export function emptiestSpot(spots: Spot[], aspect = 1.6): Spot {
  let best: Spot = { across: 0.5, up: 0.5 }
  let most = -1
  for (let column = 2; column <= 48; column++) {
    for (let row = 2; row <= 48; row++) {
      const spot = { across: column / 50, up: row / 50 }
      const edge = Math.min(spot.across, 1 - spot.across, spot.up / aspect, (1 - spot.up) / aspect)
      let room = edge * 2.2
      for (const other of spots) room = Math.min(room, spotDistance(spot, other, aspect))
      // Of equal holes, the one closest to the middle.
      room -= 0.001 * Math.hypot(spot.across - 0.5, spot.up - 0.5)
      if (room > most + 1e-9) [best, most] = [spot, room]
    }
  }
  return best
}

export type Crowd = { count: number; /** The lower left corner of that part, and how wide and high it is. */ corner: Spot; side: number }

/** The fifth of the map that holds the most ideas. */
export function crowdedFifth(spots: Spot[]): Crowd | null {
  const side = Math.sqrt(0.2)
  let best: Crowd | null = null
  for (const { across } of spots) {
    for (const { up } of spots) {
      const [left, low] = [Math.min(across, 1 - side), Math.min(up, 1 - side)]
      const inside = spots.filter((spot) => spot.across >= left && spot.across <= left + side && spot.up >= low && spot.up <= low + side)
      if (best && inside.length <= best.count) continue
      best = { count: inside.length, corner: { across: left, up: low }, side }
    }
  }
  return best
}

/** How far the AI was off on average, where a person placed an idea too. */
export function judgeAgainstYou(ideas: Idea[], directions: Directions): { ideas: number; off: number } | null {
  const misses: number[] = []
  const checked = new Set<string>()
  for (const idea of ideas) {
    for (const direction of [directions.across, directions.up]) {
      const { ai, yours } = readPlace(idea, direction)
      if (!ai || yours === undefined) continue
      misses.push(Math.abs(ai.at - yours))
      checked.add(idea.id)
    }
  }
  return misses.length === 0 ? null : { ideas: checked.size, off: misses.reduce((sum, miss) => sum + miss, 0) / misses.length }
}

// ---- The terrain ----

/**
 * Height lines around the ideas: the more ideas close together, the higher the ground.
 * Returns one SVG path for each level. One idea alone is a hill of height 1.
 */
export function contours(points: Point[], { width, height }: Size, levels: number[], reach: number): string[] {
  const step = Math.max(8, reach / 3.5)
  const [columns, rows] = [Math.ceil(width / step) + 7, Math.ceil(height / step) + 7]
  const start = -3 * step
  const field = new Float32Array(columns * rows)
  const span = Math.ceil((reach * 2.6) / step)
  for (const { x, y } of points) {
    const [column, row] = [Math.round((x - start) / step), Math.round((y - start) / step)]
    // The outermost ring stays at zero, which closes every line.
    for (let r = Math.max(1, row - span); r <= Math.min(rows - 2, row + span); r++) {
      for (let c = Math.max(1, column - span); c <= Math.min(columns - 2, column + span); c++) {
        field[r * columns + c]! += Math.exp(-((start + c * step - x) ** 2 + (start + r * step - y) ** 2) / (2 * reach * reach))
      }
    }
  }
  return levels.map((level) => trace(field, columns, rows, level, start, step))
}

function trace(field: Float32Array, columns: number, rows: number, level: number, start: number, step: number): string {
  // Every crossing is named after the grid edge it lies on: even for edges to the right, odd for edges down.
  const next = new Map<number, number>()
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < columns - 1; c++) {
      const at = r * columns + c
      const [a, b, d, e] = [field[at]! > level, field[at + 1]! > level, field[at + columns]! > level, field[at + columns + 1]! > level]
      if (a === b && b === d && d === e) continue
      const [top, right, bottom, left] = [at * 2, (at + 1) * 2 + 1, (at + columns) * 2, at * 2 + 1]
      // Lines run with the high ground on their right.
      const enter = [a && !b && top, b && !e && right, e && !d && bottom, d && !a && left].filter((edge) => edge !== false)
      const leave = [a && !d && left, b && !a && top, e && !b && right, d && !e && bottom].filter((edge) => edge !== false)
      enter.forEach((edge, index) => next.set(edge, leave[index]!))
    }
  }
  const point = (edge: number): Point => {
    const at = edge >> 1
    const down = edge % 2 === 1
    const [from, to] = [field[at]!, field[at + (down ? columns : 1)]!]
    const part = (level - from) / (to - from)
    return { x: start + ((at % columns) + (down ? 0 : part)) * step, y: start + (Math.floor(at / columns) + (down ? part : 0)) * step }
  }
  let path = ""
  while (next.size > 0) {
    const loop: Point[] = []
    let edge: number | undefined = next.keys().next().value
    while (edge !== undefined && next.has(edge)) {
      const to: number = next.get(edge)!
      next.delete(edge)
      loop.push(point(edge))
      edge = to
    }
    const middle = (index: number) => {
      const [p, q] = [loop[index % loop.length]!, loop[(index + 1) % loop.length]!]
      return `${((p.x + q.x) / 2).toFixed(1)} ${((p.y + q.y) / 2).toFixed(1)}`
    }
    path += `M${middle(loop.length - 1)}`
    loop.forEach((p, index) => (path += `Q${p.x.toFixed(1)} ${p.y.toFixed(1)} ${middle(index)}`))
    path += "Z"
  }
  return path
}

// ---- The card of an idea ----

/** Puts a card beside a dot, on the side with room, and never outside the area. */
export function placeCard(dot: Point, card: Size, area: Box, distance: number): Point & { side: "left" | "right" } {
  const right = dot.x + distance
  const left = dot.x - distance - card.width
  const side = right + card.width <= area.x + area.width || left < area.x ? "right" : "left"
  return {
    side,
    x: clamp(side === "right" ? right : left, area.x, Math.max(area.x, area.x + area.width - card.width)),
    y: clamp(dot.y - 40, area.y, Math.max(area.y, area.y + area.height - card.height)),
  }
}

// ---- What is written next to each dot ----

export type LabelSide = "right" | "left" | "above" | "below" | "middle"
export type Label = { side: LabelSide; /** Letter size, or the width of a picture. */ size: number }
export type LabelItem = Point & { id: string; text: string; picture?: boolean; /** Higher goes first. */ rank?: number; /** Only the dot. */ silent?: boolean }
export type Box = { x: number; y: number; width: number; height: number }

/** The height of a picture, in parts of its width. */
export const pictureShape = 4 / 3
export const longestLabel = 190
const overlap = (a: Box, b: Box, gap: number) => a.x < b.x + b.width + gap && b.x < a.x + a.width + gap && a.y < b.y + b.height + gap && b.y < a.y + a.height + gap

/**
 * Writes as many ideas as there is room for. The further an idea is from the others, the larger it is written,
 * so the unusual ones stand out and the crowd does not. The rest stay dots.
 */
export function layoutLabels(items: LabelItem[], { area, blocked = [], compact = false }: { area: Box; /** Where nothing may be written. */ blocked?: Box[]; compact?: boolean }): Map<string, Label> {
  const labels = new Map<string, Label>()
  const taken: Box[] = [...blocked]
  const dot = (item: Point): Box => ({ x: item.x - 5, y: item.y - 5, width: 10, height: 10 })
  const alone = new Map(
    items.map((item) => {
      const near = items
        .filter((other) => other !== item)
        .map((other) => Math.hypot(other.x - item.x, other.y - item.y))
        .sort((a, b) => a - b)
      return [item.id, clamp(((near[0] ?? 300) + (near[1] ?? 300)) / 2 / (compact ? 90 : 170))]
    })
  )
  const order = [...items].sort((a, b) => (b.rank ?? 0) - (a.rank ?? 0) || alone.get(b.id)! - alone.get(a.id)!)
  for (const item of order) {
    if (item.silent) continue
    const rare = alone.get(item.id)!
    const [small, large] = item.picture ? (compact ? [22, 50] : [28, 88]) : compact ? [11.5, 17] : [12.5, 25]
    const others = items.filter((other) => other !== item).map(dot)
    const tries = [0, 0.35, 0.7, 1].map((less) => Math.round((small + (large - small) * rare * (1 - less)) * 2) / 2)
    const sides: LabelSide[] = item.picture ? ["middle"] : ["right", "left", "above", "below"]
    search: for (const letter of new Set(tries)) {
      const width = item.picture ? letter : Math.min(longestLabel, item.text.length * letter * 0.56 + 4)
      const height = item.picture ? letter * pictureShape : letter * 1.3
      for (const side of sides) {
        const x = side === "right" ? item.x + 9 : side === "left" ? item.x - 9 - width : item.x - width / 2
        const y = side === "above" ? item.y - 8 - height : side === "below" ? item.y + 8 : item.y - height / 2
        const box = { x, y, width, height }
        if (x < area.x || y < area.y || x + width > area.x + area.width || y + height > area.y + area.height) continue
        if (taken.some((other) => overlap(box, other, 3)) || others.some((other) => overlap(box, other, 0))) continue
        taken.push(box)
        labels.set(item.id, { side, size: letter })
        break search
      }
    }
  }
  return labels
}
