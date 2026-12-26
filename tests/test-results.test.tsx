import { useState } from "react"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test } from "vitest"

import { TestResults, type TestCase } from "@/registry/default/components/test-results"
import { averageOf, chanceOf, compareVersions, outcomeOf, type Grades, type Verdict } from "@/registry/default/lib/test-results"

afterEach(cleanup)

type Side = Verdict | null | undefined
const make = (id: string, before: Side, after: Side): TestCase => ({
  id,
  title: `Case ${id}`,
  before: { verdict: before, answer: `Old ${id}`, checkedBy: "Rule" },
  after: { verdict: after, answer: `New ${id}`, checkedBy: "Rule" },
})
const many = (count: number, before: Side, after: Side) =>
  Array.from({ length: count }, (_, index) => make(`${before}-${after}-${index}`, before, after))

test("sorts every case by what changed, and never guesses", () => {
  expect(outcomeOf(make("a", "right", "wrong"))).toBe("worse")
  expect(outcomeOf(make("a", "wrong", "right"))).toBe("better")
  expect(outcomeOf(make("a", "wrong", "wrong"))).toBe("wrong")
  expect(outcomeOf(make("a", "right", "right"))).toBe("right")
  expect(outcomeOf(make("a", "right", null))).toBe("unchecked")
  expect(outcomeOf(make("a", null, "right"))).toBe("unchecked")
  expect(outcomeOf(make("a", "right", undefined))).toBe("waiting")
  expect(outcomeOf(make("a", "right", "pass" as never))).toBe("unchecked")
})

test("a person's decision wins over the automatic check", () => {
  const item = make("a", "right", "wrong")
  expect(outcomeOf(item, { a: { after: "right" } })).toBe("right")
  expect(outcomeOf(item, { b: { after: "right" } })).toBe("worse")
  expect(outcomeOf(make("a", "wrong", null), { a: { after: "right" } })).toBe("better")
})

test("works out how likely it is that a difference is chance", () => {
  expect(chanceOf(0, 0)).toBe(1)
  expect(chanceOf(5, 5)).toBe(1)
  expect(chanceOf(5, 0)).toBeCloseTo(0.0625)
  expect(chanceOf(6, 0)).toBeCloseTo(0.03125)
  expect(chanceOf(8, 2)).toBeCloseTo(0.109375)
  expect(chanceOf(2, 8)).toBeCloseTo(0.109375)
  // Large tests must not run out of number range.
  expect(chanceOf(3000, 3000)).toBe(1)
  expect(chanceOf(3000, 2000)).toBeLessThan(1e-6)
})

test("names a winner only if the difference is not chance", () => {
  expect(compareVersions([]).winner).toBe("none")
  expect(compareVersions(many(3, "wrong", null)).winner).toBe("none")
  expect(compareVersions([...many(8, "wrong", "right"), ...many(2, "right", "wrong")]).winner).toBe("unclear")
  expect(compareVersions([...many(9, "wrong", "right"), ...many(1, "right", "wrong")])).toMatchObject({
    winner: "after", settled: true, compared: 10, rightBefore: 1, rightAfter: 9,
  })
  expect(compareVersions(many(6, "right", "wrong"))).toMatchObject({ winner: "before", settled: true })
})

test("is not settled while open cases could undo the result", () => {
  const better = [...many(9, "wrong", "right"), ...many(1, "right", "wrong")]
  expect(compareVersions([...better, ...many(3, "right", null)]).settled).toBe(false)
  expect(compareVersions([...better, ...many(3, "right", undefined)]).settled).toBe(false)
  // The old answer was wrong, so these can't get worse.
  expect(compareVersions([...better, ...many(3, "wrong", null)]).settled).toBe(true)
})

test("averages only cases that have a value for both versions", () => {
  const item = (before?: number, after?: number) => ({ id: "a", before: { seconds: before }, after: { seconds: after } })
  expect(averageOf([item(1, 3), item(3, 5), item(100), item(undefined, 100), item(NaN, 1)], "seconds")).toEqual({ before: 2, after: 4 })
  expect(averageOf([item(1)], "seconds")).toBeNull()
})

