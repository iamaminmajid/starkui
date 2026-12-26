import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { useState } from "react"
import { afterEach, expect, test, vi } from "vitest"

import { AutonomySetting, type AutonomySettingProps } from "@/registry/default/components/autonomy-setting"
import type { PermissionAction } from "@/registry/default/lib/agent-permissions"
import { findMoves, rulesFor, sortAction, sortActions, summarize, type AutonomyLevel, type PastAction } from "@/registry/default/lib/autonomy"

afterEach(cleanup)

const kinds: PermissionAction[] = [
  { id: "reply", label: "Reply" },
  { id: "refund", label: "Refund", limit: { default: 50, prefix: "€" } },
  { id: "delete", label: "Delete", locked: "Set by your company" },
]
const levels: AutonomyLevel[] = [
  { id: "none", label: "Only reads", rules: {} },
  { id: "asks", label: "Asks first", rules: { reply: { mode: "ask" }, refund: { mode: "ask" } } },
  { id: "routine", label: "Routine alone", rules: { reply: { mode: "allow" }, refund: { mode: "allow", limit: 50 } } },
  { id: "all", label: "Everything alone", rules: { reply: { mode: "allow" }, refund: { mode: "allow" }, delete: { mode: "allow" } } },
]
const day = "2026-12-14"
const actions: PastAction[] = [
  { id: "reply", title: "Answer Ida", kind: "reply", day },
  { id: "small", title: "Refund Mara", kind: "refund", amount: 48, day, person: { verdict: "rejected", by: "Ada", note: "wrong order" } },
  { id: "large", title: "Refund Hotel", kind: "refund", amount: 640, day: "2026-12-15" },
  { id: "blank", title: "Refund Ost", kind: "refund", day: "2026-12-15" },
  { id: "odd", title: "Ran a tool", day: "2026-12-16" },
  { id: "delete", title: "Delete Paul", kind: "delete", day: "2026-12-16" },
]
const exceptions = { delete: { mode: "never" as const } }
const resultsAt = (index: number) => sortActions(actions, kinds, rulesFor(levels[index]!, exceptions)).map((entry) => entry.result)

test("sorts the same actions differently at each level", () => {
  expect(resultsAt(0)).toEqual(["never", "never", "never", "never", "unknown", "never"])
  expect(resultsAt(1)).toEqual(["ask", "ask", "ask", "ask", "unknown", "never"])
  expect(resultsAt(2)).toEqual(["allow", "allow", "ask", "unknown", "unknown", "never"])
  expect(resultsAt(3)).toEqual(["allow", "allow", "allow", "allow", "unknown", "never"])
})

test("a rule set by hand wins over the level", () => {
  expect(rulesFor(levels[3]!, exceptions).delete).toEqual({ mode: "never" })
})

test("an impossible amount is never sorted as if it was fine", () => {
  for (const amount of [undefined, NaN, -5, Infinity]) {
    expect(sortAction({ ...actions[1]!, amount }, kinds, levels[2]!.rules).result).toBe("unknown")
  }
})

test("a kind of action that is not known can't be sorted", () => {
  expect(sortAction({ ...actions[0]!, kind: "constructor" }, kinds, levels[3]!.rules).result).toBe("unknown")
})

test("counts what goes against a person, and what would be different", () => {
  const at = (index: number) => sortActions(actions, kinds, rulesFor(levels[index]!, exceptions))
  expect(summarize(at(1)).against).toEqual([])
  expect(summarize(at(2))).toMatchObject({ allow: 2, ask: 1, never: 1, unknown: 2, against: [{ action: { id: "small" } }] })
  const undone = sortActions([{ ...actions[0]!, person: { verdict: "undone" } }], kinds, levels[2]!.rules)
  expect(summarize(undone).against).toHaveLength(1)
  expect(findMoves(at(1), at(3), kinds)).toEqual([
    { id: "refund ask allow", label: "Refund", from: "ask", to: "allow", count: 3 },
    { id: "reply ask allow", label: "Reply", from: "ask", to: "allow", count: 1 },
  ])
  expect(findMoves(at(2), at(2), kinds)).toEqual([])
})

