import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import SelfBuildingDashboardDemo from "@/demo/self-building-dashboard/demo"
import { asks, datasets as trains, trainAgent } from "@/demo/self-building-dashboard/night-trains"
import { dashboardTools, describeData, eventFromCall, type BuildRequest } from "@/registry/default/lib/self-building-dashboard/agent-tools"
import { arrange, closestFree, fitSize, nextFree, overlaps, sizeForLead, stack, type Item, type Place } from "@/registry/default/lib/self-building-dashboard/arrange"
import { applyEvent, editPieces, noChanges, type BuildEvent, type Dashboard, type Version } from "@/registry/default/lib/self-building-dashboard/dashboard"
import { calculate, fits, queryInWords, readDay, valueBefore, type Dataset, type Query, type Row } from "@/registry/default/lib/self-building-dashboard/data"
import { leadOf, readNote, readPiece, standingOf, workOut, type Piece } from "@/registry/default/lib/self-building-dashboard/pieces"
import { SelfBuildingDashboard } from "@/registry/default/components/self-building-dashboard"
import type { Build } from "@/registry/default/lib/self-building-dashboard/use-builder"

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const row = (date: string | null, city: string | null, amount: number | null): Row => ({ date, city, amount })
const orders: Dataset = {
  id: "orders",
  one: "order",
  many: "orders",
  until: "2026-12-16",
  fields: [
    { id: "date", label: "date", type: "date" },
    { id: "city", label: "city", type: "text" },
    { id: "amount", label: "amount", type: "number" },
  ],
  // 2026-12-07 is a Monday, and 2026-12-16 a Wednesday.
  rows: [row("2026-11-25", "Oslo", 7), row("2026-12-07", "Oslo", 10), row("2026-12-08T23:59:00-11:00", "Bergen", 30), row("2026-12-15", "Oslo", 20), row("2026-12-15", null, 5), row("2026-12-16", "Oslo", null)],
}
const sum: Query = { data: "orders", measure: { how: "sum", field: "amount" } }
const total: Piece = { id: "total", title: "Total", view: "number", size: { w: 3, h: 3 }, query: sum }
const cities: Piece = { id: "cities", title: "Per city", view: "bars", size: { w: 6, h: 5 }, query: { ...sum, by: { field: "city" } } }
const guess: Piece = { id: "guess", title: "Market", view: "number", size: { w: 3, h: 3 }, said: { value: 900, from: "a report" } }

const flush = (ms = 0) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
const button = (name: string | RegExp) => screen.getByRole("button", { name })
const card = (id: string) => document.querySelector<HTMLElement>(`[data-piece="${id}"]`)!

// ---- Calculating ----

test("adds up, and keeps the rows it could not count", () => {
  const result = calculate(orders, { ...sum, by: { field: "city" } })
  expect(result.value).toBe(72)
  expect(result.groups.map(({ label, value }) => [label, value])).toEqual([["Oslo", 37], ["Bergen", 30], ["No city", 5]])
  expect(result.gaps.map(({ field, why, rows }) => [field.id, why, rows])).toEqual([["amount", "value", [5]], ["city", "group", [4]]])
})

test("a filter on an empty field is unknown, not a no", () => {
  expect(fits({ city: null }, { field: "city", op: "is", value: "Oslo" })).toBeNull()
  expect(fits({ amount: 5 }, { field: "amount", op: "above", value: 5 })).toBe(false)
  expect(fits({ date: "2026-12-07" }, { field: "date", op: "above", value: "2026-12-01" })).toBe(true)
  const result = calculate(orders, { measure: { how: "count" }, where: [{ field: "city", op: "is", value: ["Oslo"] }] })
  expect([result.value, result.gaps[0]!.why, result.gaps[0]!.rows]).toEqual([4, "filter", [4]])
})

