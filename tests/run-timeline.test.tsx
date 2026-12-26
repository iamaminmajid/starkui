import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { RunTimeline } from "@/registry/default/components/run-timeline"
import {
  arrangeRows,
  axisSpan,
  axisTicks,
  findHoldUp,
  isSlow,
  readCosts,
  readTimeline,
  summarizeTime,
  workingAt,
  type TimelineStep,
} from "@/registry/default/lib/run-timeline"

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const zero = Date.parse("2026-12-26T14:00:00Z")
const at = (second: number) => zero + second * 1000
const step = (id: string, from?: number, to?: number, extra: Partial<TimelineStep> = {}): TimelineStep => ({
  id,
  label: `Step ${id}`,
  status: "done",
  startedAt: from === undefined ? undefined : at(from),
  endedAt: to === undefined ? undefined : at(to),
  cost: 0.1,
  ...extra,
})
const read = (steps: TimelineStep[], end = 100) => readTimeline(steps, { running: false, startedAt: zero, endedAt: at(end) })
const bar = (name: RegExp) => screen.getByRole("button", { name })

test("places steps in seconds since the start, in order", () => {
  const timeline = read([step("b", 20, 50), step("a", 0, 30)])
  expect(timeline.placed.map(({ step, from, to }) => [step.id, from, to])).toEqual([["a", 0, 30], ["b", 20, 50]])
  expect(timeline.seconds).toBe(100)
})

test("a missing end stays unknown, and only gets the latest it can have been", () => {
  const timeline = read([step("a", 10), step("b", 40, 60, { after: ["a"] }), step("c", 20)])
  expect(timeline.placed.map(({ step, end, to }) => [step.id, end, to])).toEqual([["a", "unknown", 40], ["c", "unknown", 100], ["b", "known", 60]])
})

test("a step that still runs after the run is over never reported its end", () => {
  const running = step("a", 0, undefined, { status: "running" })
  expect(read([running]).placed[0]!.end).toBe("unknown")
  expect(readTimeline([running], { running: true, now: at(5) }).placed[0]).toMatchObject({ end: "running", to: 5 })
})

test("a time that makes no sense is not used", () => {
  const timeline = read([step("a", 30, 10), step("b", undefined, 10), step("c", 0, 5, { startedAt: "soon" })])
  expect(timeline.placed[0]!.end).toBe("unknown")
  expect(timeline.unplaced.map(({ id }) => id)).toEqual(["b", "c"])
})

test("without an end time, a run took at least as long as its steps", () => {
  const timeline = readTimeline([step("a", 0, 30)], { running: false })
  expect(timeline).toMatchObject({ seconds: 30, endKnown: false })
})

test("counts what ran at the same time, but not a step that starts when another ends", () => {
  const timeline = read([step("a", 0, 30), step("b", 10, 40), step("c", 30, 60), step("p", 0, 60, { kind: "person" })])
  expect(workingAt(timeline, 15)).toBe(2)
  expect(summarizeTime(timeline)).toEqual({ work: 90, most: 2, complete: true })
  expect(summarizeTime(read([step("a", 0)])).complete).toBe(false)
})

test("slow needs a usual time to compare with", () => {
  const slow = (extra: Partial<TimelineStep>, to = 30) => isSlow(read([step("a", 0, to, extra)]).placed[0]!)
  expect(slow({ usualSeconds: 20 })).toBe(true)
  expect(slow({ usualSeconds: 25 })).toBe(false)
  expect(slow({})).toBe(false)
  expect(slow({ usualSeconds: 0.1 }, 0.4)).toBe(false)
})

test("finds the steps that held the run up", () => {
  const steps = [step("a", 0, 10), step("b", 10, 80, { after: ["a"] }), step("c", 10, 30, { after: ["a"] }), step("d", 80, 100, { after: ["b", "c"] })]
  expect(findHoldUp(read(steps))).toEqual({ ids: ["a", "b", "d"], unsure: [] })
  expect(findHoldUp(readTimeline(steps, { running: true, now: at(100) }))).toBeNull()
  expect(findHoldUp(read([step("a", 0, 10)]))).toBeNull()
})

test("is not sure what held the run up if an end is missing", () => {
  const steps = [step("a", 0, 30), step("b", 0), step("c", 80, 100, { after: ["a", "b"] })]
  expect(findHoldUp(read(steps))).toMatchObject({ ids: ["b", "c"], unsure: [{ id: "b" }] })
  // Nothing waited for b, and c was still going when the run ended.
  expect(findHoldUp(read([step("a", 0, 30), step("b", 0), step("c", 30, 100, { after: ["a"] })]))!.unsure).toEqual([])
})

test("steps that wait for each other do not hang the page", () => {
  expect(findHoldUp(read([step("a", 0, 10, { after: ["b"] }), step("b", 0, 20, { after: ["a"] })]))!.ids).toHaveLength(2)
})

test("a missing cost is listed, never counted as zero", () => {
  const costs = readCosts(read([step("a", 0, 10), step("b", 0, 20, { cost: 0.2 }), step("c", 0, 30, { cost: undefined }), step("d", 0, 30, { cost: NaN }), step("e", 0, 30, { cost: 0 })]))
  expect(costs.total).toBe(0.3)
  expect(costs.missing.map(({ step }) => step.id)).toEqual(["c", "d"])
})

