// What a dashboard is made of, and which of its numbers nobody has checked.
// Whatever the agent sends goes through readPiece() first, so a wrong field or a made-up chart never reaches the screen.
import type { Place, Size } from "@/registry/default/lib/self-building-dashboard/arrange"
import { calculate, fieldOf, type Dataset, type DateStep, type Filter, type Group, type Measure, type Options, type Query, type Result } from "@/registry/default/lib/self-building-dashboard/data"

export const views = ["number", "line", "bars", "grid", "table", "note"] as const
export type View = (typeof views)[number]

export const sizes: Record<View, { least: Size; usual: Size }> = {
  number: { least: { w: 2, h: 2 }, usual: { w: 2, h: 2 } },
  line: { least: { w: 3, h: 3 }, usual: { w: 4, h: 4 } },
  bars: { least: { w: 3, h: 3 }, usual: { w: 4, h: 4 } },
  grid: { least: { w: 4, h: 3 }, usual: { w: 4, h: 4 } },
  table: { least: { w: 3, h: 3 }, usual: { w: 4, h: 4 } },
  note: { least: { w: 3, h: 2 }, usual: { w: 4, h: 2 } },
}

export type Piece = {
  /** The agent sends the same id again to change a piece. */
  id: string
  title: string
  view: View
  /** The one big chart that answers the question. The others stay small around it. */
  lead?: boolean
  size: Size
  /** What to calculate. Everything has one, except a note and a number the agent gives itself. */
  query?: Query
  /** A number or a word that isn't in the data. It always shows as not checked. */
  said?: { value: number | string; format?: Intl.NumberFormatOptions; /** Where the agent has it from. */ from?: string }
  /** For a note. `{late}` puts in the calculated number from `values.late`. */
  text?: string
  values?: Record<string, Query>
  /** For a table: the fields to show, and the one to sort by. */
  columns?: string[]
  sort?: { field: string; down: boolean }
  /** Compares a number with the period before. */
  compare?: boolean
  /** Something the agent assumed, such as "Up to 10 minutes late counts as on time." */
  unsure?: string
}

/** What the agent wants to do with a pinned piece. It stays as it is until a person decides. */
export type Wish = { remove: true } | { piece: Piece }
export type Placed = Piece & { /** Set once a person pinned, moved or changed it. The agent can't touch it anymore. */ pin?: Place; wish?: Wish }

// ---- Reading what the agent sent ----

class Problem extends Error {}
const fail = (text: string): never => {
  throw new Problem(text)
}
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value)
const isText = (value: unknown): value is string => typeof value === "string" && value.trim() !== ""

function readField(dataset: Dataset, id: unknown, type?: "number" | "date") {
  const field = typeof id === "string" ? fieldOf(dataset, id) : undefined
  if (!field) return fail(`The ${dataset.many} have no field called “${String(id)}”.`)
  if (type && field.type !== type) return fail(`“${field.label}” is not a ${type}.`)
  return field.id
}

function readFilters(dataset: Dataset, value: unknown): Filter[] {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) return fail("The filters are not a list.")
  return value.map((entry): Filter => {
    if (!isObject(entry)) return fail("A filter could not be read.")
    const field = readField(dataset, entry.field)
    const op = (["is", "not", "above", "below"] as const).find((known) => known === entry.op) ?? fail(`There is no filter called “${String(entry.op)}”.`)
    const wanted = entry.value
    if (Array.isArray(wanted) && wanted.length > 0 && op !== "above" && op !== "below") return { field, op, value: wanted.map(String) }
    if (isText(wanted) || (typeof wanted === "number" && Number.isFinite(wanted))) return { field, op, value: wanted }
    if (typeof wanted === "boolean") return { field, op, value: String(wanted) }
    return fail("A filter has no value.")
  })
}