const versions = { before: { name: "Prompt 11" }, after: { name: "Prompt 12" } }
const nearlyWon = [...many(9, "wrong", "right"), ...many(1, "right", "wrong"), ...many(3, "right", null)]

function Screen({ cases }: { cases: TestCase[] }) {
  const [grades, setGrades] = useState<Grades>({})
  return (
    <>
      <TestResults {...versions} cases={cases} grades={grades} onGradesChange={setGrades} limit={20} />
      <output>{JSON.stringify(grades)}</output>
    </>
  )
}
const stored = () => JSON.parse(document.querySelector("output")!.textContent!)

test("says what was not checked, and settles once a person has checked it", () => {
  render(<Screen cases={nearlyWon} />)
  screen.getByText("Prompt 12 is better so far")
  screen.getByText(/3 cases were not checked and could change this/)

  // Looks things up by text, because finding roles is slow with this many cases.
  for (const index of [0, 1, 2]) {
    const row = screen.getByText(`Case right-null-${index}`).closest("button")!
    fireEvent.click(row)
    const mine = row.closest("li")!.querySelector('[aria-label="Your check of Prompt 12"]')!
    fireEvent.click(within(mine as HTMLElement).getByText("Right"))
    // It stays where it was while it is open.
    expect(row.closest("section")!.querySelector("h3")!.textContent).toMatch(/^Not checked/)
    within(row).getByText("Now: still right")
  }
  screen.getByText("Prompt 12 is better")
  expect(screen.queryByText(/not checked/)).toBeNull()
})

test("a decision can be taken back, and leaves nothing behind", () => {
  render(<Screen cases={[make("a", "right", "wrong")]} />)
  fireEvent.click(screen.getByRole("button", { name: /Case a/ }))
  const mine = within(screen.getByRole("group", { name: "Your check of Prompt 12" })).getByRole("button", { name: "Right" })
  fireEvent.click(mine)
  expect(stored()).toEqual({ a: { after: "right" } })
  expect(mine.getAttribute("aria-pressed")).toBe("true")
  screen.getByText("Rule said wrong.")
  fireEvent.click(screen.getByRole("button", { name: /Case a/ }))
  fireEvent.click(screen.getByRole("button", { name: "Show all: Still right" }))
  screen.getByText("Checked by you")
  fireEvent.click(screen.getByRole("button", { name: /Case a/ }))
  fireEvent.click(within(screen.getByRole("group", { name: "Your check of Prompt 12" })).getByRole("button", { name: "Right" }))
  expect(stored()).toEqual({})
})

test("a missing answer can't be called right", () => {
  const item = make("a", "right", null)
  render(<Screen cases={[{ ...item, after: { verdict: null, note: "Timed out" } }]} />)
  fireEvent.click(screen.getByRole("button", { name: /Case a/ }))
  screen.getByText("No answer")
  expect(screen.queryByRole("group", { name: "Your check of Prompt 12" })).toBeNull()
  screen.getByRole("group", { name: "Your check of Prompt 11" })
})

test("gives no result while the test is running", () => {
  render(<TestResults {...versions} cases={[...many(9, "wrong", "right"), ...many(2, undefined, undefined)]} />)
  screen.getByText("Testing 11 cases")
  screen.getByText("9 done, 2 to go.")
  expect(screen.queryByText(/is better/)).toBeNull()
})

test("is read-only without onGradesChange, and folds what stayed right", () => {
  render(<TestResults {...versions} cases={many(3, "right", "right")} />)
  expect(screen.queryByText("Case right-right-0")).toBeNull()
  fireEvent.click(screen.getByRole("button", { name: "Show all: Still right" }))
  fireEvent.click(screen.getByRole("button", { name: /Case right-right-0/ }))
  screen.getByText("New right-right-0")
  expect(screen.queryByRole("group")).toBeNull()
})

test("still says why a case is not checked after a person marked only one side", () => {
  const item = make("a", null, null)
  item.before.note = "Old reason"
  item.after.note = "New reason"
  render(<TestResults {...versions} cases={[item]} grades={{ a: { after: "right" } }} />)
  screen.getByRole("button", { name: /Case a.*Old reason/ })
  expect(screen.queryByText("Checked by you")).toBeNull()
})
