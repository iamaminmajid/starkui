import { useState } from "react"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { ConflictingSources, type ConflictingSourcesProps } from "@/registry/default/components/conflicting-sources"
import {
  decide,
  decisionOf,
  documentForNextTime,
  markPassage,
  noChoice,
  openConflicts,
  passageDoubts,
  pickForRest,
  undoDocument,
  whatCounts,
  winningDocument,
  type ConflictingDocument,
  type DocumentChoice,
  type DocumentConflict,
} from "@/registry/default/lib/document-conflicts"

afterEach(cleanup)

const documents: [ConflictingDocument, ConflictingDocument] = [
  { id: "help", title: "Help page", facts: [{ label: "Changed", value: "3 December" }, { label: "Approved by" }] },
  { id: "terms", title: "Terms", facts: [{ label: "Changed", value: "12 January" }, { label: "Owner", value: "Legal" }] },
]
const days: DocumentConflict = {
  id: "days",
  question: "How long?",
  passages: { help: { says: "30 days", text: "You have 30 days." }, terms: { says: "14 days", text: "The period is 14 days.", place: "Section 7" } },
}
const cost: DocumentConflict = {
  id: "cost",
  question: "Who pays?",
  passages: { help: { says: "We pay", text: "Returns are free." }, terms: { says: "The customer pays", text: "The customer pays.", unchecked: "Read from a scan." } },
}
const conflicts = [days, cost]
const help = { documentId: "help", text: "30 days" }
const own = { documentId: null, text: "60 days" }

const setup = (props: Partial<ConflictingSourcesProps> = {}) => {
  const onChange = vi.fn()
  function Test() {
    const [choice, setChoice] = useState<DocumentChoice>(props.choice ?? noChoice)
    return (
      <ConflictingSources
        title="Which one counts?"
        documents={documents}
        conflicts={conflicts}
        {...props}
        choice={choice}
        onChoiceChange={(next) => {
          onChange(next)
          setChoice(next)
        }}
      />
    )
  }
  const { container } = render(<Test />)
  return {
    onChange,
    container,
    last: () => onChange.mock.lastCall?.[0] as DocumentChoice,
    status: () => container.querySelector("[data-slot=conflicting-sources]")?.getAttribute("data-status"),
  }
}
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>("button", { name })

test("an open conflict has no answer", () => {
  expect(whatCounts(conflicts, decide(noChoice, "days", help)).map((item) => item.text)).toEqual(["30 days", null])
})

test("a decision no longer holds when the passage changes", () => {
  const choice = decide(noChoice, "days", help)
  const changed = { ...days, passages: { ...days.passages, help: { says: "20 days", text: "You have 20 days." } } }
  expect(decisionOf(days, choice)).toEqual(help)
  expect(decisionOf(changed, choice)).toBeNull()
  expect(openConflicts([changed], choice)).toHaveLength(1)
})

test("using a document for the rest keeps earlier decisions, and undo only removes its own", () => {
  const choice = pickForRest(conflicts, decide(noChoice, "days", own), "terms")
  expect(choice.decisions).toEqual({ days: own, cost: { documentId: "terms", text: "The customer pays" } })
  expect(undoDocument(conflicts, choice, "terms").decisions).toEqual({ days: own })
})

test("a document without the passage can't win", () => {
  expect(pickForRest([{ ...days, passages: { help: days.passages.help! } }], noChoice, "terms")).toEqual(noChoice)
})

test("next time only holds while one document won everything", () => {
  const all = { ...pickForRest(conflicts, noChoice, "help"), nextTime: "help" }
  expect(documentForNextTime(conflicts, all)).toBe("help")
  expect(documentForNextTime(conflicts, decide(all, "days", own))).toBeNull()
  expect(documentForNextTime([...conflicts, { ...days, id: "new" }], all)).toBeNull()
  expect(winningDocument([], noChoice)).toBeNull()
})

test("marks the exact words and says when they are the AI's own", () => {
  expect(markPassage(days.passages.help!)).toEqual([
    { text: "You have ", marked: false },
    { text: "30 days", marked: true },
    { text: ".", marked: false },
  ])
  expect(passageDoubts(days.passages.help!)).toEqual([])
  expect(passageDoubts(cost.passages.help!)[0]).toMatch(/AI’s wording/)
  expect(whatCounts(conflicts, pickForRest(conflicts, noChoice, "terms"))[1]!.doubts).toEqual(["Read from a scan."])
})

