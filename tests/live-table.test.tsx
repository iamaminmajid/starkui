import { useState } from "react"
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { LiveTable, type LiveTableProps } from "@/registry/default/components/live-table"
import {
  findInExcerpt,
  moveTo,
  nextToCheck,
  readCell,
  safeUrl,
  weakest,
  type ByCell,
  type CellCorrection,
  type TableCell,
} from "@/registry/default/lib/live-table"

afterEach(cleanup)

const source = { id: "list", title: "Price list", excerpt: "From 15 days, or 5 days by air." }
const found = (value: string, extra: object = {}): TableCell => ({ status: "found", value, sources: [source], ...extra })

test("a value only counts as backed with a source and without a doubt", () => {
  expect(readCell(found("5 days"), undefined, true).state).toBe("backed")
  expect(readCell(found("5 days", { doubt: "Old page." }), undefined, true)).toMatchObject({ state: "unsure", doubt: "Old page." })
  expect(readCell(found("5 days", { sources: [] }), undefined, true)).toMatchObject({ state: "unsure", doubt: "The agent gave no source for this." })
})

test("nothing found stays empty, even if a guess comes along", () => {
  expect(readCell(found("  "), undefined, true)).toMatchObject({ state: "missing", value: null, looked: ["Price list"] })
  const guess = { status: "missing", value: "About €300", looked: ["Shop"] } as TableCell
  expect(readCell(guess, undefined, true)).toMatchObject({ state: "missing", value: null, looked: ["Shop"] })
})

test("once the agent stops, open cells are not checked instead of on their way", () => {
  expect(readCell(undefined, undefined, true).state).toBe("waiting")
  expect(readCell({ status: "working" }, undefined, true).state).toBe("working")
  expect(readCell(undefined, undefined, false).state).toBe("unchecked")
  expect(readCell({ status: "working" }, undefined, false).state).toBe("unchecked")
})

test("a correction stays, and says when the agent changes its mind", () => {
  const mine: CellCorrection = { value: "6 days", was: "5 days" }
  expect(readCell(found("5 days"), mine, true)).toMatchObject({ state: "yours", value: "6 days", newer: undefined })
  expect(readCell(found("8 days"), mine, true)).toMatchObject({ value: "6 days", newer: "8 days" })
  expect(readCell(found("6 days"), mine, true).newer).toBeUndefined()
  expect(readCell({ status: "working" }, mine, true)).toMatchObject({ state: "yours", value: "6 days" })
})

test("finds the weakest lines, but not before every cell had its turn", () => {
  expect(weakest([["backed", "backed"], ["unsure", "yours"], ["missing", "backed"]]).map((line) => line.index)).toEqual([1, 2])
  expect(weakest([["backed"], ["waiting"]])).toEqual([])
  expect(weakest([["backed"], ["yours"]])).toEqual([])
  expect(weakest([])).toEqual([])
})

test("goes to the next cell to check and starts over at the end", () => {
  const states = [["backed", "unsure"], ["missing", "working"]] as const
  const lines = states.map((line) => [...line])
  expect(nextToCheck(lines, null)).toEqual({ row: 0, column: 1 })
  expect(nextToCheck(lines, { row: 0, column: 1 })).toEqual({ row: 1, column: 0 })
  expect(nextToCheck(lines, { row: 1, column: 0 })).toEqual({ row: 0, column: 1 })
  expect(nextToCheck([["backed"]], null)).toBeNull()
})

test("keys move inside the table and stop at its edges", () => {
  const from = { row: 1, column: 1 }
  const move = (key: string, control = false) => moveTo(key, control, from, 9, 3)
  expect(move("ArrowUp")).toEqual({ row: 0, column: 1 })
  expect(move("PageUp")).toEqual({ row: 0, column: 1 })
  expect(move("PageDown")).toEqual({ row: 6, column: 1 })
  expect(move("End")).toEqual({ row: 1, column: 2 })
  expect(move("End", true)).toEqual({ row: 8, column: 2 })
  expect(move("ArrowLeft", true)).toBeNull()
  expect(move("a")).toBeNull()
})

