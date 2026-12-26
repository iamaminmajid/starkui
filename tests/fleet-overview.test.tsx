import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { FleetOverview } from "@/registry/default/components/fleet-overview"
import { enclose, layoutFleet, pack } from "@/registry/default/lib/fleet-overview-layout"
import { explain, readFleet, withHelpers, YOU, type FleetAgent } from "@/registry/default/lib/fleet-overview"

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const now = new Date("2026-12-28T12:00:00Z")
const ago = (seconds: number) => new Date(now.getTime() - seconds * 1000)
const agent = (id: string, startedBy?: string, more: Partial<FleetAgent> = {}): FleetAgent => ({
  id,
  name: `Agent ${id}`,
  startedBy,
  status: "working",
  lastSeenAt: ago(5),
  cost: 1,
  ...more,
})
const done = (id: string, startedBy?: string, more: Partial<FleetAgent> = {}) => agent(id, startedBy, { status: "done", ...more })
const read = (list: FleetAgent[]) => readFleet(list, { now })
const kinds = (list: FleetAgent[]) => Object.fromEntries([...read(list).byId].map(([id, node]) => [id, node.kind]))
const gaps = (list: FleetAgent[], id: string) => read(list).byId.get(id)!.gaps.map((gap) => `${gap.node.agent.id} ${gap.reason}`)

test("an agent that went quiet is unknown, not working", () => {
  expect(
    kinds([
      agent("fresh", undefined, { lastSeenAt: ago(60) }),
      agent("quiet", undefined, { lastSeenAt: ago(61) }),
      agent("slow", undefined, { lastSeenAt: ago(61), quietLimit: 90 }),
      agent("never", undefined, { lastSeenAt: undefined }),
      agent("broken", undefined, { lastSeenAt: "yesterday-ish" }),
    ])
  ).toEqual({ fresh: "working", quiet: "unknown", slow: "working", never: "unknown", broken: "unknown" })
})

test("a problem deep down is known at the top", () => {
  const fleet = read([agent("a"), agent("b", "a"), agent("c", "b"), agent("d", "c", { status: "failed" }), agent("other")])
  expect(fleet.byId.get("a")!.troubleBelow.map((node) => node.agent.id)).toEqual(["d"])
  expect(fleet.byId.get("a")!.size).toBe(3)
  expect(fleet.byId.get("other")!.troubleBelow).toEqual([])
  expect(fleet.look.map((node) => node.agent.id)).toEqual(["d"])
})

test("done is not believed while a helper failed, runs, was stopped, went quiet or was not checked", () => {
  const list = [
    done("top", undefined),
    agent("f", "top", { status: "failed" }),
    agent("w", "top"),
    agent("s", "top", { status: "stopped" }),
    agent("q", "top", { lastSeenAt: ago(500) }),
    done("n", "top"),
    done("ok", "top", { checkedBy: "top" }),
  ]
  expect(gaps(list, "top")).toEqual(["f failed", "w working", "s stopped", "q unknown", "n unchecked", "top unchecked"])
  expect(read(list).byId.get("top")!.kind).toBe("doubtful")
  // One line for the agent that claims to be done, not one for each thing it hides.
  expect(read(list).look.map((node) => node.agent.id)).toEqual(["top"])
  expect(explain(read(list).byId.get("top")!, now)).toBe("Says it is done, but Agent f failed, and 5 more things are open.")
})

test("an agent can't check itself, and a real check settles everything that ended below it", () => {
  const list = (checkedBy?: string) => [done("top", undefined, { checkedBy }), agent("f", "top", { status: "failed" }), done("n", "top")]
  expect(kinds(list("top")).top).toBe("doubtful")
  expect(kinds(list(YOU)).top).toBe("done")
  expect(read(list(YOU)).look).toEqual([])
  // What still runs was not part of that check.
  expect(gaps([...list(YOU), agent("w", "top")], "top")).toEqual(["w working"])
})

test("an unchecked helper is no alarm while the agent above it still works, unless it says itself that something is open", () => {
  expect(kinds([agent("top"), done("n", "top"), done("u", "top", { unchecked: ["the tax"] })])).toEqual({ top: "working", n: "done", u: "doubtful" })
})

test("a failure is settled when another agent took over, but not when that one failed too or they point at each other", () => {
  const failed = (id: string, replacedBy?: string) => agent(id, "top", { status: "failed", replacedBy })
  const look = (list: FleetAgent[]) => read([agent("top"), ...list]).look.map((node) => node.agent.id)
  expect(look([failed("a", "b"), agent("b", "top")])).toEqual([])
  expect(look([failed("a", "b"), failed("b")])).toEqual(["b"])
  expect(look([failed("a", "gone")])).toEqual(["a"])
  expect(look([failed("a", "b"), failed("b", "a")])).toEqual(["a", "b"])
})

