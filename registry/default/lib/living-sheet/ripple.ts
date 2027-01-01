// What happens to a sheet when some cells change: which formulas follow, in which order, and what deserves a look.
import { addressOf, calculateFormula, cornersOf, isError, isFormula, placeOf, readFormula, readInput, same, type SheetValue } from "@/registry/default/lib/living-sheet/formula"

export type SheetFormat = {
  style: "number" | "money" | "percent"
  /** How many digits after the point. */
  digits?: number
  /** A currency code for "money", such as "EUR". */
  currency?: string
}

export type SheetCell = {
  /** What a person would type: "Rent", "1200", "12%" or "=SUM(B2:B9)". */
  input: string
  format?: SheetFormat
  strong?: boolean
  /** By default, numbers are on the right and text is on the left. */
  align?: "left" | "right" | "center"
  /** Why the agent isn't sure about this input. It stays marked until a person checks it or types something else. */
  unsure?: string
}

/** By address, such as "B4". Cells that are left out are empty. */
export type SheetCells = Record<string, SheetCell>

export type SheetEdit = {
  cell: string
  /** What the agent wants to put there, as a person would type it. */
  input: string
  /** What the agent read there. If the cell is different by now, the person sees that. */
  was?: string
  why?: string
  /** Where the new value comes from, such as "Supplier list, page 2". */
  basis?: string
  /** What the agent couldn't verify about it. */
  unsure?: string
}

export type SheetProposal = {
  id: string
  title: string
  summary?: string
  edits: SheetEdit[]
  /** What the agent couldn't check about the change as a whole. */
  unchecked?: string[]
}

const byPlace = (a: string, b: string) => {
  const [left, right] = [placeOf(a)!, placeOf(b)!]
  return left.row - right.row || left.column - right.column
}

export type Calculated = {
  values: Map<string, SheetValue>
  /** The cells each formula reads. Empty cells are left out, unless they are in `cells`. */
  reads: Map<string, string[]>
  /** Every cell after the cells it reads. */
  order: string[]
}

export function calculate(cells: SheetCells): Calculated {
  const values = new Map<string, SheetValue>()
  const reads = new Map<string, string[]>()
  const readers = new Map<string, string[]>()
  const addresses = Object.keys(cells).filter(placeOf)
  const known = new Set(addresses)

  for (const address of addresses) {
    const { input } = cells[address]!
    if (!isFormula(input)) {
      values.set(address, readInput(input))
      continue
    }
    const formula = readFormula(input)
    const from = isError(formula) ? [] : [...new Set(formula.reads.flatMap((range) => cellsIn(range, known)))]
    reads.set(address, from)
    for (const cell of from) readers.set(cell, [...(readers.get(cell) ?? []), address])
  }

  // Cells whose inputs are all ready come first. What is left at the end goes in circles, or follows from a circle.
  const open = new Map(addresses.map((address) => [address, reads.get(address)?.length ?? 0]))
  const order: string[] = []
  const settle = (ready: string[]) => {
    for (let next = ready.pop(); next !== undefined; next = ready.pop()) {
      if (!open.delete(next)) continue
      order.push(next)
      if (reads.has(next) && !values.has(next)) values.set(next, calculateFormula(readFormula(cells[next]!.input), (address) => values.get(address) ?? null))
      for (const reader of readers.get(next) ?? []) {
        const left = open.get(reader)
        if (left === undefined) continue
        open.set(reader, left - 1)
        if (left === 1) ready.push(reader)
      }
    }
  }
  settle(addresses.filter((address) => open.get(address) === 0).reverse())
  const loops = [...open.keys()].filter((address) => reaches(address, address, reads))
  for (const address of loops) values.set(address, { error: "#LOOP!" })
  settle(loops)
  return { values, reads, order }
}

function reaches(from: string, to: string, reads: Map<string, string[]>): boolean {
  const seen = new Set<string>()
  const open = [...(reads.get(from) ?? [])]
  for (let next = open.pop(); next !== undefined; next = open.pop()) {
    if (next === to) return true
    if (seen.has(next)) continue
    seen.add(next)
    open.push(...(reads.get(next) ?? []))
  }
  return false
}

/** The addresses in "B2:D9", or only the ones in `known`. */
export function cellsIn(range: string, known?: ReadonlySet<string>): string[] {
  const corners = cornersOf(range)
  if (!corners) return []
  const [from, to] = corners
  if (known && (to.column - from.column + 1) * (to.row - from.row + 1) > known.size)
    return [...known].filter((address) => {
      const { column, row } = placeOf(address)!
      return column >= from.column && column <= to.column && row >= from.row && row <= to.row
    })
  const found: string[] = []
  for (let row = from.row; row <= to.row; row++)
    for (let column = from.column; column <= to.column; column++) {
      const address = addressOf({ column, row })
      if (!known || known.has(address)) found.push(address)
    }
  return found
}

const sameValue = (a: SheetValue, b: SheetValue) =>
  isError(a) || isError(b) ? isError(a) && isError(b) && a.error === b.error : typeof a === "number" && typeof b === "number" ? same(a, b) : a === b