test("averages, shares and ratios leave out what is missing", () => {
  expect(calculate(orders, { measure: { how: "average", field: "amount" } }).value).toBeCloseTo(72 / 5)
  expect(calculate(orders, { measure: { how: "share", where: [{ field: "city", op: "is", value: "Oslo" }] } }).value).toBeCloseTo(4 / 5)
  expect(calculate(orders, { measure: { how: "ratio", field: "amount", per: "amount" } }).value).toBe(1)
  expect(calculate({ ...orders, rows: [] }, { measure: { how: "average", field: "amount" } }).value).toBeNull()
  // All values missing is not the same as zero.
  expect(calculate({ ...orders, rows: [orders.rows[5]!] }, sum).value).toBeNull()
})

test("reads days as written and marks weeks that are not complete", () => {
  expect(readDay("2026-02-31")).toBeNull()
  const { groups } = calculate(orders, { ...sum, by: { field: "date", step: "week" }, period: { field: "date", days: 22 } })
  expect(groups.map(({ key, value, partial }) => [key, value, partial ?? false])).toEqual([
    ["2026-11-23", 7, true],
    ["2026-11-30", 0, false],
    ["2026-12-07", 40, false],
    ["2026-12-14", 25, true],
  ])
})

test("compares with the period before only if the rows go back that far", () => {
  const query: Query = { ...sum, period: { field: "date", days: 12 } }
  expect(calculate(orders, query).value).toBe(65)
  expect(valueBefore(orders, query)).toBeNull()
  expect(valueBefore({ ...orders, rows: [...orders.rows, row("2026-11-01", "Oslo", 1)] }, query)).toBe(7)
})

test("small groups are put together, not dropped", () => {
  const rows = ["a", "b", "c", "d", "e"].map((city, index) => row("2026-12-01", city, 10 - index))
  const { groups } = calculate({ ...orders, rows }, { ...sum, by: { field: "city" }, limit: 2 })
  expect(groups.map(({ label, value }) => [label, value])).toEqual([["a", 10], ["b", 9], ["3 others", 21]])
})

test("says in words what it calculates", () => {
  expect(queryInWords(orders, { ...sum, by: { field: "date", step: "week" }, period: { field: "date", days: 30 }, where: [{ field: "city", op: "not", value: "Oslo" }] })).toBe("Total amount per week, last 30 days, only where city is not Oslo")
})

// ---- Reading what the agent sends ----

test("refuses pieces that don't exist, and says why", () => {
  const problem = (piece: unknown) => (readPiece(piece, [orders]) as { problem?: string }).problem
  expect(problem({ ...total, query: { ...sum, measure: { how: "sum", field: "profit" } } })).toBe("The orders have no field called “profit”.")
  expect(problem({ ...total, query: { ...sum, measure: { how: "sum", field: "city" } } })).toBe("“city” is not a number.")
  expect(problem({ ...total, view: "pie" })).toBe("There is no view called “pie”.")
  expect(problem({ ...cities, view: "line" })).toBe("A line needs days, weeks or months.")
  expect(problem({ ...total, id: "note", view: "note", text: "It is {x}" })).toContain("“x”")
  for (const broken of [null, 7, "x", [], {}, { ...total, query: null }, { ...total, query: { data: "orders", measure: "sum" } }]) expect(problem(broken)).toBeTruthy()
  // Unknown keys never get through, and neither do impossible sizes.
  expect(readPiece({ ...total, pin: { x: 0 }, html: "<b>", size: { w: 99, h: -4 } }, [orders])).toEqual({ piece: { ...total, size: { w: 12, h: 2 } } })
})

test("finds the numbers an agent wrote itself", () => {
  expect(readNote("Up {a} to €1,200 or 5% in room B12.").filter((part) => part.type !== "text")).toEqual([{ type: "value", name: "a" }, { type: "loose", text: "€1,200" }, { type: "loose", text: "5%" }])
})

