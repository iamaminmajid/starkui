import { useState } from "react"
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { InView, type InViewProps } from "@/registry/default/components/in-view"
import { changesOf, findMisses, fitNext, keptState, readRun, removalOf, stateAt, wholeSize, type KeptItem, type ViewItem, type ViewStep } from "@/registry/default/lib/in-view"

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const items: ViewItem[] = [
  { id: "rule", kind: "instruction", name: "No price", from: "Ida", text: "Leave the price out." },
  { id: "file", kind: "file", name: "Tender" },
  { id: "sum", kind: "memory", name: "Summary", text: "Ida wants an offer." },
  { id: "tool", kind: "tool", name: "Stock" },
]
const step = (id: string, inView?: ViewStep["inView"], extra: Partial<ViewStep> = {}): ViewStep => ({ id, label: `Step ${id}`, inView, ...extra })
const read = (steps: ViewStep[], limit = 100, all = items) => readRun({ items: all, steps, limit })

test("adds up sizes, and shows what the counted total can't explain", () => {
  const run = read([
    step("a", [{ id: "rule", size: 5 }, { id: "file", size: 20, estimated: true }]),
    step("b", [{ id: "rule", size: 5 }], { used: 30 }),
    step("c", [{ id: "rule", size: 5 }, { id: "stranger", size: 7 }]),
    step("d", [{ id: "rule" }]),
  ])
  expect(run.steps.map((entry) => [entry.used, entry.unexplained])).toEqual([[25, 0], [30, 25], [12, 7], [0, 0]])
  expect(run.steps.map((entry) => entry.estimated)).toEqual([true, false, false, false])
  expect(run.steps[3]!.incomplete).toBe(true)
})

test("copes with bad numbers, repeated items and a view over the limit", () => {
  const run = read([step("a", [{ id: "file", size: NaN }, { id: "rule", size: -4 }]), step("b", [{ id: "file", size: 80 }, { id: "file", size: 60 }])])
  expect(run.steps.map((entry) => entry.used)).toEqual([0, 140])
  expect(run.steps[1]!.items).toHaveLength(1)
  expect(run.scale).toBe(140)
  expect(read([], 0).scale).toBe(1)
})

test("notices that a counted item got smaller, but trusts no estimate for that", () => {
  const sizes = (estimated: boolean) => [step("a", [{ id: "file", size: 50, estimated }]), step("b", [{ id: "file", size: 20, estimated }]), step("c", [{ id: "file", size: 20, estimated }])]
  expect(read(sizes(false)).steps.map((entry) => entry.items[0]!.shortened)).toEqual([false, true, true])
  expect(read(sizes(true)).steps.map((entry) => entry.items[0]!.shortened)).toEqual([false, false, false])
  expect(wholeSize(read(sizes(false)), "file")).toEqual({ size: 50, estimated: false })
})

test("follows an item in, out, into a summary and back", () => {
  const run = read([
    step("a", [{ id: "file", size: 9 }]),
    step("b", [{ id: "rule", size: 1 }]),
    step("c", [{ id: "sum", size: 1 }], { removed: [{ id: "rule", into: "sum" }] }),
    step("d", [], { removed: [{ id: "sum", reason: "Full" }] }),
    step("e", [{ id: "rule", size: 1 }]),
    step("f", []),
  ])
  expect(run.steps.map((_, at) => stateAt(run, "rule", at))).toEqual(["before", "whole", "summary", "out", "whole", "out"])
  expect(stateAt(run, "tool", 2)).toBe("never")
  expect(changesOf(run, "rule").map((change) => change.kind)).toEqual(["in", "out", "back", "out"])
  // The old reason doesn't explain the second time.
  expect(removalOf(run, "rule", 5)).toBeUndefined()
  expect(changesOf(run, "rule")[3]!.into).toBeUndefined()
})

test("a summary of a summary still counts, and a loop ends", () => {
  const all = [...items, { id: "sum2", kind: "memory" as const, name: "Newer summary" }]
  const chain = read([step("a", [{ id: "rule" }]), step("b", [{ id: "sum" }], { removed: [{ id: "rule", into: "sum" }] }), step("c", [{ id: "sum2" }], { removed: [{ id: "sum", into: "sum2" }] })], 100, all)
  expect(stateAt(chain, "rule", 2)).toBe("summary")
  const loop = read([step("a", [{ id: "rule" }, { id: "sum" }]), step("b", [], { removed: [{ id: "rule", into: "sum" }, { id: "sum", into: "rule" }] })])
  expect(stateAt(loop, "rule", 1)).toBe("out")
})

