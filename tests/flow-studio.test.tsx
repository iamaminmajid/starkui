import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import {
  addStep,
  canConnect,
  connect,
  editsBetween,
  groupResults,
  missingIn,
  moveStep,
  nextAt,
  pastAnswers,
  reachable,
  removeStep,
  setSetting,
  START,
  stepAt,
  testFlow,
  traceWork,
  untriedSteps,
  waysOf,
  type Flow,
  type PastWork,
  type Spot,
  type StepKind,
} from "@/registry/default/lib/flow-studio/flow"
import { FlowStudio, type PublishReport } from "@/registry/default/components/flow-studio"
import { layoutRiver } from "@/registry/default/lib/flow-studio/river"
import { findSpot } from "@/registry/default/lib/flow-studio/spots"
import FlowStudioDemo from "@/demo/flow-studio/demo"

afterEach(cleanup)

const ask = vi.fn(async (data: Record<string, unknown>, settings: Record<string, unknown>) => ({ way: String(data.text).includes(String(settings.word)) ? "yes" : "no" }))
const yesNo = () => [
  { id: "yes", label: "Yes" },
  { id: "no", label: "No" },
]
const kinds: StepKind[] = [
  { id: "ai", label: "AI", about: "Reads.", start: { word: "bad" }, settings: [{ id: "word", label: "Word", type: "text" }], ways: yesNo, reads: () => ["text"], ask },
  {
    id: "check",
    label: "Check",
    about: "Checks.",
    start: { limit: 10 },
    settings: [{ id: "limit", label: "At most", type: "number", range: () => ({ min: 0, max: 100 }), reads: (data) => Number(data.amount) }],
    ways: yesNo,
    run: (data, settings) => ({ way: Number(data.amount) <= Number(settings.limit) ? "yes" : "no" }),
  },
  { id: "person", label: "Person", about: "Decides.", ways: yesNo, reads: () => [], unknown: "Nobody was asked." },
  { id: "pay", label: "Pay", about: "Pays.", run: (data) => ({ set: { paid: true }, does: [{ label: "Pay", text: `Pay ${data.amount}` }] }) },
  { id: "say", label: "Say", about: "Writes.", start: { text: "" }, settings: [{ id: "text", label: "Text", type: "text" }], blind: "What they answer.", run: (_, settings) => ({ does: [{ label: "Say", text: String(settings.text) }] }) },
  { id: "stop", label: "Stop", about: "Ends.", ways: () => [], run: () => ({}) },
  { id: "boom", label: "Boom", about: "Breaks.", run: () => { throw new Error("No account") } },
]
const kind = (id: string) => kinds.find((one) => one.id === id)!

const flow: Flow = {
  name: "Refunds",
  trigger: "Comes in",
  first: "ai",
  steps: [
    { id: "ai", kind: "ai", name: "Sort", settings: { word: "bad" }, next: { yes: "check", no: "stop" } },
    { id: "check", kind: "check", name: "Small", settings: { limit: 10 }, next: { yes: "pay", no: "person" } },
    { id: "person", kind: "person", name: "Boss", settings: {}, next: { yes: "pay", no: "sorry" } },
    { id: "pay", kind: "pay", name: "Pay back", settings: {}, next: {} },
    { id: "sorry", kind: "say", name: "Sorry", settings: { text: "Sorry" }, next: {} },
    { id: "stop", kind: "stop", name: "End", settings: {}, next: {} },
  ],
}
const item = (id: string, amount: number, text: string, sorted: "yes" | "no", person?: "yes" | "no", did?: string[]): PastWork => ({
  id,
  label: `Work ${id}`,
  data: { amount, text },
  past: { answers: { ai: { way: sorted }, ...(person && { person: { way: person } }) }, did },
})
const work = [item("a", 5, "bad", "yes", undefined, ["Pay 5"]), item("b", 30, "bad", "yes", "yes", ["Pay 30"]), item("c", 40, "bad", "yes", "no", ["Sorry"]), item("d", 60, "bad", "yes", "no", ["Pay 60"]), item("e", 7, "fine", "no", undefined, [])]
const answers = pastAnswers(flow, kinds, work)
const run = (draft: Flow, known = answers) => testFlow(flow, draft, kinds, work, known)
const states = (draft: Flow) => run(draft).map((result) => result.state)
const limit = (value: number) => setSetting(flow, kinds, "check", "limit", value)

