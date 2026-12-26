// Where everything goes on the mistake trace. The way back from the answer is one straight line.
// What went into it sits on one side, and what else used it on the other. On a narrow screen the line runs down the left.

import { readInputs, stepState, type MistakeStep } from "@/registry/default/lib/mistake-trace"

export type TraceBox = { x: number; y: number; width: number; height: number }
export type TraceLine = { from: string; to: string; d: string }
export type TraceLayout = { width: number; height: number; upright: boolean; boxes: Map<string, TraceBox>; lines: TraceLine[] }

const BOX = 74
const ROW_GAP = 26
/** Room for the small label on the top edge of a box. */
const TOP = 12
const TRACK = 9
const COLUMN = { min: 124, max: 200, gap: 46, maxGap: 72 }

export function layoutTrace(steps: MistakeStep[], startId: string, width: number): TraceLayout {
  const inputs = readInputs(steps)
  const byId = new Map(steps.map((step) => [step.id, step]))

  const rank = new Map<string, number>()
  for (const { id } of steps) rank.set(id, Math.max(-1, ...inputs.get(id)!.ids.map((input) => rank.get(input)!)) + 1)

  // The straight line: from the answer back through the input that is most in doubt.
  const doubt = (id: string) => ["right", "unchecked", "wrong"].indexOf(stepState(byId.get(id)!))
  const spine = new Set<string>()
  for (let id: string | undefined = startId; id !== undefined && inputs.has(id); ) {
    spine.add(id)
    id = inputs.get(id)!.ids.reduce<string | undefined>(
      (best, next) =>
        best === undefined || doubt(next) > doubt(best) || (doubt(next) === doubt(best) && rank.get(next)! > rank.get(best)!) ? next : best,
      undefined
    )
  }

  const ancestors = new Set<string>([startId])
  for (const { id } of [...steps].reverse()) if (ancestors.has(id)) inputs.get(id)!.ids.forEach((input) => ancestors.add(input))

  // -1: above the line, 1: below it.
  const side = new Map<string, -1 | 0 | 1>()
  for (const { id } of steps) {
    const below = !ancestors.has(id) && inputs.get(id)!.ids.some((input) => side.get(input) !== -1)
    side.set(id, spine.has(id) ? 0 : below ? 1 : -1)
  }

  const columns = Math.max(0, ...rank.values()) + 1
  const upright = width < columns * COLUMN.min + (columns - 1) * COLUMN.gap
  const pairs = steps.flatMap(({ id }) => inputs.get(id)!.ids.map((from) => ({ from, to: id })))
  // What belongs to the answer stays closest to the line.
  const nearFirst = [...steps].sort((a, b) => Number(ancestors.has(b.id)) - Number(ancestors.has(a.id)))
  const boxes = new Map<string, TraceBox>()

  /** Nothing else of the straight line lies between the two. */
  const direct = (from: string, to: string) =>
    spine.has(from) && spine.has(to) && ![...spine].some((id) => rank.get(id)! > rank.get(from)! && rank.get(id)! < rank.get(to)!)

  /** Lines that end in the same box arrive next to each other instead of on top of each other. */
  const spread = (end: "leaves" | "arrives", pair: { from: string; to: string }, place: (id: string) => number) => {
    if (direct(pair.from, pair.to)) return 0
    const here = (item: typeof pair) => (end === "leaves" ? item.from : item.to)
    const there = (item: typeof pair) => (end === "leaves" ? item.to : item.from)
    const own = pairs.filter((item) => here(item) === here(pair))
    if (own.length === 1) return 0
    const straight = own.find((item) => direct(item.from, item.to))
    const middle = straight ? place(there(straight)) : own.reduce((sum, item) => sum + place(there(item)), 0) / own.length
    const sideOfMiddle = (item: typeof pair) => Math.sign(place(there(item)) - middle) || 1
    const distance = (item: typeof pair) => Math.abs(place(there(item)) - middle)
    const sign = sideOfMiddle(pair)
    const same = own.filter((item) => item !== straight && sideOfMiddle(item) === sign).sort((a, b) => distance(a) - distance(b))
    return sign * Math.min(BOX / 2 - 12, (same.indexOf(pair) + 1) * 10)
  }

  if (upright) {
    const gap = 46
    const box = Math.max(96, (width - gap) / 2)
    let top = TOP
    for (let row = 0; row < columns; row++) {
      let right = top
      for (const { id } of nearFirst.filter((step) => rank.get(step.id) === row)) {
        if (spine.has(id)) boxes.set(id, { x: 0, y: top, width: box, height: BOX })
        else {
          boxes.set(id, { x: box + gap, y: right, width: box, height: BOX })
          right += BOX + ROW_GAP
        }
      }
      top = Math.max(top + BOX + ROW_GAP, right)
    }
    const bent = pairs.filter((pair) => !direct(pair.from, pair.to))
    const lines = pairs.map((pair) => {
      const [a, b] = [boxes.get(pair.from)!, boxes.get(pair.to)!]
      if (direct(pair.from, pair.to)) return { ...pair, d: `M${box / 2} ${a.y + BOX}V${b.y}` }
      const place = (id: string) => boxes.get(id)!.y
      // Leaves from the lower half and arrives in the upper half, so the two never share a point.
      const y1 = a.y + BOX - 20 + spread("leaves", pair, place) / 4
      const y2 = b.y + 24 + spread("arrives", pair, place) / 4
      // Lines out of the same box share a track. Others get their own.
      const sources = [...new Set(bent.map((item) => item.from))]
      const step = Math.min(TRACK, (gap - 20) / Math.max(1, sources.length - 1))
      const x = box + gap / 2 + (sources.indexOf(pair.from) - (sources.length - 1) / 2) * step
      const x1 = a.x === 0 ? box : a.x
      const x2 = b.x === 0 ? box : b.x
      const turn = Math.min(8, Math.abs(y2 - y1) / 2, Math.abs(x - x1), Math.abs(x - x2))
      const down = Math.sign(y2 - y1) || 1
      const out = Math.sign(x - x1)
      const into = Math.sign(x2 - x)
      return {
        ...pair,
        d: `M${x1} ${y1}H${x - out * turn}Q${x} ${y1} ${x} ${y1 + down * turn}V${y2 - down * turn}Q${x} ${y2} ${x + into * turn} ${y2}H${x2}`,
      }
    })
    return { width, height: Math.max(0, ...[...boxes.values()].map((item) => item.y + BOX)) + 2, upright, boxes, lines }
  }

  const gap = Math.min(COLUMN.maxGap, columns > 1 ? (width - columns * COLUMN.min) / (columns - 1) : 0, Math.max(COLUMN.gap, width * 0.055))
  const box = Math.min(COLUMN.max, (width - (columns - 1) * gap) / columns)
  const left = (width - columns * box - (columns - 1) * gap) / 2
  const row = new Map<string, number>()
  const used = new Map<string, number>()
  for (const { id } of nearFirst) {
    const direction = side.get(id)!
    const key = `${rank.get(id)}/${direction}`
    const next = direction === 0 ? 0 : (used.get(key) ?? 0) + 1
    used.set(key, next)
    row.set(id, direction * next)
  }

  // Lines that skip a column pass it right next to the straight line, each on its own track.
  const skips = (pair: { from: string; to: string }) => !direct(pair.from, pair.to) && rank.get(pair.to)! - rank.get(pair.from)! > 1
  const sideOf = (pair: { from: string; to: string }) => side.get(pair.to) || side.get(pair.from) || -1
  const tracks = { [-1]: pairs.filter((pair) => skips(pair) && sideOf(pair) === -1), 1: pairs.filter((pair) => skips(pair) && sideOf(pair) === 1) }
  const channel = (direction: -1 | 1) => (tracks[direction].length > 0 ? 14 + tracks[direction].length * TRACK : 0)
  const rowsAbove = -Math.min(0, ...row.values())
  const rowsBelow = Math.max(0, ...row.values())
  const line = TOP + rowsAbove * (BOX + ROW_GAP) + channel(-1)
  const yOf = (index: number) => line + index * (BOX + ROW_GAP) + (index === 0 ? 0 : index < 0 ? -channel(-1) : channel(1))
  for (const { id } of steps) boxes.set(id, { x: left + rank.get(id)! * (box + gap), y: yOf(row.get(id)!), width: box, height: BOX })

  const lines = pairs.map((pair) => {
    const [a, b] = [boxes.get(pair.from)!, boxes.get(pair.to)!]
    const place = (id: string) => row.get(id)!
    const start = [a.x + box, a.y + BOX / 2 + spread("leaves", pair, place)] as const
    const end = [b.x, b.y + BOX / 2 + spread("arrives", pair, place)] as const
    const curve = (x1: number, y1: number, x2: number, y2: number) => {
      const half = (x1 + x2) / 2
      return `C${half} ${y1} ${half} ${y2} ${x2} ${y2}`
    }
    let d = `M${start.join(" ")}`
    if (skips(pair)) {
      const direction = sideOf(pair) as -1 | 1
      const track = 18 + tracks[direction].indexOf(pair) * TRACK
      const y = direction === -1 ? line - track : line + BOX + track
      const [x1, x2] = [a.x + box + gap, b.x - gap]
      d += curve(start[0], start[1], x1, y) + `H${x2}` + curve(x2, y, end[0], end[1])
    } else d += curve(start[0], start[1], end[0], end[1])
    return { ...pair, d }
  })
  return { width, height: yOf(rowsBelow) + BOX + 2, upright, boxes, lines }
}
