import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { AgentOrgChart, type AgentOrgChartProps } from "@/registry/default/components/agent-org-chart"
import { applyMoves, compareOrg, NOBODY, readOrg, type OrgAgent, type OrgPerson } from "@/registry/default/lib/agent-org"
import { fitsTree, layoutOrg, readingOrder, TILE, type OrgBranch } from "@/registry/default/lib/agent-org-layout"

afterEach(cleanup)

const now = new Date("2026-12-28T12:00:00Z")
const people: OrgPerson[] = [
  { id: "ann", name: "Ann Boss", canCheck: 20 },
  { id: "bo", name: "Bo Full", managerId: "ann", canCheck: 10 },
  { id: "cy", name: "Cy Away", managerId: "ann", canCheck: 10, away: { until: "2027-01-04T08:00:00Z" } },
  { id: "di", name: "Di Free", managerId: "ann", canCheck: 10 },
]
const question = { id: "q", text: "Which price?", askedAt: "2026-12-28T11:30:00Z" }
const agents: OrgAgent[] = [
  { id: "one", name: "Refunds", ownerId: "bo", checks: 8, now: "Reading" },
  { id: "two", name: "Replies", ownerId: "bo", checks: 7 },
  { id: "three", name: "Orders", ownerId: "cy", checks: 4, questions: [question] },
  { id: "four", name: "Texts", ownerId: "di", checks: 2 },
  { id: "five", name: "Letters" },
]
const read = (list = agents, staff = people) => readOrg(staff, list, now)
const kinds = (list = agents, staff = people) => read(list, staff).problems.map((problem) => problem.type)

test("finds agents nobody can answer for, and people with too much to check", () => {
  const org = read()
  expect(org.problems.map((problem) => [problem.type, "person" in problem ? problem.person.id : null])).toEqual([
    ["away", "cy"],
    ["nobody", null],
    ["over", "bo"],
  ])
  expect(org.agents.get("three")).toMatchObject({ owner: { id: "cy" }, answers: null })
  expect(org.people.get("bo")!.load).toMatchObject({ checks: 15, over: true })
})

test("an owner who is no longer listed counts as nobody", () => {
  const problem = read([{ id: "x", name: "X", ownerId: "left" }, { id: "y", name: "Y" }]).problems[0]
  expect(problem).toMatchObject({ type: "nobody", agents: [{ id: "x" }, { id: "y" }], left: [{ id: "x" }] })
})

test("questions and checks go to the cover, also through a second one, but not in circles", () => {
  const away = (id: string, coverId?: string): OrgPerson => ({ id, name: id, away: { coverId } })
  const mine: OrgAgent[] = [{ id: "x", name: "X", ownerId: "a", checks: 9, questions: [question] }]
  const org = read(mine, [away("a", "b"), away("b", "c"), { id: "c", name: "c", canCheck: 5 }])
  expect(org.people.get("c")).toMatchObject({ questions: 1, load: { checks: 9, over: true }, covers: [{ id: "a" }] })
  expect(org.people.get("a")!.load.checks).toBe(0)
  expect(kinds(mine, [away("a", "b"), away("b", "a")])).toEqual(["away"])
  expect(kinds(mine, [away("a", "ghost")])).toEqual(["away"])
})

test("being away ends by itself", () => {
  const back = people.map((person) => (person.id === "cy" ? { ...person, away: { until: "2026-12-28T08:00:00Z" } } : person))
  expect(read(agents, back).agents.get("three")!.answers?.id).toBe("cy")
})

test("an unknown number of checks is never counted as none, and no limit is never too much", () => {
  const org = read([{ id: "x", name: "X", ownerId: "a" }, { id: "y", name: "Y", ownerId: "a", checks: 900 }], [{ id: "a", name: "A" }])
  expect(org.people.get("a")!.load).toMatchObject({ checks: 900, over: false, unknown: [{ id: "x" }] })
})

test("compares before and after a move", () => {
  const compare = (agentId: string, from: string | undefined, to: string) => {
    const moves = [{ agentId, from, to }]
    return compareOrg(read(), read(applyMoves(agents, moves)), moves)
  }
  expect(compare("three", "cy", "di")).toMatchObject([
    { type: "answered", person: { id: "di" }, questions: 1 },
    { type: "load", person: { id: "di" }, before: { checks: 2 }, after: { checks: 6 } },
  ])
  expect(compare("one", "bo", "cy").map((effect) => effect.type)).toEqual(["unanswered", "load"])
  expect(compare("five", undefined, "di").map((effect) => effect.type)).toEqual(["answered", "unknown"])
  expect(compare("two", "ann", "di")[0]).toMatchObject({ type: "changed", owner: { id: "bo" } })
})