test("says that a change can have happened during a step nobody recorded", () => {
  const run = read([step("a", [{ id: "rule", size: 1 }]), step("b"), step("c", [])])
  expect(stateAt(run, "rule", 1)).toBe("unknown")
  expect(changesOf(run, "rule")[1]).toMatchObject({ kind: "out", from: 1, index: 2 })
})

test("finds answers without something that mattered", () => {
  const answer = { answer: true }
  const run = read(
    [
      step("early", [{ id: "file", size: 1 }], answer),
      step("fine", [{ id: "rule", size: 9 }], answer),
      step("cut", [{ id: "rule", size: 2 }], answer),
      step("work", []),
      step("gone", [], answer),
      step("blind", undefined, answer),
    ],
    100,
    [...items, { id: "tone", kind: "instruction", name: "Tone", matters: false }, { id: "law", kind: "file", name: "Law", matters: true }]
  )
  expect(findMisses(run).filter((miss) => miss.itemId === "rule")).toEqual([
    { itemId: "rule", index: 2, state: "shortened" },
    { itemId: "rule", index: 4, state: "out" },
  ])
  expect(findMisses(run).filter((miss) => miss.itemId === "law").map((miss) => miss.state)).toEqual(["never", "never", "never", "never"])
  expect(findMisses(run).some((miss) => miss.itemId === "tone")).toBe(false)
})

test("checks if a request to keep something was followed", () => {
  const run = read([step("a", [{ id: "rule", size: 5 }]), step("b", [{ id: "rule", size: 5 }]), step("c"), step("d", [])])
  expect(keptState(run, { id: "rule", after: "d" })).toBe("asked")
  expect(keptState(run, { id: "rule", after: "a" })).toBe("ignored")
  expect(keptState(read([step("a", []), step("b", [{ id: "rule" }])]), { id: "rule", after: "a" })).toBe("kept")
  expect(keptState(read([step("a", []), step("b")]), { id: "rule", after: "a" })).toBe("unknown")
})

test("works out if what you keep fits", () => {
  const run = read([step("a", [{ id: "file", size: 60 }, { id: "rule", size: 5 }]), step("b", [{ id: "tool", size: 70 }])])
  expect(fitNext(run, [{ id: "rule", after: "b" }])).toEqual({ adds: 5, free: 30, fits: true })
  expect(fitNext(run, [{ id: "file", after: "b" }])).toEqual({ adds: 60, free: 30, fits: false })
  expect(fitNext(run, [{ id: "tool", after: "b" }]).adds).toBe(0)
  expect(fitNext(run, [{ id: "sum", after: "b" }]).fits).toBeUndefined()
})

const steps: ViewStep[] = [
  step("a", [{ id: "rule", size: 5 }]),
  step("b", [{ id: "rule", size: 5 }, { id: "file", size: 60 }]),
  step("c"),
  step("d", [{ id: "sum", size: 2 }, { id: "tool", size: 80, estimated: true }], { answer: true, removed: [{ id: "rule", into: "sum" }] }),
]
function Demo(props: Partial<InViewProps>) {
  const [kept, setKept] = useState<KeptItem[]>([])
  return <InView title="Offer" limit={100} items={items} steps={steps} kept={kept} onKeptChange={setKept} {...props} />
}
const slot = (name: string) => within(document.querySelector<HTMLElement>(`[data-slot="${name}"]`)!)
const slider = () => screen.getByRole("slider", { name: "Step of the run" })

test("opens at the answer that missed something, and shows what is left of it", () => {
  render(<Demo />)
  expect(slider().getAttribute("aria-valuetext")).toBe("Step 4 of 4, Step d. ~82% full.")
  expect(screen.getByText(/1 without all that mattered/)).toBeTruthy()
  const detail = slot("in-view-detail")
  expect(detail.getByText("“No price” was only in a summary when the agent answered.")).toBeTruthy()
  expect(detail.getByText("Ida wants an offer.")).toBeTruthy()
  expect(detail.getByText("Leave the price out.")).toBeTruthy()
  expect(detail.getByRole("button", { name: "Dropped out at step 3 or 4" })).toBeTruthy()
  expect(screen.getByText(/could read it, not that it used it/)).toBeTruthy()
})

