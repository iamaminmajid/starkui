import { useState } from "react"
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"

import { calculateFormula, columnName, isError, moveFormula, placeOf, readFormula, readInput, type SheetValue } from "@/registry/default/lib/living-sheet/formula"
import { placeCard } from "@/registry/default/components/living-sheet/cell-card"
import { LivingSheet, type SheetAnswer, type SheetRequest } from "@/registry/default/components/living-sheet"
import { calculate, doubtsBehind, findings, nameOf, pathTo, readProposal, sheetAsText, showValue, trace, type SheetCells, type SheetProposal } from "@/registry/default/lib/living-sheet/ripple"
import { demoAgent, ideas, readOrder } from "@/demo/living-sheet/agent"
import { coffeePlan } from "@/demo/living-sheet/sheet"

const sheet = (inputs: Record<string, string>): SheetCells => Object.fromEntries(Object.entries(inputs).map(([cell, input]) => [cell, { input }]))
const solve = (formula: string, inputs: Record<string, string> = {}): SheetValue | string => {
  const { values } = calculate(sheet(inputs))
  const value = calculateFormula(readFormula(formula), (cell) => values.get(cell) ?? null)
  return isError(value) ? value.error : value
}

describe("formulas", () => {
  test.each([
    ["=1+2*3", 7],
    ["=(1+2)*3", 9],
    ["=2^3^2", 64],
    ["=-2^2", 4],
    ["=10-4-3", 3],
    ["=50%*8", 4],
    ["=2^-1", 0.5],
    ["=1/0", "#DIV/0!"],
    ['="a"&1+1', "a2"],
    ['="A"="a"', true],
    ["=0.1+0.2=0.3", true],
    ["=1<>2", true],
    ["=1+", "#ERROR!"],
    ["=(1", "#ERROR!"],
    ["=NOPE(1)", "#NAME?"],
    ["=toString(1)", "#NAME?"],
    ['="abc"+1', "#VALUE!"],
    ["=10^400", "#NUM!"],
    ["=ROUND(1.005,2)", 1.01],
    ["=ROUND(-2.5,0)", -3],
    ["=ROUND(1234,-2)", 1200],
    ["=ROUNDUP(1.01,0)", 2],
    ["=ROUNDDOWN(-1.9,0)", -1],
    ["=MOD(-3,2)", 1],
    ["=IF(1>2,1/0,5)", 5],
    ["=IF(FALSE,1)", false],
    ["=IFERROR(1/0,7)", 7],
    ['=IFS(1>2,"a",TRUE,"b")', "b"],
    ["=AND(1,TRUE,0)", false],
    ['=LEFT("Halden",3)&RIGHT("Halden",2)', "Halen"],
    ["=SUM(1,2,)", 3],
  ])("%s is %s", (formula, result) => expect(solve(formula)).toBe(result))

  const orders = { A1: "Item", B1: "Price", C1: "State", A2: "Shelf", B2: "40", C2: "Paid", A3: "Lamp", B3: "25", C3: "Open", A4: "Desk", B4: "120", C4: "Paid", A5: "Lamp large", B5: "", C5: "open" }
  test.each([
    ["=SUM(B1:B5)", 185],
    ["=SUM(B1,B2)", 40],
    ["=AVERAGE(B2:B5)", 185 / 3],
    ["=MIN(B2:B5)", 25],
    ["=MAX(B5:B5)", 0],
    ["=AVERAGE(B5:B5)", "#DIV/0!"],
    ["=MEDIAN(B2:B4)", 40],
    ["=COUNT(A1:C5)", 3],
    ["=COUNTA(B1:B5)", 4],
    ['=SUMIF(C2:C5,"paid",B2:B5)', 160],
    ['=SUMIF(B2:B5,">=40")', 160],
    ['=COUNTIF(A2:A5,"lamp*")', 2],
    ['=COUNTIF(C2:C5,"<>Paid")', 2],
    ['=VLOOKUP("desk",A2:C5,2,FALSE)', 120],
    ['=VLOOKUP("Sofa",A2:C5,2,FALSE)', "#N/A"],
    ['=INDEX(B2:B5,MATCH("Lamp",A2:A5,0))', 25],
    ["=INDEX(A1:C1,3)", "State"],
    ['=XLOOKUP("Sofa",A2:A5,B2:B5,"none")', "none"],
    ["=SUMPRODUCT(B2:B4,B2:B4)", 1600 + 625 + 14400],
    ["=Z99", 0],
    ["=$B$2+b3", 65],
    ["=B2:B4", "#VALUE!"],
  ])("%s on a list is %s", (formula, result) => {
    const value = solve(formula, orders)
    if (typeof result === "number") expect(value).toBeCloseTo(result, 9)
    else expect(value).toBe(result)
  })

  test("reads what people type", () => {
    expect(["1,200", "€40", "12%", "-3.5", "1e3", "12 boxes", "1,20", "'007", "true", "", "-"].map(readInput)).toEqual([1200, 40, 0.12, -3.5, 1000, "12 boxes", "1,20", "007", true, null, "-"])
  })

  test("names columns and reads addresses", () => {
    expect([0, 25, 26, 701, 702].map(columnName)).toEqual(["A", "Z", "AA", "ZZ", "AAA"])
    expect(placeOf("$AB$12")).toEqual({ column: 27, row: 11 })
    expect([placeOf("A0"), placeOf("12"), placeOf("")]).toEqual([null, null, null])
  })

  test("a copied formula moves its cells, except behind $", () => {
    expect(moveFormula('=B2*$B$1+SUM(B$2:$C3)&"B2"', 1, 2)).toBe('=C4*$B$1+SUM(C$2:$C5)&"B2"')
    expect(moveFormula("=A1", -1, 0)).toBe("=#REF!")
    expect(moveFormula("A1", 1, 1)).toBe("A1")
  })
})

