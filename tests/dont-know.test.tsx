import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { DontKnow, type DontKnowProps } from "@/registry/default/components/dont-know"
import { SourcesProvider } from "@/registry/default/components/sources"
import { draftQuestion, howSure, toHandoff, type DontKnowAnswer } from "@/registry/default/lib/dont-know"
import { handoffToText, isChecked } from "@/registry/default/lib/human-handoff"

afterEach(cleanup)

const answer: DontKnowAnswer = {
  question: "Do they keep the discount?",
  text: "It ends in December. [[deal]]",
  terms: ["discount"],
  places: [
    { id: "deal", label: "Contracts", scope: "3", read: "all", found: "Ends in December." },
    { id: "mail", label: "Emails", read: "all" },
    { id: "notes", label: "Notes", read: "part", problem: "5 are photos." },
    { id: "folder", label: "Folder", read: "none", problem: "No answer." },
  ],
  missing: [{ id: "new", label: "The new agreement", why: "The old one ends." }],
  people: [
    { id: "jonas", name: "Jonas", because: "Signed it.", unchecked: "he may be away.", contact: "jonas@example.com" },
    { id: "lea", name: "Lea", because: "Approves discounts." },
  ],
}

const ui = (props: Partial<DontKnowProps> = {}) => (
  <SourcesProvider sources={[{ id: "deal", title: "Contract", excerpt: "Until December" }]}>
    <DontKnow answer={answer} {...props} />
  </SourcesProvider>
)
const setup = (props?: Partial<DontKnowProps>) => render(ui(props))
const press = (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })))
const field = () => screen.getByRole("textbox") as HTMLTextAreaElement

test("only says the answer is nowhere when every place was read in full", () => {
  const [contracts, mail, notes, folder] = answer.places as [any, any, any, any]
  expect(howSure([contracts, mail])).toEqual({ complete: true, text: "All 2 places were read in full. The answer is in none of them." })
  expect(howSure([mail]).complete).toBe(true)
  expect(howSure(answer.places)).toEqual({
    complete: false,
    text: "2 of 4 places were read in full. The answer could still be in the other 2.",
  })
  expect(howSure([mail, notes]).text).toContain("the other one")
  expect(howSure([folder]).text).toBe("0 of 1 place was read in full. The answer could still be in there.")
  expect(howSure([notes, folder]).text).toContain("any of them")
  expect(howSure([]).complete).toBe(false)
  // Whatever an agent makes up here must not pass as read.
  expect(howSure([{ ...mail, read: "mostly" }]).complete).toBe(false)
})

test("shows places that were not read in full first, and doesn't say they hold nothing", () => {
  setup()
  const rows = within(screen.getByRole("region", { name: "Where it looked" })).getAllByRole("listitem")
  expect(rows.map((row) => row.querySelector(".font-medium")?.textContent)).toEqual(["Notes", "Folder", "Contracts", "Emails"])
  expect(rows[0]!.textContent).toContain("Read in part. 5 are photos.")
  expect(rows[1]!.textContent).toContain("Not opened. No answer.")
  expect(rows[1]!.textContent).not.toContain("Nothing about this")
  expect(rows[3]!.textContent).toContain("Nothing about this")
})

test("waits with the details until the text is complete", () => {
  const { rerender } = setup({ streaming: true })
  expect(screen.queryByText("Who might know")).toBeNull()
  rerender(ui())
  expect(screen.getByText("Who might know")).toBeTruthy()
  expect(screen.getByRole("button", { name: "Source: Contract" })).toBeTruthy()
})

test("says so when the agent left something out", () => {
  setup({ answer: { ...answer, places: [], missing: [], people: [] } })
  expect(screen.getByText(/didn’t say where it looked/)).toBeTruthy()
  expect(screen.getByText(/didn’t say what would answer this/)).toBeTruthy()
  expect(screen.getByText(/doesn’t know who to ask/)).toBeTruthy()
})