test("a check only counts for the numbers a person saw", () => {
  expect(standingOf(workOut({ ...total, query: { ...sum, where: [{ field: "amount", op: "below", value: 8 }] } }, [{ ...orders, rows: orders.rows.slice(0, 2) }]), undefined)).toBe("calculated")
  const seen = workOut(guess, [orders])
  expect(seen.doubts[0]!.text).toContain("it isn’t in your data")
  expect(standingOf(seen, undefined)).toBe("unchecked")
  const check = { seen: workOut(total, [orders]).seen, at: "" }
  expect(standingOf(workOut(total, [orders]), check)).toBe("checked")
  expect(standingOf(workOut(total, [{ ...orders, rows: [...orders.rows, row("2026-12-16", "Oslo", 1)] }]), check)).toBe("unchecked")
  expect(standingOf(workOut(total, [orders], { only: { field: "city", op: "is", value: "Oslo" } }), check)).toBe("unchecked")
  expect(workOut(total, [{ ...orders, total: 50 }]).doubts.at(-1)!.text).toBe("Only 6 of 50 orders are loaded.")
  expect(workOut(total, []).doubts[0]!.text).toBe("The data for this piece is gone.")
})

// ---- Places ----

test("pinned pieces keep their place, and nothing ever overlaps", () => {
  let seed = 7
  const random = (n: number) => (seed = (seed * 16807) % 2147483647) % n
  for (let round = 0; round < 150; round++) {
    const pins: Place[] = []
    const items: Item[] = Array.from({ length: 2 + random(9) }, (_, index) => {
      const size = { w: 2 + random(11), h: 2 + random(5) }
      const pin = random(3) === 0 ? closestFree({ x: random(12), y: random(14), ...size }, pins) : undefined
      if (pin) pins.push(pin)
      return { id: `${index}`, size, pin }
    })
    for (const grow of [true, false]) {
      const places = arrange(items, grow)
      const all = [...places.values()]
      for (const { id, pin } of items) if (pin) expect(places.get(id)).toEqual(pin)
      all.forEach((a, index) => {
        expect(a.x >= 0 && a.y >= 0 && a.x + a.w <= 12).toBe(true)
        all.slice(index + 1).forEach((b) => expect(overlaps(a, b)).toBe(false))
      })
      expect(arrange(items, grow)).toEqual(places)
    }
    const narrow = [...stack(items, arrange(items), (id) => Number(id) % 2 === 0).values()]
    narrow.forEach((a, index) => narrow.slice(index + 1).forEach((b) => expect(overlaps(a, b)).toBe(false)))
  }
})

test("moving and resizing stop at pinned pieces", () => {
  const wall: Place = { x: 6, y: 0, w: 3, h: 4 }
  expect(nextFree({ x: 3, y: 0, w: 3, h: 4 }, 1, 0, [wall])).toEqual({ x: 9, y: 0, w: 3, h: 4 })
  expect(nextFree({ x: 0, y: 0, w: 3, h: 4 }, -1, 0, [wall])).toBeNull()
  expect(fitSize({ x: 0, y: 0, w: 10, h: 4 }, { w: 3, h: 3 }, [wall])).toEqual({ x: 0, y: 0, w: 6, h: 4 })
})

// ---- The rule about pins ----

const blank: Version = { id: "v1", ask: "", status: "building", pieces: [], changes: noChanges, leftOut: [] }
const play = (version: Version, events: BuildEvent[]) => events.reduce((now, event) => applyEvent(now, event, [orders]), version)

test("the agent can't touch what is pinned, only suggest", () => {
  const pin = { x: 4, y: 2, w: 3, h: 3 }
  const start = { ...blank, pieces: [{ ...total, pin }, cities] }
  const renamed = { ...total, title: "All money" }
  const after = play(start, [{ type: "piece", piece: renamed }, { type: "remove", id: "cities" }])
  expect(after.pieces).toEqual([{ ...total, pin, wish: { piece: renamed } }])
  expect(after.changes).toMatchObject({ held: ["total"], removed: ["cities"] })
  expect(editPieces(after.pieces, { type: "use-wish", id: "total" })).toEqual([{ ...renamed, pin }])
  expect(play(after, [{ type: "remove", id: "total" }]).pieces[0]).toMatchObject({ title: "Total", wish: { remove: true } })
  expect(play(after, [{ type: "piece", piece: total }]).pieces[0]!.wish).toBeUndefined()
})

