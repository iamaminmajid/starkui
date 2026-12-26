import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { SpendingLimit } from "@/registry/default/components/spending-limit"
import {
  checkNextStep,
  findNextPause,
  limitToFinish,
  roundAmount,
  summarizeSpending,
  type StepCost,
} from "@/registry/default/lib/spending-limit"

afterEach(cleanup)

const step = (id: string, extra: Partial<StepCost> = {}): StepCost => ({ id, label: `Step ${id}`, status: "waiting", maxCost: 0.5, ...extra })
const done = (id: string, cost?: number, maxCost?: number) => step(id, { status: "done", cost, maxCost })
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>("button", { name })
const field = () => screen.getByLabelText<HTMLInputElement>("New limit")
const paused = [done("a", 1.6), step("b"), step("c", { maxCost: 0.2 })]

test("a step starts only if the most it can cost still fits", () => {
  expect(checkNextStep(2, [done("a", 1.5), step("b")])).toEqual({ ok: true })
  expect(checkNextStep(2, [done("a", 1.51), step("b")])).toMatchObject({ ok: false, reason: "limit", needed: 2.01 })
  // Plain adding gives 0.30000000000000004.
  expect(checkNextStep(0.3, [done("a", 0.1), step("b", { maxCost: 0.2 })])).toEqual({ ok: true })
})

test("counts the maximum of running and unreported steps", () => {
  const costs = [done("a", 0.2), done("b", undefined, 0.4), step("c", { status: "running", cost: 0.1 })]
  expect(summarizeSpending(costs)).toMatchObject({ spent: 0.3, most: 1.1 })
  expect(checkNextStep(1.5, [...costs, step("d")])).toMatchObject({ ok: false, needed: 1.6 })
})

test("a running step that passed its maximum counts with what it really cost", () => {
  expect(summarizeSpending([step("a", { status: "running", cost: 0.9 })]).most).toBe(0.9)
})

test("an unknown or impossible cost is never treated as zero", () => {
  for (const cost of [undefined, NaN, -1, Infinity]) {
    expect(checkNextStep(5, [done("a", cost), step("b")])).toMatchObject({ ok: false, reason: "unknown", unknown: [{ id: "a" }] })
    expect(checkNextStep(5, [step("b", { maxCost: cost })])).toMatchObject({ ok: false, reason: "unknown", unknown: [{ id: "b" }] })
  }
  expect(checkNextStep(5, [step("b", { maxCost: undefined, allowedUnknown: true })])).toEqual({ ok: true })
})

test("allowing an unknown cost does not switch the limit off", () => {
  const costs = [done("a", 4.8), step("b", { status: "running", maxCost: undefined, allowedUnknown: true }), step("c")]
  expect(checkNextStep(5, costs)).toMatchObject({ ok: false, reason: "limit" })
})

test("a limit that makes no sense lets nothing start", () => {
  expect(checkNextStep(NaN, [step("a")]).ok).toBe(false)
  expect(checkNextStep(-1, [step("a", { maxCost: 0 })]).ok).toBe(false)
})

test("looks ahead to the first pause and to the end", () => {
  const costs = [step("a", { status: "running" }), step("b"), step("c"), step("d")]
  expect(findNextPause(1.6, costs)).toMatchObject({ step: { id: "d" }, needed: 2 })
  expect(findNextPause(2, costs)).toBeNull()
  expect(limitToFinish(costs)).toBe(2)
  expect(limitToFinish([...costs, step("e", { maxCost: undefined })])).toBeNull()
})

test("rounds up what is needed and down what is left", () => {
  expect(roundAmount(2.001, 2, "up")).toBe(2.01)
  expect(roundAmount(2.009, 2, "down")).toBe(2)
  expect(roundAmount(1.1, 2, "up")).toBe(1.1)
  expect(roundAmount(0.29, 2, "down")).toBe(0.29)
})

test("pauses before the step and starts with the smallest limit that helps", () => {
  const onLimitChange = vi.fn()
  render(<SpendingLimit limit={2} costs={paused} onLimitChange={onLimitChange} onStop={() => {}} />)
  expect(screen.getAllByText(/“Step b” can cost up to \$0\.50, and only \$0\.40 is left/)).toHaveLength(2)
  expect(field().value).toBe("2.10")
  fireEvent.click(button("Raise and go on"))
  expect(onLimitChange).toHaveBeenCalledWith(2.1)
})

