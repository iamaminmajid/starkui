import { useState } from "react"
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import { Checkpoints } from "@/registry/default/components/checkpoints"
import { applyRewind, planRewind, type Checkpoint, type CheckpointEffect, type CheckpointStep } from "@/registry/default/lib/checkpoints"

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const effect = (id: string, undo: CheckpointEffect["undo"]): CheckpointEffect => ({ id, label: `Effect ${id}`, undo })
const step = (id: string, effects: CheckpointEffect[] = [], status: CheckpointStep["status"] = "done"): CheckpointStep => ({
  id,
  label: `Step ${id}`,
  status,
  effects,
})
const run: Checkpoint[] = [
  { id: "a", label: "Start", steps: [step("1")] },
  { id: "b", label: "Matched", steps: [step("2", [effect("dates", "yes")]), step("3", [effect("hold", "unknown")])] },
  { id: "c", label: "Approved", steps: [step("4", [effect("email", "no")])] },
]
const ids = (effects: CheckpointEffect[] = []) => effects.map((item) => item.id)

test("the plan sorts everything after the checkpoint, and nothing before it", () => {
  const plan = planRewind(run, "b")!
  expect(plan.steps).toBe(3)
  expect([ids(plan.undoes), ids(plan.unknown), ids(plan.stays)]).toEqual([["dates"], ["hold"], ["email"]])
  expect(ids(planRewind(run, "c")!.undoes)).toEqual([])
})

test("there is no plan for an unknown checkpoint or when nothing came after it", () => {
  expect(planRewind(run, "nope")).toBeNull()
  expect(planRewind([{ id: "a", label: "Start", steps: [] }], "a")).toBeNull()
})

test("a step that didn't finish never promises anything", () => {
  for (const status of ["running", "failed"] as const) {
    const plan = planRewind([{ id: "a", label: "Start", steps: [step("1", [effect("x", "yes"), effect("y", "no")], status)] }], "a")!
    expect([ids(plan.undoes), ids(plan.stays), ids(plan.unknown)]).toEqual([[], [], ["x", "y"]])
  }
})

test("a missing or odd undo value counts as not known", () => {
  const odd = { id: "x", label: "X" } as CheckpointEffect
  expect(ids(planRewind([{ id: "a", label: "Start", steps: [step("1", [odd])] }], "a")!.unknown)).toEqual(["x"])
})

test("anything the server doesn't confirm is kept as not confirmed", () => {
  const after = applyRewind(run, "b", { undone: [], time: "09:20" })
  expect(after.map((checkpoint) => checkpoint.id)).toEqual(["a", "b"])
  expect(after[1]!.steps).toEqual([])
  expect(ids(after[1]!.rewound!.unconfirmed)).toEqual(["hold", "dates"])
  expect(after[1]!.rewound!.unconfirmed[1]).toMatchObject({ undo: "unknown", note: expect.stringContaining("nothing confirms") })
  expect(ids(applyRewind(run, "b", { undone: ["dates", "hold"] })[1]!.rewound!.unconfirmed)).toEqual([])
})

test("what can't be undone survives rewinding again, to the same point or further back", () => {
  const once = applyRewind(run, "b", { undone: ["dates"] })
  const more = [once[0]!, { ...once[1]!, steps: [step("5", [effect("sms", "no")])] }]
  const same = applyRewind(more, "b", { undone: [] })[1]!.rewound!
  expect([ids(same.stays), ids(same.unconfirmed)]).toEqual([["email", "sms"], ["hold"]])
  const further = applyRewind(more, "a", { undone: [] })[0]!.rewound!
  expect([ids(further.stays), ids(further.unconfirmed)]).toEqual([["email", "sms"], ["hold"]])
})

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }))
const list = (name: string | RegExp) => within(screen.getByRole("list", { name })).getAllByRole("listitem").map((item) => item.textContent)

