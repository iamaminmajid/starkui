import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import TwoFuturesDemo from "@/demo/two-futures/demo"
import { firstRun, fixedRandom, reorderAgent } from "@/demo/two-futures/reorder-agent"
import { END, layoutFutures, placeBeside } from "@/registry/default/lib/two-futures/futures-layout"
import { TwoFutures } from "@/registry/default/components/two-futures"
import {
  compareResults,
  compareText,
  judge,
  lineUp,
  pathBetween,
  placeAt,
  relate,
  type Control,
  type Future,
  type FutureStep,
  type ResultPart,
} from "@/registry/default/lib/two-futures/two-futures-lib"
import type { Rerun } from "@/registry/default/lib/two-futures/use-futures"

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const steps: FutureStep[] = [
  { id: "read", label: "Read", output: "ten rows", seconds: 1 },
  { id: "pick", label: "Pick", output: "red", seconds: 2, reads: ["read"], fields: [{ id: "color", label: "Color", value: "red" }] },
  { id: "aside", label: "Aside", output: "hello", seconds: 1 },
  { id: "write", label: "Write", output: "red paint", seconds: 2, reads: ["pick"] },
]
const resultOf = (color: string, price: number): ResultPart[] => [
  { id: "color", label: "Color", type: "value", value: color, from: "write" },
  { id: "price", label: "Price", type: "value", value: price, from: "aside" },
]
const run: Future = { id: "run", name: "Original", status: "done", steps, result: resultOf("red", 10) }
const flush = (ms = 0) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
const button = (name: string | RegExp) => screen.getByRole("button", { name })

/** Prices go up by one with every rerun, so they change without a reason. */
function painter(): Rerun & { asked: string[] } {
  let price = 10
  const asked: string[] = []
  const rerun: Rerun = async function* ({ step, purpose, before }) {
    asked.push(`${purpose} from ${step.id} after ${before.length}`)
    const color = step.fields!.find((field) => field.id === "color")!.value
    yield { type: "step", step: { ...step, status: "done", output: color, seconds: 1 } }
    yield { type: "step", step: { ...steps[2]!, status: "done" } }
    yield { type: "step", step: { ...steps[3]!, status: "held", output: `${color} paint` } }
    yield { type: "result", result: resultOf(color, ++price) }
  }
  return Object.assign(rerun, { asked })
}

function change(color: string) {
  fireEvent.click(button(/^Pick, step 2/))
  fireEvent.click(button("Change this step"))
  fireEvent.change(screen.getByLabelText("Color"), { target: { value: color } })
  fireEvent.click(button("Play from here"))
}

test("text differences rebuild both texts and never join two sentences", () => {
  const [before, after] = ["It is ready. It costs 10 euros today.", "All done. It costs 12 euros today."]
  const { hunks, left, right } = compareText(before, after)
  expect(left.map((piece) => piece.text).join("")).toBe(before)
  expect(right.map((piece) => piece.text).join("")).toBe(after)
  expect(hunks.map((hunk) => [hunk.before, hunk.after]).slice(0, 2)).toEqual([["It is ready.", "All done."], ["10", "12"]])
  hunks.forEach((hunk) => expect(before.slice(...hunk.left).trim()).toBe(hunk.before))
  expect(compareText("same", "same").hunks).toEqual([])

  // A rewritten sentence doesn't swallow the changed amount in the next one, even when they share words.
  const spring = compareText("I put the spring order together. It costs 836 euros now.", "Here is the order for spring. It costs 419 euros now. Bye.")
  expect(spring.hunks.map((hunk) => [hunk.before, hunk.after])).toEqual([["I put the spring order together.", "Here is the order for spring."], ["836", "419"], ["", "Bye."]])
  const whole = compareText("one two three", "four five six")
  expect(whole.hunks).toHaveLength(1)
})

test("finds changed cells and rows that came or went", () => {
  const table = (rows: [string, number][]): ResultPart[] => [
    { id: "t", label: "Table", type: "rows", columns: [{ id: "name", label: "Name" }, { id: "n", label: "Pieces" }], rows: rows.map(([name, n]) => ({ id: name, cells: { name, n } })) },
  ]
  const found = compareResults(table([["a", 1], ["b", 2]]), table([["a", 4], ["c", 3]]))
  expect(found.map(({ id, kind, delta }) => [id, kind, delta]).sort()).toEqual([["t/a/n", "changed", "+3"], ["t/b", "removed", undefined], ["t/c", "added", undefined]])
})

