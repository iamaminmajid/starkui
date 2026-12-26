import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { PlanAndReality } from "@/registry/default/components/plan-and-reality"
import { comparePlan, type RealStep, type RunState, type SkippedStep } from "@/registry/default/lib/plan-and-reality"

afterEach(cleanup)

const plan = [1, 2, 3, 4, 5].map((n) => ({ id: `${n}`, label: `Step ${n}` }))
const did = (id: string, more: Partial<RealStep> = {}): RealStep => ({ id: `r${id}`, planned: id, label: `Step ${id}`, status: "done", ...more })
const extra = (id: string, more: Partial<RealStep> = {}): RealStep => ({ id, planned: null, label: `Extra ${id}`, status: "done", changes: null, reason: "needed", ...more })
const compare = (steps: RealStep[], state: RunState = "done", skipped: SkippedStep[] = []) => comparePlan(plan, steps, skipped, state)
const find = (result: ReturnType<typeof compare>, id: string) => result.rows.find((row) => row.planned?.id === id || row.key === `added:${id}`)!
const order = (...ids: string[]) => ids.map((id) => did(id))
const moves = (result: ReturnType<typeof compare>) =>
  result.rows.filter((row) => row.movedPast !== undefined).map((row) => `${row.planned!.id} ${row.differences[0]} ${row.movedPast}`)

test("a run that follows the plan has no differences", () => {
  const result = compare(order("1", "2", "3", "4", "5"))
  expect(result.counts).toEqual({ asPlanned: 5, different: 0, open: 0 })
  expect(result.visits.map((visit) => visit.order)).toEqual([1, 2, 3, 4, 5])
})

test("one step out of order is one difference", () => {
  expect(moves(compare(order("1", "5", "2", "3", "4")))).toEqual(["5 early 2"])
  expect(moves(compare(order("2", "3", "4", "5", "1")))).toEqual(["1 late 5"])
  expect(moves(compare(order("1", "2", "4", "3", "5")))).toEqual(["3 late 4"])
})

test("of two steps that changed places, the one with a reason is the one that moved", () => {
  const result = compare([did("1"), did("2"), did("4", { reason: "3 had to wait" }), did("3"), did("5")])
  expect(moves(result)).toEqual(["4 early 3"])
  expect(result.counts.open).toBe(0)
})

test("a step the agent went past is only skipped once the run is over, or the agent says so", () => {
  const steps = order("1", "2", "4")
  expect(find(compare(steps, "running"), "3")).toMatchObject({ status: "passed", differences: [], gaps: [] })
  expect(find(compare(steps, "running"), "5").status).toBe("waiting")
  expect(find(compare(steps, "running", [{ id: "3", reason: "not needed" }]), "3")).toMatchObject({ status: "skipped", gaps: [] })
  expect(find(compare(steps), "3")).toMatchObject({ status: "skipped", gaps: ["reason"] })
  expect(find(compare(steps), "5").status).toBe("skipped")
  expect(find(compare(steps, "stopped"), "3").status).toBe("skipped")
  expect(find(compare(steps, "stopped"), "5")).toMatchObject({ status: "not-reached", differences: [] })
})

test("steps that weren't planned stand after the step they followed", () => {
  const result = compare([extra("a"), did("1"), extra("b"), extra("c"), did("2")], "running")
  expect(result.rows.map((row) => row.key)).toEqual(["added:a", "plan:1", "added:b", "added:c", "plan:2", "plan:3", "plan:4", "plan:5"])
  expect(find(result, "b")).toMatchObject({ differences: ["added"], gaps: [] })
})

test("says what was never reported about a step that wasn't planned", () => {
  const gaps = (more: Partial<RealStep>) => find(compare([extra("a", more)], "running"), "a").gaps
  expect(gaps({ changes: undefined, reason: undefined })).toEqual(["reason", "changes"])
  expect(gaps({ changes: "Sent an email" })).toEqual(["undo", "agreed"])
  expect(gaps({ changes: "Sent an email", canUndo: false, agreedBy: "Lea" })).toEqual([])
  expect(gaps({ planned: undefined })).toEqual(["link"])
  expect(gaps({ planned: "not in the plan" })).toEqual(["link"])
})

