import { useState } from "react"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test } from "vitest"

import { figureComponents, NumberTrace, NumberTraceProvider } from "@/registry/default/components/number-trace"
import { StreamingAnswer } from "@/registry/default/components/streaming-answer"
import {
  checkAnswer,
  checkFigure,
  findFigures,
  findUntraced,
  readNumber,
  replaceFigure,
  traceFigure,
  type Figure,
  type FigureRow,
} from "@/registry/default/lib/number-trace"

afterEach(cleanup)

const euro = { style: "currency", currency: "EUR" } as const
const row = (id: string, value: number | null, extra: Partial<FigureRow> = {}): FigureRow => ({ id, label: `Order ${id}`, value, ...extra })
const sum = (id: string, rows: FigureRow[], extra: Partial<Figure & { type: "rows" }> = {}): Figure => ({
  id, label: id, format: euro, type: "rows", how: "sum", rows, ...extra,
})
const read = (id: string, value: number | null, format: Intl.NumberFormatOptions = {}): Figure => ({
  id, label: id, format, type: "source", value, source: { title: "Report" },
})
const formula = (id: string, text: string, format?: Intl.NumberFormatOptions): Figure => ({ id, label: id, format, type: "formula", formula: text })
const value = (text: string, ...figures: Figure[]) => traceFigure([...figures, formula("x", text)], "x").value
const problems = (figures: Figure[], id: string) => traceFigure(figures, id).problems.map((item) => item.text)
const status = (figure: Figure, written: string, locale?: string) => checkFigure([figure], { id: figure.id, written }, locale).status

test("calculates formulas in the right order", () => {
  const a = read("a", 8)
  const b = read("b", 2)
  expect(value("a - b - 1", a, b)).toBe(5)
  expect(value("a + b * 3", a, b)).toBe(14)
  expect(value("(a + b) * 3", a, b)).toBe(30)
  expect(value("a / b / 2", a, b)).toBe(2)
  expect(value("-(a - b) * 0.5", a, b)).toBe(-3)
})

test("a broken formula is never a number", () => {
  for (const text of ["", "a +", "(a", "a a", "a)", "a % 2", "a.b", "2a", "alert(1)"]) {
    expect(traceFigure([read("a", 1), formula("x", text)], "x")).toMatchObject({ value: null, problems: [{ figureId: "x" }] })
  }
  expect(problems([read("a", 1), read("z", 0), formula("x", "a / z")], "x")).toEqual(["It divides by zero."])
  expect(problems([formula("x", "y + 1"), formula("y", "x + 1")], "x")).toEqual(["This calculation needs its own result."])
  expect(problems([formula("x", "nope + 1")], "x")).toEqual(["No calculation was given for this number."])
})

test("adds, averages, counts and compares rows, without the ones left out", () => {
  const rows = [row("1", 10), row("2", 30), row("3", 500, { leftOut: "Test order" })]
  const by = (how: "sum" | "average" | "count" | "min" | "max", rest?: { count: number; value?: number }) =>
    traceFigure([sum("x", rows, { how, rest })], "x")
  expect((["sum", "average", "count", "min", "max"] as const).map((how) => by(how).value)).toEqual([40, 20, 2, 10, 30])
  expect(by("sum", { count: 2, value: 60 })).toEqual({ value: 100, problems: [] })
  expect(by("average", { count: 2, value: 60 }).value).toBe(25)
  expect(by("max", { count: 2, value: 45 }).value).toBe(45)
  expect(by("count", { count: 2 })).toEqual({ value: 4, problems: [] })
})

test("says what is missing instead of guessing", () => {
  expect(problems([sum("x", [row("1", 10), row("2", null)])], "x")).toEqual(["Order 2 has no value."])
  expect(problems([sum("x", [row("1", 10)], { rest: { count: 1200 } })], "x")[0]).toContain("1,200 more rows are not here")
  expect(problems([sum("x", [row("1", 10), row("1", 10), row("1", 10)])], "x")).toEqual(["Order 1 is counted more than once."])
  expect(problems([sum("x", [], { how: "average" })], "x")).toEqual(["There are no rows."])
  expect(problems([read("x", null)], "x")).toEqual(["Report has no value."])
})

