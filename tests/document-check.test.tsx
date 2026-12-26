import { useState } from "react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, test } from "vitest"

import { DocumentCheck } from "@/registry/default/components/document-check"
import {
  fieldStatus,
  finalValues,
  openFields,
  type DocumentAnswers,
  type DocumentField,
} from "@/registry/default/lib/document-check"

afterEach(cleanup)

const spot = { page: 1, x: 0.1, y: 0.1, width: 0.2, height: 0.02 }
const total: DocumentField = { id: "total", label: "Total", value: "€80", spot }
const order: DocumentField = { id: "order", label: "Order", value: null }
const due: DocumentField = { id: "due", label: "Due", value: "1 May", spot, doubt: "No year given.", required: true }
const fields = [total, order, due]

test("a value counts as read only with a real place in the document and no doubt", () => {
  const status = (change: Partial<DocumentField>) => fieldStatus({ ...total, ...change }, {})
  expect(status({})).toBe("read")
  expect(status({ doubt: "Blurry" })).toBe("unchecked")
  expect(status({ spot: undefined })).toBe("unchecked")
  // Pixels or percentages instead of fractions, and places outside the document.
  expect(status({ spot: { ...spot, x: 40 } })).toBe("unchecked")
  expect(status({ spot: { ...spot, width: NaN } })).toBe("unchecked")
  expect(status({ spot: { ...spot, page: 0 } })).toBe("unchecked")
  expect(status({ value: null })).toBe("missing")
  expect(status({ value: " " })).toBe("missing")
})

test("keeps what the person decided apart from what the agent read", () => {
  expect(fieldStatus(due, { due: "1 May" })).toBe("confirmed")
  expect(fieldStatus(due, { due: "2 May" })).toBe("changed")
  expect(fieldStatus(order, { order: null })).toBe("confirmed")
  // A required field can't be left empty, even if the answers say so.
  expect(openFields(fields, { order: null, due: null })).toEqual([due])
  // If the agent reads the document again and finds something else, the person's value stays.
  expect(finalValues([{ ...due, value: "3 May" }], { due: "1 May" })).toEqual({ due: "1 May" })
  expect(finalValues(fields, { order: null })).toEqual({ total: "€80", order: null, due: "1 May" })
})

let answers: DocumentAnswers = {}
function Screen(props: { reading?: boolean; locked?: boolean }) {
  const [value, setValue] = useState<DocumentAnswers>({})
  answers = value
  return (
    <DocumentCheck
      title="Invoice"
      pages={[{ width: 100, height: 140, content: <img alt="Page" /> }]}
      fields={fields}
      answers={value}
      onAnswersChange={setValue}
      {...props}
    />
  )
}
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }))
const row = (name: RegExp) => screen.getByRole("button", { name })

test("goes from one open field to the next, without putting focus on Confirm", () => {
  render(<Screen />)
  screen.getByText("2 to check")
  press("Leave empty")
  expect(answers).toEqual({ order: null })
  expect(document.activeElement).toBe(row(/^Due/))
  screen.getByText("No year given.")
  press("Confirm")
  expect(answers).toEqual({ order: null, due: "1 May" })
  screen.getByText(/nothing left to check/)
  expect(screen.queryByRole("button", { name: "Next" })).toBeNull()
})

test("a change shows the old value and can be undone", () => {
  render(<Screen />)
  fireEvent.click(row(/^Total/))
  press("Change")
  fireEvent.change(screen.getByLabelText("Total"), { target: { value: " €90 " } })
  press("Save")
  expect(answers).toEqual({ total: "€90" })
  expect(document.querySelector("del")!.textContent).toContain("€80")
  press("Undo")
  expect(answers).toEqual({})
  // Saving a clear value as it was is not a change.
  press("Change")
  press("Save")
  expect(answers).toEqual({})
})

test("a required field can't be emptied, and Escape keeps the value", () => {
  render(<Screen />)
  fireEvent.click(row(/^Due/))
  press("Change")
  const input = screen.getByLabelText("Due")
  fireEvent.change(input, { target: { value: " " } })
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Save" }).disabled).toBe(true)
  fireEvent.submit(input.closest("form")!)
  expect(answers).toEqual({})
  fireEvent.keyDown(input, { key: "Escape" })
  screen.getByRole("button", { name: "Confirm" })
})

test("shows the place of the open field, and nothing for a field without one", () => {
  render(<Screen />)
  const place = () => document.querySelector("[data-slot=document-spot]")
  expect(place()).toBeNull()
  fireEvent.click(row(/^Total/))
  expect(place()).not.toBeNull()
})

test("nothing can be changed when locked, and reading is not shown as finished", () => {
  const { rerender } = render(<Screen locked />)
  fireEvent.click(row(/^Due/))
  expect(screen.queryByRole("button", { name: /Confirm|Change|Next/ })).toBeNull()
  rerender(<Screen reading />)
  screen.getByText("Reading the document")
  expect(screen.queryByText(/to check/)).toBeNull()
})
