import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { ChangeOfMind, type ChangeOfMindProps, type ChangeOfMindSource } from "@/registry/default/components/change-of-mind"
import { isUnbacked, isUnexplained, originalOf, readMind, summarizeMind, type MindMoment, type Sureness } from "@/registry/default/lib/change-of-mind"

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const answers = [
  { id: "a", text: "Road" },
  { id: "b", text: "Packing" },
  { id: "c", text: "Factory" },
]
const sources: ChangeOfMindSource[] = [
  { id: "photo", title: "Photo", excerpt: "A dent." },
  { id: "record", title: "Record", excerpt: "No padding." },
  { id: "email", title: "Email", excerpt: "See the record.", basedOn: "record" },
  { id: "video", title: "Video", excerpt: "Did not open.", checked: false },
]
let id = 0
/** Evidence as "source" or "source>answer". */
const at = (answerId: string | null, sureness?: Sureness, ...evidence: string[]): MindMoment => ({
  id: String(id++),
  answerId,
  sureness,
  evidence: evidence.map((entry) => {
    const [sourceId, pointsTo] = entry.split(">")
    return { sourceId: sourceId!, pointsTo }
  }),
})
const read = (...moments: MindMoment[]) => readMind(moments, answers, sources)
const last = (...moments: MindMoment[]) => read(...moments).at(-1)!

const setup = (moments: MindMoment[], props: Partial<ChangeOfMindProps> = {}) =>
  render(<ChangeOfMind question="Why?" answers={answers} moments={moments} sources={sources} {...props} />)
const rows = () => within(screen.getByRole("list", { name: "How its view moved" })).getAllByRole("listitem")
const unverified = (container: HTMLElement) => container.querySelector('[data-slot="change-of-mind-unverified"]')

test("names every kind of shift", () => {
  const steps = read(at(null), at("a", "leaning"), at("a", "sure"), at("a", "fairly"), at("b", "fairly"), at("b", "fairly"), at(null))
  expect(steps.map((step) => step.shift)).toEqual(["start", "found", "surer", "less-sure", "changed", "same", "lost"])
})

test("an answer that is not listed is no answer", () => {
  expect(last(at("typo", "sure"))).toMatchObject({ answer: undefined, level: 0 })
})

test("only new, checked evidence that fits explains a shift", () => {
  const start = at("a", "leaning")
  expect(last(start, at("a", "sure", "photo>a")).support).toBe("checked")
  expect(last(start, at("a", "sure", "photo")).support).toBe("checked")
  expect(last(start, at("a", "sure")).support).toBe("none")
  expect(last(start, at("a", "sure", "video")).support).toBe("unchecked")
  expect(last(start, at("a", "sure", "unknown")).support).toBe("unchecked")
  expect(last(start, at("a", "sure", "record>b")).support).toBe("against")
  expect(last(start, at("a", "fairly", "photo>a"), at("a", "sure", "photo>a")).support).toBe("repeated")
})

test("becoming less sure is explained by evidence for something else", () => {
  expect(last(at("a", "sure", "photo>a"), at("a", "leaning", "record>b")).support).toBe("checked")
  expect(last(at("a", "sure", "photo>a"), at("a", "leaning", "record>a")).support).toBe("against")
  expect(last(at("a", "sure", "photo>a"), at(null, undefined, "record>b")).support).toBe("checked")
})

test("a copy of a source brings nothing new", () => {
  expect(last(at("b", "leaning", "record>b"), at("b", "sure", "email>b")).support).toBe("repeated")
  const loop = [{ id: "x", basedOn: "y" }, { id: "y", basedOn: "x" }]
  expect(originalOf("x", loop)).toEqual(originalOf("y", loop))
  expect(originalOf("x", [{ id: "x", basedOn: "gone" }]).checked).toBe(false)
})

test("may go back to where the same source had led it, but not further", () => {
  const story = [at("b", "fairly", "record>b"), at("a", "fairly")]
  expect(last(...story, at("b", "fairly", "record>b")).support).toBe("checked")
  expect(last(...story, at("b", "sure", "record>b")).support).toBe("repeated")
})

test("a view keeps what it rests on until something changes it", () => {
  expect(last(at("a", "sure", "photo>a"), at("a", "sure", "video")).standing).toBe("checked")
  expect(last(at("a", "sure", "photo>a"), at("b", "sure"), at("b", "sure")).standing).toBe("none")
  expect(last(at("a", "sure", "photo>a"), at("b", "sure"), at("b", "sure", "record>b")).standing).toBe("checked")
})

test("a first guess is not a shift, but it does not back an answer either", () => {
  const step = last(at("a", "leaning"), at("a", "leaning"))
  expect(step.standing).toBe("guess")
  expect(isUnexplained(step)).toBe(false)
  expect(isUnbacked(step)).toBe(true)
  expect(isUnexplained(last(at("a", "leaning", "video")))).toBe(true)
  expect(isUnbacked(last(at(null)))).toBe(false)
})

test("counts sources for and against, and copies once", () => {
  const steps = read(at("a", "sure", "photo>a"), at("b", "sure", "record>b"), at("b", "sure", "email>b", "video>b"))
  expect(summarizeMind(steps, sources)).toMatchObject({ changes: 1, unexplained: [], speaksFor: ["record"], speaksAgainst: { a: ["photo"] }, unchecked: ["video"] })
})