test("the published version ends the same as itself, and says where that is not what happened", () => {
  expect(states(flow)).toEqual(["same", "same", "same", "same", "same"])
  expect(run(flow).filter((result) => result.offRecord).map((result) => result.item.id)).toEqual(["d"])
})

test("finds what ends differently, and does not count another way to the same end", () => {
  const results = run(limit(50))
  // b is now paid without a person, which is the same result. c was declined and is now paid.
  expect(results.map((result) => result.state)).toEqual(["same", "same", "different", "same", "same"])
  expect(groupResults(results).map((group) => [group.from, group.to, group.results.length])).toEqual([["Say", "Pay", 1]])
})

test("never guesses what a person would have said", () => {
  const result = run(limit(2))[0]!
  expect(result.state).toBe("untested")
  expect(result.why).toBe("Nobody was asked.")
  expect(result.after.did).toEqual([])
})

test("keeps an AI answer while its question is the same, and not after that", () => {
  const moved = addStep(flow, kinds, { from: START, way: "next" }, kind("pay"), "early")
  // The new step adds data that the AI step does not read.
  expect(run(moved)[0]!.after.end.type).toBe("done")
  expect(run(setSetting(flow, kinds, "ai", "word", "worse")).every((result) => result.after.end.type === "waiting")).toBe(true)
})

test("an error, a missing setting and an unknown way out are all told apart", () => {
  const at = (spot: Spot, id: string) => run(addStep(flow, kinds, spot, kind(id), "new"))
  expect(at({ from: "pay", way: "next" }, "boom")[0]).toMatchObject({ state: "failed", why: "No account" })
  expect(at({ from: "pay", way: "next" }, "say")[0]).toMatchObject({ state: "untested", why: "This step is not filled in yet." })
  const odd = new Map([...answers].map(([key]) => [key, { way: "maybe" }]))
  expect(traceWork(flow, kinds, work[0]!, odd).end).toMatchObject({ type: "failed" })
})

test("edits keep the rest of the workflow together", () => {
  const added = addStep(flow, kinds, { from: "check", way: "yes" }, kind("say"), "new")
  expect([nextAt(added, { from: "check", way: "yes" }), nextAt(added, { from: "new", way: "next" })]).toEqual(["new", "pay"])
  expect(missingIn(kinds, stepAt(added, "new")!)).toEqual(["Text"])
  const removed = removeStep(added, kinds, "new")
  expect(nextAt(removed, { from: "check", way: "yes" })).toBe("pay")
  expect(nextAt(removeStep(flow, kinds, "ai"), { from: START, way: "next" })).toBe("check")
  const moved = moveStep(added, kinds, "new", { from: START, way: "next" })
  expect([moved.first, nextAt(moved, { from: "new", way: "next" }), nextAt(moved, { from: "check", way: "yes" })]).toEqual(["new", "ai", "pay"])
  expect(setSetting(flow, kinds, "check", "limit", 900).steps[1]!.settings.limit).toBe(100)
})

test("work can never go round in circles", () => {
  expect(canConnect(flow, { from: "pay", way: "next" }, "ai")).toBe(false)
  expect(connect(flow, { from: "pay", way: "next" }, "ai")).toBe(flow)
  expect(connect(flow, { from: "pay", way: "next" }, "sorry")).not.toBe(flow)
})

test("lists every edit in words", () => {
  const draft = removeStep(limit(50), kinds, "stop")
  expect(editsBetween(flow, draft, kinds).map((edit) => [edit.name, edit.what, ...edit.details])).toEqual([
    ["Sort", "changed", "No goes to the end"],
    ["Small", "changed", "At most: 10 to 50"],
    ["End", "removed"],
  ])
  expect(editsBetween(flow, flow, kinds)).toEqual([])
  expect(untriedSteps(limit(100), run(limit(100))).map((step) => step.id)).toEqual(["person", "sorry"])
})

