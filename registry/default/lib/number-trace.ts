// Recalculates the numbers in an AI answer from the rows behind them. No React in here, so your server can use the
// same file, for example to stop an answer with a wrong number before anyone sees it.

export type FigureSource = {
  /** Such as "Orders". */
  title: string
  /** Which part of it, such as "Paid, 1 to 24 December". */
  detail?: string
  /** The exact passage, for a number that was read and not calculated. */
  excerpt?: string
  href?: string
  /** Set to false when the agent could not check this. */
  checked?: boolean
}

export type FigureRow = {
  id: string
  label: string
  detail?: string
  /** Use null if the value is missing. Never use 0 for that. */
  value: number | null
  /** Why this row does not count, such as "Test order". The person sees it, but it is not in the result. */
  leftOut?: string
  href?: string
}

type FigureBase = {
  /** Letters, digits and underscores. The answer links to it as `[€84.00](#figure-id)`. */
  id: string
  label: string
  /** How to show the value, such as { style: "currency", currency: "EUR" }. */
  format?: Intl.NumberFormatOptions
  /** What the agent could not check about it, in one sentence. */
  unchecked?: string
}

export type Figure = FigureBase &
  (
    | {
        type: "rows"
        how: "sum" | "average" | "count" | "min" | "max"
        rows: FigureRow[]
        /**
         * Rows that are not in the list, if there are too many to send.
         * value is their total for sum and average, or their lowest or highest value for min and max.
         */
        rest?: { count: number; value?: number }
        source?: FigureSource
      }
    | {
        type: "formula"
        /** Other figures by id, numbers, + - * / and parentheses, such as "(december - november) / november". */
        formula: string
      }
    | { type: "source"; value: number | null; source: FigureSource }
  )

/** Something that keeps a figure from being checked. figureId says where, because it can be an input of an input. */
export type FigureProblem = { figureId: string; text: string }

/** value covers only what is known when there are problems. It is null if nothing could be calculated. */
export type Trace = { value: number | null; problems: FigureProblem[] }

/** differs: everything is known and the answer still says something else. */
export type FigureStatus = "matches" | "differs" | "unchecked"

export type FigureCheck = Trace & {
  status: FigureStatus
  /** True if the result is negative and the answer has no minus, as in "fell by 12%". The words have to say it. */
  hiddenMinus: boolean
  /** What the answer should say. Only set when it differs. */
  corrected?: string
}

export type Mention = { id: string; written: string }

const defaultLocale = "en"
const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value)

// Formulas

export type FormulaToken =
  | { type: "figure"; id: string }
  | { type: "number"; value: number }
  | { type: "operator"; value: "+" | "-" | "*" | "/" | "(" | ")" }

/** Null if there is a character that does not belong in a formula. */
export function readFormula(formula: string): FormulaToken[] | null {
  const tokens: FormulaToken[] = []
  const pattern = /\s*(?:([A-Za-z_]\w*)|(\d+(?:\.\d+)?)(?![\w.])|([-+*/()]))\s*/y
  while (pattern.lastIndex < formula.length) {
    const match = pattern.exec(formula)
    if (!match) return null
    const [, id, number, operator] = match
    if (id) tokens.push({ type: "figure", id })
    else if (number) tokens.push({ type: "number", value: Number(number) })
    else tokens.push({ type: "operator", value: operator as "+" })
  }
  return tokens
}

/** Throws if the formula is not complete. The result is null if an input is, or if it divides by zero. */
function calculate(tokens: FormulaToken[], valueOf: (id: string) => number | null, onZero: () => void) {
  let position = 0
  const take = (...operators: string[]) => {
    const token = tokens[position]
    if (token?.type !== "operator" || !operators.includes(token.value)) return null
    position++
    return token.value
  }

  const single = (): number | null => {
    if (take("-")) {
      const value = single()
      return value === null ? null : -value
    }
    if (take("(")) {
      const value = sum()
      if (!take(")")) throw new Error("Missing parenthesis")
      return value
    }
    const token = tokens[position++]
    if (token?.type === "number") return token.value
    if (token?.type === "figure") return valueOf(token.id)
    throw new Error("Missing number")
  }

  const product = (): number | null => {
    let left = single()
    for (let operator = take("*", "/"); operator; operator = take("*", "/")) {
      const right = single()
      if (operator === "/" && right === 0) onZero()
      left = left === null || right === null || (operator === "/" && right === 0) ? null : operator === "*" ? left * right : left / right
    }
    return left
  }

  const sum = (): number | null => {
    let left = product()
    for (let operator = take("+", "-"); operator; operator = take("+", "-")) {
      const right = product()
      left = left === null || right === null ? null : operator === "+" ? left + right : left - right
    }
    return left
  }

  const value = sum()
  if (position < tokens.length) throw new Error("Unexpected token")
  return value
}

