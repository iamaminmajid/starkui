import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { AgentBoard } from "@/registry/default/components/agent-board"
import { readBoard, type BoardAgent } from "@/registry/default/lib/agent-board"

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const now = new Date("2026-12-26T12:00:00Z")
const before = (seconds: number) => new Date(now.getTime() - seconds * 1000)
const agent = (id: string, extra: Partial<BoardAgent> = {}): BoardAgent => ({
  id,
  task: `Task ${id}`,
  agent: "Support",
  startedAt: before(600),
  signals: [before(5)],
  ...extra,
})
const asks = (seconds: number) => ({ question: "May I?", since: before(seconds) })
const read = (agents: BoardAgent[], updatedAt: Date | null = now) => readBoard(agents, updatedAt, now)
const stateOf = (agents: BoardAgent[], id: string, updatedAt?: Date | null) =>
  read(agents, updatedAt).find((entry) => entry.agent.id === id)!.state
const order = () => screen.getAllByRole("article").map((row) => row.dataset.agent)
const row = (id: string) => within(screen.getAllByRole("article").find((item) => item.dataset.agent === id)!)

test("puts agents that need a person first, then stuck ones, then the rest", () => {
  const agents = [agent("work"), agent("wait", { waitsFor: "work" }), agent("stuck", { attempts: 4 }), agent("ask", { asks: asks(10) })]
  expect(read(agents).map((entry) => entry.agent.id)).toEqual(["ask", "stuck", "work", "wait"])
})

test("the one that blocks the most goes first, then the one that waited longest", () => {
  const agents = [
    agent("short", { asks: asks(10) }),
    agent("long", { asks: asks(900) }),
    agent("blocking", { asks: asks(5) }),
    agent("a", { waitsFor: "blocking" }),
    agent("b", { waitsFor: "a" }),
  ]
  const board = read(agents)
  expect(board.slice(0, 3).map((entry) => entry.agent.id)).toEqual(["blocking", "long", "short"])
  expect(board[0]!.holdsUp.map((entry) => entry.id)).toEqual(["a", "b"])
})

test("an agent that goes quiet is stuck, even if it never says so", () => {
  expect(stateOf([agent("a", { signals: [before(120)] })], "a").kind).toBe("working")
  expect(stateOf([agent("a", { signals: [before(121)] })], "a")).toMatchObject({ kind: "stuck", reason: { type: "quiet" } })
  expect(stateOf([agent("a", { signals: [before(121)], quietLimit: 600 })], "a").kind).toBe("working")
})

test("an agent without any usable time is not shown as working", () => {
  const unknown = agent("a", { startedAt: "soon", signals: ["not a date"] })
  expect(stateOf([unknown], "a")).toMatchObject({ kind: "stuck", reason: { type: "quiet", since: null } })
})

test("a lost connection does not make agents look stuck", () => {
  const agents = [agent("a", { signals: [before(605)] })]
  expect(stateOf(agents, "a", before(600)).kind).toBe("working")
  expect(stateOf(agents, "a", null).kind).toBe("working")
  render(<AgentBoard agents={agents} updatedAt={before(600)} now={now} />)
  expect(screen.getByText("Not live. Last update 10 min ago, so this may have changed.")).toBeTruthy()
  expect(screen.getByText(/Working at the last update/)).toBeTruthy()
})

test("more time only helps until it runs out", () => {
  const quiet = { signals: [before(900)] }
  expect(stateOf([agent("a", { ...quiet, givenUntil: before(-60) })], "a").kind).toBe("working")
  expect(stateOf([agent("a", { ...quiet, givenUntil: before(1) })], "a").kind).toBe("stuck")
})

test("a waiting agent points to the one that really holds it up", () => {
  const agents = [agent("a", { waitsFor: "b" }), agent("b", { waitsFor: "c" }), agent("c", { asks: asks(60) })]
  expect(stateOf(agents, "a")).toMatchObject({ kind: "waiting", on: { id: "b" }, root: { id: "c" }, rootKind: "needs-you" })
  render(<AgentBoard agents={agents} updatedAt={now} now={now} />)
  expect(row("a").getByText("For “Task b”, which waits for “Task c”. That one needs you.")).toBeTruthy()
})

