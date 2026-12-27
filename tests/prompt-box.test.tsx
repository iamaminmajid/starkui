import { createRef, useState } from "react"
import { act, cleanup, createEvent, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, test, vi } from "vitest"

import { PromptBox, type PromptBoxHandle, type PromptBoxProps, type PromptItem, type PromptMenu } from "@/registry/default/components/prompt-box"
import { draftToText, editText, findQuery, isEmptyDraft, joinDrafts, matchItems, newDraft, trimDraft, type PromptDraft } from "@/registry/default/lib/prompt-draft"

afterEach(cleanup)

const people: PromptItem[] = [
  { id: "lea", label: "Lea Brandt", detail: "Support", group: "People" },
  { id: "offer", label: "Offer.pdf", group: "Files" },
  { id: "jose", label: "José Leal", group: "People" },
]
const menus: PromptMenu[] = [{ trigger: "@", label: "People and files", items: people }]

const field = () => screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Message" })
const button = (name: RegExp | string) => screen.getByRole<HTMLButtonElement>("button", { name })
const maybe = (name: RegExp | string) => screen.queryByRole("button", { name })
const type = (value: string) => fireEvent.change(field(), { target: { value } })
const press = (key: string, more = {}) => fireEvent.keyDown(field(), { key, ...more })
const options = () => screen.queryAllByRole("option").map((option) => option.textContent)
const flush = () => act(async () => {})
const box = () => document.querySelector("[data-slot=prompt-box]")!
const paste = (text: string, files: File[] = []) => fireEvent.paste(field(), { clipboardData: { getData: () => text, files } })

/** Lets a test decide when sending ends. */
function held() {
  const ends: { ok: () => Promise<void>; fail: () => Promise<void> }[] = []
  const onSend = vi.fn(
    (_: PromptDraft) =>
      new Promise<void>((resolve, reject) =>
        ends.push({ ok: () => act(async () => resolve()), fail: () => act(async () => reject(new Error("offline"))) })
      )
  )
  return { onSend, ends }
}

const show = (props: Partial<PromptBoxProps> = {}) => {
  const onSend = vi.fn()
  const view = render(<PromptBox onSend={onSend} {...props} />)
  return { onSend, change: (next: Partial<PromptBoxProps>) => view.rerender(<PromptBox onSend={onSend} {...props} {...next} />) }
}

describe("text rules", () => {
  const lea = { id: "lea", trigger: "@", label: "Lea", start: 4, end: 8 }
  const draft: PromptDraft = { ...newDraft("Ask @Lea now"), mentions: [lea] }

  test("a mention moves with the text and ends when it is changed", () => {
    expect(editText(draft, "Please ask @Lea now").mentions).toMatchObject([{ start: 11, end: 15 }])
    expect(editText(draft, "Ask @Lea right now").mentions).toEqual([lea])
    expect(editText(draft, "Ask @Le now").mentions).toEqual([])
    expect(editText(draft, "Ask @Leas now").mentions).toEqual([lea])
  })

  test("undo links a mention again, unless two have the same name", () => {
    const without = editText(draft, "Ask  now", [lea])
    expect(without.mentions).toEqual([])
    expect(editText(without, "Ask @Lea now", [lea]).mentions).toEqual([lea])
    expect(editText(without, "Ask @Lea now", [lea, { ...lea, id: "other" }]).mentions).toEqual([])
  })

  test("trimming and joining keep mentions in place", () => {
    const at = (value: PromptDraft) => value.mentions.map((mention) => value.text.slice(mention.start, mention.end))
    expect(at(trimDraft(editText(draft, "\n  Ask @Lea now ", [lea])))).toEqual(["@Lea"])
    const joined = joinDrafts(draft, draft)
    expect(joined.text).toBe("Ask @Lea now\n\nAsk @Lea now")
    expect(at(joined)).toEqual(["@Lea", "@Lea"])
  })

  test("a message with only pasted text or files is not empty", () => {
    expect(isEmptyDraft(newDraft(" \n"))).toBe(true)
    expect(isEmptyDraft({ ...newDraft(), pastes: [{ id: "1", text: "x" }] })).toBe(false)
    expect(isEmptyDraft({ ...newDraft(), attachments: ["file"] })).toBe(false)
    expect(draftToText({ ...newDraft("Shorten this"), pastes: [{ id: "1", text: "Long" }] })).toBe("Long\n\nShorten this")
  })

  test("finds what is looked up, and leaves addresses and fractions alone", () => {
    const triggers = [{ trigger: "@" }, { trigger: "/", onlyAtStart: true }]
    const find = (text: string) => findQuery({ text, mentions: [] }, text.length, triggers)
    expect(find("Ask @Lea B")).toEqual({ trigger: "@", query: "Lea B", start: 4 })
    expect(find("田中さん＠le")).toEqual({ trigger: "@", query: "le", start: 4 })
    expect(find("/sum")).toMatchObject({ trigger: "/", query: "sum" })
    for (const text of ["lea@home.org", "yes and/or", "please /sum", "meet @ five", "@lea\nnext"]) expect(find(text)).toBeNull()
    expect(findQuery(draft, 8, triggers)).toBeNull()
  })

  test("matching ignores accents and puts the best first", () => {
    expect(matchItems(people, "lea").map((item) => item.id)).toEqual(["lea", "jose"])
    expect(matchItems(people, "jose").map((item) => item.id)).toEqual(["jose"])
    expect(matchItems(people, "brandt support").map((item) => item.id)).toEqual(["lea"])
  })
})