test("counts what changed", () => {
  const start = { ...blank, pieces: [total, cities] }
  const after = play(start, [
    { type: "piece", piece: guess, before: "cities" },
    { type: "piece", piece: { ...cities, size: { w: 8, h: 5 } } },
    { type: "piece", piece: { ...total, title: "Sum" } },
    { type: "piece", piece: { id: "x", view: "bars", title: "Profit" } },
    { type: "remove", id: "nobody" },
  ])
  expect(after.pieces.map(({ id }) => id)).toEqual(["total", "guess", "cities"])
  expect(after.changes).toEqual({ added: ["guess"], changed: ["total"], removed: [], resized: ["cities"], held: [] })
  expect(after.leftOut).toEqual([{ title: "Profit", problem: "It doesn’t say what to calculate." }])
})

// ---- For a model ----

test("tools name the real fields and never contain rows", () => {
  const text = JSON.stringify([dashboardTools([orders]), describeData([orders], 1)])
  expect(text).toContain('"amount"')
  expect(text).not.toContain("Bergen")
  expect(describeData([orders])[0]!.fields[1]).toEqual({ id: "city", label: "city", type: "text", values: ["Oslo", "Bergen"], empty: 1 })
  expect(eventFromCall("put_piece", { ...total, before: "cities" })).toEqual({ type: "piece", piece: total, before: "cities" })
  expect(eventFromCall("delete_everything", {})).toBeNull()
})

test("one chart leads, next to what is pinned", () => {
  const chart = { ...cities, id: "chart", lead: true }
  expect(leadOf([total, cities])).toBe("cities")
  expect(leadOf([total, cities, chart])).toBe("chart")
  expect(leadOf([total])).toBeNull()
  // A pinned chart keeps the size it has, and a big one keeps leading.
  expect(leadOf([{ ...chart, pin: { x: 0, y: 0, w: 4, h: 4 } }, cities])).toBe("cities")
  expect(leadOf([{ ...chart, pin: { x: 0, y: 0, w: 12, h: 7 } }, cities])).toBeNull()
  expect(sizeForLead([])).toEqual({ w: 12, h: 7 })
  expect(sizeForLead([{ x: 9, y: 0, w: 3, h: 4 }])).toEqual({ w: 9, h: 7 })
  expect(sizeForLead([{ x: 4, y: 0, w: 4, h: 4 }])).toEqual({ w: 12, h: 7 })
})

// ---- On the screen ----

function agent(...rounds: (BuildEvent | Error)[][]): Build & { asked: BuildRequest[] } {
  const asked: BuildRequest[] = []
  const build: Build = async function* (request) {
    asked.push(request)
    for (const event of rounds[asked.length - 1] ?? []) {
      await new Promise((resolve) => setTimeout(resolve, 10))
      if (event instanceof Error) throw event
      yield event
    }
  }
  return Object.assign(build, { asked })
}
const put = (...pieces: Piece[]): BuildEvent[] => pieces.map((piece) => ({ type: "piece", piece }))
async function say(text: string) {
  fireEvent.change(screen.getByLabelText("What should the dashboard show?"), { target: { value: text } })
  fireEvent.click(button("Build"))
  await flush(500)
}
const openCard = (title: string) => fireEvent.click(button(title))

