// A small formula engine. It reads formulas the way Excel and Google Sheets do, for one sheet and the most common functions.

export type SheetError = { error: string }
/** `null` is an empty cell. */
export type SheetValue = number | string | boolean | null | SheetError
type Range = { rows: SheetValue[][] }
type Result = SheetValue | Range

export const isError = (value: unknown): value is SheetError => typeof value === "object" && value !== null && "error" in value
const isRange = (value: Result): value is Range => typeof value === "object" && value !== null && "rows" in value
const fail = (error: string): SheetError => ({ error })

/** What each error means, in plain words. */
export const errorTexts: Record<string, string> = {
  "#DIV/0!": "This divides by zero or by an empty cell.",
  "#VALUE!": "This needs a number, but got text.",
  "#REF!": "This points to a cell that isn’t in the sheet.",
  "#NAME?": "This uses a name or function the sheet doesn’t know.",
  "#N/A": "Nothing was found.",
  "#NUM!": "This number can’t be calculated.",
  "#LOOP!": "This formula depends on itself.",
  "#ERROR!": "This formula isn’t complete.",
}

// Addresses

export type Place = { column: number; row: number }

export function columnName(column: number): string {
  let name = ""
  for (let left = column + 1; left > 0; left = Math.floor((left - 1) / 26)) name = String.fromCharCode(65 + ((left - 1) % 26)) + name
  return name
}

/** Counts from 0, so A1 is column 0 and row 0. */
export const addressOf = ({ column, row }: Place) => `${columnName(column)}${row + 1}`

export function placeOf(address: string): Place | null {
  const match = /^\$?([A-Z]{1,3})\$?([1-9]\d{0,5})$/i.exec(address)
  if (!match) return null
  let column = 0
  for (const letter of match[1]!.toUpperCase()) column = column * 26 + letter.charCodeAt(0) - 64
  return { column: column - 1, row: Number(match[2]) - 1 }
}

/** The two corners of "B2:D9" or "B2", sorted. */
export function cornersOf(range: string): [Place, Place] | null {
  const [from, to = from] = range.split(":")
  const a = placeOf(from!)
  const b = placeOf(to!)
  if (!a || !b) return null
  return [
    { column: Math.min(a.column, b.column), row: Math.min(a.row, b.row) },
    { column: Math.max(a.column, b.column), row: Math.max(a.row, b.row) },
  ]
}

// Reading

type Token = { kind: "number" | "text" | "ref" | "name" | "op" | "error"; text: string; start: number; end: number }