function readMeasure(dataset: Dataset, value: unknown): Measure {
  if (!isObject(value)) return fail("It doesn’t say what to calculate.")
  switch (value.how) {
    case "count":
      return { how: "count" }
    case "sum":
    case "average":
    case "lowest":
    case "highest":
      return { how: value.how, field: readField(dataset, value.field, "number") }
    case "ratio":
      return { how: "ratio", field: readField(dataset, value.field, "number"), per: readField(dataset, value.per, "number"), ...(value.percent === true && { percent: true }) }
    case "share": {
      const where = readFilters(dataset, value.where)
      return where.length > 0 ? { how: "share", where } : fail("A share needs to say what to look for.")
    }
    default:
      return fail(`There is no calculation called “${String(value.how)}”.`)
  }
}

function readGroup(dataset: Dataset, value: unknown): Group {
  if (!isObject(value)) return fail("It doesn’t say how to split the numbers.")
  const field = readField(dataset, value.field)
  if (fieldOf(dataset, field)!.type !== "date") return { field }
  return { field, step: (["day", "week", "month", "weekday"] as DateStep[]).find((step) => step === value.step) ?? "week" }
}

function readQuery(datasets: Dataset[], value: unknown): Query {
  if (!isObject(value)) return fail("It doesn’t say what to calculate.")
  const dataset = datasets.find(({ id }) => id === value.data) ?? fail(`There is no data called “${String(value.data)}”.`)
  const query: Query = { data: dataset.id, measure: readMeasure(dataset, value.measure ?? { how: "count" }) }
  if (value.by != null) query.by = readGroup(dataset, value.by)
  if (value.across != null) query.across = readGroup(dataset, value.across)
  const where = readFilters(dataset, value.where)
  if (where.length > 0) query.where = where
  if (value.period != null) {
    if (!isObject(value.period)) return fail("The period could not be read.")
    const days = value.period.days
    if (typeof days !== "number" || !(days >= 1) || days > 36_500) return fail("The period needs a number of days.")
    query.period = { field: readField(dataset, value.period.field, "date"), days: Math.round(days) }
  }
  if (typeof value.limit === "number" && value.limit >= 1) query.limit = Math.round(value.limit)
  return query
}

function readSize(view: View, value: unknown): Size {
  const { least, usual } = sizes[view]
  const read = (side: "w" | "h", most: number) => {
    const wanted = isObject(value) ? value[side] : undefined
    return typeof wanted === "number" && Number.isFinite(wanted) ? Math.min(most, Math.max(least[side], Math.round(wanted))) : usual[side]
  }
  return { w: read("w", 12), h: read("h", 12) }
}

function readFormat(value: unknown): Intl.NumberFormatOptions | undefined {
  if (!isObject(value)) return undefined
  try {
    new Intl.NumberFormat("en", value)
    return value
  } catch {
    return undefined
  }
}