test("every agent is shown once, also with missing or circular parents", () => {
  const fleet = read([agent("x", "y"), agent("y", "x"), agent("z", "y"), agent("self", "self"), agent("lost", "nobody"), agent("x", "y")])
  expect(fleet.tops.flatMap(withHelpers).map((node) => node.agent.id).sort()).toEqual(["lost", "self", "x", "y", "z"])
  expect(fleet.byId.get("lost")!.orphan).toBe(true)
  expect(fleet.byId.get("self")!.orphan).toBe(false)
})

test("a cost nobody reported is missing, not zero", () => {
  expect(read([agent("a"), agent("b", "a", { cost: undefined }), agent("c", "b", { cost: 2 })]).cost).toEqual({ total: 3, missing: 1 })
})

test("when nobody reports, the connection is the suspect", () => {
  expect(read([agent("a", undefined, { lastSeenAt: ago(90) }), agent("b", undefined, { lastSeenAt: ago(200) })]).silentSince).toEqual(ago(90))
  expect(read([agent("a"), agent("b", undefined, { lastSeenAt: ago(200) })]).silentSince).toBeNull()
})

const crowd = [
  ...Array.from({ length: 12 }, (_, index) => agent(`t${index}`)),
  ...Array.from({ length: 36 }, (_, index) => agent(`h${index}`, `t${Math.floor((index * index) / 110)}`)),
  ...Array.from({ length: 16 }, (_, index) => agent(`d${index}`, `h${index % 5}`)),
]

test.each([336, 900])("64 agents don't overlap or stick out at %i px", (width) => {
  const { tops } = read(crowd)
  const { spots, height } = layoutFleet(tops, { width, maxHeight: 440, labelWidth: 104, sizeOf: () => 9 })
  expect(spots.size).toBe(64)
  const check = (nodes: typeof tops, inside?: { x: number; y: number; r: number }) => {
    nodes.forEach((node, index) => {
      const { ring, core } = spots.get(node.agent.id)!
      if (inside) expect(Math.hypot(ring.x - inside.x, ring.y - inside.y) + ring.r).toBeLessThanOrEqual(inside.r)
      else {
        expect(ring.x - ring.r).toBeGreaterThanOrEqual(0)
        expect(ring.x + ring.r).toBeLessThanOrEqual(width)
        expect(ring.y + ring.r).toBeLessThanOrEqual(height)
      }
      const near = [...nodes.slice(index + 1).map((other) => spots.get(other.agent.id)!.ring)]
      for (const other of near) expect(Math.hypot(ring.x - other.x, ring.y - other.y)).toBeGreaterThan(ring.r + other.r)
      for (const helper of node.helpers) {
        const other = spots.get(helper.agent.id)!.ring
        expect(Math.hypot(core.x - other.x, core.y - other.y)).toBeGreaterThan(core.r + other.r)
      }
      check(node.helpers, ring)
    })
  }
  check(tops)
})

test("a new helper doesn't move the ones before it", () => {
  const radii = [12, 8, 9, 20, 8, 10]
  expect(pack([...radii, 9]).slice(0, radii.length)).toEqual(pack(radii))
  const ring = enclose([{ x: 0, y: 0, r: 5 }, { x: 20, y: 0, r: 5 }])
  expect(ring.x).toBeCloseTo(10, 1)
  expect(ring.r).toBeCloseTo(15, 1)
})

const deep = [
  agent("a", undefined, { name: "Returns" }),
  agent("b", "a", { name: "Photos", cost: 2 }),
  agent("c", "b", { name: "Blur check", status: "failed", problem: "It can’t open the file.", cost: undefined }),
  agent("d", "b", { name: "Damage check" }),
  agent("e", undefined, { name: "Prices" }),
]
const ring = (name: RegExp) => screen.getByRole("button", { name })
const details = () => screen.getByRole("heading", { level: 3 }).closest<HTMLElement>("[class*=space-y-4]")!

test("the top says what is wrong below, and opening goes down one level at a time", () => {
  render(<FleetOverview agents={deep} now={now} />)
  ring(/^Returns\. Working\. 3 helpers\. Blur check: failed\./)
  // Helpers of helpers are drawn, but can't be reached yet.
  expect(document.querySelector('[data-open="b"]')!.hasAttribute("inert")).toBe(true)
  fireEvent.click(document.querySelector('[data-open="a"]')!)
  expect(document.querySelector('[data-open="b"]')!.hasAttribute("inert")).toBe(false)
  expect(document.querySelector('[data-open="e"]')!.hasAttribute("inert")).toBe(true)
  expect(within(details()).getByText(/At least \$4\.00/)).toBeTruthy()
  expect(within(details()).getByText("1 to look at below it")).toBeTruthy()
  fireEvent.click(document.querySelector('[data-open="b"]')!)
  fireEvent.click(document.querySelector('[data-open="c"]')!)
  expect(screen.getByRole("heading", { level: 3 }).textContent).toBe("Blur check")
  expect(within(details()).getByText("Not known")).toBeTruthy()
})