test("what you pin stays exactly where it is when the agent rebuilds", async () => {
  const build = agent(put(total, cities), [{ type: "remove", id: "cities" }, { type: "remove", id: "total" }, ...put(guess)])
  render(<SelfBuildingDashboard title="Shop" datasets={[orders]} build={build} pace={0} />)
  await say("Overview")
  fireEvent.click(button("Pin Per city"))
  const before = card("cities").getAttribute("style")
  await say("Something else")
  expect(card("cities").getAttribute("style")).toBe(before)
  expect(card("total")).toBeNull()
  expect(build.asked[1]!.pieces.map(({ id, pinned }) => [id, pinned])).toEqual([["total", false], ["cities", true]])
  fireEvent.click(button("1 needs you"))
  expect(screen.getByText("Agent would remove it")).toBeTruthy()
  fireEvent.click(button("Keep mine"))
  expect(screen.queryByText("1 needs you")).toBeNull()
  expect(card("cities")).toBeTruthy()

  // The version before is still there.
  fireEvent.click(button("Version 1: Overview"))
  expect(card("total")).toBeTruthy()
  expect(card("guess")).toBeNull()
})

test("arrow keys move and resize a piece, and pin it", async () => {
  render(<SelfBuildingDashboard title="Shop" datasets={[orders]} build={agent(put(total))} pace={0} />)
  await say("Overview")
  const start = card("total").style.transform
  fireEvent.keyDown(button(/^Move Total/), { key: "ArrowDown" })
  expect(card("total").style.transform).not.toBe(start)
  expect(card("total").dataset.pinned).toBe("true")
  const height = card("total").style.height
  fireEvent.keyDown(button(/^Move Total/), { key: "ArrowDown", shiftKey: true })
  expect(parseFloat(card("total").style.height)).toBeGreaterThan(parseFloat(height))
})

test("dragging pins, and Escape puts it back", async () => {
  render(<SelfBuildingDashboard title="Shop" datasets={[orders]} build={agent(put(total, cities))} pace={0} />)
  await say("Overview")
  // jsdom has no pointer events with a position.
  const send = (type: string, x: number, y: number) => act(() => void window.dispatchEvent(Object.assign(new Event(type), { pageX: x, pageY: y })))
  const grab = () => {
    const down = Object.assign(new Event("pointerdown", { bubbles: true }), { button: 0, pageX: 0, pageY: 0 })
    act(() => void button(/^Move Total/).dispatchEvent(down))
  }
  const start = card("total").getAttribute("style")
  grab()
  send("pointermove", 0, 400)
  fireEvent.keyDown(window, { key: "Escape" })
  expect(card("total").getAttribute("style")).toBe(start)
  expect(card("total").dataset.pinned).toBeUndefined()
  grab()
  send("pointermove", 0, 400)
  send("pointerup", 0, 400)
  expect(card("total").dataset.pinned).toBe("true")
  expect(card("total").getAttribute("style")).not.toBe(start)
  await flush()
})

test("walks through what nobody checked, and stores the check", async () => {
  const saved: Dashboard[] = []
  render(<SelfBuildingDashboard title="Shop" datasets={[orders]} build={agent(put(guess))} pace={0} person="Kim" onChange={(value) => saved.push(value)} />)
  await say("Overview")
  fireEvent.click(button(/1 not checked/))
  const panel = screen.getByRole("dialog")
  expect(panel.textContent).toContain("It says it comes from a report.")
  fireEvent.click(within(panel).getByRole("button", { name: "I checked it" }))
  expect(panel.textContent).toContain("Checked by Kim")
  expect(screen.queryByText(/not checked/)).toBeNull()
  cleanup()

  // Stored as JSON and opened again, the check is still there.
  render(<SelfBuildingDashboard title="Shop" datasets={[orders]} build={agent()} defaultValue={JSON.parse(JSON.stringify(saved.at(-1)))} />)
  expect(within(card("guess")).getByLabelText("Checked")).toBeTruthy()
})