test("moves through the run, and says when a step was not recorded", () => {
  render(<Demo />)
  fireEvent.click(screen.getByRole("button", { name: "Previous step" }))
  expect(screen.getByText(/Nobody recorded what was in view here/)).toBeTruthy()
  expect(slot("in-view-detail").getByText("Between step 2 and step 4")).toBeTruthy()
  fireEvent.change(slider(), { target: { value: "1" } })
  expect(screen.getByRole("button", { name: /Tender.*new.*60%/ })).toBeTruthy()
  expect(screen.getByText("Nothing has dropped out yet")).toBeTruthy()
})

test("a line jumps to the answer that missed it", () => {
  render(<Demo openAt="a" />)
  fireEvent.click(slot("in-view").getByRole("button", { name: /No price.*only in a summary at step 4/ }))
  expect(slider().getAttribute("aria-valuetext")).toContain("Step 4 of 4")
})

test("keeps something for the next step, and tells if there is no room", () => {
  render(<Demo />)
  fireEvent.click(screen.getByRole("button", { name: "Keep in view for the next step" }))
  expect(slot("in-view-kept").getByText("There is room for it.")).toBeTruthy()
  fireEvent.click(screen.getByRole("button", { name: /^Tender/ }))
  fireEvent.click(screen.getByRole("button", { name: "Keep in view for the next step" }))
  expect(slot("in-view-kept").getByText(/needs 47 tokens more than there is/)).toBeTruthy()
  fireEvent.click(screen.getByRole("button", { name: "Don’t keep in view" }))
  expect(slot("in-view-kept").getByText("There is room for it.")).toBeTruthy()
})

test("says when a request to keep something was not followed, and has no button after the run", () => {
  render(<Demo kept={[{ id: "rule", after: "b" }]} onKeptChange={undefined} />)
  expect(slot("in-view-kept").getByText("“No price” was not kept as you asked.")).toBeTruthy()
  expect(screen.queryByRole("button", { name: /Keep in view/ })).toBeNull()
})

test("follows new steps, unless the person looks at an older one", () => {
  const more = [...steps, step("e", [{ id: "rule", size: 5 }])]
  const view = render(<Demo />)
  view.rerender(<Demo steps={more} />)
  expect(slider().getAttribute("aria-valuetext")).toContain("Step 5 of 5")
  fireEvent.change(slider(), { target: { value: "0" } })
  view.rerender(<Demo steps={[...more, step("f", [])]} />)
  expect(slider().getAttribute("aria-valuetext")).toContain("Step 1 of 6")
})

test("plays the run and stops at the end", () => {
  vi.useFakeTimers()
  render(<Demo />)
  fireEvent.click(screen.getByRole("button", { name: "Play the run" }))
  expect(slider().getAttribute("aria-valuetext")).toContain("Step 1 of 4")
  for (let at = 0; at < 4; at++) act(() => void vi.advanceTimersByTime(1600))
  expect(slider().getAttribute("aria-valuetext")).toContain("Step 4 of 4")
  expect(screen.getByRole("button", { name: "Play the run" })).toBeTruthy()
})

test("counts the rows it leaves out, and shows them all when asked", () => {
  const many: ViewItem[] = Array.from({ length: 30 }, (_, at) => ({ id: `t${at}`, kind: "tool", name: `Result ${at}` }))
  render(<InView title="Long" limit={100} items={many} steps={[step("a", many.map((item) => ({ id: item.id, size: 1 })))]} />)
  expect(screen.getAllByRole("listitem").length).toBeLessThan(12)
  fireEvent.click(screen.getByRole("button", { name: "Show 23 more" }))
  expect(screen.getAllByRole("button", { name: /^Result/ })).toHaveLength(30)
})

test("has something to say before the first step", () => {
  render(<InView title="New run" limit={100} items={[]} steps={[]} />)
  expect(screen.getByText(/No steps yet/)).toBeTruthy()
})
