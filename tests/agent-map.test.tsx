import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { AgentMap } from "@/registry/default/components/agent-map"
import { findRoutes, readMap, routeKey, YOU, type MapAgent, type MapHop, type MapWork } from "@/registry/default/lib/agent-map"
import { layoutMap, NODE_HEIGHT } from "@/registry/default/lib/agent-map-layout"

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const now = new Date("2026-12-28T12:00:00Z")
const ago = (seconds: number) => new Date(now.getTime() - seconds * 1000)
const agents: MapAgent[] = [
  { id: "a", name: "Reading" },
  { id: "b", name: "Checking" },
  { id: YOU, name: "You", person: true },
]
const hop = (from: string | undefined, to: string, more: Partial<MapHop> = {}): MapHop => ({ from, to, sentAt: ago(10), ...more })
const work = (id: string, hops: MapHop[], more: Partial<MapWork> = {}): MapWork => ({ id, title: `Work ${id}`, hops, ...more })
const jamsOf = (items: MapWork[], list = agents, options = {}) =>
  readMap(list, items, { now, ...options }).jams.map((jam) => [jam.agent.id, jam.reason.type, jam.places.map((place) => place.work.id)])

test("finds where each piece of work is from its last handover", () => {
  const { places } = readMap(
    agents,
    [
      work("moving", [hop("a", "b")]),
      work("waiting", [hop("a", "b", { arrivedAt: ago(9) })]),
      work("working", [hop("a", "b", { arrivedAt: ago(9), startedAt: ago(5) })]),
      work("finished", [hop("a", "b", { arrivedAt: ago(9), startedAt: ago(5) })], { finishedAt: ago(1) }),
      work("nowhere", []),
    ],
    { now }
  )
  expect(places.map((place) => [place.work.id, place.state, place.stuck])).toEqual([
    ["moving", "moving", null],
    ["waiting", "waiting", null],
    ["working", "working", null],
    ["finished", "finished", null],
  ])
})

test("a handover that nobody confirmed counts as lost, not as delivered", () => {
  expect(jamsOf([work("x", [hop("a", "b", { sentAt: ago(61) })])])).toEqual([["b", "lost", ["x"]]])
  expect(jamsOf([work("x", [hop("a", "b", { sentAt: ago(61) })])], agents, { arriveLimit: 90 })).toEqual([])
})

test("a stuck queue has everything in it, longest wait first, and limits belong to the agent", () => {
  const queue = [work("new", [hop("a", "b", { arrivedAt: ago(20) })]), work("old", [hop("a", "b", { arrivedAt: ago(200) })])]
  expect(jamsOf(queue)).toEqual([])
  expect(jamsOf(queue, [agents[0]!, { ...agents[1]!, waitLimit: 100 }])).toEqual([["b", "waiting", ["old", "new"]]])
  expect(jamsOf([work("x", [hop("a", "b", { startedAt: ago(601) })])])).toEqual([["b", "slow", ["x"]]])
})

test("what needs you comes first, then what is stuck the longest", () => {
  const items = [
    work("slow", [hop("a", "b", { startedAt: ago(5000) })]),
    work("lost", [hop("a", "b", { sentAt: ago(9000) })]),
    work("yours", [hop("b", YOU, { arrivedAt: ago(1) })]),
  ]
  expect(jamsOf(items).map(([, type]) => type)).toEqual(["needs-you", "lost", "slow"])
})

test("finds work at stopped and missing agents, and work that goes in circles", () => {
  expect(jamsOf([work("x", [hop("a", "b", { startedAt: ago(1) })])], [agents[0]!, { ...agents[1]!, stopped: true }])).toEqual([["b", "stopped", ["x"]]])
  const missing = readMap(agents, [work("x", [hop("a", "ghost")])], { now })
  expect(missing.gone).toEqual(["ghost"])
  expect(missing.jams[0]!.reason.type).toBe("gone")
  const back = (count: number) =>
    work("x", Array.from({ length: count }, (_, i) => (i % 2 ? hop("b", "a", { arrivedAt: ago(5) }) : hop("a", "b", { arrivedAt: ago(5) }))))
  expect(jamsOf([back(3)])).toEqual([])
  expect(jamsOf([back(4)])).toEqual([["a", "circling", ["x"]]])
  expect(jamsOf([{ ...back(4), finishedAt: now }])).toEqual([])
})

test("judges nothing after the last news, and copes with broken dates", () => {
  const item = work("x", [hop("a", "b", { arrivedAt: ago(1000) })])
  expect(jamsOf([item])).toHaveLength(1)
  expect(jamsOf([item], agents, { heardUntil: ago(900) })).toEqual([])
  const broken = readMap(agents, [work("x", [hop("a", "b", { arrivedAt: "soon" })])], { now })
  expect(broken.places[0]).toMatchObject({ state: "waiting", since: null, stuck: null })
})

test("keeps finished work with something unchecked in it", () => {
  const items = [work("x", [hop("a", "b")], { finishedAt: now, unchecked: ["the price"] }), work("y", [hop("a", "b")], { unchecked: [] })]
  expect(readMap(agents, items, { now }).unchecked.map((place) => place.work.id)).toEqual(["x"])
})

const pairs = (...list: string[]) => list.map((pair) => ({ from: pair[0]!, to: pair[1]! }))