test("a person can change the recipe, and it becomes theirs", async () => {
  render(<SelfBuildingDashboard title="Shop" datasets={[orders]} build={agent(put(cities))} pace={0} />)
  await say("Overview")
  openCard("Per city")
  fireEvent.click(button("How it is made"))
  const panel = screen.getByRole("dialog")
  fireEvent.change(within(panel).getByLabelText("Calculate"), { target: { value: JSON.stringify({ how: "count" }) } })
  expect(card("cities").textContent).toContain("Oslo4")
  expect(card("cities").dataset.pinned).toBe("true")
  for (const view of ["line", "grid", "table", "number", "bars"]) {
    fireEvent.change(within(panel).getByLabelText("Show as"), { target: { value: view } })
    expect(within(panel).queryByRole("alert")).toBeNull()
  }
  fireEvent.keyDown(panel, { key: "Escape" })
  expect(screen.queryByRole("dialog")).toBeNull()
})

test("one bar can filter everything, except what isn't in the data", async () => {
  render(<SelfBuildingDashboard title="Shop" datasets={[orders]} build={agent(put(cities, total, guess))} pace={0} />)
  await say("Overview")
  fireEvent.click(within(card("cities")).getByRole("button", { name: /^Oslo/ }))
  expect(screen.getByRole("dialog").textContent).toContain("Oslo")
  fireEvent.click(button("Only Oslo"))
  expect(card("total").textContent).toContain("37")
  expect(card("guess").textContent).toContain("not filtered")
  fireEvent.click(button("Remove the filter: Oslo"))
  expect(card("total").textContent).toContain("72")
})

test("keeps what was built when the agent breaks off or is stopped", async () => {
  const build = agent([...put(total), new Error("No connection.")], [new Error("Still none.")], [...put(guess), ...put(cities), ...put({ ...total, title: "Late" })])
  render(<SelfBuildingDashboard title="Shop" datasets={[orders]} build={build} pace={0} />)
  await say("Overview")
  expect(card("total")).toBeTruthy()
  expect(button(/Broke off/).title).toBe("No connection.")
  fireEvent.click(button(/Broke off/))
  await flush(100)
  expect(screen.getByText(/Still none/)).toBeTruthy()
  expect(screen.getAllByRole("button", { name: /^Version/ })).toHaveLength(1)
  fireEvent.click(button("Try again"))
  await flush(15)
  fireEvent.click(button("Stop"))
  await flush(100)
  expect(card("guess")).toBeTruthy()
  expect(card("cities")).toBeNull()
  expect(screen.getByRole("button", { name: /^Stopped/ })).toBeTruthy()
})

test("a dashboard stored in the middle of a build opens as stopped", () => {
  const stored: Dashboard = { versions: [{ ...blank, pieces: [total] }], current: "v1", checks: {} }
  render(<SelfBuildingDashboard title="Shop" datasets={[orders]} build={agent()} defaultValue={stored} />)
  expect(button("Build")).toBeTruthy()
  expect(card("total")).toBeTruthy()
})

// ---- The demo ----

test("every question of the demo builds without a broken piece", async () => {
  for (const ask of [...asks, "stars per topic", "revenue by week"]) {
    let version: Version = blank
    const events = trainAgent(0)({ ask, pieces: [], only: null, before: [] }, new AbortController().signal)
    const done = (async () => {
      for await (const event of events) version = applyEvent(version, event, trains)
    })()
    await vi.runAllTimersAsync()
    await done
    expect(version.pieces.length).toBeGreaterThan(0)
    expect(version.leftOut.map(({ title }) => title)).toEqual(ask === "What do we earn?" ? ["Profit per route"] : [])
    for (const piece of version.pieces) expect(workOut(piece, trains).result?.rows.length ?? 1).toBeGreaterThan(0)
  }
})

test("the demo builds itself when it opens", async () => {
  render(<SelfBuildingDashboardDemo />)
  for (let n = 0; n < 40; n++) await flush(500)
  expect(document.querySelectorAll("[data-piece]")).toHaveLength(7)
  expect(button(/2 not checked/)).toBeTruthy()
})
