import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { AgentVote, type AgentVoteProps, type VoteSource } from "@/registry/default/components/agent-vote"
import { compare, type AnsweringAgent } from "@/registry/default/lib/agent-answers"
import {
  followedOthers,
  groupBySource,
  originOf,
  positionsAt,
  readVote,
  tally,
  toComparedPoint,
  type VoteMove,
  type VoteRound,
} from "@/registry/default/lib/agent-vote"

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const agents: AnsweringAgent[] = ["Ann", "Ben", "Cleo", "Dan", "Eve"].map((name) => ({ id: name.toLowerCase(), name }))
const answers = [
  { id: "tue", text: "Tuesday" },
  { id: "thu", text: "Thursday" },
]
const sources: VoteSource[] = [
  { id: "page", title: "Page", excerpt: "Tuesday it is." },
  { id: "email", title: "Email", excerpt: "See the page.", basedOn: "page" },
  { id: "notice", title: "Notice", excerpt: "Closed." },
  { id: "records", title: "Records", excerpt: "Late." },
  { id: "storm", title: "Storm", excerpt: "Did not load.", checked: false },
]
const move = (agentId: string, answerId: string | null, ...sourceIds: string[]): VoteMove => ({ agentId, answerId, sourceIds })
const rounds: VoteRound[] = [
  { id: "1", moves: [move("ann", "tue", "page"), move("ben", "tue", "email"), { agentId: "eve", answerId: null, reason: "The file was locked." }] },
  { id: "2", moves: [move("cleo", "thu", "notice"), move("dan", "thu", "records")] },
  { id: "3", moves: [{ ...move("cleo", "tue", "page"), reason: "The page should know." }] },
]
const at = (index: number) => tally(answers, positionsAt(rounds, index, agents), sources)

const setup = (props: Partial<AgentVoteProps> = {}) =>
  render(<AgentVote question="When?" agents={agents} answers={answers} rounds={rounds} sources={sources} {...props} />)
const lane = (text: string) => within(screen.getByRole("list", { name: "Answers" })).getByText(text).closest("li")!

test("agents keep their position until they move", () => {
  const position = (index: number, id: string) => positionsAt(rounds, index, agents).find((entry) => entry.agentId === id)!
  expect(position(0, "cleo").answerId).toBeNull()
  expect(position(1, "cleo").answerId).toBe("thu")
  expect(position(2, "cleo")).toMatchObject({ answerId: "tue", since: 2 })
  expect(position(2, "ann")).toMatchObject({ answerId: "tue", since: 0 })
})

test("a source that repeats another one counts as the original", () => {
  expect(originOf("email", sources)).toEqual({ id: "page", checked: true })
  expect(at(2)[0]).toMatchObject({ agentIds: ["ann", "ben", "cleo"], sources: 1, withoutSource: [] })
  expect(at(2)[0]!.groups).toHaveLength(1)
})

test("a repeat of something nobody checked is no evidence, and neither is an unknown source", () => {
  const list = [{ id: "a", basedOn: "b" }, { id: "b", checked: false }]
  expect(originOf("a", list).checked).toBe(false)
  expect(originOf("typo", list).checked).toBe(false)
})

test("sources that repeat each other do not loop and count once", () => {
  const loop = [{ id: "a", basedOn: "b" }, { id: "b", basedOn: "a" }]
  expect(originOf("a", loop)).toEqual(originOf("b", loop))
})

test("an agent that shares sources with two groups joins them", () => {
  const positions = [move("ann", "tue", "page"), move("ben", "tue", "notice"), move("cleo", "tue", "records"), move("dan", "tue", "page", "records")]
  const groups = groupBySource(positions.map((entry) => ({ ...entry, since: 0 })), sources)
  expect(groups.map((group) => group.agentIds)).toEqual([["ann", "cleo", "dan"], ["ben"]])
})

test("agents without a checked source are never one group", () => {
  const positions = [move("ann", "tue"), move("ben", "tue"), move("cleo", "tue", "storm")].map((entry) => ({ ...entry, since: 0 }))
  expect(groupBySource(positions, sources)).toHaveLength(3)
  expect(tally(answers, positions, sources)[0]).toMatchObject({ sources: 0, withoutSource: ["ann", "ben", "cleo"] })
})

test("reads who leads, and who has more behind it", () => {
  expect(readVote(at(1)).leading).toHaveLength(2)
  const { leading, strongerElsewhere } = readVote(at(2))
  expect(leading.map((entry) => entry.answer.id)).toEqual(["tue"])
  expect(strongerElsewhere).toEqual([])
  const more = tally(answers, [...positionsAt(rounds, 2, agents).slice(0, 4), { ...move("eve", "thu", "notice"), since: 3 }], sources)
  expect(readVote(more).strongerElsewhere.map((entry) => entry.answer.id)).toEqual(["thu"])
  expect(readVote(tally(answers, [], sources)).leading).toEqual([])
})

test("notices when an agent only followed the others", () => {
  expect(followedOthers(rounds, 2, rounds[2]!.moves[0]!, agents, sources)).toBe(true)
  expect(followedOthers(rounds, 1, rounds[1]!.moves[0]!, agents, sources)).toBe(false)
  expect(followedOthers(rounds, 2, move("cleo", "tue", "records"), agents, sources)).toBe(true)
  expect(followedOthers(rounds.slice(0, 1), 1, move("dan", "tue", "records"), agents, sources)).toBe(false)
})

