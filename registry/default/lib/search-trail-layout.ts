export type LayoutNode = {
  id: string
  /** Its line runs on to the answer, so nothing else may be on its row. */
  toAnswer: boolean
  children: LayoutNode[]
}

export type TrailSpot = {
  x: number
  y: number
  /** Space for the words next to the mark. */
  room: number
}

export type TrailLayout = {
  compact: boolean
  height: number
  spots: Map<string, TrailSpot>
  /** The line that leads to each step. All have the same commands, so a browser can move one into another. */
  lines: Map<string, string>
  /** The line from a step to the answer. */
  exits: Map<string, string>
}

export const ROW_HEIGHT = 48
/** From the top of a row to its line. */
export const LINE_Y = 14
/** Where the line from the question comes down. */
export const START_X = 8

const FIRST_STEP = 30
const MIN_COLUMN = 150
const MAX_COLUMN = 290
const COMPACT_STEP = 22
/** Space on the right for the line down to the answer. */
const EXIT_ROOM = 30
const CORNER = 10

const depthOf = (nodes: LayoutNode[]): number => (nodes.length === 0 ? 0 : 1 + Math.max(...nodes.map((node) => depthOf(node.children))))

/**
 * Places the steps. A path goes on to the right in its own row, and other ways branch off below it.
 * Every line down runs through rows that are still empty there, so lines never cross words.
 * Without enough width every step gets its own row, with a small indent.
 */
export function layoutTrail(roots: LayoutNode[], width: number): TrailLayout {
  const steps = Math.max(1, depthOf(roots) - 1)
  const free = width - START_X - FIRST_STEP - EXIT_ROOM
  const compact = free / (steps + 1) < MIN_COLUMN
  const column = compact ? Math.min(COMPACT_STEP, (width * 0.4) / steps) : Math.min(MAX_COLUMN, free / (steps + 1))
  const first = compact ? COMPACT_STEP : FIRST_STEP
  const rail = width - 8

  const spots: TrailLayout["spots"] = new Map()
  const lines: TrailLayout["lines"] = new Map()
  const exits: TrailLayout["exits"] = new Map()
  let rows = 0

  const place = (node: LayoutNode, depth: number, row: number, from: { x: number; y: number }) => {
    const x = START_X + first + depth * column
    const y = row * ROW_HEIGHT + LINE_Y
    const shares = !compact && !node.toAnswer && node.children.length > 0
    spots.set(node.id, { x, y, room: shares ? column - 34 : width - x - EXIT_ROOM - 10 })
    const corner = y === from.y ? 0 : CORNER
    lines.set(node.id, `M${from.x} ${from.y}V${y - corner}Q${from.x} ${y} ${from.x + corner} ${y}H${x}`)
    if (node.toAnswer) exits.set(node.id, `M${x} ${y}H${rail - CORNER}Q${rail} ${y} ${rail} ${y + CORNER}V`)
    rows = Math.max(rows, row + 1)
    node.children.forEach((child, index) => place(child, depth + 1, index === 0 && shares ? row : rows, { x, y }))
  }
  for (const node of roots) place(node, 0, rows, { x: START_X, y: -LINE_Y })

  const height = rows * ROW_HEIGHT
  for (const [id, line] of exits) exits.set(id, `${line}${height}`)
  return { compact, height, spots, lines, exits }
}