describe("a sheet", () => {
  test("calculates in the right order, however the cells are listed", () => {
    const { values } = calculate(sheet({ A3: "=A2+1", A2: "=A1+1", A1: "1" }))
    expect(values.get("A3")).toBe(3)
  })

  test("a long chain does not run out of stack", () => {
    const { values } = calculate(sheet({ A1: "1", ...Object.fromEntries(Array.from({ length: 5000 }, (_, index) => [`A${index + 2}`, `=A${index + 1}+1`])) }))
    expect(values.get("A5001")).toBe(5001)
  })

  test("marks only the cells that go in circles, and what follows can catch it", () => {
    const { values } = calculate(sheet({ A1: "=B1", B1: "=A1+1", C1: "=C1", D1: "=IFERROR(A1,9)", E1: "=A1+1", F1: "2" }))
    expect(["A1", "B1", "C1", "D1", "E1", "F1"].map((cell) => values.get(cell))).toEqual([{ error: "#LOOP!" }, { error: "#LOOP!" }, { error: "#LOOP!" }, 9, { error: "#LOOP!" }, 2])
  })

  test("the example matches the same plan calculated without formulas", () => {
    const { values } = calculate(coffeePlan)
    let people = 620
    let cash = 4000
    let lowest = Infinity
    for (let month = 0; month < 6; month++) {
      people += 160 - Math.round(people * 0.06)
      cash += people * (24 - 9.5 - 4.2) - 1800 - 6400
      lowest = Math.min(lowest, cash)
    }
    expect(values.get("G8")).toBe(people)
    expect(values.get("G15")).toBeCloseTo(cash, 6)
    expect(values.get("B17")).toBeCloseTo(lowest, 6)
    expect([...values.values()].filter(isError)).toEqual([])
  })

  test("shows numbers as people write them", () => {
    expect(showValue(-0.2, { style: "money", currency: "EUR", digits: 0 })).toBe("€0")
    expect(showValue(-1440, { style: "money", currency: "EUR", digits: 0 })).toBe("-€1,440")
    expect(showValue(0.075, { style: "percent" })).toBe("7.5%")
    expect(showValue(0.1 + 0.2)).toBe("0.3")
  })
})