/** Keeps only what the dashboard understands. Says in words what is wrong with the rest. */
export function readPiece(value: unknown, datasets: Dataset[]): { piece: Piece } | { problem: string; title: string } {
  const title = isObject(value) && isText(value.title) ? value.title.trim() : "A piece without a name"
  try {
    if (!isObject(value) || !isText(value.id)) return fail("It has no id.")
    const view = views.find((known) => known === value.view) ?? fail(`There is no view called “${String(value.view)}”.`)
    const piece: Piece = { id: value.id, title, view, size: readSize(view, value.size) }
    if (value.lead === true && view !== "number" && view !== "note") piece.lead = true
    if (isText(value.unsure)) piece.unsure = value.unsure.trim()

    if (view === "note") {
      piece.text = isText(value.text) ? value.text.trim() : fail("The note is empty.")
      if (value.values != null) {
        if (!isObject(value.values)) return fail("The numbers in the note could not be read.")
        piece.values = Object.fromEntries(Object.entries(value.values).map(([name, query]) => [name, { ...readQuery(datasets, query), by: undefined, across: undefined }]))
      }
      for (const part of readNote(piece.text)) if (part.type === "value" && !Object.hasOwn(piece.values ?? {}, part.name)) return fail(`The note uses “${part.name}”, but doesn’t say how to calculate it.`)
      return { piece }
    }
    if (view === "number" && value.said != null) {
      if (!isObject(value.said) || !(isText(value.said.value) || (typeof value.said.value === "number" && Number.isFinite(value.said.value)))) return fail("The number is missing.")
      const format = readFormat(value.said.format)
      piece.said = { value: value.said.value, ...(format && { format }), ...(isText(value.said.from) && { from: value.said.from.trim() }) }
      return { piece }
    }

    piece.query = readQuery(datasets, value.query)
    const dataset = datasets.find(({ id }) => id === piece.query!.data)!
    if (view === "line" && (!piece.query.by || fieldOf(dataset, piece.query.by.field)!.type !== "date" || piece.query.by.step === "weekday")) return fail("A line needs days, weeks or months.")
    if ((view === "bars" || view === "grid") && !piece.query.by) return fail("It doesn’t say how to split the numbers.")
    if (view === "grid" && !piece.query.across) return fail("A grid needs two ways to split the numbers.")
    if (view !== "grid") delete piece.query.across
    if (view === "number") {
      const by = piece.query.by
      if (by && (fieldOf(dataset, by.field)!.type !== "date" || by.step === "weekday")) delete piece.query.by
      if (value.compare === true && piece.query.period) piece.compare = true
    }
    if (view === "table") {
      piece.columns = Array.isArray(value.columns) && value.columns.length > 0 ? value.columns.map((column) => readField(dataset, column)) : dataset.fields.slice(0, 5).map((field) => field.id)
      if (isObject(value.sort)) piece.sort = { field: readField(dataset, value.sort.field), down: value.sort.down !== false }
      delete piece.query.by
      piece.query.measure = { how: "count" }
    }
    return { piece }
  } catch (error) {
    if (error instanceof Problem) return { problem: error.message, title }
    throw error
  }
}

// ---- Notes ----

export type NotePart = { type: "text"; text: string } | { type: "loose"; text: string } | { type: "value"; name: string }

/** Finds the calculated numbers in a text, and the loose ones that the agent wrote itself. Numbers written as words are not found. */
export function readNote(text: string): NotePart[] {
  const parts: NotePart[] = []
  let end = 0
  for (const match of text.matchAll(/\{([\w-]+)\}|[€$£]?\d+(?:[.,:]\d+)*\s?%?/g)) {
    // A digit inside a word, such as "B12", is a name and not an amount.
    if (match[1] === undefined && /[\p{L}_]/u.test(text[match.index - 1] ?? "")) continue
    if (match.index > end) parts.push({ type: "text", text: text.slice(end, match.index) })
    const found = match[0].trimEnd()
    parts.push(match[1] !== undefined ? { type: "value", name: match[1] } : { type: "loose", text: found })
    end = match.index + found.length
  }
  if (end < text.length) parts.push({ type: "text", text: text.slice(end) })
  return parts
}

// ---- Which numbers nobody has checked ----

export type Doubt = { kind: "said" | "unsure" | "gap" | "partly-loaded" | "loose"; text: string; /** The rows behind it. */ rows?: number[] }

export type Outcome = {
  dataset?: Dataset
  result?: Result
  /** For a note. */
  values?: Record<string, { dataset: Dataset; query: Query; result: Result }>
  doubts: Doubt[]
  /** The filter on the whole dashboard doesn't work on this piece. */
  unfiltered: boolean
  /** Changes as soon as anything a person looked at changes. */
  seen: string
}

const count = (n: number, dataset: Dataset) => `${n.toLocaleString("en")} ${n === 1 ? dataset.one : dataset.many}`

function gapsOf(dataset: Dataset, result: Result): Doubt[] {
  const doubts: Doubt[] = result.gaps.map(({ field, rows, why }) => {
    const start = `${count(rows.length, dataset)} ${rows.length === 1 ? "has" : "have"} no ${field.label}`
    return { kind: "gap", rows, text: why === "group" ? `${start}.` : why === "value" ? `${start}, so ${rows.length === 1 ? "it isn’t" : "they aren’t"} in this number.` : `${start}, so nobody knows if ${rows.length === 1 ? "it belongs" : "they belong"} here.` }
  })
  if (dataset.total !== undefined && dataset.total > dataset.rows.length) doubts.push({ kind: "partly-loaded", text: `Only ${dataset.rows.length.toLocaleString("en")} of ${count(dataset.total, dataset)} are loaded.` })
  return doubts
}