test("can raise it enough for every step", () => {
  const onLimitChange = vi.fn()
  render(<SpendingLimit limit={2} costs={paused} onLimitChange={onLimitChange} />)
  fireEvent.click(button("All steps $2.30"))
  fireEvent.click(button("Raise and go on"))
  expect(onLimitChange).toHaveBeenCalledWith(2.3)
})

test("does not send a limit that is empty, too low or above what this person may set", () => {
  const onLimitChange = vi.fn()
  render(<SpendingLimit limit={2} maxLimit={5} costs={paused} onLimitChange={onLimitChange} />)
  for (const [value, text] of [["", "Enter an amount"], ["2.05", "This step needs $2.10"], ["5.01", "You can allow up to $5.00"]] as const) {
    fireEvent.change(field(), { target: { value } })
    expect(screen.getByText(text)).toBeTruthy()
    fireEvent.submit(field().form!)
  }
  expect(onLimitChange).not.toHaveBeenCalled()
})

test("says so when this person can't raise it enough", () => {
  render(<SpendingLimit limit={2} maxLimit={2} costs={paused} onLimitChange={() => {}} onStop={() => {}} />)
  expect(screen.getByText("It needs a limit of $2.10. You can allow up to $2.00.")).toBeTruthy()
  expect(screen.queryByLabelText("New limit")).toBeNull()
  expect(button("Stop the run")).toBeTruthy()
})

test("does not pause while a step is still running", () => {
  render(<SpendingLimit limit={2} costs={[done("a", 1.2), step("b", { status: "running" }), step("c")]} onLimitChange={() => {}} />)
  expect(screen.getByText("It may pause before “Step c”.")).toBeTruthy()
  expect(screen.queryByLabelText("New limit")).toBeNull()
  fireEvent.click(button("Change limit"))
  expect(field().value).toBe("2.00")
})

test("asks before a step nobody can put a price on", () => {
  const onAllowUnknown = vi.fn()
  render(<SpendingLimit limit={2} costs={[done("a", 0.1), step("b", { maxCost: undefined })]} onAllowUnknown={onAllowUnknown} onLimitChange={() => {}} />)
  expect(screen.queryByLabelText("New limit")).toBeNull()
  fireEvent.click(button("Go on anyway"))
  expect(onAllowUnknown).toHaveBeenCalledWith(["b"])
})

test("shows what was not reported and that the total is only a minimum", () => {
  render(<SpendingLimit limit={2} state="done" costs={[done("a", 0.004), done("b")]} />)
  expect(screen.getByText(/At least/).textContent).toBe("At least <$0.01 of $2.00")
  expect(screen.getByText("1 not reported")).toBeTruthy()
  expect(screen.getByText("Not reported")).toBeTruthy()
})

test("shows by how much a finished run went over", () => {
  render(<SpendingLimit limit={2} state="done" costs={[done("a", 2.25)]} />)
  expect(screen.getAllByText(/\$0\.25 over the limit/).length).toBeGreaterThan(0)
})

test("a request that fails is not shown as saved, and can be tried again", async () => {
  const onLimitChange = vi.fn().mockRejectedValue(new Error("offline"))
  const view = render(<SpendingLimit limit={2} costs={paused} onLimitChange={onLimitChange} />)
  await act(async () => fireEvent.click(button("Raise and go on")))
  expect(screen.getByRole("alert").textContent).toMatch(/not confirmed/)
  expect(button("Raise and go on").disabled).toBe(false)
  view.rerender(<SpendingLimit limit={2.1} costs={paused} onLimitChange={onLimitChange} />)
  expect(screen.getByRole("alert").textContent).toBe("")
})

test("sends only once, and nothing else meanwhile", async () => {
  let finish = () => {}
  const onStop = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)))
  render(<SpendingLimit limit={2} costs={paused} onLimitChange={() => {}} onStop={onStop} />)
  fireEvent.click(button("Stop the run"))
  fireEvent.click(button("Stop the run"))
  expect(button("Raise and go on").disabled).toBe(true)
  expect(onStop).toHaveBeenCalledTimes(1)
  await act(async () => finish())
})
