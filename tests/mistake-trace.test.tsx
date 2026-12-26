import { useState } from "react"
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { MistakeTrace } from "@/registry/default/components/mistake-trace"
import { layoutTrace } from "@/registry/default/lib/mistake-trace-layout"
import { checkStep, stepState, traceMistake, type MistakeStep } from "@/registry/default/lib/mistake-trace"

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const right = { check: "right", checkedBy: "Lea" } as const
const wrong = { check: "wrong", checkedBy: "Lea" } as const

/** search → price → total → answer, with a request that feeds the total and a deal and forecast after it. */
const steps: MistakeStep[] = [
  { id: "request", label: "Read the request", from: [], ...right },
  { id: "search", label: "Searched", from: [], agentSays: "right" },
  { id: "price", label: "Read the price", value: "€150", expected: "€165", from: ["search"], ...wrong },
  { id: "total", label: "Total", from: ["request", "price"], ...wrong },
  { id: "answer", label: "Quote", from: ["total"], result: true },
  { id: "label", label: "Label", from: ["price"], ...right },
  { id: "forecast", label: "Forecast", from: ["total"] },
  { id: "deal", label: "Deal", from: ["total"], result: true, ...wrong },
  { id: "delivery", label: "Delivery", from: ["request"], result: true },
]
const ids = (list: MistakeStep[]) => list.map((step) => step.id)
const edit = (id: string, change: Partial<MistakeStep>) => steps.map((step) => (step.id === id ? { ...step, ...change } : step))

test("a check only counts with a name, and the agent's own word never does", () => {
  expect(stepState({ id: "a", label: "A", check: "right" })).toBe("unchecked")
  expect(stepState({ id: "a", label: "A", check: "right", checkedBy: " " })).toBe("unchecked")
  expect(stepState({ id: "a", label: "A", agentSays: "right" })).toBe("unchecked")
  expect(stepState({ id: "a", label: "A", ...right })).toBe("right")
})

test("the cause is only suspected while a step before it is not checked", () => {
  const { causes, path, unchecked } = traceMistake(steps, "answer")!
  expect(causes).toHaveLength(1)
  expect(causes[0]).toMatchObject({ step: { id: "price" }, certain: false, unrecorded: false })
  expect(ids(causes[0]!.unchecked)).toEqual(["search"])
  expect([...path].sort()).toEqual(["answer", "price", "total"])
  expect(ids(unchecked)).toEqual(["search"])
})

test("checking the earlier step settles the cause or moves it back", () => {
  expect(traceMistake(checkStep(steps, "search", "right", "Amin"), "answer")!.causes[0]).toMatchObject({ step: { id: "price" }, certain: true })
  expect(traceMistake(checkStep(steps, "search", "wrong", "Amin"), "answer")!.causes[0]).toMatchObject({ step: { id: "search" }, certain: true })
  const back = checkStep(checkStep(steps, "search", "wrong", "Amin"), "search", undefined, "Amin")
  expect(stepState(back[1]!)).toBe("unchecked")
  expect(back[1]!.agentSays).toBe("right")
})

test("lists what else used it, and what it did not harm", () => {
  const { reached, unharmed } = traceMistake(steps, "answer")!
  expect(reached.map(({ step, state }) => [step.id, state])).toEqual([["deal", "wrong"], ["forecast", "unchecked"]])
  expect(ids(unharmed)).toEqual(["label"])
})

test("inputs that were not recorded, or are named wrongly, keep the cause uncertain", () => {
  const settled = checkStep(steps, "search", "right", "Amin")
  for (const from of [undefined, ["search", "gone"], ["search", "deal"], ["search", "price"]]) {
    const changed = settled.map((step) => (step.id === "price" ? { ...step, from } : step))
    expect(traceMistake(changed, "answer")!.causes[0]).toMatchObject({ step: { id: "price" }, certain: false, unrecorded: true })
  }
})

test("finds the mistake behind a step nobody checked, and says that the way is not checked", () => {
  const trace = traceMistake(edit("total", { check: undefined }), "answer")!
  expect(ids(trace.causes.map((cause) => cause.step))).toEqual(["price"])
  expect(ids(trace.unchecked)).toEqual(["search", "total"])
  expect(trace.path.has("total")).toBe(true)
})

