import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { IncidentView, type IncidentViewProps } from "@/registry/default/components/incident-view"
import {
  formatDuration,
  incidentToText,
  isEffectOpen,
  placeRuns,
  readIncident,
  sortEvents,
  type Incident,
  type IncidentEffect,
} from "@/registry/default/lib/incident"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const at = (time: string) => `2026-12-26T${time}:00Z`
const now = new Date(at("12:00"))

const stopped: Incident = {
  title: "Charged twice",
  stops: [{ id: "run", label: "Retry run", detail: "By Lea", state: "stopped" }],
  effects: [{ id: "double", label: "Charged twice", state: "wrong", count: 3, items: [{ id: "1", label: "Priya" }] }],
  runs: [
    { id: "a", title: "Retry", agent: "Billing", startedAt: at("10:00"), endedAt: at("11:00") },
    { id: "b", title: "Answer", agent: "Support", startedAt: at("10:30"), endedAt: at("12:00") },
  ],
  events: [
    { id: "4", label: "Turned off", at: at("11:30"), kind: "stopped" },
    { id: "2", label: "Second charge", at: at("10:15"), runId: "a", kind: "wrong" },
    { id: "3", label: "Lea saw it", at: at("10:50"), kind: "noticed" },
    { id: "1", label: "Started", at: at("10:00"), runId: "a" },
    { id: "5", label: "First stop", at: at("11:00"), kind: "stopped" },
  ],
  cause: { text: "Took late for failed.", source: { title: "Provider log" } },
}

const setup = (incident: Incident = stopped, props: Partial<IncidentViewProps> = {}) =>
  render(<IncidentView incident={incident} timeZone="UTC" now={now} {...props} />)
const press = (name: string | RegExp) => act(async () => void fireEvent.click(screen.getByRole("button", { name })))
const closeButton = () => screen.getByRole("button", { name: /^Close/ }) as HTMLButtonElement
const withStop = (state: "running" | "unconfirmed"): Incident => ({
  ...stopped,
  stops: [...stopped.stops!, { id: "other", label: "Replies", state }],
})

test("counts as stopped only when every single thing is", () => {
  expect(readIncident(stopped).state).toBe("stopped")
  expect(readIncident(withStop("running")).state).toBe("running")
  expect(readIncident(withStop("unconfirmed")).state).toBe("unconfirmed")
  expect(readIncident({ ...stopped, stops: undefined }).state).toBe("unconfirmed")
  expect(readIncident({ ...stopped, stops: [] }).state).toBe("unconfirmed")
})

test("it is over when the last thing stopped, and has no end before that", () => {
  expect(readIncident(stopped).stopped?.id).toBe("4")
  expect(readIncident(withStop("running")).stopped).toBeUndefined()
  setup(withStop("running"))
  expect(screen.getByText("Not yet")).toBeTruthy()
})

test("shows how long it went unnoticed", () => {
  setup()
  expect(screen.getByText("after 35 min")).toBeTruthy()
  expect(screen.getByText("1 hr 15 min in total")).toBeTruthy()
  expect([20_000, 3_600_000, 200 * 3_600_000].map(formatDuration)).toEqual(["less than 1 min", "1 hr", "8 days"])
})

test("an effect the agent calls fixed stays open until a person checked it", () => {
  const effect: IncidentEffect = { id: "x", label: "Accounts", state: "fixed" }
  expect(isEffectOpen(effect)).toBe(true)
  expect(isEffectOpen({ ...effect, checkedBy: "Lea" })).toBe(false)
  expect(isEffectOpen({ ...effect, state: "wrong", checkedBy: "Lea" })).toBe(true)
  setup({ ...stopped, effects: [effect] })
  expect(screen.getByText(/says the agent. Nobody checked/)).toBeTruthy()
})

test("missing facts are said, never shown as fine", () => {
  setup({ title: "Broken", runs: [], events: [] })
  expect(screen.getByText(/no record of what was stopped/)).toBeTruthy()
  expect(screen.getByText(/no record of what was affected/)).toBeTruthy()
  expect(screen.getByText(/Nobody knows yet why/)).toBeTruthy()
  expect(screen.queryByText("Nothing was affected.")).toBeNull()
  expect(screen.getAllByText("Not known")).toHaveLength(2)
})

test("says when the list of names is shorter than the count, or when nobody counted", () => {
  const { rerender } = setup()
  expect(screen.getByText("2 more are not in this list.")).toBeTruthy()
  rerender(<IncidentView incident={{ ...stopped, effects: [{ ...stopped.effects![0]!, count: undefined }] }} />)
  expect(screen.getByText("Not counted")).toBeTruthy()
  expect(screen.getByText(/There may be more/)).toBeTruthy()
})