test("sends nothing until the person has seen the question", async () => {
  const onAsk = vi.fn()
  setup({ onAsk })
  await press("Ask Jonas")
  expect(onAsk).not.toHaveBeenCalled()
  expect(document.activeElement).toBe(field())
  expect(field().value).toBe(draftQuestion(answer))
  expect(screen.getByText("Goes to jonas@example.com")).toBeTruthy()
  fireEvent.change(field(), { target: { value: "  " } })
  expect((screen.getByRole("button", { name: "Send" }) as HTMLButtonElement).disabled).toBe(true)
  fireEvent.change(field(), { target: { value: " Still 8%? " } })
  await press("Send")
  expect(onAsk).toHaveBeenCalledExactlyOnceWith(answer.people[0], "Still 8%?")
  expect(screen.getByText("Asked")).toBeTruthy()
  expect(screen.queryByRole("textbox")).toBeNull()
  expect(screen.queryByRole("button", { name: "Ask Jonas" })).toBeNull()
})

test("closing keeps the changed question", async () => {
  setup({ onAsk: vi.fn() })
  await press("Ask Jonas")
  fireEvent.change(field(), { target: { value: "My words" } })
  fireEvent.keyDown(field(), { key: "Escape" })
  expect(screen.queryByRole("textbox")).toBeNull()
  await press("Ask Lea")
  expect(field().value).not.toBe("My words")
  await press("Ask Jonas")
  expect(field().value).toBe("My words")
})

test("a question that failed to send stays, and warns about asking twice", async () => {
  const onAsk = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(undefined)
  setup({ onAsk })
  await press("Ask Lea")
  fireEvent.change(field(), { target: { value: "Still 8%?" } })
  await press("Send")
  expect(field().value).toBe("Still 8%?")
  expect(screen.getByText(/could ask twice/)).toBeTruthy()
  await press("Send again")
  expect(screen.getByText("Asked")).toBeTruthy()
})

test("a reply counts as not checked unless something else confirms it", () => {
  const reply = (checked?: boolean) => ({
    ...answer,
    people: [{ ...answer.people[0]!, reply: { text: "Yes, until March.", checked } }],
  })
  const { rerender } = setup({ answer: reply() })
  expect(screen.getByText("Yes, until March.")).toBeTruthy()
  expect(screen.getByText(/only Jonas says so/)).toBeTruthy()
  rerender(ui({ answer: reply(true) }))
  expect(screen.queryByText(/only Jonas says so/)).toBeNull()
})

test("only places that were not read in full can be searched again", async () => {
  const onSearchAgain = vi.fn().mockRejectedValueOnce(new Error("offline"))
  setup({ onSearchAgain })
  expect(screen.getAllByRole("button", { name: /^Search again/ })).toHaveLength(2)
  await press("Search again: Folder")
  expect(onSearchAgain).toHaveBeenCalledWith(answer.places[3])
  expect(screen.getByText("That didn’t work. Try again.")).toBeTruthy()
})

test("without handlers there is nothing to press but the source", () => {
  setup()
  expect(screen.getAllByRole("button").map((button) => button.getAttribute("aria-label"))).toEqual(["Source: Contract"])
})

test("hands over what was searched, what is missing and who to ask", async () => {
  const onHandOff = vi.fn()
  const asked = { ...answer, people: [{ ...answer.people[0]!, asked: "9:14", reply: { text: "Until March." } }, answer.people[1]!] }
  setup({ answer: asked, onHandOff })
  await press("Hand over")
  const handoff = onHandOff.mock.calls[0]![0]
  expect(handoff).toEqual(toHandoff(asked))
  // It can't know what else the agent did, so the person is told to check.
  expect(handoff.changes).toBeUndefined()
  expect(handoff.open[0]).toMatchObject({ question: answer.question, why: "Missing: The new agreement", who: "Jonas or Lea" })
  expect(handoff.known.map(isChecked)).toEqual([false, true])
  expect(handoff.known[0].text).toBe("Jonas replied: “Until March.”")
  expect(handoff.tried.map((item: { outcome: string }) => item.outcome)).toEqual(["worked", "worked", "unfinished", "failed", "worked"])
  expect(handoffToText(handoff)).toContain("Searched Folder: Didn’t work. No answer.")
})

test("the suggested question says where was already searched", () => {
  expect(draftQuestion(answer)).toBe(
    "Do they keep the discount?\n\nAlready searched: Contracts and Emails.\nNot fully searched: Notes and Folder."
  )
  expect(draftQuestion(answer, { ...answer.people[0]!, message: "Hi" })).toBe("Hi")
})
