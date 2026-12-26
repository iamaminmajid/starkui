import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { AwayRecap, type AwayRecapProps } from "@/registry/default/components/away-recap"
import { buildRecap, describeRange, describeSpan, gapsWhileAway, shortTime, uncheckedPoints, type RecapItem } from "@/registry/default/lib/away-recap"

afterEach(cleanup)

const since = new Date("2026-12-25T18:00:00Z")
const until = new Date("2026-12-26T08:00:00Z")
const item = (id: string, extra: Partial<RecapItem> = {}): RecapItem => ({
  id,
  title: `Task ${id}`,
  outcome: "done",
  at: "2026-12-26T02:00:00Z",
  unchecked: [],
  ...extra,
})
const ids = (items: RecapItem[]) => items.map((entry) => entry.id)
const show = (props: Partial<AwayRecapProps> = {}) =>
  render(<AwayRecap items={[]} since={since} until={until} now={until} timeZone="UTC" {...props} />)

test("drops what the person already saw, but keeps what still needs them", () => {
  const before = { at: "2026-12-25T10:00:00Z" }
  const recap = buildRecap(
    [
      item("old", before),
      item("old-failed", { ...before, outcome: "failed" }),
      item("old-ask", { ...before, outcome: "needs-you" }),
      item("old-unconfirmed", { ...before, outcome: "unconfirmed" }),
      item("new"),
      item("no-time", { at: "broken" }),
    ],
    since,
    until
  )
  expect(ids(recap.needsYou)).toEqual(["old-ask", "old-unconfirmed"])
  expect(recap.failed).toEqual([])
  expect(ids(recap.done)).toEqual(["no-time", "new"])
})

test("sorts what needs a person by deadline, then by the longest wait", () => {
  const ask = (id: string, extra: Partial<RecapItem>) => item(id, { outcome: "needs-you", ...extra })
  const recap = buildRecap(
    [
      ask("none-new", { at: "2026-12-26T07:00:00Z" }),
      ask("none-old", { at: "2026-12-26T01:00:00Z" }),
      ask("later", { deadline: "2026-12-27T08:00:00Z" }),
      ask("unclear", { deadline: "soon" }),
      ask("passed", { deadline: "2026-12-26T06:00:00Z" }),
    ],
    since,
    until
  )
  expect(ids(recap.needsYou)).toEqual(["passed", "unclear", "later", "none-old", "none-new"])
})

test("work that does not say what it checked is not counted as checked", () => {
  const silent = item("a", { unchecked: undefined as unknown as string[] })
  expect(uncheckedPoints(silent)).toHaveLength(1)
  expect(ids(buildRecap([silent], since, until).doneUnchecked)).toEqual(["a"])
})

test("cuts gaps to the time away", () => {
  const gaps = gapsWhileAway(
    [
      { from: "2026-12-26T07:00:00Z" },
      { from: "2026-12-25T10:00:00Z", to: "2026-12-25T19:00:00Z" },
      { from: "2026-12-24T10:00:00Z", to: "2026-12-24T12:00:00Z" },
    ],
    since,
    until
  )
  expect(gaps.map((gap) => [gap.from.toISOString(), gap.to.toISOString(), gap.open])).toEqual([
    [since.toISOString(), "2026-12-25T19:00:00.000Z", false],
    ["2026-12-26T07:00:00.000Z", until.toISOString(), true],
  ])
})

test("writes times with only the date that is needed", () => {
  expect(shortTime(new Date("2026-12-26T02:05:00Z"), until, "UTC")).toBe("02:05")
  expect(shortTime(new Date("2026-12-25T23:30:00Z"), until, "Europe/Berlin")).toBe("00:30")
  expect(shortTime(since, until, "UTC")).toBe("Fri 18:00")
  expect(shortTime(new Date("2026-12-03T18:00:00Z"), until, "UTC")).toBe("3 Dec 18:00")
  expect(describeSpan(since, until)).toBe("14 hr")
  expect(describeRange(since, new Date("2026-12-25T19:10:00Z"), until, "UTC")).toBe("Fri 18:00 to 19:10")
  expect(describeRange(since, new Date("2026-12-26T01:10:00Z"), until, "UTC")).toBe("Fri 18:00 to 01:10")
})