test("marks a value only where it stands word for word", () => {
  expect(findInExcerpt(source.excerpt, "5 days")).toEqual(["From 15 days, or ", "5 days", " by air."])
  expect(findInExcerpt("From 15 days", "5 days")).toBeNull()
  expect(findInExcerpt("500 pcs: €310, no lids", "€310")).toEqual(["500 pcs: ", "€310", ", no lids"])
  expect(findInExcerpt("text", null)).toBeNull()
})

test("only ordinary addresses become links", () => {
  expect(safeUrl("https://a.example")).toBe("https://a.example")
  expect(safeUrl("javascript:alert(1)")).toBeUndefined()
})

const rows = [{ id: "a", label: "Aldergrove" }, { id: "b", label: "Bruhn" }, { id: "c", label: "Corvina" }]
const columns = [{ id: "price", label: "Price" }, { id: "time", label: "Delivery", question: "delivery time" }]
const start: ByCell<TableCell> = {
  a: { price: found("€310"), time: found("5 days") },
  b: { price: found("€285"), time: found("9 days", { doubt: "Only for Denmark." }) },
  c: { price: found("€342"), time: { status: "missing", looked: ["Shop", "Terms"] } },
}

function Table({ cells = start, ...props }: Partial<LiveTableProps>) {
  const [corrections, setCorrections] = useState<ByCell<CellCorrection>>({})
  return (
    <LiveTable
      title="Suppliers"
      rowsLabel="Supplier"
      rows={rows}
      columns={columns}
      cells={cells}
      running={false}
      corrections={corrections}
      onCorrectionsChange={setCorrections}
      {...props}
    />
  )
}
const at = (row: number, column: number) => document.querySelector<HTMLElement>(`[data-place="${row}-${column}"]`)!
const panel = () => within(screen.getByRole("region", { name: "Selected cell" }))
const press = (name: string | RegExp) => fireEvent.click(panel().getByRole("button", { name }))

test("is a grid with headers, positions and one tab stop", () => {
  render(<Table />)
  const grid = screen.getByRole("grid", { name: "Suppliers" })
  expect(grid.getAttribute("aria-rowcount")).toBe("4")
  expect(grid.getAttribute("aria-colcount")).toBe("3")
  expect(within(grid).getAllByRole("columnheader").map((head) => head.getAttribute("aria-label") ?? head.textContent)).toEqual(["Supplier", "Price", "Delivery"])
  expect(within(grid).getAllByRole("rowheader")).toHaveLength(3)
  expect(grid.querySelectorAll('[tabindex="0"]')).toHaveLength(1)
})

test("every state is written out, not only drawn", () => {
  render(<Table cells={{ ...start, a: { price: found("€310") }, b: { ...start.b, price: { status: "working", doing: "Reading the list" } } }} running />)
  expect(at(0, 0).textContent).toBe("€310Price list, has a source")
  expect(at(0, 1).textContent).toBe("Not started")
  expect(at(1, 0).textContent).toBe("Reading the list")
  expect(at(1, 1).textContent).toBe("9 daysUnsure")
  expect(at(2, 1).textContent).toBe("Not found")
  expect(screen.queryByText(/Weakest/)).toBeNull()
})

test("arrow keys move focus, Enter opens the details and Escape goes back", () => {
  render(<Table />)
  at(0, 0).focus()
  fireEvent.keyDown(at(0, 0), { key: "ArrowRight" })
  fireEvent.keyDown(at(0, 1), { key: "ArrowDown" })
  expect(document.activeElement).toBe(at(1, 1))
  expect(at(1, 1).getAttribute("aria-selected")).toBe("true")
  expect(panel().getByText(/Only for Denmark/)).toBeTruthy()
  fireEvent.keyDown(at(1, 1), { key: "Enter" })
  const region = screen.getByRole("region", { name: "Selected cell" })
  expect(document.activeElement).toBe(region)
  fireEvent.keyDown(region, { key: "Escape" })
  expect(document.activeElement).toBe(at(1, 1))
})

