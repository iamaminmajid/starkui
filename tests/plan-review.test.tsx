import * as React from "react"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test } from "vitest"

import { PlanReview } from "@/registry/default/components/plan-review"
import {
  blockedSteps,
  canStart,
  countEdits,
  finalPlan,
  noEdits,
  planCounts,
  putBack,
  type PlanEdits,
  type PlanStep,
} from "@/registry/default/lib/plan-review"

afterEach(cleanup)

const steps: PlanStep[] = [
  { id: "list", label: "List late parcels", changes: null },
  { id: "skip", label: "Leave out refunded people", changes: null, needs: ["list"], ifRemoved: "Some could be paid twice." },
  { id: "mail", label: "Email them", changes: "Sends 38 emails.", canUndo: false, needs: ["list"], unchecked: "the new date." },
  { id: "pay", label: "Refund them", changes: "Pays €262.20.", canUndo: false, asksFirst: true, needs: ["skip"] },
]
const edits = (change: Partial<PlanEdits>): PlanEdits => ({ ...noEdits, ...change })

test("an untouched plan is the agent's plan", () => {
  expect(finalPlan(steps, noEdits).map((step) => step.label)).toEqual(steps.map((step) => step.label))
  expect(countEdits(steps, noEdits)).toBe(0)
  expect(canStart(steps, noEdits)).toBe(true)
  expect(planCounts(finalPlan(steps, noEdits))).toEqual({ steps: 4, acting: 2, permanent: 2, unclear: 0 })
})

test("removing a step blocks the steps that use it until the person decides", () => {
  const removed = edits({ removed: ["skip"] })
  expect(blockedSteps(steps, removed).map((step) => step.id)).toEqual(["pay"])
  expect(canStart(steps, removed)).toBe(false)
  expect(canStart(steps, edits({ removed: ["skip", "pay"] }))).toBe(true)
  const accepted = edits({ removed: ["skip"], without: { pay: ["skip"] } })
  expect(canStart(steps, accepted)).toBe(true)
  expect(finalPlan(steps, accepted).at(-1)!.without).toEqual(["skip"])
})

test("doing without one step does not cover another, and ends when the step is put back", () => {
  const both: PlanStep[] = [...steps.slice(0, 3), { ...steps[3]!, needs: ["list", "skip"] }]
  const accepted = edits({ removed: ["skip"], without: { pay: ["skip"] } })
  expect(blockedSteps(both, { ...accepted, removed: ["skip", "list"] }).map((step) => step.id)).toContain("pay")
  const again = putBack(accepted, ["skip"])
  expect(again).toEqual(noEdits)
  expect(canStart(both, { ...again, removed: ["skip"] })).toBe(false)
})

test("a plan without steps can't start", () => {
  expect(canStart(steps, edits({ removed: steps.map((step) => step.id) }))).toBe(false)
  expect(canStart([], noEdits)).toBe(false)
})

test("a rewritten step no longer claims what the agent said about its own version", () => {
  const plan = finalPlan(steps, edits({ labels: { mail: " Email only Mira " } }))
  expect(plan[2]).toMatchObject({ label: "Email only Mira", changed: true, changes: undefined, canUndo: undefined })
  expect(planCounts(plan)).toMatchObject({ acting: 1, unclear: 1 })
  expect(canStart(steps, edits({ labels: { mail: "  " } }))).toBe(false)
  expect(countEdits(steps, edits({ labels: { mail: "Email them " } }))).toBe(0)
})

test("a person can add a question but not take the agent's away", () => {
  const plan = finalPlan(steps, edits({ askFirst: ["mail"] }))
  expect(plan.map((step) => step.asksFirst)).toEqual([false, false, true, true])
})

function Setup({ steps: list = steps, ...props }: Partial<React.ComponentProps<typeof PlanReview>>) {
  const [value, setValue] = React.useState(noEdits)
  return (
    <>
      <PlanReview title="Sort out late parcels" steps={list} edits={value} onEditsChange={setValue} {...props} />
      <output data-testid="start">{String(canStart(list, value))}</output>
    </>
  )
}
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }))
const row = (number: number) => screen.getAllByRole("listitem")[number - 1]!
const ready = () => screen.getByTestId("start").textContent

