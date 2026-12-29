// Works out every number on the dashboard. No React in here, so your server can use the same file.
// The agent only says what to calculate. It never sends the numbers themselves, and rows that can't be counted are kept to show.

export type Cell = string | number | boolean | null | undefined
export type Row = Record<string, Cell>

export type Field = {
  id: string
  /** In the middle of a sentence, such as "delay" or "route". */
  label: string
  /** Dates are written as 2026-12-29. A time after it is ignored. */
  type: "number" | "text" | "date"
  /** How to write the numbers in this field. */
  format?: Intl.NumberFormatOptions
  /** Tells the agent what the field means, such as "Minutes late at the last stop". */
  about?: string
}

export type Dataset = {
  id: string
  /** One row and several rows, such as "trip" and "trips". */
  one: string
  many: string
  fields: Field[]
  rows: Row[]
  /** How many rows there really are, if `rows` doesn't hold all of them. */
  total?: number
  /** The last day the rows cover, such as 2026-12-29. "The last 30 days" ends here. */
  until: string
}

export type Filter = { field: string; op: "is" | "not" | "above" | "below"; value: string | number | string[] }

export type Measure =
  | { how: "count" }
  | { how: "sum" | "average" | "lowest" | "highest"; field: string }
  /** The sum of one field for each one of another, such as revenue per passenger. */
  | { how: "ratio"; field: string; per: string; percent?: boolean }
  /** How many of the rows fit, in percent. */
  | { how: "share"; where: Filter[] }

export type DateStep = "day" | "week" | "month" | "weekday"
export type Group = { field: string; step?: DateStep }
/** The last days of a date field, counted back from `until`. */
export type Period = { field: string; days: number }

export type Query = {
  /** The id of the dataset. */
  data: string
  measure: Measure
  by?: Group
  /** A second way to split, for the grid. */
  across?: Group
  where?: Filter[]
  period?: Period
  /** Shows only the biggest groups. The others are put together, not dropped. */
  limit?: number
}

/** Rows that belong here, or may belong here, but could not be counted. */
export type Gap = { field: Field; rows: number[]; /** filter: nobody knows if they belong here. */ why: "value" | "filter" | "group" }

export type ResultGroup = {
  /** Null for the rows where the field is empty. */
  key: string | null
  label: string
  value: number | null
  rows: number[]
  /** The week or month isn't covered completely, so it looks lower than it is. */
  partial?: boolean
  /** Several small groups put together. */
  rest?: boolean
}

export type Result = {
  value: number | null
  groups: ResultGroup[]
  /** The columns of a grid, and its cells by "row key|column key". */
  across: { key: string | null; label: string }[]
  cells: Map<string, { value: number | null; rows: number[] }>
  /** Positions in `dataset.rows`. */
  rows: number[]
  gaps: Gap[]
}

const day = 86_400_000
const isEmpty = (cell: Cell) => cell === null || cell === undefined || cell === "" || (typeof cell === "number" && !Number.isFinite(cell))

/** Reads the day as it is written, so nobody's time zone can move a row to another day. */
export function readDay(cell: Cell): number | null {
  const match = typeof cell === "string" ? /^(\d{4})-(\d{2})-(\d{2})(?!\d)/.exec(cell) : null
  if (!match) return null
  const [year, month, date] = [Number(match[1]), Number(match[2]) - 1, Number(match[3])]
  const time = Date.UTC(year, month, date)
  // 2026-02-31 is not a day.
  return new Date(time).getUTCMonth() === month && new Date(time).getUTCDate() === date ? time / day : null
}

const writeDay = (value: number) => new Date(value * day).toISOString().slice(0, 10)
export const fieldOf = (dataset: Dataset, id: string) => dataset.fields.find((field) => field.id === id)
const readNumber = (cell: Cell) => (typeof cell === "number" && Number.isFinite(cell) ? cell : null)

