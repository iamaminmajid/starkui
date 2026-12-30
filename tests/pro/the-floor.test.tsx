import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { formatSpan, readDay, readFloor, readVisits, YOU, type FloorAgent, type FloorMove, type FloorOptions, type FloorRoom, type FloorWork } from "@/registry/pro/the-floor/floor"
import { build, fit, MAX_DESKS, placeDesks, planBuilding, pointOn, project, ROOM, sheetHeight, walkBetween } from "@/registry/pro/the-floor/model"
import { TheFloor, type TheFloorProps } from "@/registry/pro/the-floor/the-floor"
import FloorDemo from "@/pro/the-floor/demo"
import { restart, startOffice, step } from "@/pro/the-floor/day"

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const now = new Date("2026-12-29T15:00:00Z")
const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000)
const rooms: FloorRoom[] = [{ id: "a", name: "Reading" }, { id: "b", name: "Checking" }, { id: YOU, name: "Your office" }]
const agents: FloorAgent[] = [{ id: "a1", name: "Reader", room: "a" }, { id: "b1", name: "Checker 1", room: "b" }, { id: "b2", name: "Checker 2", room: "b" }]
const move = (from: string | undefined, to: string, sent: number, more: Partial<FloorMove> = {}): FloorMove => ({ from, to, sentAt: ago(sent), arrivedAt: ago(sent), ...more })
const work = (id: string, moves: FloorMove[], more: Partial<FloorWork> = {}): FloorWork => ({ id, title: `Work ${id}`, moves, ...more })
const read = (items: FloorWork[], options: FloorOptions = {}, team = agents) => readFloor(rooms, team, items, { now, ...options })
const jamsOf = (...args: Parameters<typeof read>) => read(...args).jams.map((jam) => [jam.room.id, jam.type, jam.places.map((place) => place.work.id)])

test("finds every reason why work is stuck", () => {
  expect(jamsOf([work("x", [move("a", YOU, 1)])])).toEqual([[YOU, "needs-you", ["x"]]])
  expect(jamsOf([work("x", [move("a", "b", 3, { arrivedAt: undefined })])])).toEqual([["b", "lost", ["x"]]])
  expect(jamsOf([work("x", [move("a", "b", 1, { arrivedAt: undefined })])])).toEqual([])
  expect(jamsOf([work("x", [move("a", "nowhere", 1)])])).toEqual([["nowhere", "gone", ["x"]]])
  expect(jamsOf([work("x", [move("a", "b", 40, { startedAt: ago(31), agent: "b1" })])])).toEqual([["b", "slow", ["x"]]])
  expect(jamsOf([work("x", [move("a", "b", 9), move("b", "a", 8), move("a", "b", 7), move("b", "a", 6)])])).toEqual([["a", "circling", ["x"]]])
  expect(jamsOf([work("x", [move("a", "b", 90)], { finishedAt: ago(1) })])).toEqual([])
})

test("a stuck queue is the whole queue, longest wait first", () => {
  expect(jamsOf([work("new", [move("a", "b", 2)]), work("old", [move("a", "b", 16)])])).toEqual([["b", "waiting", ["old", "new"]]])
})

test("a stopped agent holds up its own work, and a pile says since when an agent is missing", () => {
  const team = [agents[0]!, agents[1]!, { ...agents[2]!, stops: [{ at: ago(60), note: "Its key ran out." }] }]
  const held = work("held", [move("a", "b", 70, { startedAt: ago(65), agent: "b2" })])
  expect(jamsOf([held], {}, team)).toEqual([["b", "stopped", ["held"]]])
  const [jam] = read([work("x", [move("a", "b", 20)])], {}, team).jams
  expect(jam).toMatchObject({ type: "waiting", began: ago(60), down: [{ agent: { id: "b2" } }] })
  const all = team.map((agent) => ({ ...agent, stops: [{ at: ago(60) }] }))
  expect(jamsOf([work("x", [move("a", "b", 1)])], {}, all)).toEqual([["b", "stopped", ["x"]]])
})

test("the past only has what had happened by then", () => {
  const item = work("x", [move(undefined, "a", 50, { startedAt: ago(45), agent: "a1" }), move("a", "b", 40, { startedAt: ago(20), agent: "b1" })], {
    finishedAt: ago(5),
    unchecked: ["Undated", { text: "Dated", since: ago(30), checkedAt: ago(10) }],
  })
  const stateAt = (minutes: number) => {
    const [place] = read([item], { at: ago(minutes) }).places
    return place && [place.move.to, place.state, place.doubts.map((doubt) => doubt.text)]
  }
  expect(stateAt(60)).toBeUndefined()
  expect(stateAt(48)).toEqual(["a", "waiting", ["Undated"]])
  expect(stateAt(42)).toEqual(["a", "working", ["Undated"]])
  expect(stateAt(24)).toEqual(["b", "waiting", ["Undated", "Dated"]])
  expect(stateAt(15)).toEqual(["b", "working", ["Undated", "Dated"]])
  expect(stateAt(1)).toEqual(["b", "finished", ["Undated"]])
  const team = [{ ...agents[0]!, stops: [{ at: ago(30), until: ago(10) }] }]
  expect([40, 20, 5].map((minutes) => read([], { at: ago(minutes) }, team).stopped.size)).toEqual([0, 1, 0])
})