test("the axis leaves room while running and fits at the end", () => {
  expect(axisSpan(50, true)).toBe(60)
  expect(axisSpan(56, true)).toBe(90)
  expect(axisSpan(100_000, true)).toBeGreaterThan(110_000)
  expect(axisSpan(50, false)).toBe(50)
  expect(axisTicks(60, 640)).toEqual([0, 10, 20, 30, 40, 50, 60])
  expect(axisTicks(1_000_000, 300).length).toBeLessThan(6)
})

test("labels and bars never cover each other, and stay in their row", () => {
  const items = [
    { id: "a", from: 0, to: 20, labelWidth: 100 },
    { id: "b", from: 30, to: 60, labelWidth: 100 },
    { id: "c", from: 290, to: 300, labelWidth: 100 },
  ]
  const { places, rows } = arrangeRows(items, 300)
  expect(rows).toBe(2)
  expect(places.get("b")!.row).toBe(1)
  // Close to the end, the label moves left so it stays inside.
  expect(places.get("c")).toEqual({ row: 0, left: 200, right: 300 })
  expect(arrangeRows(items, 300, new Map([["c", 1]])).places.get("c")!.row).toBe(1)
})

test("shows what is missing in the totals and on the step", () => {
  render(<RunTimeline state="done" startedAt={zero} endedAt={at(100)} steps={[step("a", 0, 60), step("b", 10, undefined, { cost: undefined }), step("c", undefined, undefined)]} />)
  expect(screen.getByText("Finished in 1 min 40 s")).toBeTruthy()
  expect(screen.getByText(/At least/).textContent).toBe("At least $0.20")
  expect(screen.getByText(/nobody reported when it started: “Step c”/)).toBeTruthy()
  fireEvent.click(bar(/Step b, started at 0:10, end not reported, cost not reported/))
  const detail = within(screen.getByRole("region", { name: "Step b" }))
  expect(detail.getByText(/Some time between 0:10 and 1:40, if it ended at all/)).toBeTruthy()
  expect(detail.getByText(/missing from the total/)).toBeTruthy()
})

test("a run without any cost does not say it was free", () => {
  render(<RunTimeline state="done" endedAt={at(10)} steps={[step("a", 0, 10, { cost: undefined })]} />)
  expect(screen.getByText("Cost not reported")).toBeTruthy()
  expect(screen.queryByText(/\$0/)).toBeNull()
})

test("opens a step, says what ran at the same time, and closes again", () => {
  render(<RunTimeline state="done" endedAt={at(50)} timeZone="UTC" steps={[step("a", 0, 30, { usualSeconds: 10 }), step("b", 10, 50, { after: ["a"] })]} />)
  fireEvent.click(bar(/Step a, .*slower than usual/))
  expect(bar(/Step a,/).getAttribute("aria-expanded")).toBe("true")
  const detail = within(screen.getByRole("region", { name: "Step a" }))
  expect(detail.getByText("“Step b”")).toBeTruthy()
  expect(detail.getByText(/at 14:00:00/)).toBeTruthy()
  fireEvent.click(detail.getByRole("button", { name: "Close details" }))
  expect(screen.queryByRole("region", { name: "Step a" })).toBeNull()
  expect(document.activeElement).toBe(screen.getByRole("region", { name: "Run timeline" }))
})

test("does not hide that a step without an end may have run at the same time", () => {
  render(<RunTimeline state="done" endedAt={at(50)} steps={[step("a", 0, 30), step("b", 10)]} />)
  fireEvent.click(bar(/Step a,/))
  expect(screen.getByText(/Nothing else for certain/).textContent).toMatch(/Maybe also “Step b”, which never reported an end/)
})

test("highlights one kind of step and fades the rest", () => {
  render(<RunTimeline state="done" endedAt={at(50)} steps={[step("a", 0, 30, { status: "failed" }), step("b", 10, 50)]} />)
  const failed = bar(/^Failed ?1$/)
  fireEvent.click(failed)
  expect(failed.getAttribute("aria-pressed")).toBe("true")
  expect(bar(/Step a/).closest("li")!.className).not.toContain("opacity-25")
  expect(bar(/Step b/).closest("li")!.className).toContain("opacity-25")
  fireEvent.click(failed)
  expect(bar(/Step b/).closest("li")!.className).not.toContain("opacity-25")
  expect(screen.queryByRole("button", { name: /^Slow/ })).toBeNull()
})

test("keeps time by itself while running, and stops when the run is over", () => {
  vi.useFakeTimers({ now: at(5) })
  const steps = [step("a", 0, undefined, { status: "running" })]
  const view = render(<RunTimeline state="running" steps={steps} />)
  expect(screen.getByText("Running for 5 s")).toBeTruthy()
  act(() => vi.advanceTimersByTime(4000))
  expect(screen.getByText("Running for 9 s")).toBeTruthy()
  view.rerender(<RunTimeline state="stopped" endedAt={at(9)} steps={steps} />)
  expect(vi.getTimerCount()).toBe(0)
  expect(screen.getByText("Stopped after 9 s")).toBeTruthy()
})