const patterns: [Token["kind"], RegExp][] = [
  ["text", /"(?:[^"]|"")*"/y],
  ["error", /#(?:DIV\/0!|VALUE!|REF!|NAME\?|N\/A|NUM!)/iy],
  ["number", /(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/iy],
  ["ref", /\$?[A-Z]{1,3}\$?[1-9]\d{0,5}(?![\w(.])/iy],
  ["name", /[A-Z_][\w.]*/iy],
  ["op", /<>|<=|>=|[-+*/^&=<>%(),;:]/y],
]

function tokenize(source: string): Token[] {
  const tokens: Token[] = []
  let at = 0
  while (at < source.length) {
    if (/\s/.test(source[at]!)) {
      at++
      continue
    }
    const found = patterns.find(([, pattern]) => ((pattern.lastIndex = at), pattern.test(source)))
    if (!found) throw fail("#ERROR!")
    const end = found[1].lastIndex
    tokens.push({ kind: found[0], text: source.slice(at, end), start: at, end })
    at = end
  }
  return tokens
}

type Node =
  | { type: "value"; value: SheetValue }
  | { type: "ref"; address: string }
  | { type: "range"; from: Place; to: Place }
  | { type: "unary"; op: string; of: Node }
  | { type: "binary"; op: string; left: Node; right: Node }
  | { type: "call"; name: string; args: Node[] }

const strength: Record<string, number> = { "=": 1, "<>": 1, "<": 1, ">": 1, "<=": 1, ">=": 1, "&": 2, "+": 3, "-": 3, "*": 4, "/": 4, "^": 5 }

function parse(tokens: Token[]): Node {
  let at = 0
  const is = (text: string) => tokens[at]?.kind === "op" && tokens[at]!.text === text
  const take = (text: string) => {
    if (!is(text)) throw fail("#ERROR!")
    at++
  }

  const atom = (): Node => {
    const token = tokens[at++]
    if (!token) throw fail("#ERROR!")
    if (token.kind === "number") return { type: "value", value: Number(token.text) }
    if (token.kind === "text") return { type: "value", value: token.text.slice(1, -1).replaceAll('""', '"') }
    if (token.kind === "error") return { type: "value", value: fail(token.text.toUpperCase()) }
    if (token.kind === "ref") {
      if (!is(":")) return { type: "ref", address: addressOf(placeOf(token.text)!) }
      at++
      const end = tokens[at++]
      const corners = end?.kind === "ref" ? cornersOf(`${token.text}:${end.text}`) : null
      if (!corners) throw fail("#ERROR!")
      return { type: "range", from: corners[0], to: corners[1] }
    }
    if (token.kind === "name") {
      const name = token.text.toUpperCase()
      if (!is("(")) return { type: "value", value: name === "TRUE" ? true : name === "FALSE" ? false : fail("#NAME?") }
      at++
      const args: Node[] = []
      while (!is(")")) {
        // An argument can be left out, as in IF(A1,,2).
        args.push(is(",") || is(";") ? { type: "value", value: null } : expression(0))
        if (is(")")) break
        if (!is(",") && !is(";")) throw fail("#ERROR!")
        at++
        if (is(")")) args.push({ type: "value", value: null })
      }
      at++
      return { type: "call", name, args }
    }
    if (token.text === "(") {
      const inside = expression(0)
      take(")")
      return inside
    }
    // Like Excel, a minus sign binds tighter than ^, so -2^2 is 4.
    if (token.text === "-" || token.text === "+") return { type: "unary", op: token.text, of: withPercent() }
    throw fail("#ERROR!")
  }
  const withPercent = (): Node => {
    let node = atom()
    while (is("%")) {
      at++
      node = { type: "unary", op: "%", of: node }
    }
    return node
  }
  const expression = (least: number): Node => {
    let left = withPercent()
    for (;;) {
      const op = tokens[at]
      const power = op?.kind === "op" ? strength[op.text] : undefined
      if (!power || power <= least) return left
      at++
      left = { type: "binary", op: op!.text, left, right: expression(power) }
    }
  }

  const tree = expression(0)
  if (at < tokens.length) throw fail("#ERROR!")
  return tree
}

export const isFormula = (input: string) => input.startsWith("=") && input.length > 1

/** What a typed cell holds. "1,200", "€40" and "12%" are numbers. A leading ' keeps the rest as text. */
export function readInput(input: string): SheetValue {
  const text = input.trim()
  if (text === "") return null
  if (text.startsWith("'")) return text.slice(1)
  if (/^(true|false)$/i.test(text)) return text.toLowerCase() === "true"
  const match = /^([-+−]?)\s?[$€£]?\s?((?:\d{1,3}(?:,\d{3})+|\d+)?(?:\.\d+)?(?:e[+-]?\d+)?)\s?[€£]?(%?)$/i.exec(text)
  if (!match || !/\d/.test(match[2]!)) return text
  const number = Number(match[2]!.replaceAll(",", ""))
  if (!Number.isFinite(number)) return text
  return ((match[1] === "-" || match[1] === "−" ? -1 : 1) * number) / (match[3] ? 100 : 1)
}

export type Formula = { tree: Node; /** Single cells and ranges, in the order they appear. */ reads: string[] } | SheetError

const parsed = new Map<string, Formula>()

export function readFormula(input: string): Formula {
  const known = parsed.get(input)
  if (known) return known
  let formula: Formula
  try {
    const tree = parse(tokenize(input.slice(1)))
    const reads = new Set<string>()
    const walk = (node: Node): void => {
      if (node.type === "ref") reads.add(node.address)
      else if (node.type === "range") reads.add(`${addressOf(node.from)}:${addressOf(node.to)}`)
      else if (node.type === "unary") walk(node.of)
      else if (node.type === "binary") (walk(node.left), walk(node.right))
      else if (node.type === "call") node.args.forEach(walk)
    }
    walk(tree)
    formula = { tree, reads: [...reads] }
  } catch (error) {
    formula = isError(error) ? error : fail("#ERROR!")
  }
  if (parsed.size > 5000) parsed.clear()
  parsed.set(input, formula)
  return formula
}

/** The formula as it would read after copying it that many columns and rows further. $ keeps a part in place. */
export function moveFormula(input: string, columns: number, rows: number): string {
  if (!isFormula(input)) return input
  let tokens: Token[]
  try {
    tokens = tokenize(input.slice(1))
  } catch {
    return input
  }
  let text = "="
  let at = 0
  for (const token of tokens) {
    text += input.slice(1 + at, 1 + token.start)
    at = token.end
    const match = token.kind === "ref" ? /^(\$?)([A-Z]+)(\$?)(\d+)$/i.exec(token.text) : null
    if (!match) text += token.text
    else {
      const from = placeOf(token.text)!
      const to = { column: from.column + (match[1] ? 0 : columns), row: from.row + (match[3] ? 0 : rows) }
      text += to.column < 0 || to.row < 0 ? "#REF!" : `${match[1]}${columnName(to.column)}${match[3]}${to.row + 1}`
    }
  }
  return text + input.slice(1 + at)
}

// Calculating

const flat = (args: Result[]) => args.flatMap((arg) => (isRange(arg) ? arg.rows.flat() : [arg]))

function single(value: Result): SheetValue {
  if (!isRange(value)) return value
  return value.rows.length === 1 && value.rows[0]!.length === 1 ? value.rows[0]![0]! : fail("#VALUE!")
}

function toNumber(value: SheetValue): number {
  if (isError(value)) throw value
  if (typeof value === "number") return value
  if (value === null) return 0
  if (typeof value === "boolean") return value ? 1 : 0
  const number = readInput(value)
  if (typeof number !== "number") throw fail("#VALUE!")
  return number
}

function toText(value: SheetValue): string {
  if (isError(value)) throw value
  return value === null ? "" : typeof value === "boolean" ? (value ? "TRUE" : "FALSE") : typeof value === "number" ? String(Number(value.toPrecision(15))) : value
}

function toBoolean(value: SheetValue): boolean {
  if (typeof value === "string") {
    if (/^(true|false)$/i.test(value)) return value.toLowerCase() === "true"
    throw fail("#VALUE!")
  }
  return toNumber(value) !== 0
}

/** Numbers come before text, and text before TRUE and FALSE, as in Excel. */
function compare(a: SheetValue, b: SheetValue): number {
  if (isError(a)) throw a
  if (isError(b)) throw b
  const blank = (other: SheetValue) => (typeof other === "string" ? "" : typeof other === "boolean" ? false : 0)
  const left = a ?? blank(b)
  const right = b ?? blank(a)
  const rank = (value: SheetValue) => (typeof value === "number" ? 0 : typeof value === "string" ? 1 : 2)
  if (rank(left) !== rank(right)) return rank(left) - rank(right)
  if (typeof left === "string") return left.toLowerCase() < String(right).toLowerCase() ? -1 : left.toLowerCase() === String(right).toLowerCase() ? 0 : 1
  return same(Number(left), Number(right)) ? 0 : Number(left) - Number(right)
}

/** 0.1 + 0.2 and 0.3 are the same number to a person. */
export const same = (a: number, b: number) => a === b || Math.abs(a - b) <= 1e-12 * Math.max(Math.abs(a), Math.abs(b))

/** Numbers for SUM and the like: text and empty cells in a range are skipped, but typed-in text has to be a number. */
function numbers(args: Result[]): number[] {
  return args.flatMap((arg) => {
    if (!isRange(arg)) return [toNumber(arg)]
    return arg.rows.flat().filter((value) => {
      if (isError(value)) throw value
      return typeof value === "number"
    }) as number[]
  })
}

/** The test in SUMIF and COUNTIF, such as ">=10", "Paid" or "Inv*". */
function matcher(criterion: SheetValue): (value: SheetValue) => boolean {
  if (typeof criterion !== "string") return (value) => !isError(value) && value !== null && compare(value, criterion) === 0
  const [, op, rest] = /^(<>|<=|>=|=|<|>)?([\s\S]*)$/.exec(criterion)!
  const wanted = readInput(rest!)
  if (op && op !== "=" && op !== "<>")
    return (value) => {
      if (isError(value) || value === null || typeof value !== typeof wanted) return false
      const order = compare(value, wanted)
      return op === "<" ? order < 0 : op === ">" ? order > 0 : op === "<=" ? order <= 0 : order >= 0
    }
  const pattern =
    typeof wanted === "string"
      ? new RegExp(`^${rest!.replace(/[.+^${}()|[\]\\]/g, "\\$&").replaceAll("*", ".*").replaceAll("?", ".")}$`, "is")
      : null
  const equal = (value: SheetValue) => !isError(value) && (pattern ? typeof value === "string" && pattern.test(value) : wanted === null ? value === null || value === "" : value !== null && compare(value, wanted) === 0)
  return op === "<>" ? (value) => !equal(value) : equal
}

function round(value: number, digits: number, how: (value: number) => number): number {
  const places = Math.trunc(digits)
  // Moving the decimal point as text avoids 1.005 becoming 1.00499.
  const move = (number: number, by: number) => {
    const [base, power = "0"] = String(number).split("e")
    return Number(`${base}e${Number(power) + by}`)
  }
  return Math.sign(value) * move(how(move(Math.abs(Number(value.toPrecision(15))), places)), -places)
}

const asRange = (value: Result | undefined): Range => {
  if (value === undefined) throw fail("#N/A")
  if (isError(value)) throw value
  return isRange(value) ? value : { rows: [[value]] }
}
const first = (args: Result[], index: number, otherwise?: SheetValue): SheetValue => {
  const value = args[index]
  if (value === undefined) {
    if (otherwise === undefined) throw fail("#N/A")
    return otherwise
  }
  return single(value)
}
const oneNumber = (run: (value: number) => number) => (args: Result[]) => run(toNumber(first(args, 0)))
const listOf = (value: Result | undefined) => asRange(value).rows.flat()

/** Where a value is in a list, or -1. `order` 0 looks for the same value, 1 and -1 for the closest one in a sorted list. */
function findIn(list: SheetValue[], wanted: SheetValue, order: number): number {
  if (isError(wanted)) throw wanted
  if (order === 0) return typeof wanted === "string" ? list.findIndex(matcher(`=${wanted}`)) : list.findIndex((value) => !isError(value) && value !== null && compare(value, wanted) === 0)
  let best = -1
  list.forEach((value, index) => {
    if (!isError(value) && value !== null && typeof value === typeof wanted && compare(value, wanted) * order <= 0) best = index
  })
  return best
}

function sumWhere(args: Result[], finish: (found: number[]) => number) {
  const range = listOf(args[0])
  const passes = matcher(first(args, 1))
  const from = args[2] === undefined ? range : listOf(args[2])
  return finish(range.flatMap((value, index) => (passes(value) && typeof from[index] === "number" ? [from[index] as number] : [])))
}

const total = (list: number[]) => list.reduce((sum, value) => sum + value, 0)
const average = (list: number[]) => {
  if (list.length === 0) throw fail("#DIV/0!")
  return total(list) / list.length
}

const extreme = (list: number[], pick: (a: number, b: number) => number) => (list.length ? list.reduce((a, b) => pick(a, b)) : 0)

const functions: Record<string, (args: Result[]) => Result> = {
  SUM: (args) => total(numbers(args)),
  AVERAGE: (args) => average(numbers(args)),
  MIN: (args) => extreme(numbers(args), Math.min),
  MAX: (args) => extreme(numbers(args), Math.max),
  COUNT: (args) => flat(args).filter((value) => typeof value === "number").length,
  COUNTA: (args) => flat(args).filter((value) => value !== null).length,
  COUNTBLANK: (args) => flat(args).filter((value) => value === null || value === "").length,
  MEDIAN: (args) => {
    const list = numbers(args).sort((a, b) => a - b)
    if (list.length === 0) throw fail("#NUM!")
    return (list[Math.floor((list.length - 1) / 2)]! + list[Math.ceil((list.length - 1) / 2)]!) / 2
  },
  PRODUCT: (args) => numbers(args).reduce((result, value) => result * value, 1),
  SUMPRODUCT: (args) => {
    const lists = args.map(listOf)
    if (lists.some((list) => list.length !== lists[0]!.length)) throw fail("#VALUE!")
    return total(lists[0]!.map((_, index) => lists.reduce((result, list) => result * (typeof list[index] === "number" ? (list[index] as number) : isError(list[index]) ? toNumber(list[index]!) : 0), 1)))
  },
  SUMIF: (args) => sumWhere(args, total),
  AVERAGEIF: (args) => sumWhere(args, average),
  COUNTIF: (args) => listOf(args[0]).filter(matcher(first(args, 1))).length,
  ABS: oneNumber(Math.abs),
  INT: oneNumber(Math.floor),
  SQRT: oneNumber(Math.sqrt),
  ROUND: (args) => round(toNumber(first(args, 0)), toNumber(first(args, 1, 0)), Math.round),
  ROUNDUP: (args) => round(toNumber(first(args, 0)), toNumber(first(args, 1, 0)), Math.ceil),
  ROUNDDOWN: (args) => round(toNumber(first(args, 0)), toNumber(first(args, 1, 0)), Math.floor),
  POWER: (args) => toNumber(first(args, 0)) ** toNumber(first(args, 1)),
  MOD: (args) => {
    const by = toNumber(first(args, 1))
    if (by === 0) throw fail("#DIV/0!")
    const value = toNumber(first(args, 0))
    return value - by * Math.floor(value / by)
  },
  AND: (args) => flat(args).filter((value) => value !== null).every(toBoolean),
  OR: (args) => flat(args).filter((value) => value !== null).some(toBoolean),
  NOT: (args) => !toBoolean(first(args, 0)),
  CONCAT: (args) => flat(args).map(toText).join(""),
  LEFT: (args) => toText(first(args, 0)).slice(0, toNumber(first(args, 1, 1))),
  RIGHT: (args) => {
    const count = toNumber(first(args, 1, 1))
    return count > 0 ? toText(first(args, 0)).slice(-count) : ""
  },
  LEN: (args) => toText(first(args, 0)).length,
  TRIM: (args) => toText(first(args, 0)).trim().replace(/ +/g, " "),
  UPPER: (args) => toText(first(args, 0)).toUpperCase(),
  LOWER: (args) => toText(first(args, 0)).toLowerCase(),
  MATCH: (args) => {
    const index = findIn(listOf(args[1]), first(args, 0), Math.sign(toNumber(first(args, 2, 1))))
    if (index < 0) throw fail("#N/A")
    return index + 1
  },
  INDEX: (args) => {
    const { rows } = asRange(args[0])
    let row = toNumber(first(args, 1))
    let column = toNumber(first(args, 2, null))
    // In a single row, the only number is the column.
    if (rows.length === 1 && args[2] === undefined) [row, column] = [1, row]
    const value = rows[Math.max(row, 1) - 1]?.[Math.max(column, 1) - 1]
    if (value === undefined) throw fail("#REF!")
    return value
  },
  VLOOKUP: (args) => {
    const { rows } = asRange(args[1])
    const index = findIn(rows.map((row) => row[0]!), first(args, 0), toBoolean(first(args, 3, true)) ? 1 : 0)
    if (index < 0) throw fail("#N/A")
    const value = rows[index]![toNumber(first(args, 2)) - 1]
    if (value === undefined) throw fail("#REF!")
    return value
  },
  XLOOKUP: (args) => {
    const index = findIn(listOf(args[1]), first(args, 0), 0)
    if (index >= 0) return listOf(args[2])[index] ?? null
    if (args[3] === undefined) throw fail("#N/A")
    return args[3]
  },
}
functions.CONCATENATE = functions.CONCAT!

/** The functions this sheet knows, for a prompt or a help text. */
export const functionNames = [...Object.keys(functions), "IF", "IFS", "IFERROR"].sort()

type Lookup = (address: string) => SheetValue

function run(node: Node, valueOf: Lookup): Result {
  switch (node.type) {
    case "value":
      return node.value
    case "ref":
      return valueOf(node.address)
    case "range": {
      if ((node.to.row - node.from.row + 1) * (node.to.column - node.from.column + 1) > 100_000) throw fail("#REF!")
      const rows: SheetValue[][] = []
      for (let row = node.from.row; row <= node.to.row; row++) {
        const cells: SheetValue[] = []
        for (let column = node.from.column; column <= node.to.column; column++) cells.push(valueOf(addressOf({ column, row })))
        rows.push(cells)
      }
      return { rows }
    }
    case "unary": {
      const value = toNumber(single(run(node.of, valueOf)))
      return node.op === "-" ? -value : node.op === "%" ? value / 100 : value
    }
    case "binary": {
      const left = single(run(node.left, valueOf))
      const right = single(run(node.right, valueOf))
      if (node.op === "&") return toText(left) + toText(right)
      if (strength[node.op] === 1) {
        const order = compare(left, right)
        return { "=": order === 0, "<>": order !== 0, "<": order < 0, ">": order > 0, "<=": order <= 0, ">=": order >= 0 }[node.op]!
      }
      const a = toNumber(left)
      const b = toNumber(right)
      if (node.op === "/" && b === 0) throw fail("#DIV/0!")
      return node.op === "+" ? a + b : node.op === "-" ? a - b : node.op === "*" ? a * b : node.op === "/" ? a / b : a ** b
    }
    case "call": {
      const lazy = (index: number, otherwise: Result = fail("#N/A")) => (node.args[index] ? run(node.args[index]!, valueOf) : otherwise)
      // These only look at the branch they need, so IF(A1=0, 0, 1/A1) works.
      if (node.name === "IF") return toBoolean(single(lazy(0))) ? lazy(1, true) : lazy(2, false)
      if (node.name === "IFS") {
        for (let index = 0; index < node.args.length; index += 2) if (toBoolean(single(lazy(index)))) return lazy(index + 1)
        throw fail("#N/A")
      }
      if (node.name === "IFERROR") {
        try {
          const value = single(lazy(0))
          if (!isError(value)) return value
        } catch (error) {
          if (!isError(error)) throw error
        }
        return lazy(1, null)
      }
      const work = Object.hasOwn(functions, node.name) ? functions[node.name] : undefined
      if (!work) throw fail("#NAME?")
      // A cell counts as a small range, so SUM(A1, A2) skips text the way SUM(A1:A2) does.
      return work(node.args.map((arg) => (arg.type === "ref" ? { rows: [[valueOf(arg.address)]] } : run(arg, valueOf))))
    }
  }
}

/** The value of a formula. `valueOf` gives the values of other cells, which have to be ready. */
export function calculateFormula(formula: Formula, valueOf: Lookup): SheetValue {
  if (isError(formula)) return formula
  try {
    const value = single(run(formula.tree, valueOf))
    if (typeof value === "number" && !Number.isFinite(value)) return fail("#NUM!")
    // A formula that points to an empty cell shows 0.
    return value || value === "" || value === false ? value : 0
  } catch (error) {
    if (isError(error)) return error
    throw error
  }
}