test("shows the passage a value came from, and where nothing was found", () => {
  render(<Table />)
  fireEvent.click(at(0, 1))
  expect(panel().getByText("5 days", { selector: "mark" })).toBeTruthy()
  fireEvent.click(at(2, 1))
  expect(panel().getByText("Not found")).toBeTruthy()
  expect(panel().getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Shop", "Terms"])
})

test("a person can fill in, confirm and take back", () => {
  render(<Table />)
  fireEvent.click(at(2, 1))
  press("Fill in")
  const save = panel().getByRole<HTMLButtonElement>("button", { name: "Save" })
  expect(save.disabled).toBe(true)
  fireEvent.change(panel().getByLabelText("Delivery"), { target: { value: " 12 days " } })
  fireEvent.change(panel().getByLabelText(/Where is it from/), { target: { value: "Phone call" } })
  fireEvent.click(save)
  expect(at(2, 1).textContent).toBe("12 daysFrom you")
  expect(panel().getByText(/You filled this in\. Source: Phone call/)).toBeTruthy()

  fireEvent.click(at(1, 1))
  press("It’s right")
  expect(panel().getByText(/You confirmed this/)).toBeTruthy()
  expect(screen.getByText(/6 of 6 cells backed/)).toBeTruthy()
  expect(screen.queryByRole("button", { name: "Next to check" })).toBeNull()
  press("Take back")
  expect(at(1, 1).textContent).toBe("9 daysUnsure")
})

test("a half-written correction does not follow to another cell", () => {
  render(<Table />)
  fireEvent.click(at(0, 0))
  press("Correct")
  fireEvent.change(panel().getByLabelText("Price"), { target: { value: "€1" } })
  fireEvent.click(at(1, 0))
  expect(panel().queryByRole("textbox")).toBeNull()
  expect(at(0, 0).textContent).toContain("€310")
})

test("asks for one cell again with a hint, and says the new answer", async () => {
  const ask = vi.fn()
  const view = render(<Table onAskAgain={ask} />)
  fireEvent.click(at(2, 1))
  press("Look again")
  fireEvent.change(panel().getByLabelText(/Where should it look/), { target: { value: "Their terms" } })
  await act(async () => press("Look again"))
  expect(ask).toHaveBeenCalledWith("c", "time", "Their terms")
  const withTime = (time: TableCell) => ({ ...start, c: { ...start.c, time } })
  view.rerender(<Table onAskAgain={ask} running cells={withTime({ status: "working" })} />)
  expect(screen.getByRole("status").textContent).toBe("The agent looks again.")
  view.rerender(<Table onAskAgain={ask} cells={withTime(found("5 days"))} />)
  expect(screen.getByRole("status").textContent).toBe("New answer: 5 days, has a source.")
})

test("keeps the hint when the question doesn’t reach the agent", async () => {
  render(<Table onAskAgain={() => Promise.reject(new Error("offline"))} />)
  fireEvent.click(at(2, 1))
  press("Look again")
  fireEvent.change(panel().getByLabelText(/Where should it look/), { target: { value: "Terms" } })
  press("Look again")
  await waitFor(() => expect(panel().getByRole("alert")).toBeTruthy())
  expect(panel().getByLabelText<HTMLInputElement>(/Where should it look/).value).toBe("Terms")
})

test("names the weakest column and jumps to its first open cell", () => {
  render(<Table />)
  fireEvent.click(screen.getByRole("button", { name: /Weakest column:\s*Delivery, 1 of 3 backed/ }))
  expect(document.activeElement).toBe(at(1, 1))
  fireEvent.click(screen.getByRole("button", { name: "Next to check" }))
  expect(document.activeElement).toBe(at(2, 1))
})

test("on a phone the arrows change the column that shows", () => {
  render(<Table />)
  expect(at(0, 1).className).toContain("@max-xl:hidden")
  fireEvent.click(screen.getByRole("button", { name: "Next column" }))
  expect(at(0, 1).className).not.toContain("@max-xl:hidden")
  expect(at(0, 0).className).toContain("@max-xl:hidden")
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Next column" }).disabled).toBe(true)
})

test("works without rows and without handlers", () => {
  const view = render(<LiveTable title="Empty" rowsLabel="Supplier" rows={[]} columns={columns} cells={{}} running={false} />)
  expect(screen.getByText(/0 of 0 cells backed/)).toBeTruthy()
  view.rerender(<LiveTable title="Read" rowsLabel="Supplier" rows={rows} columns={columns} cells={start} running={false} />)
  fireEvent.click(at(1, 1))
  expect(panel().queryByRole("button", { name: /Correct|right|again/ })).toBeNull()
})
