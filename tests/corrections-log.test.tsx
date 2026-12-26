import { useState } from "react"
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { CorrectionsLog, type CorrectionsLogProps } from "@/registry/default/components/corrections-log"
import { inPeriod, summarizeMistakes, type Correction, type Mistake } from "@/registry/default/lib/corrections"

afterEach(cleanup)

const day = (date: number) => new Date(2026, 11, date, 12)
const make = (id: string, date: number, extra: Partial<Correction> = {}): Correction => ({
  id,
  at: day(date),
  person: "Lena",
  run: { id: `run-${id}`, title: `Run ${id}` },
  field: `Field ${id}`,
  before: "old",
  after: "new",
  mistakeId: "m",
  sortedBy: "person",
  ...extra,
})
const fix = { text: "Do it right", at: day(10), checkedSince: 5 }
const summary = (corrections: Correction[], mistake: Partial<Mistake> = {}) =>
  summarizeMistakes([{ id: "m", label: "Wrong amount", ...mistake }], corrections)[0]
const state = (...args: Parameters<typeof summary>) => summary(...args)?.state

test("tells a mistake that came back from one that did not", () => {
  expect(state([make("a", 9)], { fix })).toBe("holding")
  expect(state([make("a", 9), make("b", 11)], { fix })).toBe("back")
  expect(state([make("a", 11, { sortedBy: "agent" })], { fix })).toBe("maybe-back")
  expect(state([], { fix })).toBe("holding")
})

test("work done before the fix does not count as coming back", () => {
  expect(state([make("a", 11, { workedAt: day(9) })], { fix })).toBe("holding")
})

test("a fix is not called working when nobody checked since", () => {
  expect(state([make("a", 9)], { fix: { ...fix, checkedSince: 0 } })).toBe("untested")
  expect(state([make("a", 9)], { fix: { text: "x", at: day(10) } })).toBe("untested")
})

test("several corrections in one run count once", () => {
  const run = { id: "same", title: "Same" }
  expect(state([make("a", 1, { run }), make("b", 1, { run }), make("c", 1, { run })])).toBe("few")
  expect(state([make("a", 1), make("b", 2), make("c", 3)])).toBe("repeats")
})

test("leaves out mistakes that never happened, and keeps to the period", () => {
  expect(summary([])).toBeUndefined()
  expect(inPeriod([make("a", 1), make("b", 5), make("c", 9)], day(2), day(9)).map((item) => item.id)).toEqual(["c", "b"])
})

const mistakes: Mistake[] = [
  { id: "m", label: "Wrong amount" },
  { id: "n", label: "Wrong tone" },
]

function Log({ start, ...props }: Partial<CorrectionsLogProps> & { start: Correction[] }) {
  const [corrections, setCorrections] = useState(start)
  return (
    <CorrectionsLog
      corrections={corrections}
      mistakes={mistakes}
      from={day(1)}
      to={day(26)}
      onSort={(id, mistakeId) =>
        setCorrections((all) => all.map((item) => (item.id === id ? { ...item, mistakeId, sortedBy: "person" } : item)))
      }
      {...props}
    />
  )
}
const everything = () => within(screen.getByRole("region", { name: "All corrections" }))

test("says how much work nobody checked", () => {
  const { unmount } = render(<Log start={[make("a", 5)]} coverage={{ checked: 10, total: 14 }} periodLabel="this month" />)
  screen.getByText("1 correction in 1 of 10 checked runs this month")
  screen.getByText(/4 more runs were not checked by anyone/)
  unmount()
  render(<Log start={[make("a", 5)]} />)
  screen.getByText("Only shows mistakes in work that a person checked.")
})

test("a kind picked by the agent stays not checked until a person confirms it", () => {
  render(<Log start={[make("a", 5, { sortedBy: "agent" }), make("b", 6)]} />)
  everything().getByText("Not checked")
  fireEvent.click(everything().getByRole("button", { name: /^Confirm/ }))
  expect(everything().queryByText("Not checked")).toBeNull()
  expect(document.activeElement).toBe(everything().getByLabelText("Kind of mistake: Field a, Run a"))
})

test("moving the last unchecked row keeps focus in the list", () => {
  render(<Log start={[make("a", 5, { sortedBy: "agent" }), make("b", 6, { sortedBy: "agent" })]} />)
  fireEvent.click(everything().getByRole("button", { name: "2 not checked" }))
  const select = everything().getByLabelText("Kind of mistake: Field a, Run a")
  select.focus()
  fireEvent.change(select, { target: { value: "n" } })
  expect(everything().queryByText("Field a")).toBeNull()
  expect(document.activeElement).toBe(screen.getByRole("region", { name: "All corrections" }))
})

test("keeps the text of a fix when saving fails", async () => {
  const onSaveFix = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(undefined)
  render(<Log start={[make("a", 5)]} defaultOpenId="m" onSaveFix={onSaveFix} />)
  fireEvent.click(screen.getByRole("button", { name: "Add a fix" }))
  const save = () => act(async () => void fireEvent.click(screen.getByRole("button", { name: "Save fix" })))
  const field = screen.getByLabelText<HTMLTextAreaElement>("What should the agent do instead?")
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Save fix" }).disabled).toBe(true)
  fireEvent.change(field, { target: { value: " Check the amount " } })
  await save()
  screen.getByText("Not saved. Try again.")
  expect(field.value).toBe(" Check the amount ")
  await save()
  expect(onSaveFix).toHaveBeenLastCalledWith("m", "Check the amount")
  expect(screen.queryByRole("form")).toBeNull()
})

test("without callbacks nothing can be changed", () => {
  render(<Log start={[make("a", 5, { before: "" }), make("b", 6, { after: "" })]} onSort={undefined} defaultOpenId="m" />)
  expect(screen.queryByRole("combobox")).toBeNull()
  expect(screen.queryByRole("button", { name: "Add a fix" })).toBeNull()
  everything().getByText("Missing")
  everything().getByText("Removed")
})