/** Everything a set of edits does to a sheet. */
export type Ripple = {
  after: SheetCells
  before: Calculated
  now: Calculated
  /** The cells the edits really change, by address. */
  edited: string[]
  /** For every cell that changes: 0 for an edit, and one more than the latest cell it follows from. */
  level: Map<string, number>
  /** For every formula that changes: the changed cells it reads. */
  causes: Map<string, string[]>
  /** The highest level. */
  last: number
  /** Formulas that read something that changed, and still give the same result. */
  steady: string[]
}

export function applyEdits(cells: SheetCells, edits: Pick<SheetEdit, "cell" | "input" | "unsure">[]): SheetCells {
  const after = { ...cells }
  for (const { cell, input, unsure } of edits) {
    const { unsure: _, ...rest } = after[cell] ?? { input: "" }
    after[cell] = { ...rest, input, ...(unsure && { unsure }) }
  }
  return after
}

export function trace(cells: SheetCells, edits: Pick<SheetEdit, "cell" | "input" | "unsure">[], before = calculate(cells)): Ripple {
  const real = edits.filter(({ cell, input }) => (cells[cell]?.input ?? "") !== input)
  const after = applyEdits(cells, real)
  const now = calculate(after)
  const edited = new Set(real.map(({ cell }) => cell))
  const level = new Map<string, number>()
  const causes = new Map<string, string[]>()
  const steady: string[] = []

  for (const address of now.order) {
    const from = (now.reads.get(address) ?? []).filter((cell) => level.has(cell))
    if (!edited.has(address) && sameValue(before.values.get(address) ?? null, now.values.get(address) ?? null)) {
      if (from.length > 0) steady.push(address)
      continue
    }
    level.set(address, from.length === 0 ? 0 : 1 + Math.max(...from.map((cell) => level.get(cell)!)))
    if (from.length > 0) causes.set(address, from)
  }
  return { after, before, now, edited: [...edited].sort(byPlace), level, causes, last: Math.max(0, ...level.values()), steady }
}

/** The changed cells that lead to this one, and which of them are edits. */
export function pathTo(address: string, { causes, edited }: Pick<Ripple, "causes" | "edited">) {
  const cells = new Set([address])
  const open = [address]
  for (let next = open.pop(); next !== undefined; next = open.pop())
    for (const cause of causes.get(next) ?? []) {
      if (cells.has(cause)) continue
      cells.add(cause)
      open.push(cause)
    }
  return { cells, edits: edited.filter((cell) => cells.has(cell) && cell !== address) }
}

/** The cells with an open doubt that this cell's value rests on, including itself. */
export function doubtsBehind(address: string, cells: SheetCells, reads: Map<string, string[]>): string[] {
  const seen = new Set([address])
  const open = [address]
  for (let next = open.pop(); next !== undefined; next = open.pop())
    for (const cell of reads.get(next) ?? []) {
      if (seen.has(cell)) continue
      seen.add(cell)
      open.push(cell)
    }
  return [...seen].filter((cell) => cells[cell]?.unsure).sort(byPlace)
}

// Names

const label = (cells: SheetCells, column: number, row: number) => {
  const input = cells[addressOf({ column, row })]?.input ?? ""
  const value = isFormula(input) ? null : readInput(input)
  return typeof value === "string" ? value : null
}

/** What a person would call the row and the column of a cell, from the text next to it and above it. */
export function namesOf(address: string, cells: SheetCells): { row: string | null; column: string | null } {
  const place = placeOf(address)
  if (!place) return { row: null, column: null }
  let row: string | null = null
  for (let column = place.column - 1; column >= 0 && !row; column--) row = label(cells, column, place.row)
  let column: string | null = null
  // An empty cell ends the table, so a heading further up belongs to something else.
  for (let above = place.row - 1; above >= 0 && !column && cells[addressOf({ column: place.column, row: above })]?.input; above--) column = label(cells, place.column, above)
  return { row, column }
}

export function nameOf(address: string, cells: SheetCells): string {
  const { row, column } = namesOf(address, cells)
  return [row, column].filter(Boolean).join(", ") || address
}

// What deserves a look

export type Finding = {
  kind: "error" | "below-zero" | "formula-replaced" | "moved"
  text: string
  cells: string[]
}