test("work without times is counted, not guessed, in the past", () => {
  const item = work("x", [{ to: "a", sentAt: "broken" }])
  expect(read([item]).places).toHaveLength(1)
  expect(read([item], { at: ago(5) })).toMatchObject({ places: [], undated: 1 })
})

test("nothing after the last news is judged", () => {
  expect(jamsOf([work("x", [move("a", "b", 20)])], { heardUntil: ago(10) })).toEqual([])
})

test("reads the load of the day and the way of one piece of work", () => {
  const item = work("x", [move(undefined, "a", 60, { startedAt: ago(50), agent: "a1" }), move("a", "b", 40)])
  const day = readDay(rooms, agents, [item], ago(60), now, 6)
  expect(day.map(({ waiting, stuck }) => [waiting, stuck])).toEqual([[0, 0], [1, 0], [1, 0], [0, 1], [0, 1], [0, 1]])
  expect(readVisits(read([item]).places[0]!, now).map(({ waited, worked, open }) => [waited, worked, open])).toEqual([[600, 600, false], [2400, null, true]])
  expect([5, 90, 3600, 5400].map(formatSpan)).toEqual(["5s", "1 min", "1 hr", "1 hr 30 min"])
})

test("the building fits its space, and nothing hangs in the air", () => {
  for (const count of [1, 2, 5, 8, 13, 24]) {
    for (const width of [320, 800, 1400]) {
      const { building, height } = planBuilding(count, width, 600)
      expect(building.rooms).toHaveLength(count)
      const camera = fit(building.bounds, width, height)
      for (const [x, y, z] of building.rooms) {
        const [sx, sy] = project([x + ROOM.width, y, z])
        expect(Math.abs((sx - camera.x) * camera.scale)).toBeLessThanOrEqual(width / 2)
        expect(Math.abs((sy - camera.y) * camera.scale)).toBeLessThanOrEqual(height / 2 + 1)
        if (z > 0) expect(building.rooms.some(([a, , c]) => a === x && c < z)).toBe(true)
      }
    }
  }
  expect(planBuilding(8, 340, 680).building.columns).toBeLessThan(planBuilding(8, 1400, 600).building.columns)
})

test("desks stay in the room, piles stay under the ceiling, and a walk starts and ends in the right room", () => {
  for (let count = 0; count < 10; count++) {
    const desks = placeDesks([4, 0, 0], count)
    expect(desks).toHaveLength(Math.min(count, MAX_DESKS))
    for (const { at, width } of desks) expect(at[0] > 4 && at[0] + width < 4 + ROOM.width).toBe(true)
  }
  expect(sheetHeight(500) * 40).toBeLessThan(ROOM.height)
  const { rooms: places } = build(4, 2)
  const path = walkBetween(places[0]!, places[3]!)
  expect(pointOn(path, 0)[2]).toBe(places[0]![2])
  expect(pointOn(path, 1)[0]).toBeCloseTo(path.at(-1)![0])
  expect(pointOn(path, 1)[2]).toBe(places[3]![2])
  expect(path.some(([x]) => x < 0)).toBe(true)
})

const pile = [work("old", [move("a", "b", 30)]), work("new", [move("a", "b", 5)], { unchecked: ["If the date is right"] })]
const show = (props: Partial<TheFloorProps> = {}) => render(<TheFloor rooms={rooms} agents={agents} work={pile} now={now} timeZone="UTC" {...props} />)
const panel = () => within(document.querySelector<HTMLElement>("[data-slot=floor-panel]")!)
const level = () => document.querySelector("[data-slot=floor-model]")!.getAttribute("data-level")

test("names the stuck room, and zooms to the room, the desk and back", () => {
  show()
  expect(panel().getByText(/2 pieces of work wait here, the oldest for 30 min. The limit is 15 min/)).toBeTruthy()
  fireEvent.click(screen.getByRole("button", { name: "Checking. 2 waiting" }))
  expect(level()).toBe("room")
  expect(panel().getByText("Work old")).toBeTruthy()
  fireEvent.click(panel().getByRole("button", { name: /Checker 1/ }))
  expect(level()).toBe("agent")
  expect(panel().getByText("It has no work.")).toBeTruthy()
  fireEvent.keyDown(screen.getByRole("region"), { key: "Escape" })
  expect(level()).toBe("room")
  fireEvent.keyDown(screen.getByRole("region"), { key: "Escape" })
  expect(level()).toBe("building")
})

