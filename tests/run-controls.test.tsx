import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { RunControls, type RunControlsProps } from "@/registry/default/components/run-controls"
import { applyRetry, canRetryFrom, effectsSoFar, planRetry, summarizeEffects, type RunControlStep } from "@/registry/default/lib/run-controls"

afterEach(cleanup)

const steps: RunControlStep[] = [
  { id: "read", label: "Read orders", status: "done" },
  { id: "dates", label: "Change dates", status: "done", effects: [{ id: "d", label: "New dates", undo: "yes", safeToRepeat: true }] },
  { id: "refund", label: "Refund", status: "done", effects: [{ id: "r", label: "Paid back €14", undo: "no" }] },
  {
    id: "email",
    label: "Email",
    status: "interrupted",
    effects: [
      { id: "sent", label: "Emailed 84", undo: "no", happened: "yes" },
      { id: "moving", label: "4 more emails", undo: "no" },
    ],
  },
  { id: "close", label: "Close tickets", status: "waiting", effects: [{ id: "c", label: "Closed 9", undo: "yes" }] },
]

const setup = (props: Partial<RunControlsProps> = {}) => {
  const calls = { onPause: vi.fn(), onResume: vi.fn(), onStop: vi.fn(), onRetry: vi.fn() }
  const all: RunControlsProps = { state: "running", steps, ...calls, ...props }
  const view = render(<RunControls {...all} />)
  return { calls, update: (next: Partial<RunControlsProps>) => view.rerender(<RunControls {...all} {...next} />) }
}
const button = (name: string | RegExp) => screen.getByRole("button", { name })
const missing = (name: string | RegExp) => expect(screen.queryByRole("button", { name })).toBeNull()
const press = (name: string | RegExp) => act(async () => void fireEvent.click(button(name)))
const slot = () => document.querySelector("[data-slot=run-controls]")!

test("a step that was cut off never counts as done or as not done", () => {
  expect(effectsSoFar(steps[3]!).map((effect) => effect.happened)).toEqual(["yes", "unknown"])
  expect(effectsSoFar(steps[4]!)).toEqual([])
  expect(summarizeEffects(steps)).toEqual({ happened: 3, permanent: 2, unconfirmed: 1 })
})

test("work that is under way is not reported as unconfirmed, unless it is left from an earlier try", () => {
  const step: RunControlStep = { id: "a", label: "A", status: "running", effects: [{ id: "x", label: "X", undo: "no" }] }
  expect(summarizeEffects([step])).toEqual({ happened: 0, permanent: 0, unconfirmed: 0 })
  const retried = applyRetry([{ ...step, status: "interrupted" }], "a").map((item) => ({ ...item, status: "running" as const }))
  expect(summarizeEffects(retried).unconfirmed).toBe(1)
})

test("a finished run is not green while something is unconfirmed", () => {
  const { update } = setup({ state: "done" })
  expect(document.querySelector(".text-success")).toBeNull()
  update({ state: "done", steps: steps.slice(0, 3) })
  expect(document.querySelector(".text-success")).toBeTruthy()
})

test("only a resting run can be retried, from a step that already ran", () => {
  expect(canRetryFrom("running", steps[0]!)).toBe(false)
  expect(canRetryFrom("pausing", steps[0]!)).toBe(false)
  expect(canRetryFrom("stopping", steps[0]!)).toBe(false)
  expect(canRetryFrom("paused", steps[0]!)).toBe(true)
  expect(canRetryFrom("stopped", steps[4]!)).toBe(false)
})

test("a retry asks about everything after the step, but not before it", () => {
  const plan = planRetry(steps, "dates")!
  expect(plan).toMatchObject({ kept: 1, repeated: 3, upcoming: 1 })
  expect(plan.decide.map((effect) => effect.id)).toEqual(["r", "sent", "moving"])
  expect(plan.safe.map((effect) => effect.id)).toEqual(["d"])
  expect(planRetry(steps, "email")!.decide.map((effect) => effect.id)).toEqual(["sent", "moving"])
  expect(planRetry(steps, "nope")).toBeNull()
})

test("what was done stays on record through a retry, and a second one still asks", () => {
  const next = applyRetry(steps, "refund")
  expect(next.map((step) => step.status)).toEqual(["done", "done", "waiting", "waiting", "waiting"])
  expect(summarizeEffects(next)).toEqual(summarizeEffects(steps))
  expect(planRetry(next, "refund")!.decide.map((effect) => effect.id)).toEqual(["r", "sent", "moving"])
})