test("only unchanged reruns can say if a change did it", () => {
  const found = compareResults(run.result!, resultOf("blue", 12))
  const control: Control = { parentId: "run", stepId: "pick", wanted: 2, status: "done", results: [resultOf("red", 11), resultOf("red", 10)] }
  expect(found.map((difference) => judge(difference, run.result!, undefined).kind)).toEqual(["unknown", "unknown"])
  expect(found.map((difference) => judge(difference, run.result!, control))).toEqual([
    { kind: "steady", reruns: 2, changed: 0, values: [] },
    { kind: "varies", reruns: 2, changed: 1, values: ["11"] },
  ])
})

test("knows where two futures part, also when neither came from the other", () => {
  const branch = (id: string, parentId: string, stepId: string): Future => ({ id, name: id, status: "done", steps, origin: { parentId, stepId, changes: [{ fieldId: "x", label: "x", before: "1", after: id }] } })
  const all = [run, branch("a", "run", "write"), branch("b", "run", "pick"), branch("c", "a", "aside")]
  expect(relate(all, run, all[1]!)).toMatchObject({ shared: 3, direct: { parentId: "run", stepId: "write", baseline: "left" } })
  expect(relate(all, all[1]!, run).direct?.baseline).toBe("right")
  expect(relate(all, all[1]!, all[2]!)).toMatchObject({ shared: 1, direct: undefined, changes: [{ after: "a" }, { after: "b" }] })
  expect(relate(all, run, all[3]!)).toMatchObject({ shared: 2, direct: undefined })
})

test("lines up steps that only one future has, and doesn't guess without an output", () => {
  const other = { ...run, id: "o", steps: [steps[0]!, { ...steps[1]!, output: undefined }, { id: "new", label: "New" }, steps[3]!] }
  const columns = lineUp(run, other, 1)
  expect(columns.map((column) => [column.left?.id, column.right?.id]).slice(0, 2)).toEqual([["read", "read"], ["pick", "pick"]])
  expect(columns).toHaveLength(5)
  expect(columns[1]!.distance).toBeNull()
  expect(columns.at(-1)!.distance).toBe(0)
})

test("follows the recorded way from a change to a difference", () => {
  expect(pathBetween(steps, "pick", "write")).toEqual(["pick", "write"])
  expect(pathBetween(steps, "pick", "aside")).toBeNull()
  expect(pathBetween(steps, "pick", undefined)).toBeNull()
  expect(placeAt([2, 3], 1)).toEqual({ index: 0, part: 0.5 })
  expect(placeAt([2, 3], 3)).toEqual({ index: 2, part: 0 })
})

test("plays on from a changed step and marks what became different", async () => {
  const rerun = painter()
  const onFuturesChange = vi.fn()
  render(<TwoFutures title="Paint" run={run} rerun={rerun} onFuturesChange={onFuturesChange} />)
  change("blue")
  await flush(100)
  expect(rerun.asked).toEqual(["change from pick after 1"])
  expect(button("2 differences, show the next")).toBeTruthy()
  fireEvent.click(button(/1 not checked/))
  expect(screen.getByText(/What caused the 2 differences/)).toBeTruthy()
  expect(button(/^Write, step 4, Color: blue, held back/)).toBeTruthy()
  expect(onFuturesChange.mock.lastCall![0]).toHaveLength(2)

  fireEvent.click(button("Rerun 3 times unchanged"))
  await flush(100)
  expect(rerun.asked.filter((ask) => ask.startsWith("control"))).toHaveLength(3)
  expect(button("Likely your change: 1, show the next")).toBeTruthy()
  expect(screen.queryByRole("button", { name: /not checked$/ })).toBeNull()

  fireEvent.click(button("Likely your change: 1, show the next"))
  const detail = screen.getByRole("group", { name: "The chosen difference" })
  expect(within(detail).getByText(/stayed the same in all 3 unchanged reruns/)).toBeTruthy()
  expect(within(detail).queryByText(/No recorded path/)).toBeNull()
  // The same difference is marked at the end of both lines.
  expect(screen.getAllByRole("button", { name: "Color: red became blue", pressed: true })).toHaveLength(2)
  fireEvent.click(button("Changes by itself: 1, show the next"))
  expect(screen.getByText(/came out differently in 3 of 3 unchanged reruns/)).toBeTruthy()
  expect(screen.getByText(/No recorded path from your change/)).toBeTruthy()
})