test("an unchecked input makes the result unchecked, once and with its place", () => {
  const figures = [sum("a", [row("1", 10), row("2", null)]), read("b", 5), formula("x", "(a - b) / a")]
  expect(traceFigure(figures, "x").problems).toEqual([{ figureId: "a", text: "Order 2 has no value." }])
  expect(checkFigure(figures, { id: "x", written: "0.5" }).status).toBe("unchecked")
})

test("reads numbers the way people write them", () => {
  const cases: [string, number | undefined, string?][] = [
    ["€12,480.50", 12480.5], ["12.5k", 12500], ["€1.2 million", 1200000], ["-€5", -5], ["€−5", -5], ["5 EUR", 5], ["US$40", 40],
    ["18%", 0.18], ["4.5 percent", 0.045], ["~300", 300], ["1 234", 1234], ["+3", 3],
    ["12.480,50 €", 12480.5, "de"], ["1.234", 1234, "de"], ["1.234", 1.234, "en"], ["12 480,50 €", 12480.5, "fr"],
    ["a third", undefined], ["3 of 40", undefined], ["1,5", undefined], ["1.2.3", undefined], ["12 orders", undefined], ["", undefined], ["3–5", undefined],
  ]
  for (const [text, expected, locale] of cases) {
    const result = readNumber(text, locale)?.value
    if (expected === undefined) expect(result, text).toBeUndefined()
    else expect(result, text).toBeCloseTo(expected, 8)
  }
})

test("allows rounding, but not a wrong digit", () => {
  const rate = read("x", 0.0469, { style: "percent" })
  expect(["4.69%", "4.7%", "5%"].map((text) => status(rate, text))).toEqual(["matches", "matches", "matches"])
  expect(["4.6%", "4%", "4.70%", "47%"].map((text) => status(rate, text))).toEqual(["differs", "differs", "differs", "differs"])
  expect(status(read("x", 12480), "12.5k")).toBe("matches")
  expect(status(read("x", 12480), "12k")).toBe("matches")
  expect(status(read("x", 12480), "12,000")).toBe("differs")
  expect(status(sum("x", [row("1", 0.1), row("2", 0.2)]), "€0.30")).toBe("matches")
})

test("a drop without a minus matches, and says the words have to carry it", () => {
  const drop = read("x", -0.12, { style: "percent" })
  expect(checkFigure([drop], { id: "x", written: "12%" })).toMatchObject({ status: "matches", hiddenMinus: true })
  expect(checkFigure([drop], { id: "x", written: "-12%" })).toMatchObject({ status: "matches", hiddenMinus: false })
  expect(status(drop, "+12%")).toBe("differs")
})

test("does not compare different currencies or words", () => {
  const amount = sum("x", [row("1", 84)])
  expect(["€84.00", "EUR 84", "$84.00", "84 USD", "eighty-four"].map((text) => status(amount, text))).toEqual([
    "matches", "matches", "unchecked", "unchecked", "unchecked",
  ])
})

test("the correction keeps the decimals of the answer", () => {
  const corrected = (figure: Figure, written: string) => checkFigure([figure], { id: "x", written }).corrected
  expect(corrected(read("x", 0.0361, { style: "percent" }), "4.6%")).toBe("3.6%")
  expect(corrected(sum("x", [row("1", 84.5)]), "€90.00")).toBe("€84.50")
  expect(corrected(sum("x", [row("1", 84.5)]), "€1.2k")).toBe("€84.50")
})

test("finds linked numbers and amounts without a link", () => {
  const text = "**[€84.00](#figure-a)** and [**5%**](#figure-b), [€84.00](#figure-a), about 40% or €1,200. On 24 December, order 20871. [Policy 10%](https://x.example) `€9` [[s1]]"
  expect(findFigures(text)).toEqual([{ id: "a", written: "€84.00" }, { id: "b", written: "5%" }])
  expect(findUntraced(text)).toEqual(["40%", "€1,200"])
  expect(replaceFigure(text, { id: "a", written: "€84.00" }, "€90.00").match(/€90\.00/g)).toHaveLength(2)
})

const figures: Figure[] = [
  sum("refunds", [row("1", 30), row("2", 6), row("3", 10, { leftOut: "Test order" })]),
  read("sales", 1000, euro),
  formula("rate", "refunds / sales", { style: "percent", maximumFractionDigits: 1 }),
  sum("shipping", [row("9", 5), row("10", null)]),
]
const start = "Refunds were [€36.00](#figure-refunds), or [4.6%](#figure-rate). Shipping was [€5.00](#figure-shipping). About 40% were lids. [Policy](https://example.com)"

