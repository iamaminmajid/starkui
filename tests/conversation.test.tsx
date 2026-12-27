import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { useState } from "react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import { Conversation, type ConversationProps } from "@/registry/default/components/conversation"
import { isAnswering, parentOf, readThread, showVersion, type ConversationMessage } from "@/registry/default/lib/conversation"

const person = (id: string, parentId: string | null | undefined, text = id): ConversationMessage => ({ id, parentId, from: "person", text })
const ai = (id: string, parentId: string | null | undefined, more: Partial<ConversationMessage> = {}): ConversationMessage => ({ id, parentId, from: "ai", text: id, ...more })
const ids = (messages: ConversationMessage[], shown = {}) => readThread(messages, shown).map((entry) => entry.message.id)
const branched = [person("q1", null), ai("a1", "q1"), person("q2", "a1"), ai("a2", "q2"), person("q1b", null), ai("a1b", "q1b"), ai("a1c", "q1b")]

const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>("button", { name })
const messagesBox = () => screen.getByRole("region", { name: "Messages" })
const status = () => document.querySelector("section > [role=status]")!.textContent
const article = (text: string) => within(screen.getByText(text).closest("article")!)
const settle = () => act(async () => {})

/** jsdom has no layout, so the sizes of the scroll area are given by hand. */
let size = { height: 1000, view: 400 }
beforeEach(() => {
  size = { height: 1000, view: 400 }
  vi.spyOn(Element.prototype, "scrollHeight", "get").mockImplementation(() => size.height)
  vi.spyOn(Element.prototype, "clientHeight", "get").mockImplementation(() => size.view)
  vi.stubGlobal("matchMedia", () => ({ matches: true }))
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

/** The part of an app that keeps the messages. */
function Chat({ start, ...props }: { start: ConversationMessage[] } & Partial<ConversationProps>) {
  const [messages, setMessages] = useState(start)
  const add = (...more: ConversationMessage[]) => setMessages((all) => [...all, ...more])
  return (
    <Conversation
      messages={messages}
      onEdit={(message, text) => add({ ...person(`${message.id}+`, parentOf(messages, message.id), text) }, ai(`${message.id}+a`, `${message.id}+`))}
      onRetry={(message) => add(ai(`${message.id}+`, parentOf(messages, message.id)))}
      onRate={(message, rating) => setMessages((all) => all.map((item) => (item.id === message.id ? { ...item, rating } : item)))}
      {...props}
    />
  )
}

test("the thread holds one version of each message, the newest unless another was chosen", () => {
  expect(ids(branched)).toEqual(["q1b", "a1c"])
  const shown = showVersion(branched, {}, "q1")
  expect(ids(branched, shown)).toEqual(["q1", "a1", "q2", "a2"])
  expect(ids(branched, showVersion(branched, shown, "q1b"))).toEqual(["q1b", "a1c"])
  expect(readThread(branched)[1]!.versions).toEqual(["a1b", "a1c"])
})

test("a newer version is shown even if an older one was chosen before", () => {
  const shown = showVersion(branched, {}, "q1")
  expect(ids([...branched, person("q1c", null)], shown)).toEqual(["q1c"])
})

test("messages without a parent follow each other, and an unknown parent hides nothing", () => {
  expect(ids([person("a", undefined), ai("b", undefined), person("c", undefined)])).toEqual(["a", "b", "c"])
  expect(ids([person("a", null), ai("b", "gone"), person("c", "d"), ai("d", "c")])).toEqual(["a", "b", "c", "d"])
  expect(ids([person("a", "a")])).toEqual(["a"])
  expect(ids([])).toEqual([])
  expect(parentOf([person("a", undefined), ai("b", undefined)], "b")).toBe("a")
  expect(showVersion(branched, {}, "gone")).toEqual({})
})

test("only an answer can be on its way", () => {
  expect(isAnswering(ai("a", null, { status: "waiting" }))).toBe(true)
  expect(isAnswering(ai("a", null))).toBe(false)
  expect(isAnswering({ ...person("a", null), status: "streaming" })).toBe(false)
  expect(isAnswering(undefined)).toBe(false)
})

test("editing adds a version, and the old one stays with everything after it", async () => {
  render(<Chat start={[person("q1", null, "First"), ai("a1", "q1"), person("q2", "a1", "Second"), ai("a2", "q2")]} />)
  fireEvent.click(article("First").getByRole("button", { name: "Edit" }))
  const field = screen.getByRole("textbox")
  expect(document.activeElement).toBe(field)
  expect(button("Send").disabled).toBe(true)
  expect(screen.getByText("What came after stays with the old version.")).toBeTruthy()
  fireEvent.change(field, { target: { value: "Changed" } })
  fireEvent.keyDown(field, { key: "Enter" })
  await settle()
  expect(screen.queryByRole("textbox")).toBeNull()
  expect(screen.getByText("Changed")).toBeTruthy()
  expect(screen.queryByText("Second")).toBeNull()
  expect(document.activeElement?.textContent).toContain("Changed")

  const back = button("Previous version")
  back.focus()
  fireEvent.click(back)
  expect(screen.getByText("Second")).toBeTruthy()
  expect(status()).toBe("Version 1 of 2")
  // The same button, so a keyboard can go on from here.
  expect(document.activeElement).toBe(button("Previous version"))
  expect(back.getAttribute("aria-disabled")).toBe("true")
})

test("Escape leaves a message as it was, and Shift+Enter or an input method doesn't send", async () => {
  const onEdit = vi.fn()
  render(<Chat start={[person("q1", null, "First")]} onEdit={onEdit} />)
  fireEvent.click(button("Edit"))
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Changed" } })
  fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter", shiftKey: true })
  fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter", isComposing: true })
  fireEvent.keyDown(screen.getByRole("textbox"), { key: "Escape" })
  expect(onEdit).not.toHaveBeenCalled()
  expect(screen.getByText("First")).toBeTruthy()
})

test("an edit that could not be sent keeps the text", async () => {
  render(<Chat start={[person("q1", null, "First")]} onEdit={() => Promise.reject(new Error("offline"))} />)
  fireEvent.click(button("Edit"))
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Changed" } })
  fireEvent.click(button("Send"))
  await settle()
  expect(screen.getByRole<HTMLTextAreaElement>("textbox").value).toBe("Changed")
  expect(screen.getByText("This may not have been sent. Try again.")).toBeTruthy()
})

test("asking again adds a version of the answer", async () => {
  render(<Chat start={[person("q1", null), ai("a1", "q1")]} />)
  fireEvent.click(button("Answer again"))
  await settle()
  expect(screen.getByText("a1+")).toBeTruthy()
  expect(screen.queryByText("a1")).toBeNull()
  expect(screen.getByRole("group", { name: "Versions of this answer" }).textContent).toBe("2 of 2")
})

test("while an answer is on its way it can be stopped, and nothing else can start", async () => {
  const onStop = vi.fn()
  const messages = [person("q1", null), ai("a1", "q1"), person("q2", "a1"), ai("a2", "q2", { text: "", status: "waiting" })]
  const view = render(<Conversation messages={messages} onStop={onStop} onEdit={vi.fn()} onRetry={vi.fn()} />)
  expect(screen.getByText("Thinking")).toBeTruthy()
  expect(screen.getAllByRole<HTMLButtonElement>("button", { name: "Edit" }).every((item) => item.disabled)).toBe(true)
  expect(button("Answer again").disabled).toBe(true)
  button("Stop").focus()
  fireEvent.click(button("Stop"))
  await settle()
  expect(onStop).toHaveBeenCalledWith(messages[3])
  view.rerender(<Conversation messages={[...messages.slice(0, 3), ai("a2", "q2", { text: "Half", status: "stopped" })]} onStop={onStop} onContinue={vi.fn()} />)
  expect(article("Half").getByText("You stopped this answer.").parentElement!.className).not.toContain("attention")
  expect(status()).toBe("You stopped this answer.")
  expect(document.activeElement?.getAttribute("data-slot")).toBe("conversation-message")
})

test("an incomplete answer says so and why, and goes on in the same message", async () => {
  const onContinue = vi.fn()
  const cut = ai("a1", "q1", { text: "Half", status: "cut-off", reason: "It reached the length limit." })
  render(<Conversation messages={[person("q1", null), cut]} onContinue={onContinue} onRetry={vi.fn()} />)
  expect(screen.getByText("This answer is not complete. It reached the length limit.").parentElement!.className).toContain("text-attention")
  fireEvent.click(button("Continue"))
  await settle()
  expect(onContinue).toHaveBeenCalledWith(cut)
})

test("a failure without any text can only be tried again", () => {
  render(<Conversation messages={[person("q1", null), ai("a1", "q1", { text: "", status: "failed" })]} onContinue={vi.fn()} onRetry={vi.fn()} onRate={vi.fn()} />)
  expect(screen.getByText("No answer came.")).toBeTruthy()
  expect(button("Try again")).toBeTruthy()
  for (const name of ["Continue", "Answer again", "Good answer"]) expect(screen.queryByRole("button", { name })).toBeNull()
})

test("an older broken answer can't be continued, because later messages rest on it", () => {
  render(<Conversation messages={[person("q1", null), ai("a1", "q1", { status: "cut-off" }), person("q2", "a1")]} onContinue={vi.fn()} />)
  expect(screen.getByText("This answer is not complete.")).toBeTruthy()
  expect(screen.queryByRole("button", { name: "Continue" })).toBeNull()
})

test("a rating can be changed and taken back, and a failed one says so", async () => {
  render(<Chat start={[person("q1", null), ai("a1", "q1")]} />)
  fireEvent.click(button("Good answer"))
  await settle()
  expect(button("Good answer").getAttribute("aria-pressed")).toBe("true")
  fireEvent.click(button("Bad answer"))
  await settle()
  expect(button("Good answer").getAttribute("aria-pressed")).toBe("false")
  fireEvent.click(button("Bad answer"))
  await settle()
  expect(button("Bad answer").getAttribute("aria-pressed")).toBe("false")
  cleanup()
  render(<Chat start={[person("q1", null), ai("a1", "q1")]} onRate={() => Promise.reject(new Error("offline"))} />)
  fireEvent.click(button("Good answer"))
  await settle()
  expect(article("a1").getByRole("alert").textContent).toContain("didn’t work")
})

test("copying uses your text, and never claims a copy that didn't happen", async () => {
  const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("no"))
  vi.stubGlobal("navigator", { clipboard: { writeText } })
  render(<Conversation messages={[ai("a1", null)]} copyText={() => "plain"} />)
  fireEvent.click(button("Copy"))
  await settle()
  expect(writeText).toHaveBeenCalledWith("plain")
  expect(button("Copied")).toBeTruthy()
  fireEvent.click(button("Copied"))
  await settle()
  expect(screen.getByText("The browser didn’t allow copying.")).toBeTruthy()
})

test("only what the app can do is offered", () => {
  render(<Conversation messages={[person("q1", null), ai("a1", "q1")]} />)
  expect(screen.getAllByRole("button").map((item) => item.getAttribute("aria-label"))).toEqual(["Copy", "Copy"])
})

test("a new word only renders the answer it belongs to", () => {
  const renderAnswer = vi.fn((message: ConversationMessage) => message.text)
  const old = branched.slice(0, 4)
  const next = (text: string) => [...old, person("q3", "a2"), ai("a3", "q3", { text, status: "streaming" })]
  const stable = next("One")
  // New functions each time, as most apps pass them.
  const view = render(<Conversation messages={stable} renderAnswer={renderAnswer} onRetry={() => {}} />)
  renderAnswer.mockClear()
  view.rerender(<Conversation messages={[...stable.slice(0, 5), { ...stable[5]!, text: "One two" }]} renderAnswer={renderAnswer} onRetry={() => {}} />)
  expect(new Set(renderAnswer.mock.calls.map(([message]) => message.id))).toEqual(new Set(["a3"]))
})

test("a long conversation starts with its end, and the rest comes on request", () => {
  const long = Array.from({ length: 300 }, (_, index) => (index % 2 === 0 ? person(`m${index}`, undefined) : ai(`m${index}`, undefined)))
  render(<Conversation messages={long} />)
  // Close to the top it loads by itself, so the reader is placed at the end first.
  expect(screen.queryByText("m0")).toBeNull()
  expect(screen.getByText("m299")).toBeTruthy()
  const before = screen.getAllByRole("article").length
  fireEvent.click(button(/^Show earlier messages/))
  expect(screen.getAllByRole("article").length).toBe(before + 40)
  expect(document.activeElement).toBe(messagesBox())
})

test("follows new text at the end, stays put when the reader scrolls up, and offers a way back", () => {
  const next = (text: string, state: ConversationMessage["status"] = "streaming") => [person("q1", null), ai("a1", "q1", { text, status: state })]
  const view = render(<Conversation messages={next("One")} />)
  const box = messagesBox()
  // Where a browser would end up: 1000 high, 400 visible.
  box.scrollTop = 600
  size.height = 1100
  view.rerender(<Conversation messages={next("One two")} />)
  expect(box.scrollTop).toBe(1100)

  box.scrollTop = 700
  fireEvent.scroll(box)
  box.scrollTop = 500
  fireEvent.scroll(box)
  expect(button("Answering below")).toBeTruthy()
  size.height = 1300
  view.rerender(<Conversation messages={next("One two three")} />)
  expect(box.scrollTop).toBe(500)
  view.rerender(<Conversation messages={next("One two three", "done")} />)
  expect(status()).toBe("The answer is complete.")
  fireEvent.click(button("The answer is ready"))
  expect(box.scrollTop).toBe(1300)
  expect(document.activeElement).toBe(box)
  expect(screen.queryByRole("button", { name: /end|ready/ })).toBeNull()
})

test("asking something goes to the end, but an answer that comes by itself doesn't", () => {
  const start = [person("q1", null), ai("a1", "q1")]
  const view = render(<Conversation messages={start} />)
  const box = messagesBox()
  box.scrollTop = 600
  fireEvent.scroll(box)
  box.scrollTop = 100
  fireEvent.scroll(box)
  view.rerender(<Conversation messages={[...start, ai("a2", "a1")]} />)
  expect(box.scrollTop).toBe(100)
  view.rerender(<Conversation messages={[...start, ai("a2", "a1"), person("q2", "a2")]} />)
  expect(box.scrollTop).toBe(1000)
})

test("long pasted text is folded", () => {
  render(<Conversation messages={[person("q1", null, "word ".repeat(300))]} />)
  fireEvent.click(button("Show all"))
  expect(button("Show less").getAttribute("aria-expanded")).toBe("true")
})

test("has room for a prompt box and an empty state, and everyone who speaks has a heading", () => {
  const view = render(<Conversation messages={[]} empty="Ask something" prompt={<input aria-label="Prompt" />} />)
  expect(screen.getByText("Ask something")).toBeTruthy()
  expect(screen.getByRole("textbox", { name: "Prompt" })).toBeTruthy()
  view.rerender(<Conversation messages={branched} />)
  expect(screen.getAllByRole("heading").map((item) => item.textContent)).toEqual(["You", "Answer"])
})