const branches = (count: number, size: number): OrgBranch[] => [
  { id: "top", agents: ["t"] },
  ...Array.from({ length: count }, (_, i) => ({ id: `p${i}`, parent: "top", agents: Array.from({ length: size }, (_, j) => `${i}-${j}`) })),
]
const overlaps = (boxes: { x: number; y: number; width: number; height: number }[]) =>
  boxes.some((a, i) => boxes.slice(i + 1).some((b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height))

test.each([1100, 924, 720, 640, 340, 280])("31 agents fit without overlap at %i px", (width) => {
  const all = branches(5, 6)
  const layout = layoutOrg(all, width, all.map((branch) => branch.id))
  const boxes = [...layout.people.values(), ...layout.agents.values(), ...layout.folds.values()]
  expect(layout.agents.size).toBe(31)
  expect(overlaps(boxes)).toBe(false)
  for (const box of boxes) {
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(width + 0.1)
    expect(box.y + box.height).toBeLessThanOrEqual(layout.height)
  }
})

test("a tree opens the most important branches that fit, an outline opens all it is asked to", () => {
  const all = branches(5, 6)
  const tree = layoutOrg(all, 740, ["p3", "p1", "p0"])
  expect([tree.mode, [...tree.open]]).toEqual(["tree", ["p3", "p1"]])
  expect(tree.agents.get("p0-0") ?? tree.agents.get("0-0")).toMatchObject({ width: TILE })
  expect(fitsTree(all, 340)).toBe(false)
  expect([...layoutOrg(all, 340, ["p3", "p1", "p0"]).open]).toEqual(["p3", "p1", "p0"])
})

test("people above each other in a circle, or below someone missing, still show", () => {
  const order = readingOrder([{ id: "a", parent: "b", agents: [] }, { id: "b", parent: "a", agents: [] }, { id: "c", parent: "ghost", agents: [] }, { id: "d", parent: "a", agents: [] }])
  expect(order.map((node) => node.id).sort()).toEqual(["a", "b", "c", "d"])
})

const show = (props: Partial<AgentOrgChartProps> = {}) => render(<AgentOrgChart people={people} agents={agents} now={now} timeZone="UTC" {...props} />)
const node = (name: RegExp) => screen.getByRole("treeitem", { name })
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }))
const details = () => screen.getByRole("region", { name: "Details" })

test("says in words what is wrong, and shows it on click", () => {
  show()
  expect(screen.getByRole("status").textContent).toBe("5 agents, 4 people, nobody to answer for 2")
  expect(within(details()).getAllByRole("listitem").map((row) => row.querySelector("p")!.textContent)).toEqual([
    "Away, and nobody covers for 1 agent. 1 question waits with no one to answer.",
    "Nobody answers for Letters.",
    "Gets 15 results to check a day and can check 10. About 5 a day go unchecked.",
  ])
  press("Show Cy Away")
  expect(details().textContent).toMatch(/Away until Mon,? 4 Jan\. Nobody answers for their agents\./)
  fireEvent.click(node(/^Orders/))
  expect(details().textContent).toContain("Nobody can answer, asked 30 min ago")
})

test("a move shows on the chart first and only happens after confirming", async () => {
  let done!: () => void
  const onHandOver = vi.fn(() => new Promise<void>((resolve) => (done = resolve)))
  show({ onHandOver })
  fireEvent.click(node(/^Orders/))
  press("Hand to someone else")
  // Whoever has room comes first.
  expect(within(screen.getByRole("list", { name: "People" })).getAllByRole("button")[0]!.textContent).toContain("Ann Boss")
  press(/^Di Free/)
  expect(onHandOver).not.toHaveBeenCalled()
  expect(node(/^Di Free/).textContent).toContain("2 → 6 of 10")
  expect(node(/^Orders/).getAttribute("aria-label")).toContain("would go to Di Free")
  expect(within(screen.getByRole("list", { name: "What changes" })).getAllByRole("listitem").map((row) => row.textContent)).toEqual([
    "Di Free would answer for Orders. Nobody does now. 1 waiting question would reach them.",
    "Di Free gets 6 results to check a day instead of 2, and can check 10.",
    "Di Free still has to say yes.",
  ])
  press("Hand over")
  expect(onHandOver).toHaveBeenCalledWith([{ agentId: "three", from: "cy", to: "di" }])
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Hand over" }).disabled).toBe(true)
  await act(async () => done())
  expect(screen.queryByRole("group", { name: "Before you hand over" })).toBeNull()
})

