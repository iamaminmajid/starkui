import { useState } from "react"
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test } from "vitest"

import { ToolCall } from "@/registry/default/components/tool-call"
import { describeEffect, hideSecrets, needsCheck, openQuestions, readableKey, type ToolCallData } from "@/registry/default/lib/tool-call"

afterEach(cleanup)

const call = (extra: Partial<ToolCallData> = {}): ToolCallData => ({
  id: "1",
  title: "Refund",
  tool: "payments.refund",
  status: "done",
  effect: { type: "read" },
  input: { a: 1 },
  output: { b: 2 },
  ...extra,
})
const part = (name: string) => within(screen.getByRole("region", { name }))
const show = (extra: Partial<ToolCallData> = {}) => render(<ToolCall call={call(extra)} defaultOpen />)

test("a missing effect is not known, never unchanged", () => {
  for (const status of ["done", "failed", "unanswered"] as const) {
    const unknown = call({ status, effect: undefined })
    expect(describeEffect(unknown)).toBe("Changes not known")
    expect(needsCheck(unknown)).toBe(true)
  }
  expect(openQuestions(call({ status: "unanswered", effect: undefined, output: undefined }))).toEqual([
    "No answer came back. It may still have changed something.",
  ])
})

test("a change needs a check until the agent or a person confirmed it", () => {
  const changes = [{ label: "Amount", after: "€84" }]
  expect(needsCheck(call({ effect: { type: "changed", changes } }))).toBe(true)
  expect(needsCheck(call({ effect: { type: "changed", changes }, checkedBy: "Lea" }))).toBe(false)
  expect(needsCheck(call({ effect: { type: "changed", changes, confirmed: "read it again." } }))).toBe(false)
})

test("reports missing records and unread results, but not while running", () => {
  const missing = { input: undefined, output: undefined, notRead: "Read 20 of 64." }
  expect(openQuestions(call(missing))).toHaveLength(3)
  expect(openQuestions(call({ ...missing, status: "running", effect: undefined }))).toEqual([])
  expect(describeEffect(call({ status: "running", effect: undefined }))).toBe("May change something")
  expect(needsCheck(call())).toBe(false)
})

test("hides secrets at every depth and leaves the original alone", () => {
  const input = { api_key: "k1", nested: [{ Authorization: "k2" }], max_tokens: 500, note: "hi", IBAN: 12, credentials: { user: "k3" } }
  expect(hideSecrets(input, ["iban"])).toEqual({
    api_key: "Hidden",
    nested: [{ Authorization: "Hidden" }],
    max_tokens: 500,
    note: "hi",
    IBAN: "Hidden",
    credentials: "Hidden",
  })
  expect(input.api_key).toBe("k1")
})

test("shows values JSON can't hold", () => {
  const loop: Record<string, unknown> = { id: 12345678901234567890n }
  loop.self = loop
  expect(hideSecrets(loop)).toEqual({ id: "12345678901234567890", self: "[repeats]" })
})

test("a secret is hidden in the exact data too", () => {
  const { container } = show({ input: { password: "hunter2", user_id: "7" } })
  expect(part("Sent").getByText("User id")).toBeTruthy()
  expect(container.textContent).not.toContain("hunter2")
  fireEvent.click(screen.getByRole("button", { name: "Show exact data" }))
  expect(part("Sent").getByText(/"user_id": "7"/)).toBeTruthy()
  expect(container.textContent).not.toContain("hunter2")
})

test("shows before and after, new and removed", () => {
  show({
    effect: {
      type: "changed",
      changes: [
        { label: "Status", before: "Paid", after: "Refunded" },
        { label: "Note", before: null, after: "Cracked lid" },
        { label: "Hold", before: "Yes", after: null },
        { label: "Owner", after: "Lea" },
      ],
    },
  })
  const rows = part("Changed").getAllByRole("listitem").map((row) => row.textContent)
  expect(rows).toEqual(["StatusBefore: PaidAfter: Refunded", "NoteNew: Cracked lidNew", "HoldBefore: YesRemoved", "OwnerEarlier value not recordedAfter: Lea"])
})

test("says how much of a long answer is left out", () => {
  show({ output: Array.from({ length: 40 }, (_, index) => `line ${index}`).join("\n") })
  expect(part("Came back").queryByText(/line 39/)).toBeNull()
  fireEvent.click(screen.getByRole("button", { name: "Show all 40 lines" }))
  expect(part("Came back").getByText(/line 39/)).toBeTruthy()
})

test("an empty answer is different from one that was not recorded", () => {
  const { rerender } = show({ output: [], input: {} })
  expect(part("Came back").getByText("An empty answer")).toBeTruthy()
  expect(part("Sent").getByText("Nothing")).toBeTruthy()
  rerender(<ToolCall call={call({ output: undefined })} defaultOpen />)
  expect(part("Came back").getByText("Not recorded")).toBeTruthy()
})

test("text from a tool never becomes HTML", () => {
  const { container } = show({ output: "<img src=x>", input: { a: "<b>hi</b>" } })
  expect(container.querySelector("img, b")).toBeNull()
})

test("the folded card shows the open question", () => {
  render(<ToolCall call={call({ status: "unanswered", effect: undefined })} />)
  expect(screen.getByRole("button", { name: /No answer.*Changes not known.*may still have changed something/, expanded: false })).toBeTruthy()
})

function Screen({ onSave }: { onSave: () => Promise<void> }) {
  const [checkedBy, setCheckedBy] = useState<string>()
  return (
    <ToolCall
      defaultOpen
      call={call({ effect: undefined, checkedBy })}
      onCheckedChange={async (checked) => {
        await onSave()
        setCheckedBy(checked ? "you" : undefined)
      }}
    />
  )
}
const press = (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })))

test("a person can mark it as checked and undo that", async () => {
  render(<Screen onSave={async () => {}} />)
  await press("Mark as checked: Refund")
  expect(screen.getByText("Checked by you")).toBeTruthy()
  // Checking it does not turn "not known" into an answer.
  expect(part("Changed").getByText("Not known")).toBeTruthy()
  fireEvent.click(screen.getByRole("button", { expanded: true }))
  expect(screen.getByRole("button", { name: /Checked by you/, expanded: false })).toBeTruthy()
  fireEvent.click(screen.getByRole("button", { expanded: false }))
  await press("Undo check: Refund")
  expect(screen.getByRole("button", { name: "Mark as checked: Refund" })).toBeTruthy()
})

test("a check that was not saved stays open", async () => {
  render(<Screen onSave={() => Promise.reject(new Error("offline"))} />)
  await press("Mark as checked: Refund")
  expect(screen.getByText("Not saved. Try again.")).toBeTruthy()
  expect(screen.getByRole("button", { name: "Mark as checked: Refund" })).toBeTruthy()
})

test("makes names readable", () => {
  expect(["order_id", "orderId", "user-name", "_"].map(readableKey)).toEqual(["Order id", "Order id", "User name", "_"])
})