test("routes come from what you expect and what really happened", () => {
  expect(findRoutes([work("x", [hop(undefined, "a"), hop("a", "b"), hop("b", "b")])], pairs("ab", "bc"))).toEqual([
    { from: "a", to: "b", used: true },
    { from: "b", to: "c", used: false },
  ])
})

test("work flows to the right, and a line back does not push agents apart", () => {
  const ids = ["i", "o", "p", "d", "r"]
  const { boxes, lines, vertical } = layoutMap(ids, pairs("io", "ip", "od", "pd", "dp", "dr"), 900)
  const x = (id: string) => boxes.get(id)!.x
  expect(vertical).toBe(false)
  expect(x("o")).toBe(x("p"))
  expect([x("i") < x("o"), x("p") < x("d"), x("d") < x("r")]).toEqual([true, true, true])
  expect([lines.get(routeKey({ from: "p", to: "d" }))!.angle, lines.get(routeKey({ from: "d", to: "p" }))!.angle]).toEqual([0, 180])
})

test("agents never overlap or leave the map, at any width", () => {
  const ids = [..."abcdefgh"]
  const routes = pairs("ab", "ac", "ad", "ae", "bf", "cf", "df", "ef", "fa", "fg", "ag", "gf", "zz", "hx")
  for (const width of [280, 311, 500, 760, 1200]) {
    const { boxes, height, lines } = layoutMap(ids, routes, width)
    const all = [...boxes.values()]
    expect(all).toHaveLength(8)
    expect(lines.size).toBe(12)
    for (const [i, a] of all.entries()) {
      expect(a.width).toBeGreaterThan(60)
      expect(a.x).toBeGreaterThanOrEqual(-0.5)
      expect(a.x + a.width).toBeLessThanOrEqual(width + 0.5)
      expect(a.y + NODE_HEIGHT).toBeLessThanOrEqual(height + 0.5)
      for (const b of all.slice(i + 1)) {
        expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true)
      }
    }
    for (const line of lines.values()) expect(line.length).toBeGreaterThan(0)
  }
})

test("an empty map and a single agent work too", () => {
  expect(layoutMap([], [], 300).boxes.size).toBe(0)
  expect(layoutMap(["a"], [], 300).height).toBe(NODE_HEIGHT)
  render(<AgentMap agents={[]} work={[]} now={now} />)
  expect(screen.getByText("Nothing is stuck.")).toBeTruthy()
})

const button = (name: string | RegExp) => screen.getByRole("button", { name })
const doubtful = work("1", [hop(undefined, "a", { arrivedAt: ago(90) }), hop("a", "b", { startedAt: ago(9) })], { unchecked: ["the address"] })
const yours = work("2", [hop("b", YOU, { arrivedAt: ago(240) })])

test("says where work is stuck and offers your action", () => {
  const onClick = vi.fn()
  render(
    <AgentMap agents={agents} work={[yours]} now={now} action={({ reason }) => (reason.type === "needs-you" ? { label: "Review", onClick } : undefined)} />
  )
  expect(screen.getByText("“Work 2” waits for you for 4 min.")).toBeTruthy()
  fireEvent.click(button("Review"))
  expect(onClick).toHaveBeenCalledOnce()
})

test("opens an agent, then the way one piece of work took, and closes with Escape", () => {
  render(<AgentMap agents={agents} work={[doubtful, yours]} now={now} />)
  fireEvent.click(button(/^Checking/))
  fireEvent.click(within(screen.getByRole("list", { name: "Work at Checking" })).getByRole("button"))
  expect(screen.getByText("Not checked:").parentElement!.textContent).toBe("Not checked: the address")
  expect(within(screen.getByRole("list", { name: "Where it went" })).getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Reading", "Checking"])
  fireEvent.keyDown(button("Close"), { key: "Escape" })
  expect(screen.queryByRole("list", { name: "Where it went" })).toBeNull()
})

test("lists everything that was not checked, also when it is finished", () => {
  render(<AgentMap agents={agents} work={[doubtful, { ...yours, finishedAt: now, unchecked: ["the total"] }]} now={now} />)
  fireEvent.click(button("2 not checked"))
  expect(screen.getAllByText("Not checked:").map((label) => label.parentElement!.textContent)).toContain("Not checked: the total")
  expect(screen.getByText("Finished")).toBeTruthy()
})

test("moves work to its new place when it is handed over", () => {
  const { container, rerender } = render(<AgentMap agents={agents} work={[doubtful]} now={now} />)
  const parcel = () => container.querySelector<HTMLElement>("[data-slot=agent-map-work]")!
  const first = parcel()
  expect(first.dataset.state).toBe("working")
  rerender(<AgentMap agents={agents} work={[{ ...doubtful, hops: [...doubtful.hops, hop("b", YOU)] }]} now={now} />)
  expect(parcel()).not.toBe(first)
  expect(parcel().dataset.state).toBe("moving")
  expect(parcel().className).toContain("starting:[offset-distance:0%]")
  expect(first.className).not.toContain("starting:")
})

test("says when there is no news, and keeps the clock running without a fixed time", () => {
  vi.useFakeTimers({ now })
  render(<AgentMap agents={agents} work={[]} updatedAt={now} />)
  expect(screen.queryByText(/No news/)).toBeNull()
  act(() => void vi.advanceTimersByTime(45_000))
  expect(screen.getByText(/No news for 45s/)).toBeTruthy()
  expect(screen.getByText("Nothing was stuck.")).toBeTruthy()
})