test("hands the end of the vote to a person", () => {
  const point = toComparedPoint({ id: "day", label: "Day" }, answers, rounds, agents)
  expect(compare(point)).toBe("differs")
  expect(point.answers[0]!.positions.map((position) => position.agentId)).toEqual(["ann", "ben", "cleo"])
  expect(point.noAnswer).toEqual([{ agentId: "eve", reason: "The file was locked." }])
})

test("says that a majority rests on one source", () => {
  setup()
  expect(screen.getByRole("status").textContent).toBe("3 of 5 agents say Tuesday, but all 3 rely on one source.")
  expect(lane("Tuesday").textContent).toContain("3 agents, 1 source: Ann, Ben and Cleo")
  expect(lane("Thursday").textContent).toContain("1 agent, 1 source: Dan")
})

test("draws agents with the same source as one line in one shell", () => {
  const { container } = setup()
  expect(container.querySelectorAll('[data-slot="agent-vote-shared"]')).toHaveLength(1)
  const ends = (id: string) => [...container.querySelectorAll(`path[data-agent="${id}"]`)].length
  expect(ends("ann")).toBe(3)
  expect(ends("ben")).toBe(0)
})

test("going back shows the vote as it was", () => {
  setup()
  expect(lane("No answer").textContent).toContain("1 agent: Eve")
  fireEvent.change(screen.getByRole("slider"), { target: { value: "1" } })
  expect(lane("No answer yet").textContent).toContain("1 agent: Eve")
  expect(screen.getByRole("status").textContent).toContain("The agents are split. 2 say Tuesday and 2 say Thursday.")
  expect(screen.getByRole("slider").getAttribute("aria-valuetext")).toBe("Round 2 of 3")
})

test("says why agents moved, and that nothing new came with it", () => {
  setup()
  const changes = screen.getByRole("list", { name: "What changed: Round 3" })
  expect(changes.textContent).toContain("Cleo moved from Thursday to Tuesday. The page should know.")
  expect(changes.textContent).toContain("It brought no new source.")
})

test("following one agent shows its whole way and the passages", () => {
  setup()
  fireEvent.click(screen.getByRole("button", { name: "Ben" }))
  const said = screen.getByRole("list", { name: "What Ben said" })
  expect(said.textContent).toContain("Start: says Tuesday.")
  expect(said.textContent).toContain("Repeats Page, so they count as one.")
  fireEvent.click(screen.getByRole("button", { name: "Ben" }))
  expect(screen.queryByRole("list", { name: "What Ben said" })).toBeNull()
})

test("names what nobody could verify once the vote is over", () => {
  const more = [...rounds, { id: "4", moves: [move("dan", "thu", "storm")] }]
  const { rerender } = setup({ rounds: more })
  expect(screen.getByText("Dan had no checked source.").parentElement!.textContent).toContain("Nobody knows if this answer is right.")
  expect(screen.getByText("Eve gave no answer.").parentElement!.textContent).toContain("The file was locked.")
  expect(lane("Thursday").textContent).toContain("1 agent, not checked")

  const working = agents.map((agent) => ({ ...agent, status: "working" as const }))
  rerender(<AgentVote question="When?" agents={working} answers={answers} rounds={more} sources={sources} />)
  expect(screen.queryByText("Eve gave no answer.")).toBeNull()
  expect(screen.getByText("5 agents still working")).toBeTruthy()
  expect(screen.queryByRole("button", { name: "Replay" })).toBeNull()
})

test("follows new rounds, unless the person went back", () => {
  const { rerender } = setup({ rounds: rounds.slice(0, 2) })
  const show = (count: number) => rerender(<AgentVote question="When?" agents={agents} answers={answers} rounds={rounds.slice(0, count)} sources={sources} />)
  show(3)
  expect(screen.getByRole("status").textContent).toContain("3 of 5")
  show(2)
  fireEvent.change(screen.getByRole("slider"), { target: { value: "0" } })
  show(3)
  expect(screen.getByRole("status").textContent).toContain("2 of 5")
})

test("replays from the start and ends at the newest round", () => {
  vi.useFakeTimers()
  setup()
  fireEvent.click(screen.getByRole("button", { name: "Replay" }))
  expect(screen.getByRole("slider")).toHaveProperty("value", "0")
  for (const value of ["1", "2"]) {
    act(() => void vi.advanceTimersByTime(1200))
    expect(screen.getByRole("slider")).toHaveProperty("value", value)
  }
  act(() => void vi.advanceTimersByTime(5000))
  expect(screen.getByRole("slider")).toHaveProperty("value", "2")
})

test("works before the first round and without agents", () => {
  const { rerender } = setup({ rounds: [], agents: agents.map((agent) => ({ ...agent, status: "working" as const })) })
  expect(screen.getByText("5 agents are looking for an answer")).toBeTruthy()
  rerender(<AgentVote question="When?" agents={[]} answers={answers} rounds={rounds} sources={sources} />)
  expect(screen.getByText("No agent answered.")).toBeTruthy()
})