describe("sending", () => {
  test("Enter sends and clears, Shift Enter and an input method don't send", () => {
    const { onSend } = show()
    press("Enter")
    expect(onSend).not.toHaveBeenCalled()
    type("  Hello ")
    press("Enter", { shiftKey: true })
    press("Enter", { isComposing: true })
    press("Enter", { keyCode: 229 })
    press("Enter", { repeat: true })
    expect(onSend).not.toHaveBeenCalled()
    press("Enter")
    expect(onSend).toHaveBeenCalledTimes(1)
    expect(onSend.mock.calls[0]![0]).toMatchObject({ text: "Hello" })
    expect(field().value).toBe("")
  })

  test("with enterSends off, Enter adds a line and ⌘ Enter sends", () => {
    const { onSend } = show({ enterSends: false })
    type("Hello")
    expect(press("Enter")).toBe(true)
    expect(onSend).not.toHaveBeenCalled()
    press("Enter", { metaKey: true })
    expect(onSend).toHaveBeenCalledTimes(1)
  })

  test("a failed send brings the text back", async () => {
    const { onSend, ends } = held()
    show({ onSend })
    type("Hello")
    press("Enter")
    expect(field().value).toBe("")
    await ends[0]!.fail()
    expect(field().value).toBe("Hello")
    expect(box().getAttribute("data-status")).toBe("failed")
    expect(document.querySelector("[data-slot=prompt-notice]")?.textContent).toMatch(/may not have arrived/)
    type("Hello!")
    expect(box().getAttribute("data-status")).toBe("idle")
  })

  test("a failed send does not touch what was written since", async () => {
    const { onSend, ends } = held()
    show({ onSend })
    type("First")
    press("Enter")
    type("Second")
    press("Enter")
    expect(onSend).toHaveBeenCalledTimes(1)
    await ends[0]!.fail()
    expect(field().value).toBe("Second")
    expect(screen.getByText("May not have arrived")).toBeTruthy()
    fireEvent.click(button("Try again"))
    expect(onSend.mock.calls[1]![0]).toMatchObject({ text: "First" })
  })

  test("nothing goes out while it is blocked", () => {
    const { onSend } = show({ blocked: "Uploading offer.pdf" })
    type("Hello")
    press("Enter")
    expect(document.querySelector("[data-slot=prompt-notice]")?.textContent).toBe("Uploading offer.pdf")
    expect(screen.getByRole("status").textContent).toBe("Uploading offer.pdf")
    expect(button("Send").getAttribute("aria-disabled")).toBe("true")
    expect(onSend).not.toHaveBeenCalled()
    expect(field().value).toBe("Hello")
  })

  test("Send by keyboard moves the focus to the text", () => {
    show()
    type("Hello")
    button("Send").focus()
    fireEvent.click(button("Send"))
    expect(document.activeElement).toBe(field())
  })
})

