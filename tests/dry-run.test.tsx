import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { DryRun } from "@/registry/default/components/dry-run"
import { findGaps, leftBehind, reviewDryRun, statusOf, type DryRunCase, type DryRunRun, type DryRunStep } from "@/registry/default/lib/dry-run"

afterEach(cleanup)

const step = (extra: Partial<DryRunStep> = {}): DryRunStep => ({
  id: "cancel",
  label: "Cancel",
  status: "worked",
  standIn: "A copy",
  effects: [{ type: "change", label: "Plan", before: "Active", after: "Cancelled" }],
  ...extra,
})
const run = (steps: DryRunStep[], extra: Partial<DryRunRun> = {}): DryRunRun => ({ id: "r1", version: "1", steps, ...extra })
const one = (steps?: DryRunStep[], extra?: Partial<DryRunRun>): DryRunCase[] => [
  { id: "a", label: "Case A", run: steps && run(steps, extra) },
]
const refused = step({ id: "refund", label: "Refund", status: "failed", reason: "Card expired.", effects: [] })
const show = (cases: DryRunCase[], extra: Partial<React.ComponentProps<typeof DryRun>> = {}) =>
  render(<DryRun title="Close account" cases={cases} version="1" onRun={() => {}} {...extra} />)

test("says how a run ended", () => {
  expect(statusOf(undefined, "1")).toBe("not-tried")
  expect(statusOf(run([]), "1")).toBe("running")
  expect(statusOf(run([step(), step({ status: "waiting" })]), "1")).toBe("running")
  expect(statusOf(run([step()]), "1")).toBe("finished")
  expect(statusOf(run([step(), step({ status: "not-tried" })]), "1")).toBe("incomplete")
  expect(statusOf(run([step({ status: "failed" }), step({ status: "waiting" })]), "1")).toBe("stopped")
})

test("a run of another or unknown version is outdated", () => {
  expect(statusOf(run([step()]), "2")).toBe("outdated")
  expect(statusOf(run([step()], { version: undefined }), "2")).toBe("outdated")
  expect(reviewDryRun(one([step()]), [], "2").clear).toBe(false)
})

test("missing records are gaps, never good news", () => {
  const texts = (extra: Partial<DryRunStep>) => findGaps(run([]), step(extra)).map((gap) => gap.text)
  expect(texts({})).toEqual([])
  expect(texts({ standIn: undefined, effects: undefined })).toHaveLength(2)
  expect(texts({ status: "not-tried", reason: "No test mode." })).toEqual(["Not tried. No test mode."])
  expect(texts({ status: "running", effects: undefined })).toEqual([])
})

test("the same difference in two cases counts once, and a check covers both", () => {
  const steps = [step({ differences: ["The bank can refuse."] })]
  const cases = [...one(steps), { id: "b", label: "Case B", run: run(steps, { id: "r2" }) }]
  const { openGaps } = reviewDryRun(cases, [], "1")
  expect(openGaps).toHaveLength(1)
  const check = { key: openGaps[0]!.key, version: "1", by: "Lea" }
  expect(reviewDryRun(cases, [check], "1").clear).toBe(true)
  // The action changed, so the check no longer counts.
  const next = cases.map((entry) => ({ ...entry, run: { ...entry.run!, version: "2" } }))
  expect(reviewDryRun(next, [check], "2").openGaps).toHaveLength(1)
})

test("a check of a missing record does not carry over to the next run", () => {
  const steps = [step({ effects: undefined })]
  const key = reviewDryRun(one(steps), [], "1").openGaps[0]!.key
  const checks = [{ key, version: "1", by: "Lea" }]
  expect(reviewDryRun(one(steps), checks, "1").openGaps).toEqual([])
  expect(reviewDryRun(one(steps, { id: "r2" }), checks, "1").openGaps).toHaveLength(1)
})

test("nothing to try is not clear", () => {
  expect(reviewDryRun([], [], "1").clear).toBe(false)
  expect(reviewDryRun(one(), [], "1").clear).toBe(false)
})