test("arrow keys, Enter and Escape", () => {
  render(<FleetOverview agents={deep} now={now} />)
  const first = document.querySelector<HTMLElement>('[data-open="a"]')!
  expect(first.tabIndex).toBe(0)
  first.focus()
  fireEvent.keyDown(first, { key: "ArrowRight" })
  expect(document.activeElement!.getAttribute("data-open")).toBe("e")
  fireEvent.keyDown(document.activeElement!, { key: "ArrowLeft" })
  expect(document.activeElement).toBe(first)
  fireEvent.click(first, { detail: 0 })
  expect(document.activeElement!.getAttribute("data-open")).toBe("b")
  fireEvent.keyDown(document.activeElement!, { key: "Escape" })
  expect(document.activeElement).toBe(first)
  expect(screen.queryByRole("heading", { level: 3 })).toBeNull()
})

test("a deep problem opens straight from the list, and can be tried again", async () => {
  const onRetry = vi.fn()
  render(<FleetOverview agents={deep} now={now} onRetry={onRetry} />)
  fireEvent.click(ring(/^Open Blur check$/))
  expect(document.activeElement).toBe(screen.getByRole("heading", { level: 3, name: "Blur check" }))
  expect(within(screen.getByRole("navigation")).getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Agents", "Returns", "Photos", "Blur check"])
  fireEvent.click(ring(/^Try again$/))
  await waitFor(() => expect(onRetry).toHaveBeenCalledWith("c"))
})

test("stopping asks first and names everything that still runs", async () => {
  const onStop = vi.fn()
  render(<FleetOverview agents={deep} now={now} onStop={onStop} />)
  fireEvent.click(document.querySelector('[data-open="a"]')!)
  fireEvent.click(ring(/^Stop all 3$/))
  expect(onStop).not.toHaveBeenCalled()
  expect(screen.getByText(/This stops 3 agents/)).toBeTruthy()
  fireEvent.click(ring(/^Stop all 3$/))
  await waitFor(() => expect(onStop).toHaveBeenCalledWith("a", ["a", "b", "d"]))
})

test("a question can be answered, and a failed answer is kept", async () => {
  const onAnswer = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined)
  render(<FleetOverview agents={[agent("a", undefined, { name: "Offers", asks: { question: "Keep it in?", options: ["Keep it"] } })]} now={now} onAnswer={onAnswer} />)
  fireEvent.click(ring(/^Open Offers$/))
  const field = screen.getByLabelText<HTMLInputElement>("Answer Offers")
  fireEvent.change(field, { target: { value: " For now " } })
  fireEvent.submit(field.form!)
  expect((await screen.findByRole("alert")).textContent).toBe("That did not go through. Try again.")
  expect(field.value).toBe(" For now ")
  fireEvent.click(ring(/^Keep it$/))
  await waitFor(() => expect(onAnswer.mock.calls).toEqual([["a", "For now"], ["a", "Keep it"]]))
})

test("the list has every agent as text", () => {
  render(<FleetOverview title="Fleet" agents={deep} now={now} />)
  fireEvent.click(ring(/^Show list$/))
  const list = screen.getByRole("list", { name: "Fleet" })
  expect(within(list).getAllByRole("listitem")).toHaveLength(5)
  expect(within(list).getByRole("button", { name: /Blur check, Failed\. It can’t open the file\./ })).toBeTruthy()
})

test("an agent goes unknown while you watch", () => {
  vi.useFakeTimers({ now })
  render(<FleetOverview agents={[agent("a", undefined, { name: "Rugs" })]} />)
  ring(/^Rugs\. Working\.$/)
  act(() => void vi.advanceTimersByTime(57_000))
  ring(/^Rugs\. Not reporting\. Nothing heard for 1 min\./)
})

test("the open agent can disappear, and there can be none at all", () => {
  const { rerender } = render(<FleetOverview agents={deep} now={now} />)
  fireEvent.click(ring(/^Open Blur check$/))
  rerender(<FleetOverview agents={deep.slice(4)} now={now} />)
  expect(screen.queryByRole("heading", { level: 3 })).toBeNull()
  rerender(<FleetOverview agents={[]} now={now} />)
  expect(screen.getByText("No agents yet.")).toBeTruthy()
})