function Demo({ initial = start, streaming = false, given = figures }: { initial?: string; streaming?: boolean; given?: Figure[] }) {
  const [text, setText] = useState(initial)
  return (
    <NumberTraceProvider text={text} figures={given} streaming={streaming} onCorrect={(mention, next) => setText(replaceFigure(text, mention, next))}>
      <StreamingAnswer text={text} streaming={streaming} components={figureComponents} />
      <NumberTrace />
    </NumberTraceProvider>
  )
}
const panel = () => within(screen.getByRole("region", { name: "Numbers in this answer" }))
const inAnswer = (name: RegExp) => screen.getByRole("button", { name })
const click = (element: HTMLElement) => fireEvent.click(element)

test("marks every number in the answer and keeps other links", () => {
  render(<Demo />)
  expect(inAnswer(/^€36\.00, matches/)).toBeTruthy()
  expect(inAnswer(/^4\.6%, doesn’t match/)).toBeTruthy()
  expect(inAnswer(/^€5\.00, not checked/)).toBeTruthy()
  expect(screen.getByRole("link", { name: "Policy" }).getAttribute("href")).toBe("https://example.com")
  expect(panel().getByRole("status").textContent).toBe("1 doesn’t match, 2 not checked.")
  expect(panel().getByText(/didn’t say where this comes from: 40%/)).toBeTruthy()
  expect(checkAnswer(start, figures)).toMatchObject({ differs: 1, unchecked: 2 })
})

test("shows the rows, with the ones left out and why", () => {
  render(<Demo />)
  click(inAnswer(/^€36\.00/))
  expect(panel().getByText("Total of 2 rows")).toBeTruthy()
  expect(panel().getByText("Left out, 1 row")).toBeTruthy()
  expect(panel().getByText("Test order")).toBeTruthy()
  expect(document.activeElement?.textContent).toContain("€36.00")
})

test("goes from a wrong number to its rows, back, and corrects it", () => {
  render(<Demo />)
  click(inAnswer(/^4\.6%/))
  expect(panel().getByRole("status").textContent).toBe("The calculation gives 3.6%")
  click(panel().getByRole("button", { name: /refunds/ }))
  expect(panel().getByText("Total of 2 rows")).toBeTruthy()
  click(panel().getByRole("button", { name: "rate" }))
  click(panel().getByRole("button", { name: "Use 3.6% in the answer" }))
  expect(inAnswer(/^3\.6%, matches/).getAttribute("aria-expanded")).toBe("true")
  expect(panel().getByRole("status").textContent).toBe("Matches the calculation")
})

test("Escape closes the calculation and goes back to the number", () => {
  render(<Demo />)
  click(inAnswer(/^€5\.00/))
  expect(panel().getByText("Order 10 has no value.")).toBeTruthy()
  expect(panel().getByText("Missing")).toBeTruthy()
  fireEvent.keyDown(document.activeElement!, { key: "Escape" })
  expect(document.activeElement).toBe(inAnswer(/^€5\.00/))
  expect(panel().getByText("Numbers")).toBeTruthy()
})

test("a number without a calculation is unchecked only once everything has arrived", () => {
  const { rerender } = render(<Demo streaming given={[]} />)
  expect(document.querySelectorAll("[data-status=waiting]")).toHaveLength(3)
  expect(screen.queryByText(/didn’t say where/)).toBeNull()
  rerender(<Demo given={[]} />)
  expect(document.querySelectorAll("[data-status=unchecked]")).toHaveLength(3)
  click(inAnswer(/^€36\.00/))
  expect(panel().getByText("No calculation was given for this number.")).toBeTruthy()
})

test("long lists open on request", () => {
  render(<Demo initial="[€10.00](#figure-many)" given={[sum("many", Array.from({ length: 10 }, (_, index) => row(`${index}`, 1)))]} />)
  click(inAnswer(/^€10\.00/))
  expect(panel().queryByText("Order 9")).toBeNull()
  click(panel().getByRole("button", { name: "Show all 10 rows" }))
  expect(panel().getByText("Order 9")).toBeTruthy()
})