test("finds two separate mistakes, and blames the answer when all before it is right", () => {
  const two = traceMistake(edit("request", wrong), "answer")!
  expect(ids(two.causes.map((cause) => cause.step))).toEqual(["request", "price"])
  const own = traceMistake(edit("total", right), "answer")!
  expect(own.causes).toMatchObject([{ step: { id: "answer" }, certain: true }])
  expect(own.reached).toEqual([])
  expect(traceMistake(steps, "gone")).toBeNull()
})

test("names what may be wrong too if the mistake is older", () => {
  const more = [...steps, { id: "list", label: "Supplier list", from: ["search"] }]
  expect(ids(traceMistake(more, "answer")!.mayReach)).toEqual(["list"])
  expect(traceMistake(checkStep(more, "search", "right", "Amin"), "answer")!.mayReach).toEqual([])
})

test.each([1000, 340])("boxes never overlap and stay inside at %i px", (width) => {
  const { boxes, lines, height, upright } = layoutTrace(steps, "answer", width)
  expect(upright).toBe(width === 340)
  expect(lines).toHaveLength(8)
  const all = [...boxes.values()]
  expect(all).toHaveLength(steps.length)
  for (const [index, a] of all.entries()) {
    expect(a.x).toBeGreaterThanOrEqual(0)
    expect(a.x + a.width).toBeLessThanOrEqual(width + 0.01)
    expect(a.y).toBeGreaterThanOrEqual(0)
    expect(a.y + a.height).toBeLessThanOrEqual(height)
    for (const b of all.slice(index + 1))
      expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true)
  }
  const line = ["search", "price", "total", "answer"].map((id) => boxes.get(id)!)
  expect(new Set(line.map((box) => (upright ? box.x : box.y))).size).toBe(1)
  expect(lines.every(({ d }) => !d.includes("NaN"))).toBe(true)
})

function Trace({ start = steps }: { start?: MistakeStep[] }) {
  const [value, setValue] = useState(start)
  return <MistakeTrace steps={value} wrong="answer" onStepsChange={setValue} person="Amin" />
}

test("a person settles where it started, and can take that back", () => {
  render(<Trace />)
  expect(screen.getByRole("status").textContent).toBe("Probably started at “Read the price”, 1 step before it not checked")

  fireEvent.click(screen.getByRole("button", { name: "Look at that step" }))
  const panel = screen.getByRole("region", { name: "Searched" })
  expect(panel.textContent).toContain("Only the agent says that it is right")

  fireEvent.click(within(panel).getByRole("button", { name: "It’s right" }))
  expect(screen.getByRole("status").textContent).toBe("Started at “Read the price”")
  fireEvent.click(within(panel).getByRole("button", { name: "It’s wrong" }))
  expect(screen.getByRole("status").textContent).toBe("Started at “Searched”")
  fireEvent.click(within(panel).getByRole("button", { name: "It’s wrong" }))
  expect(screen.getByRole("status").textContent).toContain("Probably started")
})

test("offers no check for the answer, for what others checked, or when read only", () => {
  const { rerender } = render(<Trace />)
  fireEvent.click(screen.getByRole("button", { name: /^Quote/ }))
  expect(screen.queryByRole("button", { name: "It’s right" })).toBeNull()
  fireEvent.click(screen.getAllByRole("button", { name: /^Total/ })[0]!)
  expect(screen.queryByRole("button", { name: "It’s right" })).toBeNull()
  rerender(<MistakeTrace steps={steps} wrong="answer" />)
  fireEvent.click(screen.getAllByRole("button", { name: /^Searched/ })[0]!)
  expect(screen.queryByRole("button", { name: "It’s right" })).toBeNull()
})

test("says so when there is nothing to trace", () => {
  render(<MistakeTrace steps={[]} wrong="answer" />)
  expect(screen.getByText(/can’t be traced/)).toBeTruthy()
})

test("the line is drawn step by step once, and again on request", () => {
  vi.useFakeTimers()
  const { container } = render(<Trace />)
  const delays = () => new Set([...container.querySelectorAll<HTMLElement>("[data-slot=mistake-trace-step]")].map((step) => step.style.transitionDelay))
  expect(delays().size).toBeGreaterThan(3)
  act(() => void vi.advanceTimersByTime(10_000))
  expect([...delays()]).toEqual(["0ms"])
  fireEvent.click(screen.getByRole("button", { name: "Follow it back again" }))
  expect(delays().size).toBeGreaterThan(3)
})