test("choosing a checkpoint shows what stays and rewinds nothing yet", async () => {
  const onRewind = vi.fn()
  render(<Checkpoints checkpoints={run} onRewind={onRewind} />)
  press("Rewind to “Matched”")
  expect(list("Stays as it is")[0]).toContain("Effect email")
  expect(list("Not known if it can be undone")[0]).toContain("Effect hold")
  expect(list("Gets put back")[0]).toContain("Effect dates")
  expect(document.activeElement?.getAttribute("aria-label")).toContain("What rewinding to")
  await pass(20000)
  expect(onRewind).not.toHaveBeenCalled()
  press("Cancel")
  expect(screen.queryByText("If you rewind")).toBeNull()
  expect(document.activeElement?.getAttribute("aria-label")).toBe("Rewind to “Matched”")
})

test("rewinds after the countdown and shows what is left behind", async () => {
  function Screen() {
    const [checkpoints, setCheckpoints] = useState(run)
    return (
      <Checkpoints
        checkpoints={checkpoints}
        onRewind={(plan) => setCheckpoints(applyRewind(checkpoints, plan.to.id, { undone: ["dates"], time: "09:20" }))}
      />
    )
  }
  render(<Screen />)
  press("Rewind to “Matched”")
  press("Rewind")
  await pass(6100)
  expect(screen.queryByText("If you rewind")).toBeNull()
  expect(screen.getByText("Rewound to here at 09:20.")).toBeTruthy()
  expect(list("Can’t be undone")[0]).toContain("Effect email")
  expect(list(/Not confirmed/)[0]).toContain("Effect hold")
  expect(screen.queryByText("Approved")).toBeNull()
  // Nothing came after the last checkpoint, so there is nothing to rewind there.
  expect(screen.queryByRole("button", { name: "Rewind to “Matched”" })).toBeNull()
})

test("choosing another checkpoint during the countdown cancels the first one", async () => {
  const onRewind = vi.fn()
  render(<Checkpoints checkpoints={run} onRewind={onRewind} />)
  press("Rewind to “Matched”")
  press("Rewind")
  await pass(3000)
  press("Rewind to “Start”")
  expect(screen.queryByText(/The agent did more/)).toBeNull()
  await pass(20000)
  expect(onRewind).not.toHaveBeenCalled()
})

test("if the agent does more during the countdown, the person has to look again", async () => {
  const onRewind = vi.fn()
  const { rerender } = render(<Checkpoints checkpoints={run} onRewind={onRewind} working />)
  press("Rewind to “Matched”")
  press("Rewind")
  await pass(3000)
  const more = [...run.slice(0, 2), { ...run[2]!, steps: [...run[2]!.steps, step("6", [effect("sms", "no")])] }]
  rerender(<Checkpoints checkpoints={more} onRewind={onRewind} working />)
  await pass(20000)
  expect(onRewind).not.toHaveBeenCalled()
  expect(screen.getByText(/The agent did more in the meantime/)).toBeTruthy()
  press("Rewind")
  await pass(6100)
  expect(ids(onRewind.mock.calls[0]![0].stays)).toEqual(["email", "sms"])
})

test("while rewinding nothing else can be started, and a failure can be tried again", async () => {
  let fail = () => {}
  const onRewind = vi.fn(() => new Promise((_, reject) => (fail = () => reject(new Error("offline")))))
  render(<Checkpoints checkpoints={run} onRewind={onRewind} undoSeconds={0} />)
  press("Rewind to “Matched”")
  press("Rewind")
  await pass(0)
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Rewind to “Start”" }).disabled).toBe(true)
  expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull()
  fail()
  await pass(0)
  expect(screen.getAllByText("That didn’t work").length).toBeGreaterThan(0)
  expect(screen.queryByText(/Rewound to here/)).toBeNull()
  press("Back")
  press("Rewind")
  await pass(0)
  expect(onRewind).toHaveBeenCalledTimes(2)
})

test("people who may only look can't rewind", () => {
  render(<Checkpoints checkpoints={run} onRewind={vi.fn()} readOnly />)
  expect(screen.queryByRole("button", { name: /^Rewind/ })).toBeNull()
  expect(screen.getByText("Can’t be undone")).toBeTruthy()
})
