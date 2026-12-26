import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { LiveLanes } from "@/registry/default/components/live-lanes"
import { checkState, isHandoffChecked, readLanes, type Lane, type LaneStep, type LaneWait } from "@/registry/default/lib/live-lanes"

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const now = new Date("2026-12-26T14:00:00Z")
const ago = (seconds: number) => now.getTime() - seconds * 1000
const step = (id: string, from: number, to?: number, extra: Partial<LaneStep> = {}): LaneStep => ({
  type: "step", id, label: `Step ${id}`, startedAt: ago(from), endedAt: to === undefined ? undefined : ago(to), ...extra,
})
const wait = (id: string, on: LaneWait["on"], from: number, extra: Partial<LaneWait> = {}): LaneWait => ({
  type: "wait", id, on, reason: `Reason ${id}`, startedAt: ago(from), ...extra,
})
const lane = (id: string, spans: Lane["spans"], extra: Partial<Lane> = {}): Lane => ({ id, name: id.toUpperCase(), spans, ...extra })
const read = (lanes: Lane[], options = {}) => new Map(readLanes(lanes, { now, ...options }).map((view) => [view.lane.id, view]))

test("a busy agent works, and one that says nothing has gone quiet", () => {
  const views = read([
    lane("a", [step("1", 300)], { signals: [ago(3)] }),
    lane("b", [step("2", 300)], { signals: [ago(150)] }),
    lane("c", [step("3", 300)], { signals: [ago(150)], quietLimit: 200 }),
  ])
  expect(views.get("a")!.state.kind).toBe("working")
  expect(views.get("b")!.state).toMatchObject({ kind: "quiet", limit: 120, since: new Date(ago(150)) })
  expect(views.get("c")!.state.kind).toBe("working")
})

test("silence of the server is not blamed on the agent", () => {
  const quiet = [lane("a", [step("1", 300)], { signals: [ago(205)] })]
  expect(read(quiet, { updatedAt: ago(200) }).get("a")!.state.kind).toBe("working")
  expect(read(quiet).get("a")!.state.kind).toBe("quiet")
})

test("a wait is followed to the agent that needs a look, and shows everyone it holds up", () => {
  const views = read([
    lane("a", [wait("1", { agent: "b" }, 5)]),
    lane("b", [wait("2", { agent: "c" }, 9)]),
    lane("c", [wait("3", "you", 20)]),
  ])
  expect(views.get("a")!.state).toMatchObject({ kind: "waiting", on: { id: "b" }, root: { id: "c" }, trouble: "needs-you" })
  expect(views.get("c")!.holdsUp.map(({ id }) => id)).toEqual(["a", "b"])
})

test("finds agents that wait for each other, for themselves, or for nobody", () => {
  const views = read([
    lane("a", [wait("1", { agent: "b" }, 5)]),
    lane("b", [wait("2", { agent: "a" }, 5)]),
    lane("c", [wait("3", { agent: "c" }, 5)]),
    lane("d", [wait("4", { agent: "missing" }, 5)]),
    lane("e", [wait("5", { thing: "the bank" }, 5)]),
  ])
  const trouble = (id: string) => (views.get(id)!.state as { trouble: string | null }).trouble
  expect(["a", "b", "c", "d", "e"].map(trouble)).toEqual(["circle", "circle", "circle", "gone", null])
})

test("the newest open entry counts, and broken dates are ignored", () => {
  const views = read([
    lane("a", [step("1", 90), wait("2", "you", 10), step("3", 0, undefined, { startedAt: "soon" })]),
    lane("b", [step("4", 30, 10)]),
    lane("c", [], { finished: true }),
  ])
  expect(views.get("a")!.state.kind).toBe("needs-you")
  expect(views.get("b")!.state.kind).toBe("idle")
  expect(views.get("c")!.state.kind).toBe("finished")
})