test("hundreds of random edits leave a workflow that still runs and draws", () => {
  let seed = 7
  const pick = <T,>(list: T[]): T => list[(seed = (seed * 16807) % 2147483647) % list.length]!
  let draft = flow
  for (let round = 0; round < 400; round++) {
    const spots: Spot[] = [{ from: START, way: "next" }, ...draft.steps.flatMap((step) => waysOf(kinds, step).map((way) => ({ from: step.id, way: way.id })))]
    const step = pick(draft.steps)
    const next = pick([
      () => (draft.steps.length < 14 ? addStep(draft, kinds, pick(spots), pick(kinds), `n${round}`) : draft),
      () => (draft.steps.length > 3 ? removeStep(draft, kinds, step.id) : draft),
      () => moveStep(draft, kinds, step.id, pick(spots)),
      () => connect(draft, pick(spots), pick([null, step.id])),
    ])()
    draft = next
    for (const one of draft.steps) for (const to of Object.values(one.next)) if (to) expect(reachable(draft, to).has(one.id)).toBe(false)
    const results = run(draft)
    const river = layoutRiver(draft, kinds, results, 1200)
    expect(river.strands).toHaveLength(work.length)
    expect(river.steps).toHaveLength(draft.steps.length + 1)
    expect(JSON.stringify(river)).not.toMatch(/NaN|Infinity|undefined|"[xy]":null/)
    // No step lies on top of another one.
    for (const a of river.steps) for (const b of river.steps) if (a !== b && a.x === b.x) expect(a.y + a.height <= b.y + 0.01 || b.y + b.height <= a.y + 0.01).toBe(true)
  }
})

const studio = (props: Partial<React.ComponentProps<typeof FlowStudio>> = {}) => render(<FlowStudio published={flow} kinds={kinds} work={work} workLabel="5 from yesterday" {...props} />)
const button = (name: string | RegExp) => screen.getByRole("button", { name })
const step = (name: string) => button(new RegExp(`^${name}\\.`))

test("a pull at the slider moves the work at once, and is undone in one go", () => {
  studio()
  expect(screen.getByText("Everything ends the same")).toBeTruthy()
  fireEvent.click(step("Small"))
  const slider = screen.getByRole("slider", { name: "At most" })
  for (const value of ["20", "35", "50"]) fireEvent.change(slider, { target: { value } })
  expect(screen.getByText("1 of 5 end differently")).toBeTruthy()
  fireEvent.keyDown(slider, { key: "z", metaKey: true })
  expect(screen.getByText("Everything ends the same")).toBeTruthy()
  fireEvent.click(button("Redo"))
  expect(screen.getByText("1 of 5 end differently")).toBeTruthy()
})

test("adds, moves and removes a step without dragging", () => {
  studio()
  fireEvent.click(button("Add a step after Small, Yes"))
  fireEvent.click(button(/^Say/))
  expect(screen.getByText("Still to fill in: Text")).toBeTruthy()
  fireEvent.change(screen.getByRole("textbox", { name: "Text" }), { target: { value: "Hello" } })
  expect(screen.getByText("1 of 5 end differently")).toBeTruthy()
  fireEvent.click(button("Add a step after Comes in"))
  fireEvent.change(screen.getByRole("combobox", { name: "Or move here" }), { target: { value: screen.getAllByRole<HTMLOptionElement>("option", { name: "Say" }).at(-1)!.value } })
  expect(screen.getByText("5 of 5 end differently")).toBeTruthy()
  fireEvent.click(button("Remove Say"))
  expect(screen.getByText("Everything ends the same")).toBeTruthy()
})

test("asks the AI again only when a person says so, and shows what got no answer", async () => {
  ask.mockClear()
  ask.mockRejectedValueOnce(new Error("offline"))
  studio()
  fireEvent.click(step("Sort"))
  fireEvent.change(screen.getByRole("textbox", { name: "Word" }), { target: { value: "ba" } })
  expect(ask).not.toHaveBeenCalled()
  expect(button(/^Sort.*5 not tested$/)).toBeTruthy()
  fireEvent.click(button("Ask again"))
  await screen.findByText("1 got no answer")
  expect(ask).toHaveBeenCalledTimes(5)
  fireEvent.click(button("Ask again"))
  await screen.findByText("Everything ends the same")
  expect(ask).toHaveBeenCalledTimes(6)
})