test("picks one passage and undoes it", () => {
  const { last, status, container } = setup()
  expect(screen.getByRole("status").textContent).toContain("2 disagreements need you")
  fireEvent.click(button("Use this: 14 days, Terms"))
  expect(last().decisions).toEqual({ days: { documentId: "terms", text: "14 days" } })
  expect([...container.querySelectorAll("[data-slot=conflicting-sources-passage]")].map((sheet) => sheet.getAttribute("data-state"))).toEqual([
    "overruled",
    "counts",
    "open",
    "open",
  ])
  expect(status()).toBe("open")
  fireEvent.click(button("Undo: 14 days, Terms"))
  expect(last()).toEqual(noChoice)
})

test("uses one document for everything", () => {
  const { last, status } = setup()
  fireEvent.click(button("Use for all 2: Terms"))
  expect(status()).toBe("decided")
  expect(screen.getByText("Counts for all 2")).toBeTruthy()
  expect(screen.getByText("Doesn’t count here")).toBeTruthy()
  fireEvent.click(button("Undo: Terms"))
  expect(last()).toEqual(noChoice)
})

test("after one decision, the rest can go to the other document", () => {
  const { last } = setup()
  fireEvent.click(button("Use this: 30 days, Help page"))
  fireEvent.click(button("Use for the last one: Terms"))
  expect(Object.values(last().decisions).map((decision) => decision.documentId)).toEqual(["help", "terms"])
  expect(screen.getAllByText("Counts for 1 of 2")).toHaveLength(2)
})

test("writes an own answer, and undo keeps the words", () => {
  const { last } = setup()
  fireEvent.click(button("Neither is right: How long?"))
  const input = screen.getByRole<HTMLInputElement>("textbox")
  expect(document.activeElement).toBe(input)
  fireEvent.change(input, { target: { value: "  " } })
  expect(button("Use this").disabled).toBe(true)
  fireEvent.change(input, { target: { value: " 60 days " } })
  fireEvent.click(button("Use this"))
  expect(last().decisions.days).toEqual(own)
  expect(document.activeElement).toBe(button("Undo your answer: How long?"))
  fireEvent.click(button("Undo your answer: How long?"))
  expect(screen.getByRole<HTMLInputElement>("textbox").value).toBe("60 days")
  expect(last()).toEqual(noChoice)
})

test("shows what is not known or was not read", () => {
  setup({ documents: [documents[0], { ...documents[1], unread: "Page 10 is a scan." }] })
  // Help page: approved by, owner. Terms: approved by.
  expect(screen.getAllByText("Not known")).toHaveLength(3)
  expect(screen.getByText("Page 10 is a scan.")).toBeTruthy()
  expect(screen.getByRole("status").textContent).toContain("Not everything was read")
  expect(screen.getByText(/“We pay” is the AI’s wording/)).toBeTruthy()
  expect(screen.getByText("Read from a scan.")).toBeTruthy()
})

test("offers next time only for a clear winner, and forgets it after a change", () => {
  const { last } = setup({ offerNextTime: true })
  fireEvent.click(button("Use this: 30 days, Help page"))
  expect(screen.queryByRole("checkbox")).toBeNull()
  fireEvent.click(button("Use for the last one: Help page"))
  const box = screen.getByRole<HTMLInputElement>("checkbox")
  expect(box.checked).toBe(false)
  fireEvent.click(box)
  expect(last().nextTime).toBe("help")
  fireEvent.click(button("Undo: 30 days, Help page"))
  expect(last().nextTime).toBeUndefined()
})

test("nothing can be decided while comparing or locked", () => {
  setup({ comparing: true, conflicts: [days] })
  expect(screen.getByRole("status").textContent).toBe("Comparing the documents, 1 disagreement so far")
  expect(screen.getAllByRole<HTMLButtonElement>("button").every((item) => item.disabled)).toBe(true)
  cleanup()
  setup({ locked: true, choice: decide(noChoice, "days", own) })
  expect(screen.queryByRole("button")).toBeNull()
  expect(within(screen.getByRole("region", { name: /How long/ })).getByText("60 days")).toBeTruthy()
})

test("changes a decision without undoing it first", () => {
  const { last } = setup({ choice: decide(noChoice, "days", own) })
  fireEvent.click(button("Use this: 14 days, Terms"))
  expect(last().decisions.days).toEqual({ documentId: "terms", text: "14 days" })
  fireEvent.click(button("Neither is right: How long?"))
  expect(last().decisions.days!.documentId).toBe("terms")
  expect(screen.getByRole<HTMLInputElement>("textbox").value).toBe("60 days")
})
