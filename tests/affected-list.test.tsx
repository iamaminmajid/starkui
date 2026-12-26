import { useState } from "react"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test } from "vitest"

import { AffectedList, type AffectedListProps } from "@/registry/default/components/affected-list"
import {
  affectedIds,
  affectedVersion,
  countAffected,
  decideAffected,
  findExceptions,
  stateOf,
  type AffectedDecisions,
  type AffectedGroup,
  type AffectedItem,
} from "@/registry/default/lib/affected"

afterEach(cleanup)

const item = (id: string, more: Partial<AffectedItem> = {}): AffectedItem => ({ id, name: `Name ${id}`, ...more })
const people = (items: AffectedItem[], more: Partial<AffectedGroup> = {}): AffectedGroup => ({
  id: "people",
  label: "People",
  effect: "Get an email",
  items,
  ...more,
})

test("unusual and unchecked ones are not touched until someone decides", () => {
  const group = people([item("a"), item("b", { unusual: "Canceled." }), item("c", { unchecked: "No answer." })])
  expect(affectedIds([group], {})).toEqual(["a"])
  expect(countAffected([group], {})).toMatchObject({ included: 1, open: 2, leftOut: 0 })
  const decisions = { b: decideAffected(group, group.items[1]!, false), c: decideAffected(group, group.items[2]!, true) }
  expect(affectedIds([group], decisions)).toEqual(["a", "c"])
  expect(countAffected([group], decisions)).toMatchObject({ included: 2, open: 0, leftOut: 1, includedUnchecked: 1 })
})

test("keeping someone only counts for what the person saw, leaving out stays", () => {
  const before = people([item("a", { unusual: "Pays €10." }), item("b")])
  const decisions = { a: decideAffected(before, before.items[0]!, true), b: decideAffected(before, before.items[1]!, false) }
  const after = people([item("a", { unusual: "Pays €900." }), item("b", { detail: "New" })])
  expect(after.items.map((entry) => stateOf(after, entry, decisions))).toEqual(["open", "left-out"])
  const other = { ...before, effect: "Lose access" }
  expect(stateOf(other, other.items[0]!, decisions)).toBe("open")
})

test("nobody can be left out of an all or nothing group", () => {
  const group = people([item("a"), item("b", { unusual: "Shared." })], { allOrNothing: true })
  const decisions = { a: decideAffected(group, group.items[0]!, false), b: decideAffected(group, group.items[1]!, false) }
  expect(group.items.map((entry) => stateOf(group, entry, decisions))).toEqual(["included", "open"])
})

test("an id such as constructor has no decision", () => {
  const group = people([item("constructor", { unusual: "Odd." })])
  expect(stateOf(group, group.items[0]!, {})).toBe("open")
})

test("counts the ones that are not in the list", () => {
  const count = (total?: number | null) => countAffected([people([item("a"), item("b")], { total })], {})
  expect(count()).toMatchObject({ unlisted: 0, uncounted: 0 })
  expect(count(50)).toMatchObject({ unlisted: 48, uncounted: 0 })
  expect(count(1)).toMatchObject({ unlisted: 0, uncounted: 0 })
  expect(count(null)).toMatchObject({ unlisted: 0, uncounted: 1 })
})

test("the same reason is shown once, but never across groups", () => {
  const one = people([item("a", { unusual: "Same." }), item("b"), item("c", { unusual: "Same." })])
  const two = people([item("d", { unusual: "Same." })], { id: "other" })
  expect(findExceptions([one, two]).map((exception) => exception.items.map((entry) => entry.id))).toEqual([["a", "c"], ["d"]])
})

test("the version changes when someone is added, changed or no longer counted", () => {
  const base = people([item("a")])
  const versions = [
    base,
    people([item("a"), item("b")]),
    people([item("a", { unusual: "New." })]),
    people([item("a")], { total: 4 }),
    people([item("a")], { total: null }),
  ].map((group) => affectedVersion([group]))
  expect(new Set(versions).size).toBe(5)
  expect(affectedVersion([people([item("a")])])).toBe(versions[0])
})

