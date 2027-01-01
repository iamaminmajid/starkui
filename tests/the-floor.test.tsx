import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { formatSpan, readDay, readFloor, readVisits, YOU, type FloorAgent, type FloorMove, type FloorOptions, type FloorRoom, type FloorWork } from "@/registry/default/lib/the-floor/floor"
import { CARD, placeCards, type CardSpace } from "@/registry/default/lib/the-floor/cards"
import { build, buildingOutlines, fit, MAX_DESKS, placeDesks, planBuilding, pointOn, project, ROOM, sheetHeight, walkBetween } from "@/registry/default/lib/the-floor/model"
import { TheFloor, type TheFloorProps } from "@/registry/default/components/the-floor"
import FloorDemo from "@/demo/the-floor/demo"
import { restart, startOffice, step } from "@/demo/the-floor/day"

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

const outline = (left: number, top: number, right: number, bottom: number): [number, number][] => [[left, top], [right, top], [right, bottom], [left, bottom]]
const space: CardSpace = { width: 1200, top: 60, bottom: 700, sides: ["left", "right"], outlines: [outline(400, 100, 800, 700)] }
const overlap = (a: { x: number; y: number; height: number }, b: { x: number; y: number; height: number }) =>
  a.x < b.x + CARD.width && b.x < a.x + CARD.width && a.y < b.y + b.height && b.y < a.y + a.height

test("cards float beside the building, on the side of their pile, and never on each other", () => {
  const requests = Array.from({ length: 30 }, (_, index) => ({ key: `${index}`, x: 420 + ((index * 97) % 360), y: 120 + ((index * 53) % 560), height: index === 0 ? 300 : 104 }))
  const spots = placeCards(requests, space)
  // The most important ones get a place, the others keep their number on the pile.
  expect(spots.has("0")).toBe(true)
  expect(spots.size).toBeGreaterThan(6)
  expect(spots.size).toBeLessThan(30)
  const cards = requests.flatMap(({ key, height }) => (spots.has(key) ? [{ ...spots.get(key)!, height }] : []))
  cards.forEach((card, index) => {
    expect(card.x + CARD.width <= 400 || card.x >= 800).toBe(true)
    expect(card.x >= 0 && card.x + CARD.width <= space.width && card.y >= space.top && card.y + card.height <= space.bottom).toBe(true)
    for (const other of cards.slice(index + 1)) expect(overlap(card, other)).toBe(false)
  })
  expect(placeCards([{ key: "a", x: 450, y: 300, height: 104 }, { key: "b", x: 750, y: 300, height: 104 }], space)).toEqual(
    new Map([["a", { x: 400 - CARD.distance - CARD.width, y: 248, side: "left" }], ["b", { x: 800 + CARD.distance, y: 248, side: "right" }]])
  )
  expect(placeCards([{ key: "a", x: 450, y: 300, height: 104 }], { ...space, sides: ["right"] }).get("a")!.side).toBe("right")
})

test("the outlines hold the whole building", () => {
  const building = build(8, 3)
  const xs = buildingOutlines(building).flat().map(([x]) => x)
  for (const [x, y, z] of building.rooms) {
    const [sx] = project([x + ROOM.width, y + ROOM.depth, z])
    expect(sx).toBeLessThanOrEqual(Math.max(...xs) + 1e-9)
  }
})

const pile = [work("old", [move("a", "b", 30)]), work("new", [move("a", "b", 5)], { unchecked: ["If the date is right"] })]
const show = (props: Partial<TheFloorProps> = {}) => render(<TheFloor rooms={rooms} agents={agents} work={pile} now={now} timeZone="UTC" {...props} />)
const level = () => document.querySelector("[data-slot=floor-model]")!.getAttribute("data-level")
const cards = () => [...document.querySelectorAll<HTMLElement>("[data-slot=floor-card]")]
const card = (name: string) => within(cards().find((item) => item.getAttribute("aria-label") === name)!)
const button = (name: string | RegExp) => screen.getByRole("button", { name })

test("every stuck place has a small card, which opens to show more", () => {
  show()
  expect(cards()).toHaveLength(1)
  expect(document.querySelectorAll("[data-slot=floor-line]")).toHaveLength(1)
  expect(card("Checking").queryByText("The limit here is 15 min.")).toBeNull()
  fireEvent.click(button("Checking: 2 waiting, 30 min"))
  expect(card("Checking").getByText("The limit here is 15 min.")).toBeTruthy()
  expect(card("Checking").getByRole("button", { name: /Work old/ })).toBeTruthy()
  fireEvent.keyDown(screen.getByRole("region"), { key: "Escape" })
  expect(card("Checking").queryByText("The limit here is 15 min.")).toBeNull()
})

test("a click on a pile opens its card, and a click beside the building closes it", () => {
  show()
  fireEvent.click(document.querySelector('[data-room="b"] [data-work=old] polygon')!)
  expect(level()).toBe("building")
  expect(button(/^Checking: /).getAttribute("aria-expanded")).toBe("true")
  fireEvent.click(document.querySelector("[data-slot=floor-model] > svg")!)
  expect(button(/^Checking: /).getAttribute("aria-expanded")).toBe("false")
})

