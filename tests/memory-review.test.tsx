import { useState } from "react"
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { MemoryReview, type MemoryReviewProps } from "@/registry/default/components/memory-review"
import {
  confirmMemory,
  deleteMemory,
  findDependents,
  findProblem,
  fixMemory,
  openDoubts,
  searchMemories,
  type Memory,
} from "@/registry/default/lib/agent-memory"

afterEach(cleanup)

const day = (date: number) => new Date(2026, 11, date, 12)
const source = { id: "s", title: "Email", excerpt: "The exact words" }
const make = (id: string, extra: Partial<Memory> = {}): Memory => ({
  id,
  text: `Fact ${id}`,
  about: "Halden",
  learned: "read",
  learnedAt: day(1),
  sources: [source],
  ...extra,
})
const checked = (id: string, date: number) => ({ by: "Lena", at: day(date), text: `Fact ${id}` })

test("only trusts what has a source or was confirmed", () => {
  expect(findProblem(make("a"))).toBeNull()
  expect(findProblem(make("a", { sources: [] }))).toBe("no-source")
  expect(findProblem(make("a", { sources: [{ ...source, checked: false }] }))).toBe("no-source")
  expect(findProblem(make("a", { learned: "guess" }))).toBe("guess")
  expect(findProblem(make("a", { learned: "guess", checked: checked("a", 2) }))).toBeNull()
})

test("a check only counts for the text the person saw", () => {
  expect(findProblem(make("a", { text: "Something else", checked: checked("a", 2) }))).toBe("changed")
})

test("a doubt stays open until someone checks after it", () => {
  const doubts = [{ text: "Newer email", at: day(5) }]
  expect(findProblem(make("a", { doubts }))).toBe("doubt")
  expect(findProblem(make("a", { doubts, checked: checked("a", 4) }))).toBe("doubt")
  expect(findProblem(make("a", { doubts, checked: checked("a", 6) }))).toBeNull()
  expect(openDoubts(make("a", { doubts: [{ text: "x", at: "no date" }], checked: checked("a", 6) }))).toHaveLength(1)
})

test("fixing or deleting reopens everything that was built on it", () => {
  const chain = [
    make("a"),
    make("b", { basedOn: ["a"], checked: checked("b", 2) }),
    make("c", { basedOn: ["b"], checked: checked("c", 2) }),
    make("d"),
  ]
  expect(findDependents(chain, "a").map((item) => item.id)).toEqual(["b", "c"])
  const problems = (list: Memory[]) => list.map((item) => findProblem(item))
  expect(problems(fixMemory(chain, "a", "New", "Lena", day(9)))).toEqual([null, "doubt", "doubt", null])
  const left = deleteMemory(chain, "a", day(9))
  expect(problems(left)).toEqual(["doubt", "doubt", null])
  expect(JSON.stringify(left)).not.toContain("Fact a")
  expect(problems(confirmMemory(left, "b", "Lena", day(10)))).toEqual([null, "doubt", null])
})

test("memories that are based on each other don't loop", () => {
  expect(findDependents([make("a", { basedOn: ["b"] }), make("b", { basedOn: ["a"] })], "a").map((item) => item.id)).toEqual(["b"])
})

test("a fixed memory no longer claims the old source", () => {
  const [fixed] = fixMemory([make("a", { used: { runs: 4 } })], "a", "New", "Lena", day(9))
  expect(fixed).toMatchObject({ text: "New", learned: "person", by: "Lena", used: { runs: 0 } })
  expect(fixed!.sources).toBeUndefined()
})

test("search looks in the sources too", () => {
  expect(searchMemories([make("a"), make("b", { sources: [] })], "exact HALDEN").map((item) => item.id)).toEqual(["a"])
})

function Review({ start, ...props }: Partial<MemoryReviewProps> & { start: Memory[] }) {
  const [memories, setMemories] = useState(start)
  return (
    <MemoryReview
      memories={memories}
      onConfirm={({ id }) => setMemories((all) => confirmMemory(all, id, "Lena"))}
      onFix={({ id }, text) => setMemories((all) => fixMemory(all, id, text, "Lena"))}
      onDelete={({ id }) => setMemories((all) => deleteMemory(all, id))}
      {...props}
    />
  )
}
/** Leaves out closed rows. Browsers skip those because they are inert, the test environment doesn't. */
const button = (name: string | RegExp) => {
  const found = screen.getAllByRole("button", { name }).filter((node) => !node.closest("[inert]"))
  expect(found).toHaveLength(1)
  return found[0]!
}
const click = (name: string | RegExp) => act(async () => void fireEvent.click(button(name)))
const openList = () => screen.queryByRole("region", { name: "Not checked" })