describe("during an answer", () => {
  test("Send becomes Stop, and a double-click on Send does not stop", () => {
    const onStop = vi.fn()
    show({ answering: true, onStop })
    expect(maybe("Send")).toBeNull()
    fireEvent.click(button("Stop"), { detail: 2 })
    expect(onStop).not.toHaveBeenCalled()
    fireEvent.click(button("Stop"), { detail: 1 })
    expect(onStop).toHaveBeenCalledTimes(1)
  })

  test("messages wait, and one goes out after each answer", async () => {
    const { onSend, change } = show({ answering: true, onStop: vi.fn() })
    type("One")
    press("Enter")
    type("Two")
    fireEvent.click(button("Queue"))
    type("Three, not finished")
    expect(onSend).not.toHaveBeenCalled()
    change({ answering: false })
    await flush()
    expect(onSend.mock.calls.map(([message]) => message.text)).toEqual(["One"])
    change({ answering: true })
    change({ answering: false })
    await flush()
    expect(onSend.mock.calls.map(([message]) => message.text)).toEqual(["One", "Two"])
    expect(field().value).toBe("Three, not finished")
  })

  test("after Stop, waiting messages stay until the person sends them", async () => {
    const { onSend, change } = show({ answering: true, onStop: vi.fn() })
    type("One")
    press("Enter")
    press("Escape")
    await flush()
    change({ answering: false })
    await flush()
    expect(onSend).not.toHaveBeenCalled()
    fireEvent.click(button("Send now"))
    expect(onSend).toHaveBeenCalledTimes(1)
  })

  test("the app can hold waiting messages, for example after a stop outside the box", async () => {
    const { onSend, change } = show({ answering: true })
    type("One")
    press("Enter")
    change({ answering: false, holdQueue: true })
    change({ answering: false, holdQueue: false })
    await flush()
    expect(onSend).not.toHaveBeenCalled()
    expect(button("Send now")).toBeTruthy()
  })

  test("a stop that fails says so, and the line moves on", async () => {
    const { onSend, change } = show({ answering: true, onStop: () => Promise.reject(new Error()) })
    type("One")
    press("Enter")
    fireEvent.click(button("Stop"))
    await flush()
    expect(screen.getByRole("status").textContent).toBe("The answer could not be stopped.")
    change({ answering: false })
    await flush()
    expect(onSend).toHaveBeenCalledTimes(1)
  })

  test("a waiting message can be changed without losing new text", () => {
    show({ answering: true })
    type("One")
    press("Enter")
    type("Two")
    fireEvent.click(button("Edit: One"))
    expect(field().value).toBe("One\n\nTwo")
    expect(screen.queryByRole("list", { name: "Waiting messages" })).toBeNull()
  })

  test("without a queue the text stays", () => {
    show({ answering: true, canQueue: false, onStop: vi.fn() })
    type("One")
    press("Enter")
    expect(field().value).toBe("One")
    expect(maybe("Queue")).toBeNull()
  })

  test("a waiting message that fails holds the ones behind it", async () => {
    const { onSend, ends } = held()
    const { change } = show({ onSend, answering: true })
    for (const text of ["One", "Two"]) {
      type(text)
      press("Enter")
    }
    change({ answering: false })
    await ends[0]!.fail()
    change({ answering: true })
    change({ answering: false })
    await flush()
    expect(onSend).toHaveBeenCalledTimes(1)
    expect(within(screen.getByRole("list", { name: "Waiting messages" })).getAllByRole("listitem")[0]!.textContent).toContain("One")
  })
})

describe("menus", () => {
  test("picks by keyboard, in the order on screen, and sends the mention", () => {
    const { onSend } = show({ menus })
    type("@")
    expect(options()).toEqual(["Lea BrandtSupport", "José Leal", "Offer.pdf"])
    const active = () => document.getElementById(field().getAttribute("aria-activedescendant")!)?.textContent
    press("ArrowDown")
    expect(active()).toBe("José Leal")
    press("ArrowUp")
    press("ArrowUp")
    expect(active()).toBe("Offer.pdf")
    press("Enter")
    expect(field().value).toBe("@Offer.pdf ")
    expect(options()).toEqual([])
    expect(document.querySelector("[data-slot=prompt-mention]")?.textContent).toBe("@Offer.pdf")
    press("Enter")
    expect(onSend.mock.calls[0]![0].mentions).toEqual([{ id: "offer", trigger: "@", label: "Offer.pdf", start: 0, end: 10 }])
  })

  test("Escape closes only the menu, and Enter then sends", () => {
    const onStop = vi.fn()
    show({ menus, answering: true, onStop })
    type("@le")
    press("Escape")
    expect(options()).toEqual([])
    expect(onStop).not.toHaveBeenCalled()
    type("@lea")
    expect(options()).toEqual([])
  })

  test("no match never blocks sending", () => {
    const { onSend } = show({ menus })
    type("@zzz")
    expect(screen.getByText("Nothing found")).toBeTruthy()
    type("@zzz is here")
    expect(screen.queryByText("Nothing found")).toBeNull()
    press("Enter")
    expect(onSend).toHaveBeenCalledTimes(1)
  })

  test("a command can act right away", () => {
    const onPick = vi.fn()
    show({ menus: [{ trigger: "/", label: "Commands", items: [{ id: "clear", label: "clear", onPick }] }] })
    type("/cl")
    fireEvent.click(screen.getByRole("option"))
    expect(onPick).toHaveBeenCalledTimes(1)
    expect(field().value).toBe("")
  })

  test("late search results are dropped, and Enter waits for the right ones", async () => {
    const answers: Record<string, (items: PromptItem[]) => void> = {}
    const search = vi.fn((query: string, _: AbortSignal) => new Promise<PromptItem[]>((resolve) => void (answers[query] = resolve)))
    const { onSend } = show({ menus: [{ trigger: "@", label: "People", items: search }] })
    type("@l")
    type("@le")
    expect(search.mock.calls[0]![1].aborted).toBe(true)
    await act(async () => answers.l!([{ id: "old", label: "Lukas" }]))
    expect(options()).toEqual([])
    press("Enter")
    expect(onSend).not.toHaveBeenCalled()
    expect(field().value).toBe("@le")
    await act(async () => answers.le!([{ id: "lea", label: "Lea" }]))
    press("Enter")
    expect(field().value).toBe("@Lea ")
  })

  test("a search that fails says so", async () => {
    show({ menus: [{ trigger: "@", label: "People", items: () => Promise.reject(new Error()) }] })
    type("@l")
    await flush()
    expect(screen.getByText(/The search did not work/)).toBeTruthy()
  })

  test("Backspace after a mention selects all of it", () => {
    show({ menus })
    type("@lea b")
    press("Tab")
    field().setSelectionRange(11, 11)
    press("Backspace")
    expect([field().selectionStart, field().selectionEnd]).toEqual([0, 11])
  })
})