function Screen(props: Partial<AffectedListProps> & { groups: AffectedGroup[] }) {
  const [decisions, setDecisions] = useState<AffectedDecisions>({})
  return (
    <>
      <AffectedList decisions={decisions} onDecisionsChange={setDecisions} {...props} />
      <output data-testid="ids">{affectedIds(props.groups, decisions).join(" ")}</output>
    </>
  )
}
const ids = () => screen.getByTestId("ids").textContent
const button = (name: string | RegExp) => screen.getByRole("button", { name })

test("decides for everyone with the same reason, and pressing again takes it back", () => {
  render(<Screen groups={[people([item("a"), item("b", { unusual: "Fixed." }), item("c", { unusual: "Fixed." })])]} />)
  expect(screen.getByText("2 to decide")).toBeTruthy()
  fireEvent.click(button("Include 2"))
  expect(ids()).toBe("a b c")
  expect(button("Include 2").getAttribute("aria-pressed")).toBe("true")
  fireEvent.click(button("Include 2"))
  expect(ids()).toBe("a")
  fireEvent.click(button("Leave out 2"))
  expect(screen.getByText("2 left out")).toBeTruthy()
  // One of them can still be decided differently in the full list.
  fireEvent.click(button(/^People/))
  fireEvent.click(button("Include: Name b"))
  expect(ids()).toBe("a b")
  expect(screen.getByText("1 included, 1 left out")).toBeTruthy()
})

test("anyone ordinary can be left out from the full list, and found by searching", () => {
  render(<Screen groups={[people(Array.from({ length: 40 }, (_, index) => item(`p${index}`)))]} />)
  fireEvent.click(button(/^People/))
  const list = () => within(screen.getByRole("list", { name: "People" })).getAllByRole("listitem")
  expect(list()).toHaveLength(8)
  fireEvent.click(button("Show 20 more of 32"))
  expect(list()).toHaveLength(28)
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "P39" } })
  expect(list()).toHaveLength(1)
  fireEvent.click(button("Leave out: Name p39"))
  expect(ids()!.split(" ")).toHaveLength(39)
  expect(button(/^People/).textContent).toContain("39 of 40")
  fireEvent.click(button("Include: Name p39"))
  expect(ids()!.split(" ")).toHaveLength(40)
})

test("says when the list is not complete, and when nobody could count", () => {
  const { rerender } = render(<Screen groups={[people([item("a")], { total: 1200 })]} />)
  expect(screen.getByText(/1,199 are not in this list/)).toBeTruthy()
  rerender(<Screen groups={[people([], { total: null })]} />)
  expect(screen.getByText("Not known")).toBeTruthy()
  expect(screen.getByText(/Nobody could count these/)).toBeTruthy()
})

test("says what was looked for, what failed, and when nobody looked", () => {
  const groups = [people([item("a")])]
  const { rerender } = render(<Screen groups={groups} />)
  expect(screen.getByText(/Nobody looked for unusual ones/)).toBeTruthy()
  rerender(<Screen groups={groups} checks={[{ label: "canceled plans" }, { label: "Complaints", unchecked: "no answer." }]} />)
  expect(screen.queryByText(/Nobody looked/)).toBeNull()
  expect(screen.getByText(/canceled plans\./)).toBeTruthy()
  expect(screen.getByText(/Complaints: no answer\./)).toBeTruthy()
})

test("an all or nothing group can only be marked as seen", () => {
  render(<Screen groups={[people([item("a", { unusual: "Shared." })], { allOrNothing: true })]} />)
  expect(screen.queryByRole("button", { name: "Leave out" })).toBeNull()
  fireEvent.click(button("Mark as seen"))
  expect(ids()).toBe("a")
  fireEvent.click(button(/^People/))
  expect(screen.queryByRole("button", { name: /^Leave out/ })).toBeNull()
})

test("nothing can be changed while locked", () => {
  render(<Screen locked groups={[people([item("a"), item("b", { unusual: "Fixed." })])]} />)
  expect(screen.getByText("Not decided")).toBeTruthy()
  expect(screen.getByText("1 not decided")).toBeTruthy()
  expect(screen.queryByText(/to decide/)).toBeNull()
  fireEvent.click(button(/^People/))
  expect(screen.queryByRole("button", { name: /Leave out|Include/ })).toBeNull()
})