test("a failed move stays planned, and cancel puts everything back", async () => {
  show({ onHandOver: () => Promise.reject(new Error("no")) })
  fireEvent.click(node(/^Refunds/))
  press("Hand to someone else")
  press(/^Di Free/)
  await act(async () => press("Hand over"))
  expect(screen.getByRole("alert").textContent).toContain("not confirmed")
  press("Cancel")
  expect(node(/^Refunds/).getAttribute("aria-label")).toContain("belongs to Bo Full")
})

test("hands over everything of someone who is away or missing", () => {
  const onHandOver = vi.fn()
  show({ onHandOver, agents: [...agents, { id: "six", name: "Maps", ownerId: "gone" }] })
  press("Show agents with nobody responsible")
  press("Hand over all 2")
  press(/^Di Free/)
  press("Hand over")
  expect(onHandOver).toHaveBeenCalledWith([
    { agentId: "five", from: undefined, to: "di" },
    { agentId: "six", from: "gone", to: "di" },
  ])
})

test("dragging an agent onto a person plans the move", () => {
  show({ onHandOver: vi.fn() })
  // The test page has no positions, so the chart starts at 0, 0 and is 960 px wide.
  const target = layoutOrg(
    [
      { id: "ann", agents: [] },
      { id: "bo", parent: "ann", agents: ["one", "two"] },
      { id: "cy", parent: "ann", agents: ["three"] },
      { id: "di", parent: "ann", agents: ["four"] },
      { id: NOBODY, agents: ["five"] },
    ],
    960,
    ["bo", "cy", "di", NOBODY]
  ).areas.get("di")!
  const to = { clientX: target.x + 20, clientY: target.y + 20 }
  const agent = node(/^Refunds/)
  screen.getByRole("tree").parentElement!.setPointerCapture = () => {}
  const mouse = (type: string, at: object) => {
    const event = new MouseEvent(type, { bubbles: true, button: 0, buttons: 1, ...at })
    Object.defineProperty(event, "pointerType", { value: "mouse" })
    fireEvent(agent, event)
  }
  mouse("pointerdown", { clientX: 0, clientY: 0 })
  mouse("pointermove", to)
  expect(agent.textContent).toContain("2 → 10 of 10")
  mouse("pointerup", to)
  expect(screen.getByRole("group", { name: "Before you hand over" }).textContent).toContain("Bo Full gets 7 results")
})

test("the whole chart is one tab stop, and the arrow keys move through it", () => {
  show()
  const tree = screen.getByRole("tree")
  const active = () => document.activeElement!.getAttribute("aria-label")!.split(",")[0]
  const key = (name: string) => fireEvent.keyDown(document.activeElement!, { key: name })
  expect(tree.querySelectorAll('[tabindex="0"]')).toHaveLength(1)
  act(() => node(/^Ann Boss/).focus())
  key("ArrowDown")
  expect(active()).toBe("Bo Full")
  key("ArrowRight")
  expect(active()).toBe("Refunds")
  key("ArrowLeft")
  expect(active()).toBe("Bo Full")
  key("ArrowLeft")
  expect(node(/^Refunds/).textContent).not.toContain("Refunds")
  key("ArrowLeft")
  expect(active()).toBe("Ann Boss")
  key("End")
  expect(active()).toBe("Letters")
  key("Enter")
  expect(details().textContent).toContain("Nobody is responsible for it.")
  key("Escape")
  expect(active()).toBe("Letters")
  expect(details().textContent).toContain("Nobody answers for Letters.")
})

test("without onHandOver it is only for looking", () => {
  show()
  fireEvent.click(node(/^Refunds/))
  expect(screen.queryByRole("button", { name: "Hand to someone else" })).toBeNull()
})

test("says when a new owner has not confirmed, and when the news is old", () => {
  show({ agents: [{ ...agents[3]!, accepted: false }], updatedAt: "2026-12-28T11:50:00Z" })
  expect(details().textContent).toContain("Has not said yes to Texts.")
  expect(screen.getAllByRole("status")[1]!.textContent).toContain("No news for 10 min")
  expect(document.querySelector(".animate-agent-fork")).toBeNull()
})

test("copes with nobody and nothing", () => {
  show({ people: [], agents: [] })
  expect(details().textContent).toBe("No agents yet.")
})