/** True, false, or null if the field is empty and nobody can tell. */
export function fits(row: Row, filter: Filter): boolean | null {
  const cell = row[filter.field]
  if (isEmpty(cell)) return null
  if (filter.op === "is" || filter.op === "not") {
    const wanted = Array.isArray(filter.value) ? filter.value : [filter.value]
    return wanted.some((value) => String(value) === String(cell)) === (filter.op === "is")
  }
  const [a, b] = [readNumber(cell), Number(filter.value)]
  if (a !== null) return filter.op === "above" ? a > b : a < b
  // Dates can be compared as text, because they start with the year.
  if (readDay(cell) === null || readDay(String(filter.value)) === null) return null
  return filter.op === "above" ? readDay(cell)! > readDay(String(filter.value))! : readDay(cell)! < readDay(String(filter.value))!
}

const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
const isoWeekday = (value: number) => (((value + 3) % 7) + 7) % 7

function bucketStart(value: number, step: DateStep) {
  if (step === "week") return value - isoWeekday(value)
  if (step === "month") return readDay(`${writeDay(value).slice(0, 7)}-01`)!
  return value
}
function nextBucket(start: number, step: DateStep) {
  if (step === "week") return start + 7
  if (step !== "month") return start + 1
  const date = new Date(start * day)
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1) / day
}

export const stepOf = (dataset: Dataset, group: Group): DateStep | undefined => (fieldOf(dataset, group.field)?.type === "date" ? (group.step ?? "day") : undefined)

function keyOf(row: Row, group: Group, step: DateStep | undefined): string | null {
  const cell = row[group.field]
  if (isEmpty(cell)) return null
  if (!step) return String(cell)
  const value = readDay(cell)
  if (value === null) return null
  return step === "weekday" ? String(isoWeekday(value)) : writeDay(bucketStart(value, step))
}

export function labelOf(dataset: Dataset, group: Group, key: string | null, locale = "en"): string {
  const step = stepOf(dataset, group)
  if (key === null) return `No ${fieldOf(dataset, group.field)?.label ?? group.field}`
  if (!step) return key
  if (step === "weekday") return weekdays[Number(key)] ?? key
  return new Intl.DateTimeFormat(locale, { timeZone: "UTC", month: "short", ...(step === "month" ? { year: "numeric" } : { day: "numeric" }) }).format(new Date(`${key}T00:00:00Z`))
}

/** The number for some rows, and the rows it could not use. */
function measure(rows: number[], dataset: Dataset, how: Measure): { value: number | null; used: number[]; missing: Map<string, number[]> } {
  const missing = new Map<string, number[]>()
  const miss = (field: string, row: number) => {
    const rows = missing.get(field)
    if (rows) rows.push(row)
    else missing.set(field, [row])
  }
  if (how.how === "count") return { value: rows.length, used: rows, missing }

  const used: number[] = []
  if (how.how === "share") {
    let hits = 0
    for (const row of rows) {
      const answers = how.where.map((filter) => fits(dataset.rows[row]!, filter))
      // One "no" is enough to know, whatever is missing next to it.
      if (answers.includes(false)) used.push(row)
      else if (answers.includes(null)) miss(how.where[answers.indexOf(null)]!.field, row)
      else {
        used.push(row)
        hits++
      }
    }
    return { value: used.length > 0 ? hits / used.length : null, used, missing }
  }

  let [sum, per, lowest, highest] = [0, 0, Infinity, -Infinity]
  for (const row of rows) {
    const value = readNumber(dataset.rows[row]![how.field])
    const other = how.how === "ratio" ? readNumber(dataset.rows[row]![how.per]) : 1
    if (value === null) miss(how.field, row)
    else if (other === null) miss((how as { per: string }).per, row)
    else {
      used.push(row)
      sum += value
      per += other
      lowest = Math.min(lowest, value)
      highest = Math.max(highest, value)
    }
  }
  if (how.how === "sum") return { value: used.length > 0 || rows.length === 0 ? sum : null, used, missing }
  if (used.length === 0) return { value: null, used, missing }
  const value = how.how === "lowest" ? lowest : how.how === "highest" ? highest : per === 0 ? null : sum / per
  return { value, used, missing }
}

const addsUp = (how: Measure) => how.how === "count" || how.how === "sum"

export type Options = {
  /** A filter on the whole dashboard. Ignored if this dataset has no such field. */
  only?: Filter | null
  /** 1: the period before. */
  back?: number
  locale?: string
}

