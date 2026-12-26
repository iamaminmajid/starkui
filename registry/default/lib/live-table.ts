// What each cell of a researched table is worth, and where the table is weakest. No React in here, so your server can use the same file.

export type CellSource = {
  id: string
  /** Where it came from, such as "Price list 2026". */
  title: string
  /** Short extra, such as "Page 3" or a date. */
  meta?: string
  /** Only opens if it starts with http:// or https://. */
  url?: string
  /** The exact passage. The value is marked in it if it is there word for word. */
  excerpt?: string
}

/** What the agent sends for one cell. No cell at all means it has not started on it. */
export type TableCell =
  | {
      status: "working"
      /** What it does now, such as "Reading the price list". */
      doing?: string
    }
  | {
      status: "found"
      value: string
      sources: CellSource[]
      /** What the agent could not verify. This makes the cell unsure, whatever its sources are. */
      doubt?: string
    }
  | {
      status: "missing"
      /** The places it looked in. */
      looked?: string[]
      /** Anything else worth knowing, such as "They only answer by phone." */
      note?: string
    }

/** What a person put in a cell. The agent never overwrites it. */
export type CellCorrection = {
  value: string
  /** What the agent had when the person decided, or null if it had nothing. */
  was: string | null
  /** Where the person got it from. */
  from?: string
}

/** Values by row id, then by column id. */
export type ByCell<Value> = Record<string, Record<string, Value | undefined> | undefined>

export type CellState =
  /** Has a value, a source and no doubt. */
  | "backed"
  /** A person entered or confirmed it. */
  | "yours"
  /** Has a value, but something about it is not verified. */
  | "unsure"
  /** The agent looked and found nothing. */
  | "missing"
  /** The agent stopped before it got an answer. */
  | "unchecked"
  | "working"
  | "waiting"

export type ReadCell = {
  state: CellState
  /** Null whenever there is nothing to show. Never a guess. */
  value: string | null
  sources: CellSource[]
  doubt?: string
  doing?: string
  looked: string[]
  note?: string
  correction?: CellCorrection
  /** What the agent says now, if that changed after a person decided. */
  newer?: string
}

const filled = (value: unknown): value is string => typeof value === "string" && value.trim() !== ""

/** Decides what a cell may claim. A value without a source is unsure, and an empty value counts as not found. */
export function readCell(cell: TableCell | undefined, correction: CellCorrection | undefined, running: boolean): ReadCell {
  const agent = readAgentCell(cell, running)
  if (!correction || !filled(correction.value)) return agent
  const now = agent.value
  return {
    ...agent,
    state: "yours",
    value: correction.value,
    correction,
    newer: now !== null && now !== correction.was && now !== correction.value ? now : undefined,
  }
}

function readAgentCell(cell: TableCell | undefined, running: boolean): ReadCell {
  const nothing = { value: null, sources: [], looked: [] }
  // Once the agent has stopped, nothing is on its way anymore.
  if (!cell || cell.status === "working") {
    if (!running) return { ...nothing, state: "unchecked" }
    return cell ? { ...nothing, state: "working", doing: cell.doing } : { ...nothing, state: "waiting" }
  }
  if (cell.status === "missing") return { ...nothing, state: "missing", looked: cell.looked ?? [], note: cell.note }
  const sources = cell.sources ?? []
  if (!filled(cell.value)) return { ...nothing, state: "missing", looked: sources.map((source) => source.title), note: cell.doubt }
  const doubt = cell.doubt || (sources.length === 0 ? "The agent gave no source for this." : undefined)
  return { state: doubt ? "unsure" : "backed", value: cell.value, sources, doubt, looked: [] }
}

/** Whether a person should look at it. */
export const needsLook = (state: CellState) => state === "unsure" || state === "missing" || state === "unchecked"
export const isSolid = (state: CellState) => state === "backed" || state === "yours"
export const isPending = (state: CellState) => state === "working" || state === "waiting"

export type Tally = Record<CellState, number> & { total: number }

export function tally(states: CellState[]): Tally {
  const counts: Tally = { backed: 0, yours: 0, unsure: 0, missing: 0, unchecked: 0, working: 0, waiting: 0, total: states.length }
  for (const state of states) counts[state]++
  return counts
}

export type LineStrength = {
  index: number
  solid: number
  total: number
}

/**
 * The rows or columns with the smallest share of backed cells. Give it one list of states for each line.
 * Empty until the agent has been at every cell, and when no line is weaker than the others.
 */
export function weakest(lines: CellState[][]): LineStrength[] {
  if (lines.some((line) => line.includes("waiting"))) return []
  const strengths = lines.map((line, index) => ({ index, solid: line.filter(isSolid).length, total: line.length }))
  const share = ({ solid, total }: LineStrength) => (total ? solid / total : 1)
  const lowest = Math.min(...strengths.map(share))
  const found = strengths.filter((line) => share(line) === lowest)
  return found.length === lines.length ? [] : found
}

export type CellPlace = { row: number; column: number }

/** The next cell a person should look at, row by row, starting over at the end. */
export function nextToCheck(states: CellState[][], after: CellPlace | null): CellPlace | null {
  const places = states.flatMap((line, row) => line.flatMap((state, column) => (needsLook(state) ? [{ row, column }] : [])))
  if (!after) return places[0] ?? null
  return places.find(({ row, column }) => row > after.row || (row === after.row && column > after.column)) ?? places[0] ?? null
}

/** Where a key goes in a grid, or null if the key does something else. */
export function moveTo(key: string, control: boolean, from: CellPlace, rows: number, columns: number): CellPlace | null {
  const { row, column } = from
  const clamp = (value: number, size: number) => Math.max(0, Math.min(size - 1, value))
  const place = (nextRow: number, nextColumn: number) => ({ row: clamp(nextRow, rows), column: clamp(nextColumn, columns) })
  if (key === "Home") return place(control ? 0 : row, 0)
  if (key === "End") return place(control ? rows - 1 : row, columns - 1)
  if (control) return null
  if (key === "ArrowUp") return place(row - 1, column)
  if (key === "ArrowDown") return place(row + 1, column)
  if (key === "ArrowLeft") return place(row, column - 1)
  if (key === "ArrowRight") return place(row, column + 1)
  if (key === "PageUp") return place(row - 5, column)
  if (key === "PageDown") return place(row + 5, column)
  return null
}

/** Splits a passage around the value, so it can be marked. Null if the value is not in there word for word. */
export function findInExcerpt(excerpt: string, value: string | null): [string, string, string] | null {
  const wanted = value?.trim()
  if (!wanted) return null
  const letter = /[\p{L}\p{N}]/u
  for (let at = excerpt.indexOf(wanted); at >= 0; at = excerpt.indexOf(wanted, at + 1)) {
    const end = at + wanted.length
    // "5 days" is not in "15 days".
    if (letter.test(excerpt[at - 1] ?? "") && letter.test(wanted[0]!)) continue
    if (letter.test(excerpt[end] ?? "") && letter.test(wanted.at(-1)!)) continue
    return [excerpt.slice(0, at), wanted, excerpt.slice(end)]
  }
  return null
}

/** Sources come from the web, so only ordinary addresses may become links. */
export const safeUrl = (url: string | undefined) => (url && /^https?:\/\//i.test(url) ? url : undefined)
