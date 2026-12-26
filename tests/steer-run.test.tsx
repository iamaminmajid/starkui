import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { SteerBar, SteerNotes, type SteerNote } from "@/registry/default/components/steer-run"
import { countUnsettled, noteState, pointState, type SteerPoint } from "@/registry/default/lib/steer-notes"

afterEach(cleanup)

const point = (more: Partial<SteerPoint> = {}): SteerPoint => ({ id: "p", text: "Order 40", status: "open", ...more })
const note = (more: Partial<SteerNote> = {}): SteerNote => ({ id: "n", text: "Order 40, not 60", read: true, ...more })
const card = () => document.querySelector("[data-slot=steer-note]")
const field = () => screen.getByRole<HTMLTextAreaElement>("textbox")
const button = (name: RegExp | string) => screen.getByRole<HTMLButtonElement>("button", { name })
const type = (value: string) => fireEvent.change(field(), { target: { value } })

test("the agent's word alone never counts as followed", () => {
  expect(pointState(point({ status: "followed" }), true)).toBe("unchecked")
  expect(pointState(point({ status: "followed", proof: "" }), false)).toBe("unchecked")
  expect(pointState(point({ status: "followed", proof: "The order says 40" }), false)).toBe("followed")
})

test("silence is marked once the run has ended", () => {
  expect(noteState(note({ read: false }), true)).toBe("waiting")
  expect(noteState(note({ read: false }), false)).toBe("unread")
  expect(noteState(note(), true)).toBe("open")
  expect(noteState(note(), false)).toBe("no-reply")
  expect(noteState(note({ points: [point()] }), false)).toBe("no-reply")
})

test("one good point does not hide a bad one", () => {
  const good = point({ status: "followed", proof: "The order says 40" })
  const missed = point({ id: "q", status: "not-followed" })
  expect(noteState(note({ points: [good, missed] }), false)).toBe("partly")
  expect(noteState(note({ points: [point({ status: "followed" }), missed] }), false)).toBe("not-followed")
  expect(noteState(note({ points: [good, point({ id: "q", status: "followed" })] }), false)).toBe("unchecked")
})

test("counts what a person still has to look at", () => {
  const notes = [
    note({ points: [point({ status: "followed" }), point({ id: "q", status: "not-followed" })] }),
    note({ id: "m", read: false }),
  ]
  expect(countUnsettled(notes, true)).toBe(2)
  expect(countUnsettled(notes, false)).toBe(3)
  const settled = [
    note({ points: [point({ status: "followed", settledBy: "Lea" }), point({ id: "q", status: "not-followed", settledBy: "Lea" })] }),
    note({ id: "m", read: false, settledBy: "Lea" }),
  ]
  expect(countUnsettled(settled, false)).toBe(0)
})

test("shows what was understood, with proof and reasons", () => {
  const points = [
    point({ status: "followed", proof: "The order says 40" }),
    point({ id: "q", text: "Skip Nordbox", status: "not-followed", detail: "the email was already sent." }),
  ]
  render(<SteerNotes working={false} notes={[note({ points })]} />)
  expect(card()?.getAttribute("data-state")).toBe("partly")
  expect(screen.getByText("Order 40, not 60")).toBeTruthy()
  expect(screen.getByText("The order says 40")).toBeTruthy()
  expect(screen.getByText("the email was already sent.")).toBeTruthy()
})

test("a person can settle an unchecked point and keeps focus", () => {
  const onSettle = vi.fn()
  const open = note({ points: [point({ status: "followed" })] })
  const view = render(<SteerNotes working={false} notes={[open]} onSettle={onSettle} />)
  fireEvent.click(button(/I checked it/))
  expect(onSettle).toHaveBeenCalledWith(open, open.points![0])
  expect(document.activeElement).toBe(card())
  view.rerender(
    <SteerNotes working={false} notes={[note({ points: [point({ status: "followed", settledBy: "Lea" })] })]} onSettle={onSettle} />
  )
  expect(screen.getByText("Checked by Lea")).toBeTruthy()
  expect(screen.queryByRole("button")).toBeNull()
})

test("only an unread note can be taken back, and a refusal is shown", async () => {
  const onTakeBack = vi.fn().mockRejectedValue(new Error("read"))
  const view = render(<SteerNotes working notes={[note({ read: false })]} onTakeBack={onTakeBack} />)
  await act(async () => void fireEvent.click(button("Take back")))
  expect(screen.getByRole("alert").textContent).toMatch(/may already have it/)
  view.rerender(<SteerNotes working notes={[note()]} onTakeBack={onTakeBack} />)
  expect(screen.queryByRole("button")).toBeNull()
})

test("Enter sends once and clears the text, Shift+Enter does not send", async () => {
  let finish = () => {}
  const onSend = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)))
  render(<SteerBar working onSend={onSend} />)
  expect(button("Send note").disabled).toBe(true)
  type("  Order 40 ")
  fireEvent.keyDown(field(), { key: "Enter", shiftKey: true })
  expect(onSend).not.toHaveBeenCalled()
  fireEvent.keyDown(field(), { key: "Enter" })
  fireEvent.keyDown(field(), { key: "Enter" })
  expect(onSend).toHaveBeenCalledTimes(1)
  expect(onSend).toHaveBeenCalledWith("Order 40")
  await act(async () => finish())
  expect(field().value).toBe("")
})

test("a note that failed to send keeps its text", async () => {
  render(<SteerBar working onSend={vi.fn().mockRejectedValue(new Error("offline"))} />)
  type("Order 40")
  await act(async () => void fireEvent.click(button("Send note")))
  expect(field().value).toBe("Order 40")
  expect(screen.getByRole("status").textContent).toMatch(/may not have arrived/)
})

test("when the run ends, unsent text stays but can't be sent", () => {
  const onSend = vi.fn()
  const view = render(<SteerBar working onSend={onSend} />)
  type("Order 40")
  view.rerender(<SteerBar working={false} onSend={onSend} />)
  expect(field().value).toBe("Order 40")
  expect(screen.getByRole("status").textContent).toMatch(/This was not sent/)
  fireEvent.keyDown(field(), { key: "Enter" })
  expect(onSend).not.toHaveBeenCalled()
  expect(screen.queryByRole("button")).toBeNull()
})
