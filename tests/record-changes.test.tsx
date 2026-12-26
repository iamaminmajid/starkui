import { useState } from "react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, test } from "vitest"

import { RecordChanges, type RecordChange } from "@/registry/default/components/record-changes"
import {
  acceptChecked,
  acceptedChanges,
  countDecisions,
  decide,
  findDecision,
  splitDifference,
  type ChangedRecord,
  type RecordDecisions,
} from "@/registry/default/lib/record-changes"

afterEach(cleanup)

const city: RecordChange = { id: "city", field: "city", label: "City", before: "Hamburg", after: "Bremen" }
const vat: RecordChange = { id: "vat", field: "vat", label: "VAT", before: "DE1", after: "DE2", unchecked: "No answer." }
const email: RecordChange = { id: "email", field: "email", label: "Email", before: "a@x", after: "c@x", current: "b@x" }
const phone: RecordChange = { id: "phone", field: "phone", label: "Phone", before: "123", after: null }
const records: ChangedRecord<RecordChange>[] = [
  { id: "r1", title: "Halden", changes: [city, vat] },
  { id: "r2", title: "Roux", changes: [email, phone] },
]

test("accepting together leaves out what is unchecked or changed by someone else, and keeps earlier decisions", () => {
  const next = acceptChecked(records, { phone: decide(phone, false) })
  expect(Object.keys(next).sort()).toEqual(["city", "phone"])
  expect(next.phone!.accepted).toBe(false)
  expect(countDecisions(records, next)).toEqual({ total: 4, accepted: 1, rejected: 1, open: 2, openChecked: 0 })
})

test("only accepted changes are sent, with the value they replace", () => {
  const decisions = { city: decide(city, false), email: decide(email, true), phone: decide(phone, true) }
  expect(acceptedChanges(records, decisions)).toEqual([
    { recordId: "r2", field: "email", from: "b@x", to: "c@x" },
    { recordId: "r2", field: "phone", from: "123", to: null },
  ])
})

test("a decision does not count once a value is different from what the person saw", () => {
  const decisions = { city: decide(city, true) }
  expect(findDecision(city, decisions)?.accepted).toBe(true)
  expect(findDecision({ ...city, after: "Kiel" }, decisions)).toBeUndefined()
  expect(findDecision({ ...city, current: "Berlin" }, decisions)).toBeUndefined()
  expect(findDecision({ ...city, id: "toString" }, {})).toBeUndefined()
})

test("a change that changes nothing is left out", () => {
  const done = [{ id: "r1", title: "Halden", changes: [{ ...city, current: "Bremen" }] }]
  expect(countDecisions(done, {}).total).toBe(0)
  expect(acceptedChanges(done, { city: { accepted: true, from: "Bremen", to: "Bremen" } })).toEqual([])
})

test("finds the words that are different", () => {
  expect(splitDifference("Lindenweg 14, Hamburg", "Lindenweg 41, Hamburg")).toEqual([
    { start: "Lindenweg ", part: "14", end: ", Hamburg" },
    { start: "Lindenweg ", part: "41", end: ", Hamburg" },
  ])
  for (const [before, after] of [["a a", "a"], ["", "x y"], ["x", "x"], ["a b a", "a b a b a"]] as const) {
    const [old, next] = splitDifference(before, after)
    expect([old.start + old.part + old.end, next.start + next.part + next.end]).toEqual([before, after])
  }
})

function Screen({ list = records, locked }: { list?: typeof records; locked?: boolean }) {
  const [decisions, setDecisions] = useState<RecordDecisions>({})
  return (
    <>
      <RecordChanges title="Customers" records={list} decisions={decisions} onDecisionsChange={setDecisions} locked={locked} />
      <output>{acceptedChanges(list, decisions).map((change) => change.field).join()}</output>
    </>
  )
}
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }))
const pressed = (name: string) => screen.getByRole("button", { name }).getAttribute("aria-pressed")
const accepted = () => document.querySelector("output")!.textContent

test("starts with nothing accepted, and each value can be accepted, rejected and taken back", () => {
  render(<Screen />)
  screen.getByText("4 to decide")
  expect(accepted()).toBe("")

  press("Accept: VAT, Halden")
  expect(accepted()).toBe("vat")
  press("Reject: VAT, Halden")
  expect(accepted()).toBe("")
  expect(pressed("Accept: VAT, Halden")).toBe("false")
  press("Reject: VAT, Halden")
  expect(pressed("Reject: VAT, Halden")).toBe("false")
  screen.getByText("4 to decide")
})

test("undo takes back only what was accepted together", () => {
  render(<Screen />)
  press("Accept: VAT, Halden")
  press("Accept 2 checked")
  expect(accepted()).toBe("city,vat,phone")
  press("Undo accept 2")
  expect(accepted()).toBe("vat")
})

test("says what was not checked, what someone else changed, and what will be empty", () => {
  render(<Screen />)
  const row = (id: string) => document.querySelector(`[data-change=${id}]`)!.textContent
  expect(row("vat")).toContain("Not checked. No answer.")
  expect(row("email")).toContain("Now: b@x")
  expect(row("email")).toContain("It was “a@x” when the agent read it.")
  expect(row("phone")).toContain("New: Empty")
})

test("points out a difference that can't be seen", () => {
  render(<Screen list={[{ id: "r1", title: "Halden", changes: [{ ...city, after: "Hamburg " }] }]} />)
  screen.getByText("Looks the same, but the stored value is different.")
})

test("locked shows the decisions without buttons", () => {
  render(<Screen locked />)
  expect(screen.queryAllByRole("button")).toEqual([])
  expect(screen.getAllByText("Not decided")).toHaveLength(4)
})