test("sums up the time away", () => {
  show({
    items: [
      item("ask", { outcome: "needs-you", deadline: "2026-12-26T06:00:00Z" }),
      item("lost", { outcome: "unconfirmed" }),
      item("bad", { outcome: "failed", result: "The page was blocked." }),
      item("half", { unchecked: ["the price"] }),
      item("good"),
    ],
  })
  expect(screen.getByText("You were away for 14 hr")).toBeTruthy()
  expect(screen.getByRole("heading", { name: "2 things need you." })).toBeTruthy()
  expect(screen.getByText("1 of them not fully checked")).toBeTruthy()
  expect(screen.getByText("Deadline passed 06:00")).toBeTruthy()
  expect(within(screen.getByRole("region", { name: "Needs you" })).getByText(/Nobody knows if this worked/)).toBeTruthy()
  expect(screen.getByText("Not checked:").parentElement?.textContent).toBe("Not checked: the price")
  // Finished work stays folded, so the recap stays short.
  expect(screen.queryByText("Task good")).toBeNull()
  fireEvent.click(screen.getByRole("button", { name: "1 more done, with nothing left to check" }))
  expect(screen.getByText("Task good")).toBeTruthy()
})

test("a gap means it can’t promise that nothing needs you", () => {
  show()
  expect(screen.getByRole("heading", { name: "Nothing needs you." })).toBeTruthy()
  cleanup()
  show({ gaps: [{ from: "2026-12-26T01:00:00Z", to: "2026-12-26T02:15:00Z", reason: "The server was down." }] })
  expect(screen.getByRole("heading", { name: "Nothing that was recorded needs you." })).toBeTruthy()
  expect(screen.getByText("Nothing was recorded from 01:00 to 02:15.")).toBeTruthy()
})

test("says so when it is not known when the person left", () => {
  const { container } = show({ since: null, items: [item("a")] })
  expect(screen.getByText(/not known when you were last here/)).toBeTruthy()
  expect(container.querySelector("[data-slot=away-recap-timeline]")).toBeNull()
})

test("leads to the item, the inbox, the history and the board", () => {
  const calls = { onOpenItem: vi.fn(), onOpenNeedsYou: vi.fn(), onOpenHistory: vi.fn(), onOpenWorking: vi.fn() }
  const ask = item("ask", { outcome: "needs-you" })
  show({ ...calls, items: [ask, item("a")], working: 2 })
  fireEvent.click(screen.getByRole("button", { name: /Task ask/ }))
  fireEvent.click(screen.getByRole("button", { name: "Open all" }))
  fireEvent.click(screen.getByRole("button", { name: "Run history" }))
  fireEvent.click(screen.getByRole("button", { name: "Watch" }))
  expect(calls.onOpenItem).toHaveBeenCalledWith(ask)
  for (const call of Object.values(calls)) expect(call).toHaveBeenCalledTimes(1)
})

test("caught up passes the time of the recap, and a newer recap opens again", async () => {
  const onCaughtUp = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined)
  const props = { items: [item("ask", { outcome: "needs-you" })], since, now: new Date("2026-12-26T08:20:00Z"), timeZone: "UTC", onCaughtUp }
  const { rerender } = render(<AwayRecap {...props} until={until} />)
  const click = () => act(async () => void fireEvent.click(screen.getByRole("button", { name: /caught up/ })))
  await click()
  expect(screen.getByText("Not saved. Try again.")).toBeTruthy()
  await click()
  expect(onCaughtUp).toHaveBeenLastCalledWith(until)
  expect(screen.getByText("Caught up to 08:00.")).toBeTruthy()
  expect(screen.getByText(/1 thing still needs you/)).toBeTruthy()
  rerender(<AwayRecap {...props} until={new Date("2026-12-26T08:20:00Z")} />)
  expect(screen.getByRole("heading", { name: "1 thing needs you." })).toBeTruthy()
})