test("a card leaves when its work is no longer stuck", () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
  const { rerender } = show()
  rerender(<TheFloor rooms={rooms} agents={agents} work={[]} now={now} />)
  expect(cards()).toHaveLength(0)
  expect(document.querySelectorAll("[inert]")).toHaveLength(1)
  act(() => void vi.advanceTimersByTime(300))
  expect(document.querySelectorAll("[inert]")).toHaveLength(0)
  expect(button("Nothing is stuck")).toBeTruthy()
})

test("the count goes through what needs you", () => {
  show({ work: [...pile, work("yours", [move("a", YOU, 3)])] })
  const expanded = () => screen.getAllByRole("button", { expanded: true }).map((item) => item.getAttribute("aria-label"))
  const next = () => fireEvent.click(button("2 places need you, show the next"))
  next()
  expect(expanded()).toEqual(["Your office: 1 for you, 3 min"])
  next()
  expect(expanded()).toEqual(["Checking: 2 waiting, 30 min"])
  next()
  expect(expanded()).toEqual(["Your office: 1 for you, 3 min"])
})

test("zooms to the room, the desk and back", () => {
  show()
  fireEvent.click(button("Checking. 2 waiting"))
  expect(level()).toBe("room")
  expect(button(/^Checking: /).getAttribute("aria-expanded")).toBe("true")
  fireEvent.click(button(/^Checker 1/))
  expect(level()).toBe("agent")
  expect(card("Checker 1").getByText("It has no work.")).toBeTruthy()
  fireEvent.keyDown(screen.getByRole("region"), { key: "Escape" })
  expect(level()).toBe("room")
  fireEvent.keyDown(screen.getByRole("region"), { key: "Escape" })
  expect(level()).toBe("building")
})

test("in a room, a sheet shows the way of that piece of work", () => {
  show()
  fireEvent.click(button("Checking. 2 waiting"))
  fireEvent.click(document.querySelector('[data-room="b"] [data-work=old] polygon')!)
  expect(card("Work old").getByRole("list", { name: "Way through the building" }).textContent).toBe("Checking30 min")
})

test("a room says that an agent stopped before anything is stuck there", () => {
  show({ work: [], agents: [agents[0]!, { ...agents[1]!, stops: [{ at: ago(30), note: "Its key ran out." }] }] })
  fireEvent.click(button("Checking. Nothing waiting, 1 stopped"))
  expect(card("Checking").getByText("Checker 1 stopped at 14:30. Its key ran out. Nothing is stuck here.")).toBeTruthy()
})

test("shows what nobody checked", () => {
  show()
  fireEvent.click(button(/1 not checked/))
  const list = within(screen.getByRole("list", { name: "Not checked" }))
  expect(list.getByText("If the date is right")).toBeTruthy()
  fireEvent.click(list.getByRole("button"))
  expect(card("Work new").getByText("If the date is right")).toBeTruthy()
})

test("rewinds to where it began, without buttons that act now", () => {
  const onClick = vi.fn()
  const early = work("first", [move(undefined, "a", 120)], { finishedAt: ago(100) })
  show({ work: [early, ...pile], action: () => ({ label: "Restart", onClick }) })
  fireEvent.click(button("Restart"))
  expect(onClick).toHaveBeenCalledOnce()
  fireEvent.click(button(/^Checking: /))
  fireEvent.click(button("See how it began, 14:30"))
  expect(screen.getByText("past")).toBeTruthy()
  expect(level()).toBe("room")
  expect(screen.queryByRole("button", { name: "Restart" })).toBeNull()
  expect(button("Nothing is stuck")).toBeTruthy()
  fireEvent.change(screen.getByRole("slider"), { target: { value: ago(10).getTime() } })
  expect(screen.getByRole("slider").getAttribute("aria-valuetext")).toBe("14:50, 1 stuck")
  fireEvent.click(button("Now"))
  expect(screen.queryByText("past")).toBeNull()
})

test("plays the day until now", () => {
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance", "setTimeout", "clearTimeout"] })
  show()
  fireEvent.click(button("Replay the day"))
  act(() => void vi.advanceTimersByTime(2000))
  expect(screen.getByText("past")).toBeTruthy()
  act(() => void vi.advanceTimersByTime(6000))
  expect(screen.queryByText("past")).toBeNull()
  expect(button("Replay the day")).toBeTruthy()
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

test("on a phone the cards are a strip, and open as a sheet", () => {
  const width = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(375)
  const height = vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(740)
  show({ work: [...pile, work("yours", [move("a", YOU, 3)])] })
  expect(cards()).toHaveLength(0)
  expect(document.querySelectorAll("[data-slot=floor-strip] > li")).toHaveLength(2)
  expect([...document.querySelectorAll("[data-slot=floor-count]")].map((item) => item.textContent)).toEqual(["2", "1"])
  fireEvent.click(button(/^Checking: /))
  expect(document.querySelector("[data-slot=floor-sheet]")!.textContent).toContain("The limit here is 15 min.")
  fireEvent.click(button("Close"))
  expect(document.querySelector("[data-slot=floor-sheet]")).toBeNull()
  width.mockRestore()
  height.mockRestore()
})

test("says when there is no news, and works with nothing in it", () => {
  show({ updatedAt: ago(10) })
  expect(screen.getByText("No news for 10 min. This is how it was at 14:50.")).toBeTruthy()
  cleanup()
  show({ rooms: [], agents: [], work: [] })
  expect(button("Nothing is stuck")).toBeTruthy()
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
  fireEvent.click(button("Approve all"))
  expect(button("Your office. Nothing waiting")).toBeTruthy()
})