/** The first and the last day a query looks at. */
export function spanOf(dataset: Dataset, period: Period, back = 0) {
  const until = (readDay(dataset.until) ?? 0) - back * period.days
  return { from: until - period.days + 1, until }
}

export function calculate(dataset: Dataset, query: Omit<Query, "data">, { only, back = 0, locale = "en" }: Options = {}): Result {
  const gaps = new Map<string, Gap>()
  const gap = (id: string, why: Gap["why"], rows: number[]) => {
    const field = fieldOf(dataset, id) ?? { id, label: id, type: "text" as const }
    const found = gaps.get(`${why}:${id}`)
    if (found) for (const row of rows) found.rows.push(row)
    else gaps.set(`${why}:${id}`, { field, why, rows: [...rows] })
  }

  const filters = [...(query.where ?? []), ...(only && fieldOf(dataset, only.field) ? [only] : [])]
  const span = query.period && spanOf(dataset, query.period, back)
  const chosen: number[] = []
  dataset.rows.forEach((row, index) => {
    let unknown: string | undefined
    if (span) {
      const at = readDay(row[query.period!.field])
      if (at === null) unknown = query.period!.field
      else if (at < span.from || at > span.until) return
    }
    for (const filter of filters) {
      const answer = fits(row, filter)
      if (answer === false) return
      if (answer === null) unknown ??= filter.field
    }
    if (unknown === undefined) chosen.push(index)
    else gap(unknown, "filter", [index])
  })

  const whole = measure(chosen, dataset, query.measure)
  whole.missing.forEach((rows, field) => gap(field, "value", rows))

  const split = (group: Group) => {
    const step = stepOf(dataset, group)
    const found = new Map<string | null, number[]>()
    for (const row of chosen) {
      const key = keyOf(dataset.rows[row]!, group, step)
      const rows = found.get(key)
      if (rows) rows.push(row)
      else found.set(key, [row])
    }
    return { step, found }
  }

  let groups: ResultGroup[] = []
  let across: Result["across"] = []
  const cells: Result["cells"] = new Map()
  if (query.by) {
    const by = query.by
    const { step, found } = split(by)
    if (found.has(null)) gap(by.field, "group", found.get(null)!)
    const days = [...found.keys()].filter((key) => key !== null)
    // A week without any trips is still a week.
    if (step && step !== "weekday" && days.length > 0) {
      const sameField = span && query.period!.field === by.field ? span : null
      const covered = { from: sameField?.from ?? -Infinity, until: Math.min(sameField?.until ?? Infinity, readDay(dataset.until) ?? Infinity) }
      const [first, last] = [days.reduce((a, b) => (a < b ? a : b)), days.reduce((a, b) => (a > b ? a : b))].map((key) => readDay(key)!) as [number, number]
      const start = sameField ? bucketStart(sameField.from, step) : first
      const end = Math.max(last, Number.isFinite(covered.until) ? bucketStart(covered.until, step) : last)
      for (let at = start; at <= end; at = nextBucket(at, step)) {
        const key = writeDay(at)
        const rows = found.get(key) ?? []
        const partial = at < covered.from || nextBucket(at, step) - 1 > covered.until
        groups.push({ key, label: labelOf(dataset, by, key, locale), value: rows.length === 0 && !addsUp(query.measure) ? null : measure(rows, dataset, query.measure).value, rows, ...(partial && { partial }) })
      }
    } else {
      groups = days.map((key) => ({ key, label: labelOf(dataset, by, key, locale), value: measure(found.get(key)!, dataset, query.measure).value, rows: found.get(key)! }))
      if (step === "weekday") groups.sort((a, b) => Number(a.key) - Number(b.key))
      else groups.sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity) || a.label.localeCompare(b.label))
    }
    if (query.limit && !step && groups.length > query.limit + 1) {
      const others = groups.splice(query.limit).flatMap((group) => group.rows)
      const names = found.size - query.limit - (found.has(null) ? 1 : 0)
      groups.push({ key: "", label: `${names} others`, value: measure(others, dataset, query.measure).value, rows: others, rest: true })
    }
    if (found.has(null)) groups.push({ key: null, label: labelOf(dataset, by, null), value: measure(found.get(null)!, dataset, query.measure).value, rows: found.get(null)! })

    if (query.across) {
      const other = query.across
      const columns = split(other)
      if (columns.found.has(null)) gap(other.field, "group", columns.found.get(null)!)
      const keys = [...columns.found.keys()].sort((a, b) => (a === null ? 1 : b === null ? -1 : columns.step ? a.localeCompare(b) : columns.found.get(b)!.length - columns.found.get(a)!.length || a.localeCompare(b)))
      across = keys.map((key) => ({ key, label: labelOf(dataset, other, key, locale) }))
      for (const group of groups) {
        for (const key of keys) {
          const inside = new Set(columns.found.get(key))
          const rows = group.rows.filter((row) => inside.has(row))
          cells.set(`${group.key}|${key}`, { value: rows.length > 0 ? measure(rows, dataset, query.measure).value : null, rows })
        }
      }
    }
  }
  return { value: whole.value, groups, across, cells, rows: whole.used, gaps: [...gaps.values()] }
}