test("knows what would be left behind when it stops halfway", () => {
  expect(leftBehind(run([step()]))).toBeNull()
  expect(leftBehind(run([step(), refused]))).toMatchObject({ effects: [{ label: "Plan" }], unknown: false })
  expect(leftBehind(run([step({ effects: undefined }), refused]))).toMatchObject({ effects: [], unknown: true })
})

test("shows what was already done when it stopped, and what was not reached", () => {
  const { container } = show(one([step(), refused, step({ id: "email", label: "Email", status: "waiting" })]))
  expect(screen.getByText("It would not finish")).toBeTruthy()
  expect(container.textContent).toContain("For real, this would already be done: Plan: Cancelled.")
  expect(container.querySelector('[data-step="email"]')?.textContent).toContain("Not reached")
})

test("only says nothing would have changed when that is known", () => {
  const { container, rerender } = show(one([refused]))
  expect(container.textContent).toContain("Nothing would have changed by then.")
  rerender(<DryRun title="x" version="1" onRun={() => {}} cases={one([{ ...refused, effects: undefined }])} />)
  expect(container.textContent).not.toContain("Nothing would have changed")
  expect(container.textContent).toContain("What would have changed by then is not known.")
})

test("opens the exact message", () => {
  show(one([step({ effects: [{ type: "message", to: "ada@example.com", subject: "Closed", text: "Hi Ada" }] })]))
  const button = screen.getByRole("button", { name: "Show message" })
  const message = document.getElementById(button.getAttribute("aria-controls")!)!
  expect(message.hidden).toBe(true)
  fireEvent.click(button)
  expect(message.hidden).toBe(false)
  expect(message.textContent).toBe("ClosedHi Ada")
})

test("runs the picked case once while it starts", async () => {
  let finish = () => {}
  const onRun = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)))
  show([...one(), { id: "b", label: "Case B" }], { onRun })
  fireEvent.click(within(screen.getByRole("group", { name: "Try it on" })).getByRole("button", { name: /Case B/ }))
  fireEvent.click(screen.getByRole("button", { name: "Run on test data" }))
  fireEvent.click(screen.getByRole("button", { name: "Running" }))
  expect(onRun.mock.calls).toEqual([["b"]])
  await act(async () => finish())
  expect(screen.getByRole("button", { name: "Run on test data" })).toBeTruthy()
})

test("says so when a run may not have started", async () => {
  show(one(), { onRun: () => Promise.reject(new Error("offline")) })
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Run on test data" })))
  expect(screen.getByRole("alert").textContent).toContain("may not have started")
})

test("marks a gap as checked, and says when that was not saved", async () => {
  const onCheckedChange = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined)
  const cases = one([step({ differences: ["The bank can refuse."] })])
  const { rerender } = show(cases, { onCheckedChange })
  const mark = () => screen.getByRole("button", { name: "Mark as checked: The bank can refuse." })
  await act(async () => fireEvent.click(mark()))
  expect(screen.getByText("Not saved. Try again.")).toBeTruthy()
  await act(async () => fireEvent.click(mark()))
  expect(screen.queryByText("Not saved. Try again.")).toBeNull()
  const [gap, checked] = onCheckedChange.mock.calls[1]!
  expect(checked).toBe(true)
  rerender(
    <DryRun title="x" version="1" cases={cases} onRun={() => {}} onCheckedChange={onCheckedChange} checks={[{ key: gap.key, version: "1", by: "Lea" }]} />
  )
  expect(screen.getByText("Checked by Lea")).toBeTruthy()
  expect(screen.queryByText(/could still go differently/)).toBeNull()
})

test("an outdated run asks for a new one and can't be checked", () => {
  show(one([step({ differences: ["The bank can refuse."] })]), { version: "2", onCheckedChange: () => {} })
  expect(screen.getByText("The action changed after this run")).toBeTruthy()
  expect(screen.queryByRole("button", { name: /Mark as checked/ })).toBeNull()
})

test("locked stops new runs and checks", () => {
  show(one([step({ differences: ["The bank can refuse."] })]), { locked: true, onCheckedChange: () => {} })
  expect(screen.queryByRole("button", { name: /Run|Mark as checked/ })).toBeNull()
})