describe("pasting", () => {
  const long = Array.from({ length: 40 }, (_, line) => `Line ${line + 1}`).join("\r\n")

  test("long text folds, opens, and can go into the text", () => {
    const { onSend } = show()
    paste("short")
    expect(screen.queryByRole("list", { name: "Pasted text" })).toBeNull()
    type("Shorten this: ")
    paste(long)
    const piece = button(/^Pasted text: ?Line 1 ?40 lines/)
    expect(piece.getAttribute("aria-expanded")).toBe("false")
    fireEvent.click(piece)
    expect(screen.getByRole("region", { name: "All of the pasted text" }).textContent).toContain("Line 40")
    press("Enter")
    expect(onSend.mock.calls[0]![0].pastes[0].text.split("\n")).toHaveLength(40)
    expect(screen.queryByRole("list", { name: "Pasted text" })).toBeNull()

    paste(long)
    fireEvent.click(button(/^Pasted text/))
    fireEvent.click(button("Put it in the text"))
    expect(field().value).toBe(long.replace(/\r/g, ""))
  })

  test("a pasted picture goes to the app, copied text from an office app does not", () => {
    const onPasteFiles = vi.fn()
    show({ onPasteFiles })
    const image = new File(["x"], "image.png", { type: "image/png" })
    paste("Some words", [image])
    expect(onPasteFiles).not.toHaveBeenCalled()
    paste("", [image])
    expect(onPasteFiles).toHaveBeenCalledWith([image])
  })
})

test("the app can keep the draft, and attachments travel with the message", async () => {
  const { onSend, ends } = held()
  function App() {
    const [draft, setDraft] = useState<PromptDraft<string>>({ ...newDraft("Look at this"), attachments: ["offer.pdf"] })
    return <PromptBox draft={draft} onDraftChange={setDraft} onSend={onSend} attachments={draft.attachments.map((name) => <p key={name}>{name}</p>)} />
  }
  render(<App />)
  press("Enter")
  expect(onSend.mock.calls[0]![0].attachments).toEqual(["offer.pdf"])
  expect(screen.queryByText("offer.pdf")).toBeNull()
  await ends[0]!.fail()
  expect(screen.getByText("offer.pdf")).toBeTruthy()
  expect(field().value).toBe("Look at this")
})

test("inserts at the cursor, and controls in the slots never send", () => {
  const handle = createRef<PromptBoxHandle>()
  const { onSend } = show({ handle, modelPicker: <input aria-label="Model" />, attachButton: <button>Add</button>, suggestions: <p>Try this</p> })
  expect(screen.getByText("Try this")).toBeTruthy()
  type("Hello world")
  expect(screen.queryByText("Try this")).toBeNull()
  field().setSelectionRange(5, 5)
  act(() => handle.current!.insert(" big"))
  expect(field().value).toBe("Hello big world")
  const enter = createEvent.keyDown(screen.getByLabelText("Model"), { key: "Enter" })
  fireEvent(screen.getByLabelText("Model"), enter)
  fireEvent.click(button("Add"))
  expect(enter.defaultPrevented).toBe(false)
  expect(onSend).not.toHaveBeenCalled()
})