test("a click in the drawing opens the room, then the sheet", () => {
  show()
  fireEvent.click(document.querySelector('[data-room="b"] [data-work=old] polygon')!)
  expect(level()).toBe("room")
  fireEvent.click(document.querySelector('[data-room="b"] [data-work=old] polygon')!)
  expect(panel().getByRole("heading", { name: "Work old" })).toBeTruthy()
  expect(panel().getByText("waited 30 min")).toBeTruthy()
})

test("a room says that an agent stopped before anything is stuck there", () => {
  show({ work: [], agents: [agents[0]!, { ...agents[1]!, stops: [{ at: ago(30), note: "Its key ran out." }] }] })
  fireEvent.click(screen.getByRole("button", { name: "Checking. Nothing waiting" }))
  expect(panel().getByText("Checker 1 stopped at 14:30. Its key ran out. Nothing is stuck here.")).toBeTruthy()
})

test("shows what nobody checked", () => {
  show()
  fireEvent.click(screen.getByRole("button", { name: "1 not checked" }))
  expect(panel().getByText("Not checked:").parentElement!.textContent).toBe("Not checked: If the date is right")
})

test("rewinds to where it began, without buttons that act now", () => {
  const onClick = vi.fn()
  const early = work("first", [move(undefined, "a", 120)], { finishedAt: ago(100) })
  show({ work: [early, ...pile], action: () => ({ label: "Restart", onClick }) })
  fireEvent.click(screen.getByRole("button", { name: "Restart" }))
  expect(onClick).toHaveBeenCalledOnce()
  fireEvent.click(screen.getByRole("button", { name: "See how it began, 14:30" }))
  expect(screen.getByText("in the past")).toBeTruthy()
  expect(screen.queryByRole("button", { name: "Restart" })).toBeNull()
  expect(panel().getByRole("heading", { name: "Nothing is stuck" })).toBeTruthy()
  fireEvent.change(screen.getByRole("slider"), { target: { value: ago(10).getTime() } })
  expect(screen.getByRole("slider").getAttribute("aria-valuetext")).toBe("14:50, 1 stuck")
  fireEvent.click(screen.getByRole("button", { name: "Now" }))
  expect(screen.queryByText("in the past")).toBeNull()
})

test("plays the day until now", () => {
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance", "setTimeout", "clearTimeout"] })
  show()
  fireEvent.click(screen.getByRole("button", { name: "Replay the day" }))
  act(() => void vi.advanceTimersByTime(2000))
  expect(screen.getByText("in the past")).toBeTruthy()
  act(() => void vi.advanceTimersByTime(6000))
  expect(screen.queryByText("in the past")).toBeNull()
  expect(screen.getByRole("button", { name: "Replay the day" })).toBeTruthy()
})

test("only a handover that happens while you look is carried through the building", () => {
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance", "setTimeout", "clearTimeout"] })
  const couriers = () => document.querySelectorAll("[data-slot=floor-courier]").length
  const { rerender } = show()
  expect(couriers()).toBe(0)
  rerender(<TheFloor rooms={rooms} agents={agents} work={[...pile, work("fresh", [move("a", "b", 0)])]} now={now} />)
  expect(couriers()).toBe(1)
  act(() => void vi.advanceTimersByTime(3000))
  expect(couriers()).toBe(0)
  expect(document.querySelector('[data-room="b"] [data-work=fresh]')).toBeTruthy()
})

test("says when there is no news, and works with nothing in it", () => {
  show({ updatedAt: ago(10) })
  expect(screen.getByText("No news for 10 min. This is how it was at 14:50, not how it is now.")).toBeTruthy()
  cleanup()
  show({ rooms: [], agents: [], work: [] })
  expect(panel().getByRole("heading", { name: "Nothing is stuck" })).toBeTruthy()
  expect(screen.queryByRole("slider")).toBeNull()
})

test("in the demo a stopped agent makes the pile, and a restart clears it", () => {
  let office = startOffice()
  const waiting = () => readFloor([], [], office.work, { now: office.now }).places.filter((place) => place.move.to === "photos" && place.state === "waiting").length
  const before = waiting()
  expect(before).toBeGreaterThan(4)
  office = restart(office, "photos")
  for (let second = 0; second < 240; second++) office = step(office, new Date(office.now.getTime() + 1000), 0.5)
  expect(waiting()).toBeLessThan(before)
  render(<FloorDemo />)
  fireEvent.click(screen.getByRole("button", { name: "Approve all" }))
  expect(screen.getByRole("button", { name: "Your office. Nothing waiting" })).toBeTruthy()
})