test("pausing waits for the server and can still be stopped", async () => {
  let confirm = () => {}
  const { calls, update } = setup({ onPause: () => new Promise<void>((resolve) => (confirm = resolve)) })
  await press("Pause")
  expect(slot().getAttribute("data-state")).toBe("pausing")
  missing("Pause")
  await press("Stop")
  expect(calls.onStop).toHaveBeenCalledOnce()
  await act(async () => confirm())
  update({ state: "stopped" })
  expect(slot().getAttribute("data-state")).toBe("stopped")
  missing("Stop")
})

test("a pause that fails late doesn't cover up a stop", async () => {
  let fail = () => {}
  setup({
    onPause: () => new Promise<void>((_, reject) => (fail = () => reject(new Error()))),
    onStop: () => new Promise<void>(() => {}),
  })
  await press("Pause")
  await press("Stop")
  await act(async () => fail())
  expect(slot().getAttribute("data-state")).toBe("stopping")
  expect(screen.queryByText(/Pausing was not confirmed/)).toBeNull()
})

test("a failed stop says the agent may still be working, until the state changes", async () => {
  const { update } = setup({ onStop: () => Promise.reject(new Error()) })
  await press("Stop")
  expect(screen.getByRole("alert").textContent).toMatch(/may still be working/)
  expect(button("Stop")).toBeTruthy()
  update({ state: "stopped" })
  expect(screen.getByRole("alert").textContent).toBe("")
})

test("a run can be stopped while it resumes", async () => {
  const { calls } = setup({ state: "paused", onResume: () => new Promise<void>(() => {}) })
  await press("Resume")
  missing("Resume")
  await press("Stop")
  expect(calls.onStop).toHaveBeenCalledOnce()
})

test("a retry leaves out what happened, and waits for a decision on what nobody knows", async () => {
  const { calls } = setup({ state: "stopped" })
  await press("Retry from “Refund”")
  const retry = button("Retry") as HTMLButtonElement
  expect(retry.disabled).toBe(true)
  expect(screen.getByText("Decide 1 thing first")).toBeTruthy()
  const choose = (effect: string, choice: string) =>
    fireEvent.click(within(screen.getByRole("radiogroup", { name: effect })).getByRole("radio", { name: choice }))
  choose("4 more emails", "Do again")
  expect(screen.getByText("This may happen a second time.")).toBeTruthy()
  choose("Paid back €14", "Do again")
  expect(screen.getByText("This will happen a second time.")).toBeTruthy()
  await press("Retry")
  expect(calls.onRetry).toHaveBeenCalledExactlyOnceWith({ fromStepId: "refund", leaveOut: ["sent"], again: ["r", "moving"] })
})

test("asks again if an unclear effect is confirmed while deciding", async () => {
  const { update } = setup({ state: "stopped" })
  await press("Retry from “Email”")
  const group = () => within(screen.getByRole("radiogroup", { name: "4 more emails" }))
  fireEvent.click(group().getByRole("radio", { name: "Do again" }))
  const confirmed = steps.map((step) =>
    step.id === "email" ? { ...step, effects: step.effects!.map((effect) => ({ ...effect, happened: "yes" as const })) } : step
  )
  update({ state: "stopped", steps: confirmed })
  expect((group().getByRole("radio", { name: "Leave out" }) as HTMLInputElement).checked).toBe(true)
})

test("a failed retry keeps the answers and warns before trying again", async () => {
  setup({ state: "stopped", onRetry: () => Promise.reject(new Error()) })
  await press("Retry from “Read orders”")
  fireEvent.click(within(screen.getByRole("radiogroup", { name: "4 more emails" })).getByRole("radio", { name: "Leave out" }))
  await press("Retry")
  expect(screen.getByRole("alert").textContent).toMatch(/Check if the agent is working/)
  expect((button("Retry") as HTMLButtonElement).disabled).toBe(false)
})

test("Escape closes the retry and returns focus to its button", async () => {
  setup({ state: "paused" })
  await press("Retry from “Email”")
  fireEvent.keyDown(document.activeElement!, { key: "Escape" })
  missing("Cancel")
  expect(document.activeElement).toBe(button("Retry from “Email”"))
})

test("missing callbacks hide their buttons", () => {
  const { update } = setup({ onPause: undefined, onStop: undefined, onRetry: undefined })
  missing("Pause")
  missing("Stop")
  update({ state: "stopped" })
  missing(/Retry/)
})