test("finds agents that wait for each other or for one that is gone", () => {
  const agents = [
    agent("a", { waitsFor: "b" }),
    agent("b", { waitsFor: "a" }),
    agent("outside", { waitsFor: "a" }),
    agent("alone", { waitsFor: "ended" }),
    agent("self", { waitsFor: "self" }),
  ]
  expect(stateOf(agents, "a")).toMatchObject({ kind: "stuck", reason: { type: "circle", others: [{ id: "b" }] } })
  expect(stateOf(agents, "outside")).toMatchObject({ kind: "waiting", rootKind: "stuck" })
  expect(stateOf(agents, "alone")).toMatchObject({ kind: "stuck", reason: { type: "gone" } })
  expect(stateOf(agents, "self")).toMatchObject({ kind: "stuck", reason: { type: "circle", others: [] } })
})

test("shows what was not checked on every kind of agent", () => {
  const unchecked = ["the stock"]
  render(<AgentBoard agents={[agent("a", { unchecked }), agent("b", { unchecked, asks: asks(5) })]} updatedAt={now} now={now} />)
  expect(row("a").getByText("Not checked:").parentElement?.textContent).toBe("Not checked: the stock")
  expect(row("b").getByText("the stock", { exact: false })).toBeTruthy()
})

test("answering passes the agent on", () => {
  const onAnswer = vi.fn()
  render(<AgentBoard agents={[agent("a", { asks: { ...asks(5), action: "Review" } })]} updatedAt={now} now={now} onAnswer={onAnswer} />)
  fireEvent.click(screen.getByRole("button", { name: "Review" }))
  expect(onAnswer.mock.calls[0]![0].id).toBe("a")
})

test("says when giving more time was not saved", async () => {
  const onGiveTime = vi.fn().mockRejectedValue(new Error("offline"))
  render(<AgentBoard agents={[agent("a", { attempts: 6 })]} updatedAt={now} now={now} onGiveTime={onGiveTime} />)
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Give it 10 min" })))
  expect(onGiveTime.mock.calls[0]![1]).toEqual(before(-600))
  expect(screen.getByText("Not saved. Try again.")).toBeTruthy()
})

test("more time is not offered when waiting can't help", () => {
  render(<AgentBoard agents={[agent("a", { waitsFor: "gone" })]} updatedAt={now} now={now} onGiveTime={() => {}} />)
  expect(screen.queryByRole("button")).toBeNull()
})

test("rows stay in place while the pointer moves over them", () => {
  vi.useFakeTimers({ now })
  const calm = [agent("a", { startedAt: before(900) }), agent("b")]
  const changed = [calm[0]!, agent("b", { asks: asks(0) }), agent("c", { asks: asks(1) })]
  const { rerender } = render(<AgentBoard agents={calm} updatedAt={now} now={now} />)
  fireEvent.pointerMove(screen.getAllByRole("article")[0]!)
  rerender(<AgentBoard agents={changed} updatedAt={now} now={now} />)
  // The new agent shows up at once. The row that was already there does not move yet, but does say it needs you.
  expect(order()).toEqual(["c", "a", "b"])
  expect(row("b").getByText("May I?")).toBeTruthy()
  act(() => void vi.advanceTimersByTime(3000))
  expect(order()).toEqual(["c", "b", "a"])
})

test("a row that moves up keeps keyboard focus", () => {
  const props = { updatedAt: now, now, renderActions: (item: BoardAgent) => <button>Stop {item.id}</button> }
  const { rerender } = render(<AgentBoard agents={[agent("a"), agent("b")]} {...props} />)
  const stop = screen.getByRole("button", { name: "Stop b" })
  stop.focus()
  rerender(<AgentBoard agents={[agent("a"), agent("b", { attempts: 9 })]} {...props} />)
  expect(order()).toEqual(["b", "a"])
  expect(document.activeElement?.textContent).toBe("Stop b")
})

test("notices silence by itself, without new data", () => {
  vi.useFakeTimers({ now })
  render(<AgentBoard agents={[agent("a", { quietLimit: 10 })]} updatedAt={before(-60)} />)
  expect(screen.getByText("Working")).toBeTruthy()
  act(() => void vi.advanceTimersByTime(7000))
  expect(screen.getByText(/No sign of life for 12 s/)).toBeTruthy()
})