test("pulling a step far enough opens it, a little pull does not", () => {
  render(<TwoFutures title="Paint" run={run} rerun={painter()} />)
  const step = button(/^Pick, step 2/)
  const drag = (by: number) => {
    fireEvent.pointerDown(step, { clientY: 100, button: 0, pointerId: 1 })
    fireEvent.pointerMove(step, { clientY: 100 + by, pointerId: 1 })
    fireEvent.pointerUp(step, { clientY: 100 + by, pointerId: 1 })
  }
  drag(20)
  expect(screen.queryByRole("form")).toBeNull()
  drag(120)
  expect(screen.getByRole("form", { name: "Change “Pick”" })).toBeTruthy()
  expect((button("Play from here") as HTMLButtonElement).disabled).toBe(true)
  fireEvent.click(button("Cancel"))
  expect(screen.queryByRole("form")).toBeNull()
  // A step without anything to change stays where it is.
  expect(button(/^Read, step 1/).dataset.pullable).toBeUndefined()
})

test("says why a future broke off, and can play it again", async () => {
  let broken = true
  const good = painter()
  const rerun: Rerun = async function* (request, signal) {
    if (broken) throw new Error("The model is overloaded.")
    yield* good(request, signal)
  }
  render(<TwoFutures title="Paint" run={run} rerun={rerun} onKeep={() => {}} />)
  change("blue")
  await flush(100)
  expect(screen.getByText("The model is overloaded.")).toBeTruthy()
  expect(screen.queryByRole("button", { name: "Use it" })).toBeNull()
  broken = false
  fireEvent.click(button("Play it again"))
  await flush(100)
  expect(button("2 differences, show the next")).toBeTruthy()
})

test("a run that failed can still be changed, and shows the only result there is", async () => {
  const failed: Future = { ...run, status: "failed", result: undefined, steps: steps.slice(0, 2) }
  render(<TwoFutures title="Paint" run={failed} rerun={painter()} />)
  expect(screen.getByText("No result")).toBeTruthy()
  change("blue")
  await flush(100)
  expect(within(screen.getByRole("group", { name: "Result of Original" })).getByText("No result")).toBeTruthy()
  expect(within(screen.getByRole("group", { name: "Result of Color: blue" })).getByText("blue")).toBeTruthy()
})

test("stops an agent that ignores the signal, also when the screen closes", async () => {
  const signals: AbortSignal[] = []
  const rerun: Rerun = async function* (request, signal) {
    signals.push(signal)
    await new Promise(() => {})
    yield { type: "step", step: request.step }
  }
  const { unmount } = render(<TwoFutures title="Paint" run={run} rerun={rerun} />)
  change("blue")
  await flush(100)
  fireEvent.click(button("Stop"))
  await flush(100)
  expect(screen.getByText("You stopped it")).toBeTruthy()
  fireEvent.click(button("Play it again"))
  await flush(100)
  unmount()
  expect(signals.map((signal) => signal.aborted)).toEqual([true, true])
})

test("comparing two branches doesn't credit one change", async () => {
  render(<TwoFutures title="Paint" run={run} rerun={painter()} />)
  change("blue")
  await flush(100)
  fireEvent.click(button("Original"))
  change("green")
  await flush(100)
  const blue = screen.getByRole("option", { name: "Color: blue" }) as HTMLOptionElement
  fireEvent.change(screen.getByLabelText("Compare with"), { target: { value: blue.value } })
  fireEvent.click(button(/not checked/))
  expect(screen.getByText(/More than one change lies between these futures/)).toBeTruthy()
  expect(screen.queryByRole("button", { name: /^Rerun/ })).toBeNull()
})

test("keeps a future only after the countdown", async () => {
  const onKeep = vi.fn()
  render(<TwoFutures title="Paint" run={run} rerun={painter()} onKeep={onKeep} />)
  change("blue")
  await flush(100)
  fireEvent.click(button("Use it"))
  expect(screen.getByText("Then happens for real: Write")).toBeTruthy()
  expect(onKeep).not.toHaveBeenCalled()
  fireEvent.click(within(screen.getByRole("group", { name: "Use the new future" })).getByRole("button", { name: "Use it" }))
  expect(onKeep).not.toHaveBeenCalled()
  await flush(6500)
  expect(onKeep).toHaveBeenCalledWith(expect.objectContaining({ name: "Color: blue", status: "done" }))
  expect(screen.getByText("In use")).toBeTruthy()
})