describe("the ripple", () => {
  const cells = sheet({ A1: "Price", B1: "10", A2: "Sold", B2: "5", A3: "Sales", B3: "=B1*B2", A4: "Share", B4: "=B3/B3", A5: "Left", B5: "=B3-45+B1*0", A6: "Rate", B6: "=1/(B1-8)" })

  test("puts every cell after everything it follows from", () => {
    const ripple = trace(coffeePlan, [{ cell: "B1", input: "27" }])
    for (const [cell, causes] of ripple.causes) for (const cause of causes) expect(ripple.level.get(cell)!).toBeGreaterThan(ripple.level.get(cause)!)
    // Cash builds on the month before.
    expect(["B15", "C15", "D15", "E15", "F15", "G15"].map((cell) => ripple.level.get(cell))).toEqual([3, 4, 5, 6, 7, 8])
    expect(ripple.level.has("B10")).toBe(false)
  })

  test("contains exactly the cells whose value differs", () => {
    const ripple = trace(coffeePlan, [{ cell: "B3", input: "9%" }])
    const differs = [...ripple.now.values.keys()].filter((cell) => ripple.now.values.get(cell) !== ripple.before.values.get(cell))
    expect([...ripple.level.keys()].sort()).toEqual(differs.sort())
  })

  test("knows which formulas were reached and stay the same", () => {
    const ripple = trace(cells, [{ cell: "B1", input: "20" }])
    expect(ripple.steady).toEqual(["B4"])
    expect(pathTo("B5", ripple).edits).toEqual(["B1"])
  })

  test("finds what a person would want to know first", () => {
    const look = (edits: SheetProposal["edits"]) => findings(cells, trace(cells, edits), edits).map(({ kind, cells }) => [kind, ...cells])
    expect(look([{ cell: "B1", input: "8" }])).toEqual([["error", "B6"], ["below-zero", "B5"]])
    expect(look([{ cell: "B3", input: "50" }])).toEqual([["formula-replaced", "B3"]])
    expect(look([{ cell: "B2", input: "6", was: "4" }])).toEqual([["moved", "B2"]])
    expect(look([{ cell: "B2", input: "6", was: "5" }])).toEqual([])
  })

  test("names cells by the text around them", () => {
    expect(["B1", "G2", "D13", "H14", "B17", "H9"].map((cell) => nameOf(cell, coffeePlan))).toEqual(["Price per box", "Ads a month", "Team and rent, Mar", "Profit, Half year", "Lowest cash", "Sales, Half year"])
    expect(nameOf("J30", coffeePlan)).toBe("J30")
  })

  test("follows a doubt to every result that rests on it", () => {
    const { after, now } = trace(coffeePlan, [{ cell: "B3", input: "8%", unsure: "A guess" }])
    expect(doubtsBehind("G15", after, now.reads)).toEqual(["B3"])
    expect(doubtsBehind("B13", after, now.reads)).toEqual([])
  })

  test("checks what a model sends", () => {
    expect(readProposal({ title: "Up", edits: [{ cell: "$b$2", input: 5, why: " " }] }, "x").edits).toEqual([{ cell: "B2", input: "5", was: undefined, why: undefined, basis: undefined, unsure: undefined }])
    expect(() => readProposal({ title: "Up", edits: [{ cell: "B2:B3", input: "5" }] }, "x")).toThrow("not a cell")
    expect(() => readProposal({ title: "Up", edits: [{ cell: "B2", input: "=SUM(" }] }, "x")).toThrow("not a complete formula")
    expect(() => readProposal(null, "x")).toThrow("no title")
    expect(sheetAsText(cells)).toContain("B3: =B1*B2 → 50")
  })
})

test("the demo agent reads the sheet it gets", async () => {
  vi.useFakeTimers()
  const ask = async (text: string, cells = coffeePlan) => {
    const answer = demoAgent({ text, cells, selection: "A1", signal: new AbortController().signal, show: () => {} })
    await vi.advanceTimersByTimeAsync(5000)
    return answer
  }
  const price = (await ask(ideas[0]!, { ...coffeePlan, B1: { input: "30" } })) as SheetProposal
  expect(price.edits.map((edit) => [edit.cell, edit.input, Boolean(edit.unsure)])).toEqual([["B1", "33", false], ["B3", "7.5%", true]])
  expect(await ask(ideas[1]!)).toHaveLength(2)
  expect(((await ask(ideas[2]!)) as SheetProposal).edits[0]!.input).toBe("3600")
  expect(typeof (await ask("Write me a poem"))).toBe("string")
  const order = (text: string) => readOrder(text, coffeePlan, (cell) => Number(calculate(coffeePlan).values.get(cell)))
  expect(order("Lower ads a month by 20%")).toEqual({ cell: "G2", input: "1440" })
  expect(order("Raise leave each month by 1%")).toMatchObject({ cell: "B3" })
  expect(order("Set shipping per box to 3.80")).toEqual({ cell: "G1", input: "3.80" })
  vi.useRealTimers()
})

