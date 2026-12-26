import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { AgentQuestion, type AgentQuestionOption } from "@/registry/default/components/agent-question"

afterEach(cleanup)

const options: AgentQuestionOption[] = [
  {
    id: "new",
    label: "Send a new parcel",
    outcome: "Arrives 30 December",
    steps: [{ label: "Book a pickup" }, { label: "Charge €6.90", asksFirst: true }],
    unchecked: "The depot did not answer.",
    suggestedBecause: "it arrives in time.",
  },
  { id: "wait", label: "Wait", outcome: "Arrives 2 January" },
]

const setup = (props = {}) => {
  const onAnswer = vi.fn()
  const view = render(<AgentQuestion question="Which way?" options={options} onAnswer={onAnswer} {...props} />)
  const status = () => view.container.querySelector("[data-slot=agent-question]")?.getAttribute("data-status")
  return { onAnswer, status, ...view }
}
const radio = (name: string) => screen.getByRole<HTMLInputElement>("radio", { name })
const button = () => screen.getByRole<HTMLButtonElement>("button", { name: "Continue" })
const send = () => act(async () => void fireEvent.click(button()))

test("nothing is picked for the person, not even the suggestion", () => {
  const { onAnswer, container } = setup()
  expect(screen.getAllByRole<HTMLInputElement>("radio").some((input) => input.checked)).toBe(false)
  expect(button().disabled).toBe(true)
  fireEvent.submit(container.querySelector("form")!)
  expect(onAnswer).not.toHaveBeenCalled()
})

test("results and doubts are visible before picking, and picking does not send", () => {
  const { onAnswer } = setup()
  const isFolded = (text: string | RegExp) => screen.getByText(text).closest("[inert]") !== null
  expect(isFolded("Arrives 30 December")).toBe(false)
  expect(isFolded("Arrives 2 January")).toBe(false)
  expect(isFolded("Not checked:")).toBe(false)
  expect(isFolded("Book a pickup")).toBe(true)
  fireEvent.click(radio("Send a new parcel"))
  expect(isFolded("Book a pickup")).toBe(false)
  expect(screen.getByText(/asks you first/)).toBeTruthy()
  expect(onAnswer).not.toHaveBeenCalled()
})

test("sends the picked answer once and then shows it", async () => {
  let finish = () => {}
  const onAnswer = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)))
  const { status, container } = setup({ onAnswer })
  fireEvent.click(radio("Wait"))
  await send()
  expect(status()).toBe("sending")
  fireEvent.submit(container.querySelector("form")!)
  expect(onAnswer).toHaveBeenCalledTimes(1)
  expect(onAnswer).toHaveBeenCalledWith({ optionId: "wait", text: "Wait" })
  await act(async () => finish())
  expect(status()).toBe("answered")
  expect(screen.queryByRole("radio")).toBeNull()
  expect(screen.getByText("Wait")).toBeTruthy()
})

test("an own answer needs text and is kept while looking at other answers", async () => {
  const { onAnswer } = setup()
  fireEvent.click(radio("Something else"))
  const field = screen.getByRole<HTMLTextAreaElement>("textbox")
  fireEvent.change(field, { target: { value: "   " } })
  expect(button().disabled).toBe(true)
  fireEvent.change(field, { target: { value: " Call her first \n" } })
  fireEvent.click(radio("Wait"))
  fireEvent.click(radio("Something else"))
  await act(async () => void fireEvent.keyDown(field, { key: "Enter", ctrlKey: true }))
  expect(onAnswer).toHaveBeenCalledWith({ optionId: null, text: "Call her first" })
})

test("a failed answer keeps the choice and can be sent again", async () => {
  const onAnswer = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(undefined)
  const { status } = setup({ onAnswer })
  fireEvent.click(radio("Wait"))
  await send()
  expect(status()).toBe("failed")
  expect(radio("Wait").checked).toBe(true)
  await send()
  expect(status()).toBe("answered")
})

test("an option the agent takes back can no longer be sent", () => {
  const { rerender, onAnswer } = setup()
  fireEvent.click(radio("Wait"))
  expect(button().disabled).toBe(false)
  rerender(<AgentQuestion question="Which way?" options={options.slice(0, 1)} onAnswer={onAnswer} />)
  expect(button().disabled).toBe(true)
})

test("shows an earlier answer without asking again", () => {
  const { status } = setup({ defaultAnswer: { optionId: null, text: "Call her first" } })
  expect(status()).toBe("answered")
  expect(screen.getByText("Call her first")).toBeTruthy()
  expect(screen.queryByRole("button")).toBeNull()
})