test("a failed stop is not shown as stopped and can be tried again", async () => {
  const onStop = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined)
  const { container } = setup(withStop("running"), { onStop })
  await press("Stop: Replies")
  expect(screen.getByText(/may still run/)).toBeTruthy()
  await press("Stop: Replies")
  expect(onStop).toHaveBeenCalledTimes(2)
  // Only new data from the server may say that it stopped.
  expect(container.querySelector("[data-slot=incident-view]")?.getAttribute("data-state")).toBe("running")
})

test("an action runs once while it is still in progress", async () => {
  const onStop = vi.fn(() => new Promise(() => {}))
  setup(withStop("running"), { onStop })
  await press("Stop: Replies")
  await press("Stop: Replies")
  expect(onStop).toHaveBeenCalledTimes(1)
})

test("a person settles an unknown effect either way", async () => {
  const onEffectChange = vi.fn()
  const effect: IncidentEffect = { id: "bank", label: "Bank transfers", state: "unknown" }
  setup({ ...stopped, effects: [effect] }, { onEffectChange })
  await press("Affected: Bank transfers")
  await press("Not affected: Bank transfers")
  expect(onEffectChange.mock.calls).toEqual([
    [effect, "wrong"],
    [effect, "unaffected"],
  ])
})

test("can't be closed while something may still run", () => {
  const { rerender } = setup(withStop("unconfirmed"), { onClose: vi.fn() })
  expect(closeButton().disabled).toBe(true)
  rerender(<IncidentView incident={stopped} onClose={vi.fn()} />)
  expect(closeButton().disabled).toBe(false)
})

test("closing hands over what is still open, and keeps saying so", async () => {
  const onClose = vi.fn()
  const { rerender } = setup(stopped, { onClose })
  await press("Close anyway")
  expect(onClose).toHaveBeenCalledWith({ effects: stopped.effects, causeKnown: true })
  rerender(<IncidentView incident={{ ...stopped, closed: { by: "Lea" } }} onClose={onClose} />)
  expect(screen.getByText("Closed by Lea")).toBeTruthy()
  expect(screen.getByText("1 thing still open")).toBeTruthy()
  expect(screen.queryByRole("button", { name: /^Close/ })).toBeNull()
})

test("folds plain steps away but never an unchecked one", async () => {
  const { container } = setup({ ...stopped, events: [...stopped.events, { id: "6", label: "Cancelled", checked: false }] })
  const steps = () => [...container.querySelectorAll<HTMLElement>("[data-slot=incident-event]")]
  expect(steps()).toHaveLength(5)
  expect(within(steps()[4]!).getByText("Time not known")).toBeTruthy()
  expect(screen.queryByText("Started")).toBeNull()
  await press("Show all 6 steps")
  expect(steps()).toHaveLength(6)
  expect(screen.getByText("Started")).toBeTruthy()
})

test("sorts by time, with unknown and unreadable times last", () => {
  const events = [{ id: "x", label: "" }, { id: "y", label: "", at: "soon" }, ...stopped.events]
  expect(sortEvents(events).map((event) => event.id)).toEqual(["1", "2", "3", "5", "4", "x", "y"])
})

test("places runs on one time line, from when they did harm", () => {
  const { lanes } = placeRuns(stopped, now)
  expect(lanes[0]!.bar).toEqual({ left: 0, right: 50, wrong: 12.5 })
  expect(lanes[1]!.bar).toEqual({ left: 25, right: 100, wrong: null })
  const odd = placeRuns(
    { ...stopped, runs: [{ ...stopped.runs[0]!, endedAt: undefined }, { ...stopped.runs[1]!, startedAt: "?" }] },
    now
  )
  expect(odd.lanes.map((lane) => [lane.end, lane.bar === null])).toEqual([
    ["unknown", false],
    ["recorded", true],
  ])
})

test("adds the date when it spans more than one day", () => {
  setup({ ...stopped, events: [...stopped.events, { id: "0", label: "Early", at: "2026-12-25T09:00:00Z", kind: "wrong" }] })
  expect(screen.getAllByText(/25 Dec/).length).toBeGreaterThan(0)
})

test("copies the whole incident, with what was not checked", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } })
  const incident: Incident = { ...stopped, events: [{ id: "c", label: "Cancelled", runId: "a", checked: false }], cause: { text: "A guess." } }
  setup(incident)
  await press("Copy")
  expect(writeText).toHaveBeenCalledWith(incidentToText(incident, "UTC"))
  expect(incidentToText(incident, "UTC")).toBe(
    [
      "Charged twice",
      "Stopped\n- Retry run (By Lea): Stopped",
      "Affected\n- Charged twice, 3: Not fixed yet",
      "What happened\n- Time not known Cancelled [Retry] [NOT CHECKED]",
      "Why\n- A guess. [NOT CHECKED]",
    ].join("\n\n")
  )
})