test("removing shows the consequence, asks about later steps and keeps the numbers", () => {
  const { container } = render(<Setup />)
  press("Remove step 2")
  expect(within(row(2)).getByText(/Some could be paid twice/)).toBeTruthy()
  expect(row(4).textContent).toContain("this uses step 2, which you removed")
  expect(container.querySelector("[role=status]")!.textContent).toBe("Step 2 removed. Needs you: step 4 used it.")
  expect(ready()).toBe("false")
  press("Run it without")
  expect(document.activeElement).toBe(row(4))
  expect(row(4).textContent).toContain("Runs without step 2")
  expect(ready()).toBe("true")
  press("Put step 2 back")
  expect(row(4).textContent).toContain("Uses step 2")
  expect(screen.queryByText(/changed by you/)).toBeNull()
})

test("typing changes the plan right away, and Escape takes it back", () => {
  render(<Setup />)
  press("Change step 3")
  const field = screen.getByRole<HTMLTextAreaElement>("textbox")
  expect(document.activeElement).toBe(field)
  fireEvent.change(field, { target: { value: "Email only Mira" } })
  expect(row(3).textContent).toContain("what your version changes")
  expect(row(3).textContent).not.toContain("Sends 38 emails")
  fireEvent.keyDown(field, { key: "Escape" })
  expect(screen.queryByRole("textbox")).toBeNull()
  expect(row(3).textContent).toContain("Sends 38 emails")
  expect(document.activeElement).toBe(row(3))
})

test("Enter keeps the text, Escape later goes back to it, and an empty step goes back to the agent's", () => {
  render(<Setup />)
  const type = (value: string, key: string) => {
    press("Change step 3")
    fireEvent.change(screen.getByRole("textbox"), { target: { value } })
    fireEvent.keyDown(screen.getByRole("textbox"), { key })
  }
  type("Email only Mira", "Enter")
  expect(within(row(3)).getByText("Email only Mira")).toBeTruthy()
  type("", "Escape")
  expect(within(row(3)).getByText("Email only Mira")).toBeTruthy()
  type("", "Enter")
  expect(within(row(3)).getByText("Email them")).toBeTruthy()
  expect(screen.queryByText(/changed by you/)).toBeNull()
})

test("says what the agent left out instead of guessing", () => {
  render(
    <Setup
      steps={[
        { id: "a", label: "Tidy up" },
        { id: "b", label: "Post a notice", changes: "Changes the help page.", needs: ["gone"] },
      ]}
    />
  )
  expect(row(1).textContent).toContain("Not checked: if this changes anything")
  expect(row(2).textContent).toContain("Not checked: if this can be undone")
  expect(row(2).textContent).toContain("isn’t in this plan")
})

test("the person can ask to be asked, and undo everything at once", () => {
  render(<Setup />)
  expect(screen.queryByRole("button", { name: "Ask me before step 1" })).toBeNull()
  expect(screen.queryByRole("button", { name: "Ask me before step 4" })).toBeNull()
  press("Ask me before step 3")
  expect(screen.getByRole("button", { name: "Ask me before step 3" }).getAttribute("aria-pressed")).toBe("true")
  press("Remove step 1")
  press("Undo all")
  expect(screen.queryByText(/changed by you/)).toBeNull()
  expect(ready()).toBe("true")
})

test("nothing can be changed while the plan is written or after the start", () => {
  const { rerender } = render(<Setup planning />)
  expect(screen.queryAllByRole("button")).toHaveLength(0)
  rerender(<Setup />)
  press("Change step 3")
  rerender(<Setup locked />)
  expect(screen.queryByRole("textbox")).toBeNull()
  expect(screen.queryAllByRole("button")).toHaveLength(0)
  expect(row(4).textContent).toContain("Asks you first")
})