test("the ends show only what differs, and the rest is one click away", async () => {
  const same: ResultPart = { id: "same", label: "Shop", type: "value", value: "Main Street" }
  const start: Future = { ...run, result: [...run.result!, same] }
  const rerun: Rerun = async function* ({ step }) {
    yield { type: "step", step: { ...step, status: "done" } }
    yield { type: "result", result: [...resultOf("blue", 10), same] }
  }
  render(<TwoFutures title="Paint" run={start} rerun={rerun} />)
  expect(screen.getByText("Main Street")).toBeTruthy()
  change("blue")
  await flush(100)
  expect(screen.queryByText("Main Street")).toBeNull()
  fireEvent.click(button("See all"))
  expect(within(screen.getByRole("dialog")).getAllByText("Main Street")).toHaveLength(2)
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" })
  expect(screen.queryByRole("dialog")).toBeNull()
})

test("results never overlap or leave the screen, and lines end at them", () => {
  for (const height of [560, 780, 1100]) {
    for (const ends of [{ left: 120, right: 900 }, { left: 320, right: 90 }]) {
      const { end, y, x } = layoutFutures({ width: 1280, height, apart: [null, 0.5, 1], forked: true, resultApart: 1, ends })
      const [a, b] = [Math.min(ends.left, end.limit), Math.min(ends.right, end.limit)]
      expect(end.left - a / 2).toBeGreaterThanOrEqual(END.top - 0.01)
      expect(end.right - b / 2 - (end.left + a / 2)).toBeCloseTo(END.gap)
      expect(end.right + b / 2).toBeLessThanOrEqual(height - END.bottom + 0.01)
      expect([x(3), y("left", 3), y("right", 3)]).toEqual([end.x, end.left, end.right])
      expect(x(2.5)).toBeGreaterThan(x(2))
      expect(y("right", 2) - y("left", 2)).toBeGreaterThan(y("right", 1) - y("left", 1))
    }
  }
})

test("a card never covers its own step", () => {
  const area = { left: 12, top: 56, right: 900, bottom: 600 }
  for (const x of [20, 450, 890]) {
    for (const y of [120, 300, 580]) {
      for (const outward of ["up", "down"] as const) {
        const spot = placeBeside({ x, y }, outward, { width: 272, height: 200 }, area)
        expect(x > spot.x && x < spot.x + 272 && y > spot.y && y < spot.y + 200).toBe(false)
        expect(spot.x >= area.left && spot.x + 272 <= area.right && spot.y >= area.top && spot.y + 200 <= area.bottom).toBe(true)
      }
    }
  }
})

test("the demo opens with a finished future and replays it", async () => {
  render(<TwoFuturesDemo />)
  expect(button(/differences, show the next/)).toBeTruthy()
  fireEvent.click(button("Play both futures"))
  await flush(2000)
  expect(button("Pause")).toBeTruthy()
  await flush(8000)
  expect(button("Play both futures")).toBeTruthy()
})

test("the demo agent really calculates, and never sends the order again", async () => {
  vi.useRealTimers()
  const first = firstRun(fixedRandom(11))
  const at = first.steps.findIndex((step) => step.id === "budget")
  const step = { ...first.steps[at]!, fields: [{ ...first.steps[at]!.fields![0]!, value: "1000" }] }
  const events = []
  const request = { parent: first, before: first.steps.slice(0, at), step, changes: [], purpose: "change" as const }
  for await (const event of reorderAgent(fixedRandom(3), 0)(request, new AbortController().signal)) events.push(event)
  const last = events.at(-1)!
  const result = last.type === "result" ? last.result : []
  const total = result.find((part) => part.id === "total")
  const rows = result.find((part) => part.id === "order")
  expect(total?.type === "value" && Number(total.value)).toBeLessThanOrEqual(1000)
  expect(rows?.type === "rows" && rows.rows.reduce((sum, row) => sum + Number(row.cells.cost), 0)).toBeCloseTo(total?.type === "value" ? Number(total.value) : 0, -1)
  expect(events.at(-2)).toMatchObject({ type: "step", step: { id: "send", status: "held" } })
})