test("only a check by someone else counts", () => {
  const maker = lane("a", [])
  const checked = (check: LaneStep["check"]) => checkState(step("1", 9, 1, { check }), maker)
  expect(checked(undefined)).toBe("unchecked")
  expect(checked({ by: "a" })).toBe("self-checked")
  expect(checked({ by: "A" })).toBe("self-checked")
  expect(checked({ by: "b" })).toBe("checked")
  expect(checked({ by: "b", passed: false })).toBe("problem")
  expect(checked("not-needed")).toBe("not-needed")
  expect(checkState(step("1", 9), maker)).toBe("running")
})

test("a handover without a known step is not checked", () => {
  const lanes = [lane("a", [step("1", 9, 1, { check: { by: "b" } }), step("2", 9, 1)]), lane("b", [])]
  const handoff = (made?: string) => isHandoffChecked({ id: "h", from: "a", to: "b", label: "x", at: ago(1), step: made }, lanes)
  expect([handoff("1"), handoff("2"), handoff("9"), handoff()]).toEqual([true, false, false, false])
})

const team = [
  lane("a", [step("1", 60, 40), step("2", 39)], { signals: [ago(2)] }),
  lane("b", [wait("3", { agent: "a" }, 12)]),
  lane("c", [wait("4", "you", 28, { yes: "Raise it", no: "Keep it" })]),
  lane("d", [step("5", 400)], { signals: [ago(130)] }),
]
const row = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name}\\b`) }).closest("li")!

test("says everything in words", () => {
  render(<LiveLanes lanes={team} now={now} />)
  expect(row("A").textContent).toContain("Holds up B")
  expect(row("A").textContent).toContain("Finished last: Step 1, nobody checked it.")
  expect(row("B").textContent).toContain("Waits for A")
  expect(row("B").textContent).toContain("Reason 3, 12s")
  expect(row("C").textContent).toContain("Waits for you, 28s")
  expect(row("D").textContent).toContain("Nothing heard for 2 min")
  expect(screen.getByText(/1 waiting for you, 1 gone quiet, 1 step not checked/)).toBeTruthy()
  expect(screen.getByRole("status").textContent).toBe("C needs you: Reason 4 D has gone quiet.")
  expect(screen.queryByRole("button", { name: /Raise it/ })).toBeNull()
})

test("busy and quiet lanes are drawn differently, and a wait is linked to its cause", () => {
  const { container } = render(<LiveLanes lanes={team} now={now} />)
  expect(row("A").querySelector('[data-slot="live-lanes-bar"][data-state="working"]')).not.toBeNull()
  expect(row("D").querySelector('[data-slot="live-lanes-bar"][data-state="quiet"]')).not.toBeNull()
  expect(container.querySelectorAll('[data-slot="live-lanes-link"]')).toHaveLength(1)
})

test("an answer is sent once, and stays marked as sent until the lane goes on", async () => {
  let finish!: () => void
  const onAnswer = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)))
  render(<LiveLanes lanes={team} now={now} onAnswer={onAnswer} />)
  const yes = within(row("C")).getByRole("button", { name: "Raise it, C" })
  fireEvent.click(yes)
  fireEvent.click(yes)
  expect(onAnswer).toHaveBeenCalledTimes(1)
  expect(onAnswer).toHaveBeenCalledWith(team[2], team[2]!.spans[0], true)
  await act(async () => finish())
  expect(row("C").textContent).toContain("Sent. C has not picked it up yet.")
  fireEvent.click(within(row("C")).getByRole("button", { name: "Keep it, C" }))
  expect(onAnswer).toHaveBeenCalledTimes(1)
})

test("a failed answer can be sent again", async () => {
  const onAnswer = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined)
  render(<LiveLanes lanes={team} now={now} onAnswer={onAnswer} />)
  const no = within(row("C")).getByRole("button", { name: "Keep it, C" })
  await act(async () => void fireEvent.click(no))
  expect(row("C").textContent).toContain("may not have arrived")
  await act(async () => void fireEvent.click(no))
  expect(onAnswer).toHaveBeenCalledTimes(2)
})

test("keyboard focus stays in the lane when the buttons go away", () => {
  const view = render(<LiveLanes lanes={team} now={now} onAnswer={() => {}} />)
  within(row("C")).getByRole("button", { name: "Raise it, C" }).focus()
  view.rerender(<LiveLanes lanes={team.map((item) => (item.id === "c" ? lane("c", [step("6", 1)]) : item))} now={now} onAnswer={() => {}} />)
  expect(document.activeElement).toBe(within(row("C")).getByRole("button", { name: /^C\b/ }))
})

test("the log keeps every step nobody checked, also when it is long", () => {
  const old = step("old", 900, 890)
  const many = Array.from({ length: 12 }, (_, index) => step(`n${index}`, 100 - index * 5, 97 - index * 5, { check: "not-needed" }))
  const onOpenStep = vi.fn()
  render(<LiveLanes lanes={[lane("a", [old, ...many])]} now={now} onOpenStep={onOpenStep} />)
  const button = screen.getByRole("button", { name: /^A\b/ })
  expect(button.getAttribute("aria-expanded")).toBe("false")
  fireEvent.click(button)
  const list = screen.getByRole("list", { name: "What A did, newest first" })
  expect(within(list).getAllByRole("listitem")).toHaveLength(7)
  fireEvent.click(within(list).getByRole("button", { name: /at Step old$/ }))
  expect(onOpenStep).toHaveBeenCalledWith(expect.objectContaining({ id: "a" }), old)
  fireEvent.click(screen.getByRole("button", { name: "Show 6 more" }))
  expect(within(list).getAllByRole("listitem")).toHaveLength(13)
})

test("the log names who checked, and what was handed over", () => {
  const lanes = [lane("a", [step("1", 60, 40, { check: { by: "b" } })]), lane("b", [])]
  render(<LiveLanes lanes={lanes} now={now} handoffs={[{ id: "h", from: "a", to: "b", label: "8 photos", at: ago(39), step: "1" }]} />)
  fireEvent.click(screen.getByRole("button", { name: /^A\b/ }))
  expect(row("A").textContent).toContain("checked by B")
  expect(row("A").textContent).toContain("Gave 8 photos to B")
  fireEvent.click(screen.getByRole("button", { name: /^B\b/ }))
  expect(row("B").textContent).toContain("Got 8 photos from A")
})

test("without news it says so, and does not call agents quiet", () => {
  render(<LiveLanes lanes={team.slice(0, 1)} now={now} updatedAt={ago(50)} />)
  expect(screen.getByText(/No news for 50s/)).toBeTruthy()
  expect(screen.getByRole("status").textContent).toContain("No news from the server.")
  expect(row("A").querySelector('[data-state="quiet"]')).toBeNull()
})

test("pausing holds the picture still, while the words go on", () => {
  vi.useFakeTimers({ now })
  const { container } = render(<LiveLanes lanes={team} />)
  const moved = () => container.querySelector<HTMLElement>("[data-track] [data-slide]")!.style.transform
  const before = moved()
  act(() => void vi.advanceTimersByTime(3000))
  const later = moved()
  expect(later).not.toBe(before)
  fireEvent.click(screen.getByRole("button", { name: "Pause picture" }))
  const held = moved()
  act(() => void vi.advanceTimersByTime(4000))
  expect(moved()).toBe(held)
  expect(row("C").textContent).toContain("Waits for you, 35s")
  expect(screen.getByText(/The picture is paused, 4s behind/)).toBeTruthy()
  fireEvent.click(screen.getByRole("button", { name: "Follow live" }))
  expect(moved()).not.toBe(held)
})

test("with less motion, the lanes only move on every five seconds", () => {
  vi.useFakeTimers({ now })
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
  const { container } = render(<LiveLanes lanes={team} />)
  const moved = () => container.querySelector<HTMLElement>("[data-track] [data-slide]")!.style.transform
  const before = moved()
  act(() => void vi.advanceTimersByTime(4000))
  expect(moved()).toBe(before)
  act(() => void vi.advanceTimersByTime(1100))
  expect(moved()).not.toBe(before)
})

test("no agents", () => {
  render(<LiveLanes lanes={[]} now={now} />)
  expect(screen.getByText("No agent is running.")).toBeTruthy()
})