/** "Jan, Feb and Mar", or "Jan, Feb, Mar and 3 more". */
export const inWords = (items: string[]) => (items.length < 2 ? (items[0] ?? "") : items.length > 4 ? `${items.slice(0, 3).join(", ")} and ${items.length - 3} more` : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`)

/** Things in the result that a person would want to know before accepting. Calculated from the sheet, not told by the agent. */
export function findings(cells: SheetCells, ripple: Ripple, edits: SheetEdit[]): Finding[] {
  const { before, now, after, level, edited } = ripple
  const found: Finding[] = []
  const changed = [...level.keys()].sort(byPlace)

  // One finding for a whole row, or a loss in June to December would fill the list.
  const byRow = (addresses: string[], kind: Finding["kind"], say: (name: string) => string) => {
    const rows = new Map<number, string[]>()
    for (const address of addresses) {
      const { row } = placeOf(address)!
      rows.set(row, [...(rows.get(row) ?? []), address])
    }
    for (const group of rows.values()) {
      const names = group.map((address) => namesOf(address, after))
      const columns = names.flatMap(({ column }) => column ?? [])
      const row = names[0]!.row ?? inWords(group)
      found.push({ kind, text: say(columns.length ? `${row} (${inWords(columns)})` : row), cells: group })
    }
  }

  const broken = changed.filter((address) => isError(now.values.get(address)) && !isError(before.values.get(address)))
  // Errors spread. The first ones are the ones to fix.
  byRow(broken.filter((address) => !now.reads.get(address)?.some((cell) => broken.includes(cell) && cell !== address)), "error", (name) => `${name} stops working.`)
  byRow(
    changed.filter((address) => {
      const [was, is] = [before.values.get(address), now.values.get(address)]
      return ripple.causes.has(address) && typeof was === "number" && typeof is === "number" && was >= 0 && is < 0
    }),
    "below-zero",
    (name) => `${name} goes below zero.`
  )
  for (const address of edited) {
    const input = after[address]!.input
    if (isFormula(cells[address]?.input ?? "") && !isFormula(input))
      found.push({ kind: "formula-replaced", text: `${nameOf(address, after)} was a formula. ${input ? "As a fixed value" : "Empty"}, it no longer follows the rest.`, cells: [address] })
  }
  for (const edit of edits)
    if (edit.was !== undefined && edit.was !== (cells[edit.cell]?.input ?? "") && edited.includes(edit.cell))
      found.push({ kind: "moved", text: `${nameOf(edit.cell, after)} was changed after the agent read it.`, cells: [edit.cell] })
  return found
}

// Showing

const formatters = new Map<string, Intl.NumberFormat>()

export function showValue(value: SheetValue, format?: SheetFormat): string {
  if (value === null) return ""
  if (isError(value)) return value.error
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE"
  if (typeof value === "string") return value
  const { style = "number", digits, currency = "USD" } = format ?? {}
  const key = `${style} ${digits} ${currency}`
  let formatter = formatters.get(key)
  if (!formatter) {
    formatter = new Intl.NumberFormat("en-US", {
      ...(style === "money" ? { style: "currency", currency } : style === "percent" ? { style: "percent" } : {}),
      minimumFractionDigits: digits ?? 0,
      maximumFractionDigits: digits ?? (style === "money" ? 2 : style === "percent" ? 1 : 6),
    })
    formatters.set(key, formatter)
  }
  // Rounding can leave "-0", which reads like a mistake.
  return formatter.format(value).replace(/^-(\D*0(?:\.0+)?\D*)$/, "$1")
}

export const showCell = (address: string, cells: SheetCells, values: Map<string, SheetValue>) => {
  const cell = cells[address]
  // "12%" typed into a plain cell should still look like 12%.
  const format = cell?.format ?? (cell && !isFormula(cell.input) && cell.input.trim().endsWith("%") ? ({ style: "percent" } as const) : undefined)
  return showValue(values.get(address) ?? null, format)
}

// Talking to a model

/** The sheet as text for a model: every filled cell with its address, what was typed and what it shows. */
export function sheetAsText(cells: SheetCells): string {
  const { values } = calculate(cells)
  return Object.keys(cells)
    .filter((address) => placeOf(address) && cells[address]!.input)
    .sort(byPlace)
    .map((address) => `${address}: ${cells[address]!.input}${isFormula(cells[address]!.input) ? ` → ${showCell(address, cells, values)}` : ""}`)
    .join("\n")
}

/** Checks what a model sent before it is shown. Throws an error that says what is wrong, so you can send it back to the model. */
export function readProposal(data: unknown, id: string): SheetProposal {
  const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : undefined)
  const { title, summary, edits, unchecked } = (data ?? {}) as Record<string, unknown>
  if (!text(title)) throw new Error("The proposal has no title.")
  if (!Array.isArray(edits) || edits.length === 0) throw new Error("The proposal has no edits.")
  const byCell = new Map<string, SheetEdit>()
  for (const entry of edits as Record<string, unknown>[]) {
    const place = placeOf(text(entry?.cell) ?? "")
    if (!place) throw new Error(`"${String(entry?.cell)}" is not a cell.`)
    const input = typeof entry.input === "number" ? String(entry.input) : entry.input
    if (typeof input !== "string") throw new Error(`The edit of ${addressOf(place)} has no input.`)
    if (isFormula(input) && isError(readFormula(input))) throw new Error(`${addressOf(place)}: ${input} is not a complete formula.`)
    const cell = addressOf(place)
    byCell.set(cell, { cell, input, was: typeof entry.was === "string" ? entry.was : undefined, why: text(entry.why), basis: text(entry.basis), unsure: text(entry.unsure) })
  }
  return { id, title: text(title)!, summary: text(summary), edits: [...byCell.values()], unchecked: Array.isArray(unchecked) ? unchecked.flatMap((item) => text(item) ?? []) : undefined }
}