test("can stop asking, and a late answer changes nothing", async () => {
  const done: (() => void)[] = []
  ask.mockImplementation(() => new Promise((resolve) => done.push(() => resolve({ way: "no" }))))
  studio()
  fireEvent.click(step("Sort"))
  fireEvent.change(screen.getByRole("textbox", { name: "Word" }), { target: { value: "ba" } })
  fireEvent.click(button("Ask again"))
  await waitFor(() => expect(done).toHaveLength(4))
  fireEvent.click(button("Stop"))
  await act(async () => done.forEach((answer) => answer()))
  expect(button("Ask again")).toBeTruthy()
  expect(done).toHaveLength(4)
})

test("a result marked as wrong blocks publishing until it ends in another way", async () => {
  const onPublish = vi.fn<(report: PublishReport) => Promise<void>>().mockRejectedValueOnce(new Error("Somebody else published.")).mockResolvedValue()
  studio({ defaultDraft: limit(50), onPublish })
  fireEvent.click(button(/ends? differently/))
  fireEvent.click(button(/^Work c/))
  fireEvent.click(button("Wrong"))
  fireEvent.click(button("Publish…"))
  expect(button("Publish anyway")).toHaveProperty("disabled", true)
  fireEvent.click(button("Show Work c is marked wrong"))
  fireEvent.click(step("Small"))
  fireEvent.change(screen.getByRole("slider", { name: "At most" }), { target: { value: "35" } })
  fireEvent.click(button("Publish…"))
  expect(screen.getByText("What they answer.")).toBeTruthy()
  fireEvent.click(button("Publish anyway"))
  await screen.findByText("Not published. Somebody else published.")
  fireEvent.click(button("Publish anyway"))
  await waitFor(() => expect(onPublish).toHaveBeenCalledTimes(2))
  expect(onPublish.mock.calls[1]![0]).toMatchObject({ base: flow, open: expect.arrayContaining(["1: Can’t be tested: What they answer."]) })
  expect(onPublish.mock.calls[1]![0].flow.steps[1]!.settings.limit).toBe(35)
})

test("the demo opens with real differences and says what is made up", () => {
  render(<FlowStudioDemo />)
  expect(screen.getByText("5 of 48 end differently")).toBeTruthy()
  expect(button("9 not checked")).toBeTruthy()
  expect(screen.getByText(/word search plays the AI/)).toBeTruthy()
  expect(document.querySelectorAll("[data-slot=flow-studio-strand]")).toHaveLength(48)
})

test("steps through what needs a person, and closes with Escape or a click next to it", () => {
  studio({ defaultDraft: setSetting(limit(50), kinds, "sorry", "text", "No") })
  expect(screen.getByRole("list", { name: "Results" })).toBeTruthy()
  fireEvent.click(button("2 need you, show the next"))
  expect(screen.getByRole("dialog", { name: "Work c" })).toBeTruthy()
  expect(document.querySelector("[data-slot=flow-studio-ghost]")).toBeTruthy()
  fireEvent.click(button("Right"))
  fireEvent.click(button("1 need you, show the next"))
  expect(screen.getByRole("dialog", { name: "Work d" })).toBeTruthy()
  fireEvent.click(button("Right"))
  expect(button("All looked at")).toHaveProperty("disabled", true)
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" })
  expect(screen.queryByRole("dialog")).toBeNull()
  fireEvent.change(screen.getByRole("slider", { name: "Past work" }), { target: { value: "4" } })
  expect(screen.getByRole("dialog", { name: "Work e" })).toBeTruthy()
  fireEvent.click(document.querySelector("[data-slot=flow-studio-canvas]")!)
  expect(screen.queryByRole("dialog")).toBeNull()
})

test("a floating card takes the free place that is closest", () => {
  const inside = { x: 0, y: 0, width: 1000, height: 600 }
  const wall = { x: 300, y: 0, width: 400, height: 400 }
  const spot = findSpot({ width: 200, height: 100 }, { x: 500, y: 390, width: 0, height: 0 }, { inside, avoid: [{ rect: wall, weight: 10 }] })
  expect(spot.covered).toBe(0)
  expect(spot.y).toBeGreaterThanOrEqual(400)
  // A screen that is too small still gives an answer.
  expect(findSpot({ width: 200, height: 100 }, wall, { inside: { x: 5, y: 5, width: 50, height: 50 }, avoid: [] })).toMatchObject({ x: 5, y: 5 })
})