test("shows how it got there, with the evidence at each shift", () => {
  setup([at("a", "leaning"), { ...at("b", "fairly", "record>b"), at: "after 1 min", reason: "it explains the dent." }])
  expect(screen.getByRole("status").textContent).toBe("Fairly sure: Packing. Changed its mind once. It read 1 checked source for this answer.")
  expect(rows()[0]!.textContent).toContain("A guess. It had read nothing yet.")
  expect(rows()[1]!.textContent).toContain("Changed its mind, after 1 min")
  expect(rows()[1]!.textContent).toContain("Record")
  expect(rows()[1]!.textContent).toContain("Its reason: it explains the dent.")
})

test("never shows how sure it is as a number, and says where it comes from", () => {
  const { container } = setup([at("a", "sure", "photo>a"), at("a", undefined, "record>b")])
  expect(container.textContent).not.toMatch(/%|\d\/\d/)
  expect(rows()[1]!.textContent).toContain("Didn’t say how sure: Road")
  expect(screen.getByText(/comes from the agent itself. Nobody measured it./)).toBeTruthy()
})

test("points out a shift that only followed a person", () => {
  const { container } = setup([at("b", "fairly", "record>b"), { ...at("a", "fairly"), said: "Are you sure?" }])
  expect(rows()[1]!.textContent).toContain("You wrote: “Are you sure?”")
  expect(rows()[1]!.textContent).toContain("Nothing it read explains this. Only your message came before it.")
  expect(container.querySelectorAll('[data-standing="none"] .stroke-attention').length).toBe(1)
  expect(unverified(container)!.textContent).toContain("Nothing new and checked led to the answer it has now. What it read also speaks for Packing.")
  // Said once is enough when it is the only one.
  expect(unverified(container)!.textContent).not.toContain("1 shift")
})

test("names sources that were never checked, also when the view did not move", () => {
  const { container } = setup([at("a", "sure", "photo>a"), at("a", "sure", "video")])
  expect(rows()[1]!.textContent).toContain("Didn’t move")
  expect(rows()[1]!.textContent).toContain("Not checked: Video")
  expect(unverified(container)!.textContent).toBe("Never checked: Video.")
})

test("keeps pointing out earlier shifts without evidence, and an answer that is only a guess", () => {
  const { container, unmount } = setup([at("a", "sure", "photo>a"), at("b", "sure"), at("b", "sure", "record>b")])
  expect(unverified(container)!.textContent).toBe("1 shift has no new, checked evidence behind it.")
  unmount()
  expect(unverified(setup([at("a", "leaning")]).container)!.textContent).toBe("Its answer is still a first guess.")
})

test("tells an answer without evidence from one that only got surer", () => {
  const { container, unmount } = setup([at("b", "fairly", "record>b"), at("b", "sure")])
  expect(unverified(container)!.textContent).toBe("Nothing new and checked explains how sure it is now.")
  unmount()
  const again = setup([at("b", "fairly", "record>b"), at("a", "fairly"), at("b", "fairly")])
  expect(unverified(again.container)!.textContent).toContain("Nothing new and checked led to the answer it has now.")
})

test("stays quiet when everything has evidence", () => {
  const { container } = setup([at("a", "sure", "photo>a"), at("b", "sure", "record>b")])
  expect(unverified(container)).toBeNull()
  expect(container.querySelector(".text-attention, .stroke-attention")).toBeNull()
})

test("answers on the same side let go of the middle in between", () => {
  const { container } = setup([at("a", "sure", "photo>a"), at("c", "sure", "record>c")])
  const bend = container.querySelectorAll('[data-slot="change-of-mind-line"]')[1]!.querySelector("path")!
  expect(bend.getAttribute("d")).toContain(" 50 22")
})

test("waits with the verdict while it works", () => {
  const { container } = setup([at("a", "sure")], { working: true })
  expect(screen.getByText("Still reading")).toBeTruthy()
  expect(unverified(container)).toBeNull()
  expect(screen.queryByRole("button", { name: "Replay" })).toBeNull()
})

test("replays one moment at a time and ends with everything", () => {
  vi.useFakeTimers()
  setup([at("a", "leaning"), at("a", "sure", "photo>a"), at("b", "sure", "record>b")])
  fireEvent.click(screen.getByRole("button", { name: "Replay" }))
  expect(rows()).toHaveLength(1)
  expect(screen.getByRole("status").textContent).toContain("Leaning: Road")
  act(() => void vi.advanceTimersByTime(1300))
  expect(rows()).toHaveLength(2)
  act(() => void vi.advanceTimersByTime(1300))
  expect(rows()).toHaveLength(3)
  act(() => void vi.advanceTimersByTime(1300))
  expect(screen.getByRole("button", { name: "Replay" })).toHaveProperty("disabled", false)
})

test("works without any moment", () => {
  const { rerender } = setup([], { working: true })
  expect(screen.getByText("It has no view yet")).toBeTruthy()
  rerender(<ChangeOfMind question="Why?" answers={answers} moments={[]} sources={sources} />)
  expect(screen.getByText("Its view was not recorded.")).toBeTruthy()
})