test("other words are not taken for the same step, or for a different one", () => {
  const unknown = compare([did("1", { label: "Something" })])
  expect(find(unknown, "1")).toMatchObject({ differences: [], gaps: ["match"] })
  expect(unknown.counts.asPlanned).toBe(0)
  expect(find(compare([did("1", { label: "Something", matches: true })]), "1")).toMatchObject({ differences: [], gaps: [] })
  expect(find(compare([did("1", { label: "Something", matches: false, changes: null })]), "1")).toMatchObject({ differences: ["changed"], gaps: ["reason"] })
})

test("tells several tries in a row from coming back later", () => {
  const retried = compare([did("1", { status: "failed" }), did("1", { id: "again" }), did("2")])
  expect(find(retried, "1")).toMatchObject({ differences: [] })
  expect(retried.visits).toHaveLength(2)
  expect(find(compare([did("1"), did("2"), did("1", { id: "again" })]), "1").differences).toEqual(["again"])
})

test("a failed step needs an explanation, and a step without a result is never as planned", () => {
  expect(find(compare([did("1", { status: "failed", detail: "no answer" })]), "1")).toMatchObject({ differences: ["failed"], gaps: [] })
  expect(find(compare([did("1", { status: "failed" })]), "1").gaps).toEqual(["reason"])
  const silent = compare([did("1", { status: "running" })])
  expect(find(silent, "1")).toMatchObject({ status: "over", gaps: ["result"] })
  expect(silent.counts.asPlanned).toBe(0)
})

test("fills in while the run goes on", () => {
  const { container, rerender } = render(<PlanAndReality plan={plan} steps={[]} state="running" />)
  const ways = () => container.querySelectorAll("[data-slot=plan-and-reality-way]").length
  expect(screen.getAllByRole("listitem")).toHaveLength(5)
  expect(ways()).toBe(0)
  rerender(<PlanAndReality plan={plan} steps={[did("1"), did("3", { status: "running" })]} state="running" />)
  expect(ways()).toBe(1)
  expect(screen.getAllByRole("listitem")[1]!.textContent).toContain("Not done yet")
  expect(screen.getByRole("status").textContent).toBe("Step 3")
  rerender(<PlanAndReality plan={plan} steps={order("1", "3", "2", "4", "5")} state="done" />)
  expect(ways()).toBe(4)
  expect(screen.getAllByRole("listitem")[1]!.textContent).toContain("Later than planned, after step 3")
  expect(screen.getByRole("status").textContent).toContain("4 as planned, 1 different, 1 to check")
})

test("asks why, and keeps showing that the answer only came on request", () => {
  const ask = vi.fn()
  const props = { plan, state: "done" as const, onAskWhy: ask }
  const steps = [...order("1", "2", "3", "4"), extra("a", { reason: undefined })]
  const { rerender } = render(<PlanAndReality {...props} steps={steps} />)
  const buttons = screen.getAllByRole("button", { name: /Ask why/ })
  expect(buttons).toHaveLength(2)
  buttons.forEach((button) => fireEvent.click(button))
  expect(document.activeElement?.tagName).toBe("LI")
  expect(ask.mock.calls.map(([id]) => id).sort()).toEqual(["5", "a"])
  rerender(<PlanAndReality {...props} steps={steps} asked={["a", "5"]} />)
  expect(screen.queryByRole("button", { name: /Ask why/ })).toBeNull()
  expect(screen.getAllByText(/Asked, no answer yet/)).toHaveLength(2)
  rerender(<PlanAndReality {...props} steps={steps} asked={["a", "5"]} skipped={[{ id: "5", reason: "No time", reasonOnRequest: true }]} />)
  expect(screen.getByText("Only when asked:", { exact: false }).parentElement!.textContent).toContain("No time.")
})

test("the count goes from one open row to the next, and starts over", () => {
  render(<PlanAndReality plan={plan} steps={order("1", "3", "5")} state="done" />)
  const button = screen.getByRole("button", { name: "2 to check" })
  const rows = screen.getAllByRole("listitem")
  for (const index of [1, 3, 1]) {
    fireEvent.click(button)
    expect(document.activeElement).toBe(rows[index])
  }
})

test("shows when the agent came back to a step, and never calls a missing result as planned", () => {
  render(<PlanAndReality plan={plan} steps={[did("1"), did("2"), did("1", { id: "again" }), did("3", { status: "running" })]} state="stopped" />)
  const rows = screen.getAllByRole("listitem")
  expect(rows[0]!.textContent).toContain("Came back to it as number 3")
  expect(rows[2]!.textContent).toContain("never reported a result")
  expect(rows[2]!.textContent).not.toContain("As planned")
})
