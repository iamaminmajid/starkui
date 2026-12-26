import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { SearchTrail } from "@/registry/default/components/search-trail"
import { describeStep, pathTo, readTrail, type TrailStep } from "@/registry/default/lib/search-trail"
import { layoutTrail, type LayoutNode } from "@/registry/default/lib/search-trail-layout"

afterEach(cleanup)

const search = (id: string, more: Partial<TrailStep> = {}): TrailStep => ({ id, kind: "search", label: id, state: "done", read: { seen: 5, of: 50 }, ...more })
const page = (id: string, from: string | undefined, more: Partial<TrailStep> = {}): TrailStep => ({ id, from, kind: "page", label: id, state: "done", read: "all", ...more })
const outcomes = (steps: TrailStep[]) => Object.fromEntries(readTrail(steps).nodes.map((node) => [node.step.id, node.outcome]))

const trail: TrailStep[] = [
  search("web"),
  page("good", "web", { used: true, found: "€640" }),
  page("half", "good", { used: true, read: { seen: 2, of: 19 } }),
  page("other", "web", { found: "Too big" }),
  page("nothing", "web"),
  page("glance", "web", { read: { seen: 1, of: 6 } }),
  page("broken", "web", { state: "failed", read: undefined, problem: "No reply." }),
  page("left", "other", { state: "unopened", read: undefined, why: "It had enough." }),
]

const item = (name: string | RegExp) => screen.getByRole("treeitem", { name })
const names = () => screen.getAllByRole("treeitem").map((entry) => entry.dataset.step)

test("works out how each path ended", () => {
  expect(outcomes(trail)).toEqual({
    web: "passed",
    good: "used",
    half: "used",
    other: "aside",
    nothing: "dead-end",
    glance: "skimmed",
    broken: "failed",
    left: "unopened",
  })
})

test("only a page that was read in full can be a dead end", () => {
  const result = outcomes([page("a", undefined), page("b", undefined, { read: { seen: 3, of: 4 } }), page("c", undefined, { read: undefined }), page("d", undefined, { read: { seen: 3 } })])
  expect(result).toEqual({ a: "dead-end", b: "skimmed", c: "skimmed", d: "skimmed" })
  expect(outcomes([search("none", { read: { seen: 0, of: 0 } }), search("some")])).toEqual({ none: "dead-end", some: "skimmed" })
})

test("a source of the answer that was not read in full stays in doubt", () => {
  const { doubts } = readTrail([
    page("full", undefined, { used: true }),
    page("part", undefined, { used: true, read: { seen: 1, of: 2 } }),
    page("unknown", undefined, { used: true, read: undefined }),
    page("failed", undefined, { used: true, state: "failed" }),
    page("unopened", undefined, { used: true, state: "unopened" }),
  ])
  expect(doubts.map((node) => [node.step.id, node.doubt])).toEqual([
    ["part", "partly"],
    ["unknown", "unknown"],
    ["failed", "never-read"],
    ["unopened", "never-read"],
  ])
  expect(describeStep(doubts[2]!)).toBe("The answer uses this, but it was never read. It did not load.")
})

test("loses no step when a parent is missing, repeated or part of a circle", () => {
  const { nodes, roots } = readTrail([page("a", "gone"), page("a", "gone"), page("x", "y"), page("y", "x"), page("self", "self")])
  expect(nodes.map((node) => node.step.id).sort()).toEqual(["a", "self", "x", "y"])
  expect(pathTo(roots, "y").map((node) => node.step.id)).toEqual(["x", "y"])
})

const leaf = (id: string, children: LayoutNode[] = [], toAnswer = false): LayoutNode => ({ id, toAnswer, children })

test("every step has its own place, and nothing sits on a line to the answer", () => {
  const tree = [leaf("s", [leaf("a", [leaf("b", [], true), leaf("c")], true), leaf("d", [leaf("e")])]), leaf("t")]
  for (const width of [900, 330]) {
    const { spots, exits, compact, height } = layoutTrail(tree, width)
    expect(compact).toBe(width === 330)
    const all = [...spots]
    expect(new Set(all.map(([, { x, y }]) => `${x}/${y}`)).size).toBe(7)
    for (const id of exits.keys()) {
      const from = spots.get(id)!
      expect(all.filter(([other, { x, y }]) => other !== id && y === from.y && x > from.x)).toEqual([])
    }
    for (const [, { x, y, room }] of all) {
      expect(room).toBeGreaterThan(80)
      expect(x + room).toBeLessThan(width)
      expect(y).toBeLessThan(height)
    }
  }
})