/** The period before this one, or null if the rows don't go back that far. */
export function valueBefore(dataset: Dataset, query: Query, options: Options = {}): number | null {
  if (!query.period) return null
  const { from } = spanOf(dataset, query.period, 1)
  let first = Infinity
  for (const row of dataset.rows) first = Math.min(first, readDay(row[query.period.field]) ?? Infinity)
  if (first > from) return null
  return calculate(dataset, { ...query, by: undefined, across: undefined }, { ...options, back: 1 }).value
}

export function formatOf(dataset: Dataset, how: Measure): Intl.NumberFormatOptions {
  if (how.how === "count") return { maximumFractionDigits: 0 }
  if (how.how === "share" || (how.how === "ratio" && how.percent)) return { style: "percent", maximumFractionDigits: 0 }
  const own = fieldOf(dataset, how.field)?.format
  if (how.how === "average" || how.how === "ratio") return { maximumFractionDigits: 1, ...own }
  return own ?? { maximumFractionDigits: 2 }
}

export const write = (value: number | null, format: Intl.NumberFormatOptions, locale = "en") => (value === null ? "–" : new Intl.NumberFormat(locale, format).format(value))

// ---- In words ----

const listed = (words: string[]) => (words.length < 2 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} or ${words.at(-1)}`)

export function filterInWords(dataset: Dataset, filter: Filter) {
  const field = fieldOf(dataset, filter.field)
  const values = (Array.isArray(filter.value) ? filter.value : [filter.value]).map((value) => (typeof value === "number" && field?.format ? write(value, field.format) : String(value)))
  const verb = { is: "is", not: "is not", above: "is over", below: "is under" }[filter.op]
  return `${field?.label ?? filter.field} ${verb} ${listed(values)}`
}

export function measureInWords(dataset: Dataset, how: Measure): string {
  const name = (id: string) => fieldOf(dataset, id)?.label ?? id
  switch (how.how) {
    case "count":
      return `Number of ${dataset.many}`
    case "sum":
      return `Total ${name(how.field)}`
    case "average":
      return `Average ${name(how.field)}`
    case "lowest":
      return `Lowest ${name(how.field)}`
    case "highest":
      return `Highest ${name(how.field)}`
    case "ratio":
      return how.percent ? `${name(how.field)[0]!.toUpperCase()}${name(how.field).slice(1)} out of all ${name(how.per)}` : `Total ${name(how.field)} divided by total ${name(how.per)}`
    case "share":
      return `Share of ${dataset.many} where ${how.where.map((filter) => filterInWords(dataset, filter)).join(" and ")}`
  }
}

export function groupInWords(dataset: Dataset, group: Group) {
  const step = stepOf(dataset, group)
  return step ?? fieldOf(dataset, group.field)?.label ?? group.field
}

export function queryInWords(dataset: Dataset, query: Query): string {
  return [
    measureInWords(dataset, query.measure),
    query.by && ` per ${groupInWords(dataset, query.by)}`,
    query.across && ` and ${groupInWords(dataset, query.across)}`,
    query.period && `, last ${query.period.days} days`,
    query.where?.length && `, only where ${query.where.map((filter) => filterInWords(dataset, filter)).join(" and ")}`,
  ]
    .filter(Boolean)
    .join("")
}