/** Calculates a piece and finds everything about it that nobody can vouch for. */
export function workOut(piece: Piece, datasets: Dataset[], options: Options = {}): Outcome {
  const of = (query: Query) => datasets.find(({ id }) => id === query.data)
  const doubts: Doubt[] = []
  if (piece.unsure) doubts.push({ kind: "unsure", text: piece.unsure })
  const only = options.only ?? null
  const outcome: Outcome = { doubts, unfiltered: false, seen: "" }
  const recipe = [piece.view, piece.title, piece.query, piece.said, piece.text, piece.values, piece.columns, piece.sort, piece.unsure]

  if (piece.view === "note") {
    outcome.values = {}
    for (const [name, query] of Object.entries(piece.values ?? {})) {
      const dataset = of(query)
      if (!dataset) continue
      const result = calculate(dataset, query, options)
      outcome.values[name] = { dataset, query, result }
      for (const doubt of gapsOf(dataset, result)) if (!doubts.some((other) => other.text === doubt.text)) doubts.push(doubt)
    }
    const loose = readNote(piece.text ?? "").flatMap((part) => (part.type === "loose" ? [part.text] : []))
    if (loose.length > 0) doubts.push({ kind: "loose", text: `The agent wrote ${loose.join(", ")} itself. Nothing here calculates it.` })
    outcome.unfiltered = only !== null && Object.values(outcome.values).some(({ dataset }) => !fieldOf(dataset, only.field))
    outcome.seen = JSON.stringify([recipe, only, Object.values(outcome.values).map(({ result }) => [result.value, result.gaps.map((gap) => gap.rows.length)])])
    return outcome
  }
  if (piece.said) {
    doubts.unshift({ kind: "said", text: `The agent’s own number, it isn’t in your data.${piece.said.from ? ` It says it comes from ${piece.said.from}.` : " It doesn’t say where it comes from."}` })
    outcome.unfiltered = only !== null
    outcome.seen = JSON.stringify(recipe)
    return outcome
  }
  const dataset = piece.query && of(piece.query)
  // A saved dashboard can outlive the data it was made for.
  if (!piece.query || !dataset) {
    doubts.push({ kind: "gap", text: "The data for this piece is gone." })
    return outcome
  }
  const result = calculate(dataset, piece.query, options)
  doubts.push(...gapsOf(dataset, result))
  outcome.dataset = dataset
  outcome.result = result
  outcome.unfiltered = only !== null && !fieldOf(dataset, only.field)
  outcome.seen = JSON.stringify([recipe, only, result.value, result.rows.length, result.groups.map((group) => [group.key, group.value]), result.gaps.map((gap) => gap.rows.length), dataset.total ?? null])
  return outcome
}

/** The chart that leads: the one the agent chose, or else the first chart. A pinned piece keeps the size a person gave it. */
export function leadOf(pieces: Placed[]): string | null {
  const charts = pieces.filter((piece) => piece.view !== "number" && piece.view !== "note")
  const chosen = charts.find((piece) => piece.lead && !piece.pin)
  if (chosen) return chosen.id
  return charts.some((piece) => piece.pin && piece.pin.w >= wideLead) ? null : (charts.find((piece) => !piece.pin)?.id ?? null)
}
/** From this many columns on, a chart stands free on the page instead of in a box. */
export const wideLead = 9

/** A person's check. It only counts for the numbers that were on the screen at that moment. */
export type Check = { seen: string; at: string; by?: string }
export type Standing = "calculated" | "unchecked" | "checked"

export function standingOf(outcome: Outcome, check: Check | undefined): Standing {
  if (check && outcome.seen !== "" && check.seen === outcome.seen) return "checked"
  return outcome.doubts.length > 0 ? "unchecked" : "calculated"
}