describe("the component", () => {
  const start: SheetCells = { ...sheet({ A1: "Price", B1: "10", A2: "Sold", B2: "5", A3: "Sales", B3: "=B1*B2", A4: "Cost", B4: "40", A5: "Left", B5: "=B3-B4" }) }
  const proposal: SheetProposal = {
    id: "one",
    title: "Lower the price",
    edits: [
      { cell: "B1", input: "7", why: "Closer to the others." },
      { cell: "B2", input: "9", unsure: "I guessed how many more people buy." },
    ],
    unchecked: ["Whether the shop allows it."],
  }
  let calm = true
  beforeEach(() => {
    calm = true
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: calm && query.includes("reduced-motion"), addEventListener: () => {}, removeEventListener: () => {} }))
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  function open(answer: SheetAnswer | ((request: SheetRequest) => Promise<SheetAnswer>) = proposal, first = start) {
    const saved = vi.fn()
    function Host() {
      const [cells, setCells] = useState(first)
      return <LivingSheet title="Shop" cells={cells} onCellsChange={(next) => (saved(next), setCells(next))} onAsk={typeof answer === "function" ? answer : async () => answer} suggestions={["Go"]} watch={[{ cell: "B5" }]} />
    }
    const view = render(<Host />)
    const grid = screen.getByRole("grid")
    const at = (cell: string) => view.container.querySelector<HTMLElement>(`[data-cell="${cell}"]`)!
    const press = (cell: string, options = {}) => fireEvent.pointerDown(at(cell), { button: 0, ...options })
    const key = (name: string, options = {}) => fireEvent.keyDown(grid, { key: name, ...options })
    const type = (cell: string, text: string) => {
      press(cell)
      key("Enter")
      const field = screen.getByLabelText(`Edit ${cell}`)
      fireEvent.change(field, { target: { value: text } })
      fireEvent.keyDown(field, { key: "Enter" })
    }
    const ask = async () => {
      fireEvent.click(screen.getByRole("button", { name: "Go" }))
      await act(async () => {})
    }
    return { ...view, saved, grid, at, press, key, type, ask }
  }
  const last = (saved: ReturnType<typeof vi.fn>) => saved.mock.lastCall![0] as SheetCells

  test("typing changes the formulas, once, and can be undone", () => {
    const { at, type, saved, key } = open()
    expect(at("B5").textContent).toBe("10")
    type("B1", "20")
    expect(saved).toHaveBeenCalledTimes(1)
    expect(at("B5").textContent).toBe("60")
    key("z", { metaKey: true })
    expect(at("B5").textContent).toBe("10")
    key("z", { metaKey: true, shiftKey: true })
    expect(at("B5").textContent).toBe("60")
  })

  test("Escape leaves the cell as it was, and typing over a cell starts fresh", () => {
    const { press, key, saved, grid } = open()
    press("B1")
    key("9")
    const field = screen.getByLabelText<HTMLInputElement>("Edit B1")
    expect(field.value).toBe("9")
    fireEvent.keyDown(field, { key: "Escape" })
    expect(saved).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(grid)
  })

  test("pressing a cell while writing a formula writes its address", () => {
    const { press, key, at } = open()
    press("C1")
    key("=")
    press("B4")
    const field = screen.getByLabelText<HTMLInputElement>("Edit C1")
    expect(field.value).toBe("=B4")
    fireEvent.keyDown(field, { key: "Enter" })
    expect(at("C1").textContent).toBe("40")
  })

  test("copies formulas inside the sheet, and takes a table from other programs", () => {
    const { press, grid, at, saved } = open()
    let text = ""
    press("B3")
    fireEvent.copy(grid, { clipboardData: { setData: (_: string, value: string) => (text = value) } })
    expect(text).toBe("50")
    press("C3")
    fireEvent.paste(grid, { clipboardData: { getData: () => text } })
    expect(last(saved).C3!.input).toBe("=C1*C2")
    press("C1")
    fireEvent.paste(grid, { clipboardData: { getData: () => "3\t4\r\n5\t6\r\n" } })
    expect(["C1", "D1", "C2", "D2"].map((cell) => last(saved)[cell]!.input)).toEqual(["3", "4", "5", "6"])
    expect(at("C3").textContent).toBe("15")
  })

  test("clears a selection, and says what it adds up to", () => {
    const { press, key, container, saved } = open()
    press("B1")
    press("B2", { shiftKey: true })
    expect(container.textContent).toContain("Sum 15")
    key("Delete")
    expect(last(saved).B1).toBeUndefined()
    expect(Object.keys(last(saved))).toHaveLength(8)
  })

  test("nothing changes until the person applies it", async () => {
    const { ask, saved, at, container } = open()
    await ask()
    expect(at("B5").textContent).toContain("23")
    expect(at("B5").textContent).toContain("was 10")
    expect(within(container.querySelector<HTMLElement>('[data-slot="living-sheet-figure"]')!).getByLabelText("1 number not checked")).toBeTruthy()
    expect(saved).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "Discard" }))
    expect(at("B5").textContent).toBe("10")
    expect(saved).not.toHaveBeenCalled()
  })

  test("applies only what is ticked, with the person's own numbers, and takes it all back", async () => {
    const { ask, saved, at, press } = open()
    await ask()
    press("B1")
    expect(screen.getByText("Closer to the others.")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Change" }))
    const field = screen.getByLabelText("Edit B1")
    fireEvent.change(field, { target: { value: "8" } })
    fireEvent.keyDown(field, { key: "Enter" })
    press("B1")
    expect(screen.getByText("Yours")).toBeTruthy()
    fireEvent.click(screen.getByLabelText("Include Sold"))
    expect(at("B3").textContent).toContain("40")
    fireEvent.click(screen.getByRole("button", { name: "Apply 1 edit" }))
    expect(saved).toHaveBeenCalledTimes(1)
    expect([last(saved).B1, last(saved).B2]).toEqual([{ input: "8" }, { input: "5" }])
    const message = document.querySelector<HTMLElement>('[data-slot="living-sheet-message"]')!
    expect(message.textContent).toContain("1 edit applied, 2 formulas followed")
    fireEvent.click(within(message).getByRole("button", { name: "Undo" }))
    expect(last(saved)).toEqual(start)
    expect(screen.queryByText(/applied,/)).toBeNull()
  })

  test("typing in the sheet during a preview only changes the draft", async () => {
    const { ask, type, saved, at, key } = open()
    await ask()
    type("B4", "10")
    expect(at("B5").textContent).toContain("53")
    expect(saved).not.toHaveBeenCalled()
    key("z", { ctrlKey: true })
    expect(at("B5").textContent).toContain("23")
  })

  test("a guess stays marked after applying, until a person checks it", async () => {
    const { ask, at, press, saved } = open()
    await ask()
    fireEvent.click(screen.getByRole("button", { name: "Apply 2 edits" }))
    const chip = screen.getByRole("button", { name: "2 not checked" })
    fireEvent.click(chip)
    expect(screen.getByText("Whether the shop allows it.")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "I checked this: Whether the shop allows it." }))
    expect(chip.textContent).toContain("1 not checked")
    expect(at("B2").dataset.doubt).toBe("true")
    press("B2")
    expect(screen.getByText("I guessed how many more people buy.")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "I checked this" }))
    expect(at("B2").dataset.doubt).toBeUndefined()
    expect(screen.queryByText(/not checked$/)).toBeNull()
    expect(last(saved).B2).toEqual({ input: "9" })
  })

  test("each way to do it keeps its own choices", async () => {
    const other: SheetProposal = { id: "two", title: "Cut the cost", edits: [{ cell: "B4", input: "30", basis: "Offer from Halden" }, { cell: "ZZ900", input: "1" }] }
    const { ask, at, container } = open([proposal, other])
    await ask()
    fireEvent.click(screen.getByLabelText("Include Sold"))
    fireEvent.click(screen.getByRole("button", { name: "Cut the cost" }))
    expect(at("B5").textContent).toContain("20")
    fireEvent.click(screen.getByRole("button", { name: "1 not checked" }))
    expect(container.textContent).toContain("wanted to change ZZ900")
    fireEvent.click(screen.getByRole("button", { name: "Lower the price" }))
    expect(screen.getByLabelText("Include Sold").getAttribute("aria-checked")).toBe("false")
  })

  test("runs through the levels one by one, and the slider goes back", async () => {
    calm = false
    vi.useFakeTimers()
    const { ask, at } = open()
    await ask()
    expect(at("B1").textContent).toBe("10")
    act(() => vi.advanceTimersByTime(500))
    expect([at("B1").dataset.look, at("B3").dataset.look]).toEqual(["front", "plain"])
    act(() => vi.advanceTimersByTime(500))
    expect([at("B1").dataset.look, at("B3").dataset.look]).toEqual(["edited", "front"])
    for (let turn = 0; turn < 6; turn++) act(() => vi.advanceTimersByTime(500))
    expect([at("B3").dataset.look, at("B5").dataset.look]).toEqual(["changed", "changed"])
    fireEvent.change(screen.getByLabelText("Step through the changes"), { target: { value: "-1" } })
    expect(at("B5").textContent).toBe("10")
  })

  test("says so when the agent has no change, fails or is stopped", async () => {
    const { ask, container } = open("The sheet is fine.")
    await ask()
    expect(screen.getByText("The sheet is fine.")).toBeTruthy()
    cleanup()
    const second = open(async () => Promise.reject(new Error("offline")))
    await second.ask()
    expect(second.container.textContent).toContain("Your sheet is as it was")
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy()
    cleanup()
    let signal: AbortSignal | undefined
    const third = open((request) => ((signal = request.signal), request.show({ doing: "Adding it up", reading: "B1:B3" }), new Promise(() => {})))
    await third.ask()
    expect(screen.getByText("Adding it up")).toBeTruthy()
    expect(third.container.querySelector('[data-slot="living-sheet-eye"]')).toBeTruthy()
    fireEvent.click(within(third.container).getByRole("button", { name: /stop/i }))
    await waitFor(() => expect(third.container.textContent).toContain("Stopped. Nothing was changed."))
    expect(signal!.aborted).toBe(true)
    expect(container).toBeTruthy()
  })

  test("Space leaves an edit out and puts it back, and only where the agent changed something", async () => {
    const { ask, press, key, at } = open()
    await ask()
    press("B2")
    key(" ")
    expect(at("B2").textContent).toBe("5")
    expect(screen.getByText("Left out")).toBeTruthy()
    key(" ")
    expect(at("B2").textContent).toContain("9")
    press("B4")
    key(" ")
    expect(screen.getByLabelText<HTMLInputElement>("Edit B4").value).toBe(" ")
  })

  test("goes through the results that need a look, one by one", async () => {
    const { ask, container } = open({ id: "bad", title: "Give it away", edits: [{ cell: "B1", input: "1", why: "Fast growth." }, { cell: "B3", input: "20", basis: "your request" }] })
    await ask()
    const next = screen.getByRole("button", { name: /need a look/ })
    const seen = [0, 1].map(() => (fireEvent.click(next), container.querySelector('[data-slot="living-sheet-card"]')!.textContent))
    expect(seen.join()).toContain("goes below zero")
    expect(seen.join()).toContain("was a formula")
  })

  test("what the agent could not check goes when its change is undone, and comes back with it", async () => {
    const { ask, key, type } = open()
    await ask()
    fireEvent.click(screen.getByRole("button", { name: "Apply 2 edits" }))
    key("z", { metaKey: true })
    expect(screen.queryByRole("button", { name: /not checked$/ })).toBeNull()
    key("z", { metaKey: true, shiftKey: true })
    expect(screen.getByRole("button", { name: "2 not checked" })).toBeTruthy()
    key("z", { metaKey: true })
    type("B4", "30")
    expect(screen.queryByRole("button", { name: /not checked$/ })).toBeNull()
  })

  test("a card finds the place where it hides the fewest numbers", () => {
    const view = { left: 0, top: 0, width: 800, height: 600 }
    const size = { width: 200, height: 100 }
    const cell = { left: 100, top: 100, width: 80, height: 32 }
    expect(placeCard(cell, size, view, [])).toMatchObject({ left: 192, top: 100 })
    const numbers = { box: { left: 180, top: 0, width: 600, height: 200 }, weight: 9 }
    expect(placeCard(cell, size, view, [numbers]).top).toBeGreaterThanOrEqual(200)
    for (const at of [{ ...cell, left: 720 }, { ...cell, top: 568 }, { ...cell, left: 720, top: 568 }]) {
      const spot = placeCard(at, size, view, [])
      expect(spot.left >= 0 && spot.top >= 0 && spot.left + 200 <= 800 && spot.top + 100 <= 600).toBe(true)
    }
    // No room anywhere: still somewhere.
    expect(placeCard(cell, size, { ...view, width: 150, height: 90 }, []).top).toBeGreaterThanOrEqual(0)
  })
})
