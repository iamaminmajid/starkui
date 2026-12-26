import { useState } from "react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { ApprovalBar } from "@/registry/default/components/approval-bar"
import { DraftReview } from "@/registry/default/components/draft-review"
import { compareDraft, countChanges, isDoubtOpen, undoChange, type DraftText } from "@/registry/default/lib/draft-changes"

afterEach(cleanup)

const changesIn = (original: string, current: string) =>
  compareDraft(original, current).filter((part) => part.type === "change")

test("finds changes, and the parts always add up to both texts", () => {
  const pairs: [string, string, number][] = [
    ["Arrives on 29 December.", "Arrives on 29 December.", 0],
    ["Arrives on 29 December.", "Arrives on 30 December.", 1],
    ["Arrives on 29 December.", "Arrives on 2 January.", 1],
    ["One. Two. Three.", "Zero. Two. Four.", 2],
    ["Hello", "", 1],
    ["", "Hello", 1],
    ["a\n\nb", "a\nb", 1],
    ["Grüße 👋 Zoë", "Grüße 👋🏽 Zoé", 1],
  ]
  for (const [before, after, count] of pairs) {
    const parts = compareDraft(before, after)
    expect(parts.map((part) => (part.type === "same" ? part.text : part.before)).join("")).toBe(before)
    expect(parts.map((part) => (part.type === "same" ? part.text : part.after)).join("")).toBe(after)
    expect(parts.filter((part) => part.type === "change")).toHaveLength(count)
  }
})

test("each change can be undone alone, in any order", () => {
  const original = "Hello,\n\nIt arrives on 29 December. Sorry for the wait.\n\nThe team"
  const current = "Hi there,\n\nIt arrives on 2 January. Sorry.\n\nThe whole team"
  const total = changesIn(original, current).length
  expect(total).toBeGreaterThan(2)
  for (let first = 0; first < total; first++) {
    let text = undoChange(current, changesIn(original, current)[first]!)
    expect(changesIn(original, text)).toHaveLength(total - 1)
    while (changesIn(original, text).length > 0) text = undoChange(text, changesIn(original, text).at(-1)!)
    expect(text).toBe(original)
  }
})

test("Windows line endings are not a change", () => {
  expect(countChanges({ body: "a\r\nb" }, { body: "a\nb" })).toBe(0)
})

test("a long, fully rewritten text becomes one change", () => {
  const words = (letter: string) => Array.from({ length: 4000 }, (_, index) => letter + index).join(" ")
  expect(changesIn(words("a"), words("b"))).toHaveLength(1)
})

test("a doubt closes when its words are changed, but not when they were never there", () => {
  const doubt = { fieldId: "body", text: "until Friday" }
  expect(isDoubtOpen(doubt, { body: "Open until Friday." }, { body: "Now open until Friday." })).toBe(true)
  expect(isDoubtOpen(doubt, { body: "Open until Friday." }, { body: "Open until Monday." })).toBe(false)
  expect(isDoubtOpen(doubt, { body: "Open." }, { body: "Open." })).toBe(true)
})

const original = { subject: "New date", body: "It arrives on 29 December.\n\nReply until Friday." }

function Screen({ start = original, locked = false, onChange = vi.fn() }: { start?: DraftText; locked?: boolean; onChange?: (text: DraftText) => void }) {
  const [value, setValue] = useState<DraftText>(start)
  return (
    <DraftReview
      title="Email"
      details={[{ label: "To", value: "212 customers" }]}
      fields={[
        { id: "subject", label: "Subject" },
        { id: "body", label: "Message", multiline: true },
      ]}
      original={original}
      value={value}
      onValueChange={(next) => {
        setValue(next)
        onChange(next)
      }}
      doubts={[{ id: "1", fieldId: "body", text: "until Friday", note: "No source for this." }]}
      locked={locked}
    />
  )
}

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }))
const type = (label: string, text: string) => fireEvent.change(screen.getByRole("textbox", { name: label }), { target: { value: text } })

test("editing marks the change, and undo puts back only that one", () => {
  const onChange = vi.fn()
  const { container } = render(<Screen onChange={onChange} />)
  expect(screen.getByText("Written by the agent")).toBeTruthy()

  press("Edit")
  type("Subject", "Your new date")
  type("Message", original.body.replace("29", "30"))
  press("Done")
  expect(screen.getByText("2 changes by you")).toBeTruthy()
  expect(container.querySelector("del")?.textContent).toContain("New")

  press("Undo: put back “29”")
  expect(onChange).toHaveBeenLastCalledWith({ subject: "Your new date", body: original.body })
  expect(screen.getByText("1 change by you")).toBeTruthy()
})

test("Undo all can be taken back", () => {
  const onChange = vi.fn()
  const changed = { ...original, body: "Something else." }
  render(<Screen start={changed} onChange={onChange} />)
  press("Undo all")
  expect(onChange).toHaveBeenLastCalledWith(original)
  press("Bring back my changes")
  expect(onChange).toHaveBeenLastCalledWith(changed)
})

test("a one-line field never gets a line break", () => {
  const onChange = vi.fn()
  render(<Screen onChange={onChange} />)
  press("Edit")
  type("Subject", "New\ndate")
  expect(onChange).toHaveBeenLastCalledWith({ ...original, subject: "New date" })
})

test("warns until the unchecked words are changed", () => {
  render(<Screen />)
  expect(screen.getByText("Not checked")).toBeTruthy()
  press("Edit")
  type("Message", "It arrives on 29 December.")
  expect(screen.queryByText("Not checked")).toBeNull()
  expect(screen.getByText("You changed this")).toBeTruthy()
})

test("locking stops editing and undoing, but still shows the changes", () => {
  const view = render(<Screen start={{ ...original, subject: "Late" }} />)
  press("Edit")
  view.rerender(<Screen locked />)
  expect(screen.queryByRole("textbox")).toBeNull()
  expect(screen.queryByRole("button")).toBeNull()
  expect(screen.getByText("1 change by you")).toBeTruthy()
  fireEvent.click(screen.getByText("Late"))
  expect(screen.queryByRole("textbox")).toBeNull()
})

test("text from the agent never becomes HTML", () => {
  const { container } = render(<Screen start={{ ...original, body: "<img src=x onerror=alert(1)>" }} />)
  expect(container.querySelector("img")).toBeNull()
})

test("a disabled approval bar can't be approved, also not with the shortcut", () => {
  const onStatusChange = vi.fn()
  render(<ApprovalBar title="Send" approveLabel="Send" onApprove={vi.fn()} onStatusChange={onStatusChange} shortcut disabled />)
  press(/Send/)
  fireEvent.keyDown(document.body, { key: "Enter", metaKey: true })
  expect(onStatusChange).not.toHaveBeenCalled()
})
