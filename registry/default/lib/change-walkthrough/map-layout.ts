// Where every changed line goes on the map, and where the cards go beside it.
import type { Change } from "@/registry/default/lib/change-walkthrough/walkthrough"

export type Box = { x: number; y: number; width: number; height: number }
export type PlacedChange = {
  add: string
  del: string
  /** One box for each column it runs through. */
  boxes: Box[]
}
export type PlacedFile = { path: string; name: string; at: number; x: number; y: number; width: number }
export type MapLayout = { bar: number; changes: PlacedChange[]; files: PlacedFile[]; left: number; right: number }

/** Characters that fit in one column. Longer lines are cut, like in a small editor window. */
const chars = 80
const labelHeight = 20

type Row = { change: number; add: boolean; indent: number; words: [from: number, length: number][] }
type Block = { change: number; rows: Row[]; first: boolean }

function blocksOf(changes: Change[]): Block[] {
  const whole = changes.reduce((sum, change) => sum + change.lines.length, 0) > 4000
  return changes.map((change, at) => {
    const own = change.lines.filter((line) => line.type !== "same")
    // A renamed or binary file has no lines, but it must not be missing from the picture.
    const rows: Row[] = own.length === 0 ? [0, 1].map(() => ({ change: at, add: true, indent: 0, words: [[0, chars]] })) : []
    for (const line of own) {
      const text = line.text.replace(/\t/g, "  ").trimEnd()
      const indent = Math.min(text.length - text.trimStart().length, 34)
      const body = text.trimStart().slice(0, chars - indent)
      const words = whole ? (body ? [[0, body.length] as [number, number]] : []) : [...body.matchAll(/\S+/g)].map((word): [number, number] => [word.index, word[0].length])
      rows.push({ change: at, add: line.type === "add", indent, words })
    }
    return { change: at, rows, first: changes[at - 1]?.file !== change.file }
  })
}

type Placed = { row: Row; column: number; line: number }

/** Fills the columns from the top left, like a newspaper. */
function flow(blocks: Block[], perColumn: number, label: number) {
  const placed: Placed[] = []
  const labels: { change: number; column: number; line: number }[] = []
  let [column, line] = [0, 0]
  const next = () => ([column, line] = [column + 1, 0])
  for (const { change, rows, first } of blocks) {
    if (first) {
      if (line > 0) line += Math.max(1, Math.round(label * 0.6))
      // A file name never stands alone at the end of a column.
      if (line + label + Math.min(rows.length, 3) > perColumn && line > 0) next()
      labels.push({ change, column, line })
      line += label
    } else if (line > 0) line += 1
    for (const row of rows) {
      if (line >= perColumn) next()
      placed.push({ row, column, line })
      line++
    }
  }
  return { placed, labels, columns: column + 1 }
}