function Setting({ onSave = () => {}, ...props }: Partial<AutonomySettingProps>) {
  const [value, setValue] = useState("asks")
  const [saved, setSaved] = useState("asks")
  return (
    <AutonomySetting
      levels={levels}
      kinds={kinds}
      exceptions={exceptions}
      actions={actions}
      days={[day, "2026-12-15", "2026-12-16", "2026-12-17"]}
      value={value}
      onValueChange={setValue}
      saved={saved}
      onSave={async (id) => {
        await onSave(id)
        setSaved(id)
      }}
      {...props}
    />
  )
}
const slider = () => screen.getByRole<HTMLInputElement>("slider", { name: "How much it may do alone" })
const move = (to: number) => fireEvent.change(slider(), { target: { value: String(to) } })
const mark = (title: string) => within(screen.getByRole("group")).getByRole("button", { name: new RegExp(`^${title}`) })

test("moves the marks before anything is saved, and keeps them the same elements", () => {
  const onSave = vi.fn()
  render(<Setting onSave={onSave} />)
  expect(screen.queryByRole("button", { name: "Save" })).toBeNull()
  const answer = mark("Answer Ida")
  const top = answer.style.top
  expect(answer.dataset.result).toBe("ask")
  move(2)
  expect(mark("Answer Ida")).toBe(answer)
  expect(answer.dataset.result).toBe("allow")
  expect(answer.style.top).not.toBe(top)
  expect(answer.getAttribute("aria-label")).toBe("Answer Ida, Monday, Does it alone, currently: Asks first")
  expect(slider().getAttribute("aria-valuetext")).toBe("Routine alone")
  expect(onSave).not.toHaveBeenCalled()
})

test("the number of questions is a range when something can't be sorted", () => {
  render(<Setting />)
  move(2)
  expect(screen.getByText(/it would have asked you 1 to 3 times/)).toBeTruthy()
  expect(screen.getByText("With the setting you have now: 4 to 5 times.")).toBeTruthy()
  expect(screen.getByText("2 that can’t be sorted")).toBeTruthy()
  expect(screen.getByText(/the amount was not recorded/)).toBeTruthy()
})

test("points out what goes against a person, also next to Save", () => {
  render(<Setting />)
  move(2)
  expect(screen.getByText("1 it would do alone, though a person said no")).toBeTruthy()
  expect(screen.getByText("1 would go against a person’s no")).toBeTruthy()
})

test("shows what an action was, why it is there, and follows it to another level", () => {
  render(<Setting />)
  fireEvent.click(mark("Refund Hotel"))
  expect(screen.getByText(/This always needs your OK\. No decision by a person on record\./)).toBeTruthy()
  move(2)
  expect(screen.getByText(/€640 is over the limit of €50\./)).toBeTruthy()
  fireEvent.click(mark("Refund Hotel"))
  expect(screen.queryByText(/€640 is over/)).toBeNull()
})

test("the arrow keys go through the actions, with one stop for Tab", () => {
  render(<Setting />)
  const marks = within(screen.getByRole("group")).getAllByRole("button")
  expect(marks.filter((entry) => entry.tabIndex === 0)).toHaveLength(1)
  act(() => marks[0]!.focus())
  fireEvent.keyDown(marks[0]!, { key: "ArrowRight" })
  expect(document.activeElement).toBe(marks[1])
  expect(marks[1]!.tabIndex).toBe(0)
})

test("saves the level, or goes back to the one that applies", async () => {
  const onSave = vi.fn()
  render(<Setting onSave={onSave} />)
  move(3)
  fireEvent.click(screen.getByRole("button", { name: "Go back to “Asks first”" }))
  expect(slider().value).toBe("1")
  move(2)
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Save" })))
  expect(onSave).toHaveBeenCalledExactlyOnceWith("routine")
  expect(screen.queryByRole("button", { name: "Save" })).toBeNull()
  expect(screen.getAllByText("Saved").length).toBeGreaterThan(0)
})

test("a failed save is not shown as saved, and can be tried again", async () => {
  render(<Setting onSave={() => Promise.reject(new Error("offline"))} />)
  move(2)
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Save" })))
  expect(screen.getByText("Not saved. Try again.")).toBeTruthy()
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Save" }).disabled).toBe(false)
})

test("shows an action on a day that is not listed", () => {
  render(<Setting actions={[{ ...actions[0]!, day: "2026-12-20" }]} />)
  expect(mark("Answer Ida").getAttribute("aria-label")).toContain("Sunday")
})

test("says so when there is nothing to go by", () => {
  render(<Setting actions={[]} />)
  expect(screen.getByText(/No actions on record/)).toBeTruthy()
  expect(screen.queryByRole("group")).toBeNull()
})
