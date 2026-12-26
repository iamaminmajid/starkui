import { useState } from "react"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { RunHistory } from "@/registry/default/components/run-history"
import { groupByDay, searchRuns, summarizeRuns, whyUnchecked, type PastRun } from "@/registry/default/lib/run-history"

afterEach(cleanup)

const now = new Date("2026-12-26T12:00:00Z")
const run = (id: string, extra: Partial<PastRun> = {}): PastRun => ({
  id,
  title: `Run ${id}`,
  agent: "Support",
  startedAt: "2026-12-26T09:00:00Z",
  outcome: "done",
  cost: 1,
  approval: { type: "person", name: "Lea" },
  ...extra,
})
const row = (name: RegExp) => screen.getByRole("button", { name, expanded: false })
const show = (name: RegExp) => fireEvent.click(screen.getByRole("radio", { name }))

test("a missing cost is reported, not counted as zero", () => {
  const runs = [run("a", { cost: 0 }), run("b", { cost: undefined }), run("c", { cost: NaN }), run("d", { cost: 2.5 })]
  expect(summarizeRuns(runs)).toMatchObject({ cost: 2.5, unknownCost: 2 })
  render(<RunHistory runs={runs} now={now} />)
  expect(screen.getByText(/The cost of 2 runs is not known/)).toBeTruthy()
})

test("says why a run still needs a look", () => {
  expect(whyUnchecked(run("a"))).toEqual([])
  expect(whyUnchecked(run("a", { approval: undefined }))).toEqual(["No approval was recorded"])
  expect(whyUnchecked(run("a", { outcome: "unconfirmed" }))).toEqual(["Nobody knows if this worked"])
  const openPoints = [{ id: "1", label: "Stock" }, { id: "2", label: "Price", checkedBy: "Lea" }]
  expect(whyUnchecked(run("a", { openPoints }))).toEqual(["Stock"])
})

test("a cost below one cent does not look free", () => {
  render(<RunHistory runs={[run("a", { cost: 0.004 })]} now={now} />)
  expect(row(/Run a.*<\$0\.01/)).toBeTruthy()
})

test("an unconfirmed run also counts its other open points", () => {
  render(<RunHistory runs={[run("a", { outcome: "unconfirmed", approval: undefined })]} now={now} />)
  expect(row(/Not confirmed, 1 not checked/)).toBeTruthy()
})

test("groups by calendar day in the given time zone, newest first", () => {
  const runs = [
    run("old", { startedAt: "2025-12-01T12:00:00Z" }),
    run("broken", { startedAt: "not a date" }),
    run("late", { startedAt: "2026-12-25T23:30:00Z" }),
    run("before", { startedAt: "2026-12-25T10:00:00Z" }),
  ]
  const labels = (timeZone: string) => groupByDay(runs, now, timeZone).map((day) => [day.label, day.runs.map((r) => r.id)])
  expect(labels("Europe/Berlin").slice(0, 2)).toEqual([["Today", ["late"]], ["Yesterday", ["before"]]])
  expect(labels("UTC")[0]).toEqual(["Yesterday", ["late", "before"]])
  expect(labels("UTC")[1]![0]).toContain("2025")
  expect(labels("UTC")[2]).toEqual(["Date not known", ["broken"]])
})

test("yesterday is right across a clock change", () => {
  const runs = [run("a", { startedAt: "2026-10-24T22:30:00Z" })]
  // Berlin: 25 October has 25 hours. Late that evening, 24 hours ago is still the same day.
  expect(groupByDay(runs, new Date("2026-10-25T22:45:00Z"), "Europe/Berlin")[0]!.label).toBe("Today")
  expect(groupByDay(runs, new Date("2026-10-26T22:45:00Z"), "Europe/Berlin")[0]!.label).toBe("Yesterday")
})

test("searches the person who decided, and needs every word", () => {
  const runs = [run("a", { title: "Refund Mira" }), run("b", { title: "Refund Tom", approval: { type: "person", name: "Jonas" } })]
  expect(searchRuns(runs, "refund jonas").map((r) => r.id)).toEqual(["b"])
  expect(searchRuns(runs, "  ")).toHaveLength(2)
})

test("shows who approved, who rejected, and when nothing was recorded", () => {
  render(
    <RunHistory
      now={now}
      timeZone="UTC"
      runs={[
        run("a", { approval: { type: "person", name: "Lea", at: "2026-12-26T09:05:00Z" } }),
        run("b", { outcome: "rejected", approval: { type: "person", name: "Jonas" } }),
        run("c", { approval: undefined }),
      ]}
    />
  )
  fireEvent.click(row(/Run a/))
  expect(screen.getByText("Lea, 26 Dec, 09:05")).toBeTruthy()
  fireEvent.click(row(/Run b/))
  expect(screen.getByText("Jonas, time not recorded")).toBeTruthy()
  expect(row(/Run a.*Approved by Lea/)).toBeTruthy()
  expect(row(/Run c.*1 not checked.*No approval recorded/)).toBeTruthy()
})

function Screen({ onSave }: { onSave: () => Promise<void> }) {
  const [runs, setRuns] = useState([run("a", { openPoints: [{ id: "1", label: "Stock" }] }), run("b", { outcome: "failed" })])
  return (
    <RunHistory
      runs={runs}
      now={now}
      onCheckedChange={async (target, point, checked) => {
        await onSave()
        setRuns((all) =>
          all.map((r) => (r.id === target.id ? { ...r, openPoints: [{ ...point, checkedBy: checked ? "you" : undefined }] } : r))
        )
      }}
    />
  )
}

test("marks a point as checked, keeps the run in view, and can undo it", async () => {
  render(<Screen onSave={async () => {}} />)
  show(/Not checked/)
  expect(screen.queryByText("Run b")).toBeNull()
  fireEvent.click(row(/Run a/))
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Mark as checked: Stock" })))
  expect(screen.getByText("Checked by you")).toBeTruthy()
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Undo check: Stock" })))
  expect(screen.getByRole("button", { name: "Mark as checked: Stock" })).toBeTruthy()
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Mark as checked: Stock" })))
  show(/Failed/)
  show(/Not checked/)
  expect(screen.getByText("Nothing left to check in these runs.")).toBeTruthy()
})

test("a check that was not saved stays open", async () => {
  render(<Screen onSave={() => Promise.reject(new Error("offline"))} />)
  fireEvent.click(row(/Run a/))
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Mark as checked: Stock" })))
  expect(screen.getByText("Not saved. Try again.")).toBeTruthy()
  expect(screen.getByRole("button", { name: "Mark as checked: Stock" })).toBeTruthy()
})

test("says that totals are not complete while older runs exist", async () => {
  const onLoadOlder = vi.fn().mockRejectedValue(new Error("offline"))
  const { rerender } = render(<RunHistory runs={[run("a")]} now={now} onLoadOlder={onLoadOlder} />)
  expect(screen.getByText(/1 run loaded so far/)).toBeTruthy()
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Load older runs" })))
  expect(screen.getByText("Could not load them. Try again.")).toBeTruthy()
  rerender(<RunHistory runs={[run("a")]} now={now} />)
  expect(screen.queryByText(/so far/)).toBeNull()
})
