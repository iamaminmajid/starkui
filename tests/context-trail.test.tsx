import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { ContextTrail, type ContextTrailProps } from "@/registry/default/components/context-trail"
import { followFact, planRerun, reviewTrail, startRerun, type Trail, type TrailFact } from "@/registry/default/lib/context-trail"

afterEach(cleanup)

const agents: Trail["agents"] = [
  { id: "a", name: "Reading", status: "done" },
  { id: "b", name: "Planning", status: "done" },
  { id: "c", name: "Booking", status: "done" },
]
const fact = (id: string, received: TrailFact["received"], extra: Partial<TrailFact> = {}): TrailFact => ({
  id,
  text: `Fact ${id}`,
  foundBy: "a",
  source: { title: "Email" },
  received,
  ...extra,
})
const same = (id: string) => ({ text: `Fact ${id}` })
const states = (item: TrailFact, list = agents) => followFact(item, list).map((pass) => pass.state)

const trail: Trail = {
  agents,
  facts: [
    fact("ok", { b: same("ok"), c: same("ok") }),
    fact("late", { b: same("late"), c: null }),
    fact("early", { b: { text: "Fact other" }, c: { text: "Fact other" } }, { effect: "It went wrong." }),
  ],
}

const setup = (props: Partial<ContextTrailProps> = {}) => render(<ContextTrail trail={trail} {...props} />)
const open = (name: RegExp) => fireEvent.click(screen.getByRole("button", { name, expanded: false }))
const press = (name: string | RegExp) => act(async () => void fireEvent.click(screen.getByRole("button", { name })))

test("a loss counts once, where it happened", () => {
  expect(states(fact("x", { b: null, c: null }))).toEqual(["found", "lost", "gone"])
  expect(states(fact("x", { b: { text: "New" }, c: { text: "New" } }))).toEqual(["found", "changed", "changed"])
  expect(reviewTrail(trail).open).toEqual([
    { factId: "late", agentId: "c", state: "lost" },
    { factId: "early", agentId: "b", state: "changed" },
  ])
  expect(reviewTrail(trail).arrived).toBe(1)
})

test("other words count as changed until someone compared the meaning", () => {
  expect(states(fact("x", { b: { text: " Fact  x " }, c: { text: "X" } }))).toEqual(["found", "kept", "changed"])
  expect(states(fact("x", { b: { text: "X", sameMeaning: "Lea" }, c: { text: "X" } }))).toEqual(["found", "reworded", "reworded"])
})

test("a doubt that is not passed on is a loss, also when no source was given", () => {
  const doubted = { text: "Fact x", unchecked: true }
  expect(states(fact("x", { b: doubted, c: same("x") }, { unchecked: "No answer." }))).toEqual(["found", "kept", "doubt-lost"])
  expect(states(fact("x", { b: same("x"), c: same("x") }, { source: undefined }))).toEqual(["found", "doubt-lost", "doubt-lost"])
  const changed = followFact(fact("x", { b: { text: "X", unchecked: true }, c: { text: "X" } }, { unchecked: "No answer." }), agents)
  expect(changed.map((pass) => pass.isNew)).toEqual([false, true, true])
})

test("not recorded is not the same as lost, left out or still to come", () => {
  expect(states(fact("x", {}))).toEqual(["found", "unknown", "unknown"])
  expect(states(fact("x", { b: { leftOut: "Not needed." } }))).toEqual(["found", "left-out", "gone"])
  expect(reviewTrail({ agents, facts: [fact("x", { b: { leftOut: "Not needed." } })] }).open).toEqual([])
  const running = agents.map((agent) => (agent.id === "c" ? { ...agent, status: "working" as const } : agent))
  expect(states(fact("x", { b: same("x") }), running)).toEqual(["found", "kept", "waiting"])
  expect(states(fact("x", { b: { leftOut: "Not needed." } }), running)).toEqual(["found", "left-out", "gone"])
  expect(states(fact("x", { c: same("x") }, { foundBy: "b" }))).toEqual(["before", "found", "kept"])
})

test("a run with a failed agent is finished, although later agents never start", () => {
  const list = (b: "failed" | "done", c: "waiting" | "done"): Trail => ({
    agents: [agents[0]!, { ...agents[1]!, status: b }, { ...agents[2]!, status: c }],
    facts: [],
  })
  expect(reviewTrail(list("failed", "waiting")).finished).toBe(true)
  expect(reviewTrail(list("done", "waiting")).finished).toBe(false)
})