test("says in words what the map shows", () => {
  render(<SearchTrail question="Who prints it?" steps={trail} answer="Amsel." />)
  expect(screen.getByRole("status").textContent).toBe("1 search, opened 5 of 7 pages it knew about")
  item("Page: half. It only read 2 of 19 pages. The answer uses this.")
  item("Page: left. It knew about this but never opened it.")
  screen.getByText(/1 of the 2 places behind this was not read in full\./)
})

test("an answer that no path leads to is marked", () => {
  render(<SearchTrail question="?" steps={[page("a", undefined)]} answer="Yes." />)
  screen.getByText(/No path leads here/)
})

test("works with the arrow keys", () => {
  render(<SearchTrail question="?" steps={trail} answer="Amsel." />)
  const press = (key: string) => fireEvent.keyDown(document.activeElement!, { key })
  const at = () => (document.activeElement as HTMLElement).dataset.step
  expect(screen.getAllByRole("treeitem").filter((entry) => entry.tabIndex === 0)).toHaveLength(1)
  act(() => item(/web/).focus())
  press("ArrowRight")
  expect(at()).toBe("good")
  press("ArrowDown")
  expect(at()).toBe("half")
  press("ArrowLeft")
  expect(at()).toBe("good")
  press("End")
  expect(at()).toBe("broken")
  press("Enter")
  expect(screen.getByRole("group", { name: "broken" }).textContent).toContain("Not read. No reply.")
  press("Escape")
  expect(screen.queryByRole("group", { name: "broken" })).toBeNull()
  expect(at()).toBe("broken")
})

test("sends the agent to a place it never opened, and says so if that fails", async () => {
  const onSend = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined)
  render(<SearchTrail question="?" steps={trail} answer="Amsel." onSend={onSend} />)
  fireEvent.click(item(/left/))
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Look here" })))
  expect(onSend).toHaveBeenCalledWith(trail.at(-1))
  expect(screen.getByRole("alert").textContent).toContain("was not sent")
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Look here" })))
  expect(screen.queryByRole("alert")).toBeNull()
  expect(document.activeElement).toBe(screen.getByRole("group", { name: "left" }))
})

test("offers to read the rest or try again, but nothing for a page read in full", () => {
  render(<SearchTrail question="?" steps={trail} answer="Amsel." onSend={() => {}} />)
  fireEvent.click(item(/half/))
  screen.getByRole("button", { name: "Read the rest" })
  fireEvent.click(item(/broken/))
  screen.getByRole("button", { name: "Try again" })
  fireEvent.click(item(/good/))
  expect(within(screen.getByRole("group", { name: "good" })).getAllByRole("button")).toHaveLength(1)
})

test("a filter leaves only those paths and lets go when the last one is gone", () => {
  const { rerender } = render(<SearchTrail question="?" steps={trail} answer="Amsel." />)
  fireEvent.click(screen.getByRole("button", { name: "1 never opened" }))
  expect(names()).toEqual(["web", "other", "left"])
  rerender(<SearchTrail question="?" steps={trail.map((step) => (step.id === "left" ? { ...step, state: "done", read: "all" } : step))} answer="Amsel." />)
  expect(names()).toHaveLength(8)
})

test("a long trail folds what did not lead to the answer", () => {
  const long = [...trail, search("more"), ...Array.from({ length: 20 }, (_, index) => page(`p${index}`, "more", index === 0 ? { state: "failed" } : {}))]
  render(<SearchTrail question="?" steps={long} answer="Amsel." />)
  expect(names()).toContain("half")
  expect(names()).not.toContain("p3")
  const fold = item("20 pages: 1 didn’t load, 19 dead ends")
  expect(fold.getAttribute("aria-expanded")).toBe("false")
  fireEvent.click(fold)
  expect(names()).toContain("p3")
  fireEvent.click(screen.getByRole("button", { name: "Show as text" }))
  screen.getByRole("button", { name: "p19" })
  expect(screen.queryByRole("tree")).toBeNull()
})

test("only opens web addresses", () => {
  render(<SearchTrail question="?" steps={[page("bad", undefined, { url: "javascript:alert(1)" }), page("fine", undefined, { url: "https://amsel.example" })]} />)
  fireEvent.click(item(/bad/))
  expect(screen.queryByRole("link")).toBeNull()
  fireEvent.click(item(/fine/))
  expect(screen.getByRole("link").getAttribute("href")).toBe("https://amsel.example")
})