test("shows what is not checked first, and how much of it was already used", () => {
  render(
    <Review
      start={[make("a"), make("b", { learned: "guess", used: { runs: 3 } }), make("c", { sources: [], used: { runs: 0 } })]}
    />
  )
  screen.getByText("The agent remembers 3 things")
  screen.getByText("2 not checked, and 1 of those already used in its work.")
  within(openList()!).getByText("Fact b")
  within(openList()!).getByText("Fact c")
  within(screen.getByRole("region", { name: "Halden" })).getByText("Fact a")
})

test("shows the passage it learned from, and says when there is none", async () => {
  render(<Review start={[make("a"), make("b", { sources: [] })]} />)
  await click(/^Fact a/)
  expect(screen.getByText("The exact words").closest("[inert]")).toBeNull()
  screen.getByText(/No source was saved/)
})

test("keeps what speaks against it apart from where it was learned", () => {
  const against = { id: "n", title: "Newer email", excerpt: "We moved" }
  render(<Review start={[make("a", { doubts: [{ text: "It changed", at: day(5), source: against }] })]} defaultOpenId="a" />)
  within(screen.getByRole("region", { name: "What speaks against it" })).getByText("We moved")
  within(screen.getByRole("region", { name: "Where it learned this" })).getByText("The exact words")
})

test("confirming moves on to the next one that is not checked", async () => {
  render(<Review start={[make("a", { learned: "guess" }), make("b", { learned: "guess" })]} defaultOpenId="a" />)
  await click("It’s right")
  expect(within(openList()!).queryByText("Fact a")).toBeNull()
  const next = screen.getByRole("button", { name: /^Fact b/ })
  expect(next.getAttribute("aria-expanded")).toBe("true")
  expect(document.activeElement).toBe(next)
  await click("It’s right")
  expect(openList()).toBeNull()
  expect(document.activeElement).toBe(screen.getByText("The agent remembers 2 things"))
})

test("keeps the text when a fix fails to save", async () => {
  const onFix = vi.fn().mockRejectedValueOnce(new Error("offline"))
  render(<Review start={[make("a", { used: { runs: 2 } })]} defaultOpenId="a" onFix={onFix} />)
  await click("Fix")
  screen.getByText("2 runs already used the old text. That work stays as it is.")
  await click("Save")
  expect(onFix).not.toHaveBeenCalled()
  const field = screen.getByLabelText<HTMLTextAreaElement>("What should the agent remember instead?")
  fireEvent.change(field, { target: { value: " Better " } })
  await click("Save")
  expect(onFix.mock.calls[0]![1]).toBe("Better")
  screen.getByText("Not saved. Try again.")
  expect(field.value).toBe(" Better ")
})

test("asks before deleting, and names what was built on it", async () => {
  render(<Review start={[make("a"), make("b", { basedOn: ["a"], checked: checked("b", 2) })]} defaultOpenId="a" />)
  await click("Delete")
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Keep" }))
  screen.getByText(/1 other memory is based on it/)
  expect(screen.queryByRole("checkbox")).toBeNull()
  await click("Delete")
  expect(screen.queryByText("Fact a")).toBeNull()
  within(openList()!).getByText("It was based on another memory that a person deleted")
})

test("does not claim something is gone when deleting got no answer", async () => {
  const onDelete = vi.fn().mockRejectedValue(new Error("timeout"))
  render(<Review start={[make("a")]} defaultOpenId="a" onDelete={onDelete} blocked={[]} />)
  await click("Delete")
  fireEvent.click(screen.getByRole("checkbox"))
  await click("Delete")
  expect(onDelete).toHaveBeenCalledWith(expect.objectContaining({ id: "a" }), { block: true })
  screen.getByText("Not confirmed as deleted. The agent may still remember it.")
})

test("deletes only once when pressed twice", async () => {
  const onDelete = vi.fn(() => new Promise<void>(() => {}))
  render(<Review start={[make("a")]} defaultOpenId="a" onDelete={onDelete} />)
  await click("Delete")
  await click("Delete")
  await click("Delete")
  expect(onDelete).toHaveBeenCalledTimes(1)
})

test("a blocked sentence can be allowed again", async () => {
  const onAllow = vi.fn()
  render(<Review start={[make("a")]} blocked={[{ id: "x", text: "Old rumor" }]} onAllow={onAllow} />)
  await click("Allow again: Old rumor")
  expect(onAllow).toHaveBeenCalledWith({ id: "x", text: "Old rumor" })
})

test("is read-only without callbacks", () => {
  render(<MemoryReview memories={[make("a", { learned: "guess" })]} defaultOpenId="a" />)
  for (const name of ["It’s right", "Fix", "Delete"]) expect(screen.queryByRole("button", { name })).toBeNull()
})