test("running again starts at the first loss and keeps the doubt", () => {
  const doubted: Trail = { agents, facts: [...trail.facts, fact("sure", { b: same("sure"), c: same("sure") }, { unchecked: "No answer." })] }
  expect(planRerun(doubted, ["ok"])).toBeNull()
  expect(planRerun(doubted, ["late"])).toMatchObject({ from: "c", agentIds: ["c"] })
  const plan = planRerun(doubted, ["late", "sure"])!
  expect(plan).toEqual({
    from: "b",
    agentIds: ["b", "c"],
    give: [
      { factId: "late", agentId: "c", text: "Fact late", unchecked: undefined },
      { factId: "sure", agentId: "b", text: "Fact sure", unchecked: "No answer." },
    ],
  })

  const next = startRerun(doubted, plan, "Lea")
  expect(next.agents.map((agent) => agent.status)).toEqual(["done", "working", "waiting"])
  expect(next.facts.map((item) => states(item, next.agents))).toEqual([
    ["found", "kept", "waiting"],
    ["found", "kept", "kept"],
    ["found", "changed", "waiting"],
    ["found", "kept", "waiting"],
  ])
  expect(doubted.agents[1]!.status).toBe("done")
})

test("shows where it was lost, what changed and what it led to", () => {
  const { container } = setup()
  expect(screen.getByText("Booking got 1 of 3 facts complete")).toBeTruthy()
  expect(screen.getByText("2 need a look")).toBeTruthy()
  expect(screen.getByText("Never reached Booking")).toBeTruthy()
  open(/Fact early.*Changed on the way to Planning/)
  expect(container.querySelector("ins")?.textContent).toBe("other")
  expect(container.querySelector("del")?.textContent).toBe("early")
  expect(screen.getByText("It went wrong.")).toBeTruthy()
  expect(screen.queryByRole("button", { name: /again|fine/ })).toBeNull()
})

test("gives picked facts back in one go, and keeps them picked when it fails", async () => {
  const onRunAgain = vi.fn().mockRejectedValueOnce(new Error()).mockResolvedValue(undefined)
  setup({ onRunAgain })
  expect(screen.queryByRole("button", { name: "Run again" })).toBeNull()
  open(/Fact late/)
  await press("Give to Booking again")
  expect(screen.getByText("Booking runs again with 1 fact.")).toBeTruthy()
  await press("Pick all 2")
  expect(screen.getByText("Planning and Booking run again with 2 facts.")).toBeTruthy()
  await press("Run again")
  expect(screen.getByText(/No confirmation/)).toBeTruthy()
  await press("Run again")
  expect(onRunAgain).toHaveBeenCalledTimes(2)
  expect(onRunAgain.mock.lastCall![0].give).toHaveLength(2)
  expect(screen.queryByRole("button", { name: "Run again" })).toBeNull()
})

test("nothing can be given back while an agent works", () => {
  setup({ onRunAgain: vi.fn(), trail: { ...trail, agents: agents.map((agent) => (agent.id === "c" ? { ...agent, status: "working" } : agent)) } })
  expect(screen.getByText("Booking is working")).toBeTruthy()
  expect(screen.queryByRole("button", { name: /Pick/ })).toBeNull()
})

test("a loss can be called fine, and that can be taken back", async () => {
  const onAcceptedChange = vi.fn()
  const { rerender } = setup({ onAcceptedChange })
  open(/Fact late/)
  // jsdom ignores inert, so the buttons of folded facts are found too.
  fireEvent.click(screen.getAllByRole("button", { name: "That’s fine" })[0]!)
  expect(onAcceptedChange).toHaveBeenLastCalledWith("late", "c", true)
  const facts = trail.facts.map((item) => (item.id === "late" ? { ...item, accepted: { c: "Lea" } } : item))
  rerender(<ContextTrail trail={{ agents, facts }} onAcceptedChange={onAcceptedChange} />)
  expect(screen.getByText("Never reached Booking. Lea said that’s fine")).toBeTruthy()
  expect(screen.getByText("1 needs a look")).toBeTruthy()
  await press("Not fine after all")
  expect(onAcceptedChange).toHaveBeenLastCalledWith("late", "c", false)
})

test("says when a message between agents was not recorded", () => {
  setup({ trail: { ...trail, agents: [agents[0]!, { ...agents[1]!, message: "Plan it." }, agents[2]!] } })
  expect(screen.getByText("Plan it.")).toBeTruthy()
  expect(screen.getByText("not recorded")).toBeTruthy()
})

test("a fact that arrived still says that nobody checked it", () => {
  const doubted = { text: "Fact x", unchecked: true }
  setup({ trail: { agents, facts: [fact("x", { b: doubted, c: doubted }, { unchecked: "No answer." })] } })
  expect(screen.getByRole("button", { name: /Reached Booking. Not checked/ })).toBeTruthy()
  expect(screen.queryByText(/need a look/)).toBeNull()
})