// Tracing

function traceRows(figure: Figure & { type: "rows" }, problem: (text: string) => void, locale: string) {
  const { how, rest } = figure
  const rows = figure.rows.filter((row) => row.leftOut === undefined)
  const values = rows.map((row) => row.value).filter(isNumber)

  const seen = new Set<string>()
  const twice = new Set<string>()
  for (const { id, label } of rows) {
    if (seen.has(id) && !twice.has(id)) {
      twice.add(id)
      problem(`${label} is counted more than once.`)
    }
    seen.add(id)
  }
  if (how === "count") return rows.length + (rest?.count ?? 0)

  for (const row of rows) if (!isNumber(row.value)) problem(`${row.label} has no value.`)

  const restKnown = rest && rest.count > 0 && isNumber(rest.value)
  if (rest && rest.count > 0 && !restKnown) {
    problem(`${rest.count.toLocaleString(locale)} more ${rest.count === 1 ? "row is" : "rows are"} not here, so nobody can add them up.`)
  }
  const all = restKnown ? [...values, rest.value!] : values
  const total = all.reduce((sum, value) => sum + value, 0)
  if (how === "sum") return total
  if (all.length === 0) {
    if (rows.length === 0 && !rest?.count) problem("There are no rows.")
    return null
  }
  if (how === "average") return total / (values.length + (restKnown ? rest.count : 0))
  return all.reduce((a, b) => (how === "min" ? Math.min(a, b) : Math.max(a, b)))
}

/** Calculates a figure from its rows, its formula or its source, and collects everything that could not be checked. */
export function traceFigure(figures: Figure[], id: string, locale = defaultLocale): Trace {
  const byId = new Map(figures.map((figure) => [figure.id, figure]))
  const done = new Map<string, Trace>()

  const visit = (figureId: string, path: string[]): Trace => {
    const known = done.get(figureId)
    if (known) return known

    const problems: FigureProblem[] = []
    const problem = (text: string, at = figureId) => {
      if (!problems.some((item) => item.figureId === at && item.text === text)) problems.push({ figureId: at, text })
    }
    const figure = byId.get(figureId)
    let value: number | null = null

    if (!figure) {
      problem("No calculation was given for this number.")
    } else if (path.includes(figureId)) {
      problem("This calculation needs its own result.")
      return { value, problems }
    } else if (figure.type === "source") {
      value = isNumber(figure.value) ? figure.value : null
      if (value === null) problem(`${figure.source.title} has no value.`)
      else if (figure.source.checked === false) problem(`${figure.source.title} could not be checked.`)
    } else if (figure.type === "rows") {
      value = traceRows(figure, problem, locale)
      if (figure.source?.checked === false) problem(`${figure.source.title} could not be checked.`)
    } else {
      try {
        const tokens = readFormula(figure.formula)
        if (!tokens) throw new Error("Unknown character")
        const valueOf = (input: string) => {
          const trace = visit(input, [...path, figureId])
          for (const item of trace.problems) problem(item.text, item.figureId)
          return trace.value
        }
        value = calculate(tokens, valueOf, () => problem("It divides by zero."))
        if (value !== null && !Number.isFinite(value)) value = null
      } catch {
        // Problems of its inputs don't matter when the formula itself is broken.
        problems.length = 0
        problem("The formula can’t be read.")
      }
    }
    if (figure?.unchecked) problem(figure.unchecked)

    const trace = { value, problems }
    done.set(figureId, trace)
    return trace
  }
  return visit(id, [])
}