/** Picks the biggest lines that still let the whole change fit. */
export function layoutMap(changes: Change[], { x, y, width, height }: Box): MapLayout {
  const blocks = blocksOf(changes)
  let pitch = 10
  let found = flow(blocks, Math.floor(height / pitch), Math.ceil(labelHeight / pitch))
  while (found.columns * pitch * 15 > width && pitch > 1) {
    pitch -= pitch > 4 ? 0.5 : 0.25
    // Very small lines leave no room for names. Pointing at them still shows the name.
    found = flow(blocks, Math.max(4, Math.floor(height / pitch)), pitch * 15 >= 56 ? Math.ceil(labelHeight / pitch) : 1)
  }
  const { placed, labels, columns } = found
  const column = Math.min(width / columns, pitch * 24)
  const left = x + (width - column * columns) / 2
  const inner = column - Math.min(28, column * 0.16)
  const scale = inner / chars
  const tallest = Math.max(1, ...placed.map((entry) => entry.line + 1)) * pitch
  const top = y + (columns === 1 ? Math.max(0, (height - tallest) / 2) : 0)

  const result: PlacedChange[] = changes.map(() => ({ add: "", del: "", boxes: [] }))
  const lastColumn = new Map<number, number>()
  for (const { row, column: at, line } of placed) {
    const target = result[row.change]!
    const [start, middle] = [left + at * column, top + (line + 0.5) * pitch]
    let end = start
    for (const [from, length] of row.words) {
      const wordAt = start + (row.indent + from) * scale
      const long = Math.max(length * scale, 1.2)
      target[row.add ? "add" : "del"] += `M${wordAt.toFixed(1)} ${middle.toFixed(1)}h${long.toFixed(1)}`
      end = wordAt + long
    }
    if (lastColumn.get(row.change) !== at) {
      lastColumn.set(row.change, at)
      target.boxes.push({ x: start, y: middle - pitch / 2, width: 0, height: 0 })
    }
    const box = target.boxes.at(-1)!
    box.width = Math.max(box.width, end - start)
    box.height = middle + pitch / 2 - box.y
  }
  return {
    bar: Math.max(0.8, pitch * 0.5),
    changes: result,
    files:
      column >= 56
        ? labels.map(({ change, column: at, line }) => {
            const { path } = changes[change]!.file
            return { path, name: path.slice(path.lastIndexOf("/") + 1), at: change, x: left + at * column, y: top + line * pitch, width: inner }
          })
        : [],
    left,
    right: left + column * columns,
  }
}

export const CARD = { width: 228, gap: 12, margin: 16, distance: 40 }

export type CardSpot = { x: number; y: number; side: "left" | "right" }
export type CardRequest = { key: string; height: number; /** The lines it is about. */ box?: Box }

/** Give the most important card first. Each goes to the side its lines are on. What doesn't fit is left out. */
export function placeCards(requests: CardRequest[], area: { left: number; right: number; top: number; bottom: number; sides: CardSpot["side"][] }) {
  const { left, right, top, bottom, sides } = area
  const columns = { left: [] as CardRequest[], right: [] as CardRequest[] }
  const fits = (side: CardSpot["side"], height: number) =>
    sides.includes(side) && columns[side].reduce((sum, card) => sum + card.height + CARD.gap, 0) + height <= bottom - top
  for (const card of requests) {
    const near = card.box && card.box.x + card.box.width / 2 < (left + right) / 2 ? "left" : "right"
    const side = ([near, near === "left" ? "right" : "left"] as const).find((one) => fits(one, card.height))
    if (side) columns[side].push(card)
  }
  const spots = new Map<string, CardSpot>()
  for (const side of ["left", "right"] as const) {
    const wanted = (card: CardRequest) => (card.box ? card.box.y + card.box.height / 2 : bottom)
    const cards = columns[side].sort((a, b) => wanted(a) - wanted(b))
    const ys: number[] = []
    let next = top
    for (const card of cards) {
      ys.push(Math.max(next, wanted(card) - card.height / 2))
      next = ys.at(-1)! + card.height + CARD.gap
    }
    let limit = bottom
    for (let at = cards.length - 1; at >= 0; at--) {
      ys[at] = Math.min(ys[at]!, limit - cards[at]!.height)
      limit = ys[at]! - CARD.gap
    }
    cards.forEach((card, at) => spots.set(card.key, { side, y: ys[at]!, x: side === "left" ? left - CARD.distance - CARD.width : right + CARD.distance }))
  }
  return spots
}

/** The open code goes next to its lines, on the side with more room, and never out of view. */
export function placeCode(box: Box, size: { width: number; height: number }, stage: { width: number; top: number; bottom: number }) {
  const onRight = stage.width - (box.x + box.width) >= box.x
  const x = onRight ? box.x + box.width + CARD.distance : box.x - CARD.distance - size.width
  const y = box.y + Math.min(box.height, 60) / 2 - 60
  return {
    x: Math.max(CARD.margin, Math.min(stage.width - CARD.margin - size.width, x)),
    y: Math.max(stage.top, Math.min(stage.bottom - size.height, y)),
  }
}
