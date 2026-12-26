import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { AgentHandoff, type AgentHandoffProps } from "@/registry/default/components/agent-handoff"
import { handoffToText, isChecked, sortQuestions, type Handoff } from "@/registry/default/lib/agent-handoff"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const handoff: Handoff = {
  title: "Find the refund",
  reason: "The bank won’t talk to me.",
  open: [
    { id: "where", question: "Where is the money?", why: "The bank knows.", who: "Priya" },
    { id: "again", question: "Refund again?" },
  ],
  changes: [{ id: "mail", label: "Emailed Tomas", detail: "9:14" }],
  known: [
    { id: "sent", text: "It was sent.", source: { title: "Payments", meta: "2 Dec", excerpt: "Status: sent" } },
    { id: "card", text: "The card is new.", source: { title: "Email", checked: false } },
    { id: "guess", text: "The bank has it." },
  ],
  tried: [{ id: "bank", label: "Asked the bank", result: "Refused.", outcome: "failed" }],
}

const setup = (props: Partial<AgentHandoffProps> = {}) => render(<AgentHandoff handoff={handoff} {...props} />)
const press = (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })))
const field = (name: RegExp) => screen.getByRole("textbox", { name }) as HTMLTextAreaElement
const type = (name: RegExp, value: string) => fireEvent.change(field(name), { target: { value } })
const status = (container: HTMLElement) => container.querySelector("[data-slot=agent-handoff]")?.getAttribute("data-status")
const giveBack = () => screen.getByRole("button", { name: "Give back" }) as HTMLButtonElement

test("a fact counts as checked only with a source that was checked", () => {
  expect(handoff.known.map(isChecked)).toEqual([true, false, false])
  setup()
  expect(screen.getAllByText("Not checked")).toHaveLength(2)
  expect(screen.getByText("2 not checked")).toBeTruthy()
})

test("an answer of only spaces does not settle a question", () => {
  expect(sortQuestions(handoff, { where: "  \n", again: "No" }).unanswered.map((item) => item.id)).toEqual(["where"])
})

test("tells nothing changed apart from not knowing", () => {
  const { rerender } = setup({ handoff: { ...handoff, changes: [] } })
  expect(screen.getByText("Nothing was changed.")).toBeTruthy()
  rerender(<AgentHandoff handoff={{ ...handoff, changes: undefined, open: [] }} />)
  expect(screen.queryByText("Nothing was changed.")).toBeNull()
  expect(screen.getByText(/didn’t say if it changed anything/)).toBeTruthy()
  expect(screen.getByText(/didn’t say what is still open/)).toBeTruthy()
})

test("answers can only be written after taking over, and go back to the agent", async () => {
  const onGiveBack = vi.fn()
  const { container } = setup({ onGiveBack })
  expect(screen.queryByRole("textbox")).toBeNull()
  await press("Take over")
  expect(giveBack().disabled).toBe(true)
  type(/Where is the money/, " At the old bank ")
  expect(giveBack().disabled).toBe(false)
  await press("Give back")
  expect(onGiveBack).toHaveBeenCalledWith({ answers: { where: "At the old bank" }, unanswered: [handoff.open[1]] })
  expect(status(container)).toBe("returned")
  expect(screen.queryByRole("textbox")).toBeNull()
})

test("solving with an open question keeps saying so", async () => {
  const onSolved = vi.fn()
  setup({ onSolved, defaultStatus: "taken", defaultAnswers: { again: "No" } })
  await press("Mark as solved")
  expect(onSolved).toHaveBeenCalledWith({ answers: { again: "No" }, unanswered: [handoff.open[0]] })
  expect(screen.getByText("1 question still open")).toBeTruthy()
})

test("a failed action keeps the answers and can be tried again", async () => {
  const onSolved = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(undefined)
  const { container } = setup({ onSolved, defaultStatus: "taken" })
  type(/Refund again/, "No")
  await press("Mark as solved")
  expect(status(container)).toBe("taken")
  expect(screen.getAllByText(/That didn’t work/).length).toBeGreaterThan(0)
  expect(field(/Refund again/).value).toBe("No")
  await press("Mark as solved")
  expect(status(container)).toBe("solved")
})

test("an action runs once while it is still in progress", async () => {
  const onSolved = vi.fn(() => new Promise(() => {}))
  setup({ onSolved, defaultStatus: "taken" })
  await press("Mark as solved")
  await press("Mark as solved")
  expect(onSolved).toHaveBeenCalledTimes(1)
})

test("is read-only when a colleague has it", () => {
  setup({ takenBy: "Priya", defaultStatus: "taken", onGiveBack: vi.fn() })
  expect(screen.getAllByText("Priya has this").length).toBeGreaterThan(0)
  expect(screen.queryByRole("textbox")).toBeNull()
  expect(screen.queryByRole("button", { name: /Take over|Give back|solved/ })).toBeNull()
})

test("copies the whole note, with answers and what was not checked", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } })
  setup({ defaultStatus: "taken", defaultAnswers: { again: "No" } })
  await press("Copy")
  expect(writeText).toHaveBeenCalledWith(handoffToText(handoff, { again: "No" }))
  expect(handoffToText(handoff, { again: "No" })).toBe(
    [
      "Find the refund\nThe bank won’t talk to me.",
      "Still open\n- Where is the money? The bank knows. Ask: Priya\n- Refund again? Answer: No",
      "Already changed\n- Emailed Tomas (9:14)",
      "Known\n- It was sent. [Payments, 2 Dec]\n- The card is new. [NOT CHECKED: Email]\n- The bank has it. [NOT CHECKED]",
      "Tried\n- Asked the bank: Didn’t work. Refused.",
    ].join("\n\n")
  )
})