// Reading the answer

const scales: Record<string, number> = {
  "%": 0.01, percent: 0.01, "per cent": 0.01,
  k: 1e3, thousand: 1e3,
  m: 1e6, mn: 1e6, million: 1e6,
  b: 1e9, bn: 1e9, billion: 1e9,
}
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")
const currency = "([A-Z]{3}|[A-Z]{0,2}\\p{Sc})?"
const numberPattern = new RegExp(
  `^[~≈]?\\s*([-+−–])?\\s*${currency}\\s*([-+−–])?\\s*(\\d[\\d.,]*)\\s*(${Object.keys(scales)
    .sort((a, b) => b.length - a.length)
    .map((name) => (name.length === 1 && name !== "%" ? `[${name}${name.toUpperCase()}]` : name))
    .join("|")})?\\s*${currency}$`,
  "u"
)

type WrittenNumber = { value: number; signed: boolean; decimals: number; scale: number; currency?: string }

/** Reads a number the way a person wrote it, such as "€12.5k". Null for anything that is not clearly one number. */
export function readNumber(text: string, locale = defaultLocale): WrittenNumber | null {
  const parts = new Intl.NumberFormat(locale, { useGrouping: true }).formatToParts(-1234567.8)
  const group = parts.find((part) => part.type === "group")?.value ?? ","
  const decimal = parts.find((part) => part.type === "decimal")?.value ?? "."

  // Spaces and apostrophes only ever separate groups.
  const tidy = text.trim().replace(/(\d)[\s'’](?=\d{3}(?!\d))/g, "$1")
  const match = numberPattern.exec(tidy)
  if (!match) return null
  const [, signBefore, currencyBefore, signAfter, digits, scaleName, currencyAfter] = match
  if (signBefore && signAfter) return null

  const g = escape(group)
  const d = escape(decimal)
  if (!new RegExp(`^(?:\\d+|\\d{1,3}(?:${g}\\d{3})+)(?:${d}\\d+)?$`).test(digits!)) return null
  const [whole, fraction = ""] = digits!.split(decimal)
  const sign = signBefore ?? signAfter
  const scale = scaleName ? scales[scaleName.toLowerCase()]! : 1
  const size = Number(`${whole!.split(group).join("")}.${fraction || "0"}`)
  return {
    value: size * scale * (sign && sign !== "+" ? -1 : 1),
    signed: sign !== undefined,
    decimals: fraction.length,
    scale,
    currency: currencyBefore ?? currencyAfter,
  }
}

/** decimals: show at least this many, so a small difference stays visible. exact: show no more than that either. */
export function formatFigure(
  figure: Pick<Figure, "format"> | undefined,
  value: number,
  locale = defaultLocale,
  decimals?: number,
  exact = false
) {
  const format = { maximumFractionDigits: 2, ...figure?.format }
  if (figure?.format?.style === "currency" && figure.format.maximumFractionDigits === undefined) {
    delete (format as Intl.NumberFormatOptions).maximumFractionDigits
  }
  if (decimals === undefined) return new Intl.NumberFormat(locale, format).format(value)
  const usual = new Intl.NumberFormat(locale, format).resolvedOptions()
  return new Intl.NumberFormat(locale, {
    ...format,
    minimumFractionDigits: exact ? decimals : Math.max(decimals, usual.minimumFractionDigits ?? 0),
    maximumFractionDigits: exact ? decimals : Math.max(decimals, usual.maximumFractionDigits ?? 0),
  }).format(value)
}

function sameCurrency(written: string, code: string, locale: string) {
  const names = (["code", "symbol", "narrowSymbol"] as const).map(
    (currencyDisplay) =>
      new Intl.NumberFormat(locale, { style: "currency", currency: code, currencyDisplay })
        .formatToParts(1)
        .find((part) => part.type === "currency")?.value
  )
  return names.includes(written)
}

/**
 * Compares what the answer says with what the calculation gives. The answer may round:
 * "4.7%" matches 0.0469, but "4.6%" does not.
 */
export function checkFigure(figures: Figure[], { id, written }: Mention, locale = defaultLocale): FigureCheck {
  const { value, problems } = traceFigure(figures, id, locale)
  const figure = figures.find((item) => item.id === id)
  const number = readNumber(written, locale)
  const stop = (text?: string): FigureCheck => ({
    status: "unchecked",
    value,
    problems: text ? [...problems, { figureId: id, text }] : problems,
    hiddenMinus: false,
  })

  if (value === null || !figure) return stop()
  if (!number) return stop(`“${written}” can’t be compared with a number automatically.`)
  const code = figure.format?.currency
  if (code && number.currency && !sameCurrency(number.currency, code, locale)) {
    return stop(`The answer says ${number.currency}, but the calculation is in ${code}.`)
  }

  const hiddenMinus = value < 0 && !number.signed
  const unit = number.scale * 10 ** -number.decimals
  const distance = Math.abs((hiddenMinus ? -value : value) - number.value)
  // The last part only covers the tiny errors computers make with decimals.
  const matches = distance <= unit / 2 + Math.max(Math.abs(value), unit) * 1e-9
  if (problems.length > 0) return { ...stop(), hiddenMinus }
  if (matches) return { status: "matches", value, problems, hiddenMinus }

  // "€12.5k" and "0.05" for a percentage are written in another unit, so its decimals say nothing here.
  const sameUnit = number.scale === (figure.format?.style === "percent" ? 0.01 : 1)
  return {
    status: "differs",
    value,
    problems,
    hiddenMinus,
    corrected: sameUnit ? formatFigure(figure, value, locale, number.decimals, true) : formatFigure(figure, value, locale),
  }
}

const withoutCode = (text: string) => text.replace(/(`{3,})[\s\S]*?(?:\1|$)|(`+)[^`]*?\2/g, " ")
const figureLink = /\[((?:\\.|[^[\]\\])+)\]\(#figure-([\w-]+)\)/g
const plain = (text: string) => text.replace(/\\(.)|[*_~]+/g, "$1").trim()

/** Every linked number in an answer, in order. The same number written the same way comes back once. */
export function findFigures(text: string): Mention[] {
  const found = new Map<string, Mention>()
  for (const [, written, id] of withoutCode(text).matchAll(figureLink)) {
    const mention = { id: id!, written: plain(written!) }
    found.set(`${mention.id} ${mention.written}`, mention)
  }
  return [...found.values()]
}

/**
 * Amounts of money and percentages the agent wrote without linking them. Other numbers are left out,
 * because most of them are dates, order numbers and the like.
 */
export function findUntraced(text: string): string[] {
  const rest = withoutCode(text)
    .replace(/\[\[[^[\]]*\]\]/g, " ")
    .replace(/!?\[(?:\\.|[^[\]\\])*\]\([^)]*\)/g, " ")
  const amounts = rest.matchAll(/[-−]?\p{Sc}\s?\d(?:[\d.,]*\d)?(?:\s?(?:k|m|bn|million|billion)\b)?|\d(?:[\d.,]*\d)?\s?(?:\p{Sc}|%|percent\b|per cent\b)/giu)
  return [...new Set([...amounts].map(([amount]) => amount))]
}

/** Puts the right number into the answer. Only changes links to this figure that say exactly this. */
export function replaceFigure(text: string, { id, written }: Mention, next: string) {
  return text.replace(figureLink, (link, label: string, linkId: string) =>
    linkId === id && plain(label) === written ? `[${next}](#figure-${id})` : link
  )
}

export type AnswerCheck = {
  figures: (Mention & { check: FigureCheck })[]
  differs: number
  /** Includes the amounts in untraced. */
  unchecked: number
  untraced: string[]
}

/** Checks every linked number in an answer, and lists the amounts that have no link. */
export function checkAnswer(text: string, figures: Figure[], locale = defaultLocale): AnswerCheck {
  const checked = findFigures(text).map((mention) => ({ ...mention, check: checkFigure(figures, mention, locale) }))
  const untraced = findUntraced(text)
  const count = (status: FigureStatus) => checked.filter(({ check }) => check.status === status).length
  return { figures: checked, differs: count("differs"), unchecked: count("unchecked") + untraced.length, untraced }
}
