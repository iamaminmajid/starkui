import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { StrictMode, useState } from "react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import { useVoiceInput, VoiceButton, VoiceInput, VoicePanel, type UseVoiceInputOptions, type VoiceInputProps } from "@/registry/default/components/voice-input"
import { scriptedVoice } from "@/registry/default/lib/scripted-voice"
import {
  addCut,
  addGap,
  addWords,
  between,
  countWords,
  editText,
  hear,
  loudness,
  noticeFor,
  openMicrophone,
  pickWord,
  plainText,
  startDraft,
  startEar,
  type VoiceMicrophone,
  type VoiceSession,
} from "@/registry/default/lib/voice-input"

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const marked = (draft: { text: string; marks: { from: number; to: number }[] }) => draft.marks.map((mark) => draft.text.slice(mark.from, mark.to))
const doubtful = () => addWords(startDraft(), [{ text: "On" }, { text: "Thursday,", could: ["Tuesday,"] }, { text: "call" }, { text: "Kessler.", confidence: 0.3 }])

test("marks doubtful words without their punctuation", () => {
  const draft = doubtful()
  expect(draft.text).toBe("On Thursday, call Kessler.")
  expect(marked(draft)).toEqual(["Thursday", "Kessler"])
  expect(draft.marks.map((mark) => mark.choices)).toEqual([["Thursday", "Tuesday"], ["Kessler"]])
})

test("picking a word keeps the comma and moves the other marks along", () => {
  const draft = pickWord(doubtful(), 1, "Tuesday")
  expect(draft.text).toBe("On Tuesday, call Kessler.")
  expect(marked(draft)).toEqual(["Kessler"])
})

test("typing settles only the marked word it touches", () => {
  const draft = doubtful()
  expect(marked(editText(draft, `Please. ${draft.text}`))).toEqual(["Thursday", "Kessler"])
  expect(marked(editText(draft, `${draft.text} Thanks`))).toEqual(["Thursday", "Kessler"])
  expect(marked(editText(draft, "On Thursdays, call Kessler."))).toEqual(["Kessler"])
  expect(marked(editText(draft, "On Thursday, call Kesler."))).toEqual(["Thursday"])
  expect(marked(editText(draft, ""))).toEqual([])
})

test("a gap is in the text itself, and can be taken out", () => {
  const draft = addWords(addGap(addWords(startDraft(), "Send it")), "to Lyon")
  expect(draft.text).toBe("Send it […] to Lyon")
  expect(pickWord(draft, 1, "").text).toBe("Send it to Lyon")
  expect(marked(addCut(startDraft("Hi"), "there"))).toEqual(["there"])
})

test("puts spaces only where the language has them", () => {
  expect(plainText([{ text: "Well" }, { text: "," }, { text: " yes" }])).toBe("Well, yes")
  expect(plainText([{ text: "明日" }, { text: "三時" }])).toBe("明日三時")
  expect([between("", "a"), between("a\n", "b"), between("(", "b")]).toEqual(["", "", ""])
  expect([countWords(""), countWords("two words")]).toEqual([0, 2])
})

const earAfter = (seconds: number, level: (time: number) => number) => {
  let ear = startEar()
  for (let time = 0; time < seconds; time += 0.05) ear = hear(ear, level(time), 0.05).ear
  return ear
}

test("tells a voice from the room, and says what is wrong with the sound", () => {
  expect(noticeFor(earAfter(7, () => 0.1), "on")).toBe("quiet")
  expect(noticeFor(earAfter(3, () => 0), "on")).toBe("muted")
  expect(noticeFor(earAfter(8, () => 0.6), "on")).toBe("noise")
  // Talks with short breaks, but no words arrive.
  const talking = (time: number) => (time % 0.5 < 0.35 ? 0.7 : 0.1)
  expect(noticeFor(earAfter(7, talking), "on")).toBe("no-words")
  expect(noticeFor(earAfter(2, talking), "on")).toBeUndefined()
  expect(noticeFor(earAfter(8, () => 0.6), "lost")).toBe("lost")
})

test("measures loudness on a scale close to hearing", () => {
  expect(loudness(new Float32Array(8))).toBe(0)
  expect(loudness([1, -1])).toBe(1)
  expect(loudness([0.01, -0.01])).toBeCloseTo(0.4)
})

/** A microphone and a recognition that do what the test says. */
function setup() {
  const sessions: VoiceSession[] = []
  let level: number | undefined = 0.7
  let ended = () => {}
  const stop = vi.fn()
  const microphone: VoiceMicrophone = { level: () => level, stop, onEnded: (callback) => void (ended = callback) }
  const finish = vi.fn<() => Promise<unknown> | void>()
  return {
    options: {
      openMicrophone: vi.fn(async () => microphone),
      recognize: vi.fn((session: VoiceSession) => {
        sessions.push(session)
        return { finish }
      }),
    },
    stop,
    finish,
    session: () => sessions.at(-1)!,
    setLevel: (to: number | undefined) => void (level = to),
    unplug: () => act(() => ended()),
    say: (words: string, final = true, id?: string) => act(() => sessions.at(-1)!.onWords({ id, words, final })),
  }
}
const pass = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms))
const click = async (name: string | RegExp) => {
  fireEvent.click(screen.getByRole("button", { name }))
  await pass()
}
const show = (props: Partial<VoiceInputProps> & Pick<VoiceInputProps, "recognize">) => {
  const onSend = vi.fn<VoiceInputProps["onSend"]>()
  render(
    <StrictMode>
      <VoiceInput onSend={onSend} {...props} />
    </StrictMode>
  )
  return onSend
}
const label = () => document.querySelector("[data-slot=microphone-label]")!.textContent
const words = () => document.querySelector("[data-slot=voice-words]")!.textContent
const field = () => screen.getByRole<HTMLTextAreaElement>("textbox")

test("talk, see the words settle, edit, send", async () => {
  const voice = setup()
  const onSend = show(voice.options)
  expect(label()).toContain("Microphone off")
  await click("Start talking")
  expect(label()).toContain("Microphone on")
  voice.say("order ten", false)
  expect(document.querySelector("[data-slot=voice-pending]")!.textContent).toContain("order ten")
  voice.say("Order ten boxes.")
  expect(document.querySelector("[data-slot=voice-pending]")).toBeNull()
  expect(words()).toBe("Order ten boxes.")
  await pass(3100)
  expect(label()).toContain("0:03")
  await click("Done talking")
  expect(voice.stop).toHaveBeenCalledTimes(1)
  expect(label()).toContain("Microphone off")
  expect(onSend).not.toHaveBeenCalled()
  expect(document.activeElement).toBe(field())
  fireEvent.change(field(), { target: { value: "Order ten large boxes." } })
  await click("Send")
  expect(onSend).toHaveBeenCalledWith({ text: "Order ten large boxes.", unchecked: [] })
  expect(voice.session().signal.aborted).toBe(true)
})

test("the microphone is off while it waits for the last words, and late words still count", async () => {
  const voice = setup()
  let arrive = () => {}
  voice.finish.mockReturnValue(new Promise<void>((resolve) => (arrive = resolve)))
  show(voice.options)
  await click("Start talking")
  voice.say("see you on", false)
  await click("Done talking")
  expect(voice.stop).toHaveBeenCalled()
  expect(label()).toContain("Microphone off")
  voice.say("See you on Friday.")
  arrive()
  await pass()
  expect(field().value).toBe("See you on Friday.")
  expect(screen.queryByText("It stopped before this was certain")).toBeNull()
})

test("words that never settled are kept and marked", async () => {
  const voice = setup()
  voice.finish.mockReturnValue(new Promise(() => {}))
  const onSend = show({ ...voice.options, waitAtEnd: 2 })
  await click("Start talking")
  voice.say("Call the")
  voice.say("plumber", false)
  await click("Done talking")
  await pass(2000)
  expect(field().value).toBe("Call the plumber")
  expect(screen.getByText("It stopped before this was certain")).toBeTruthy()
  await click("Send")
  expect(onSend).toHaveBeenCalledWith({ text: "Call the plumber", unchecked: ["plumber"] })
})

test("a phrase that settles late keeps its place, and updates after that are ignored", async () => {
  const voice = setup()
  show(voice.options)
  await click("Start talking")
  voice.say("first", false, "a")
  voice.say("Second.", true, "b")
  expect(words()).toContain("first Second.")
  voice.say("First.", true, "a")
  voice.say("Wrong", false, "a")
  expect(words()).toBe("First. Second.")
})

test("pause really turns the microphone off, and going on adds to the text", async () => {
  const voice = setup()
  show(voice.options)
  await click("Start talking")
  voice.say("One.")
  await click("Pause")
  expect(voice.stop).toHaveBeenCalledTimes(1)
  expect(label()).toContain("Microphone off")
  await click("Keep talking")
  expect(voice.session().fresh).toBe(false)
  voice.say("Two.")
  expect(words()).toBe("One. Two.")
})

test("throws away, and brings back", async () => {
  const voice = setup()
  show(voice.options)
  await click("Start talking")
  voice.say("One two")
  fireEvent.keyDown(screen.getByRole("button", { name: "Pause" }), { key: "Escape" })
  await pass()
  expect(voice.stop).toHaveBeenCalled()
  await click("Bring back 2 words")
  expect(field().value).toBe("One two")
  await click("Throw away")
  await pass(20_000)
  expect(screen.queryByRole("button", { name: /Bring back/ })).toBeNull()
})

test("offers other words for the ones it wasn’t sure about", async () => {
  const voice = setup()
  show(voice.options)
  await click("Start talking")
  act(() => voice.session().onWords({ final: true, words: [{ text: "At" }, { text: "nine", could: ["five"] }, { text: "in" }, { text: "Bonn", confidence: 0.2 }] }))
  // While talking, the choices only open on request.
  expect(screen.queryByText("Which one did you say?")).toBeNull()
  await click("nine, maybe misheard")
  await click("five")
  expect(words()).toBe("At five in Bonn")
  await click("Done talking")
  const group = within(screen.getByRole("group", { name: "Check “Bonn”" }))
  fireEvent.click(group.getByRole("button", { name: "Type it" }))
  expect([field().selectionStart, field().selectionEnd]).toEqual([11, 15])
  fireEvent.click(group.getByRole("button", { name: "Bonn" }))
  expect(document.querySelector("[data-kind]")).toBeNull()
})

test("marks what was said while the connection was gone, but not silence", async () => {
  const voice = setup()
  show(voice.options)
  await click("Start talking")
  voice.say("Send it", false, "a")
  act(() => voice.session().onConnection("lost"))
  expect(screen.getAllByText(/what you say now isn’t heard/)[0]).toBeTruthy()
  // Never louder than the room, so nothing was said.
  voice.setLevel(0.1)
  await pass(1000)
  act(() => voice.session().onConnection("on"))
  expect(words()).toBe("Send it")
  act(() => voice.session().onConnection("lost"))
  voice.setLevel(0.8)
  await pass(1000)
  act(() => voice.session().onConnection("on"))
  voice.say("to Lyon.", true, "b")
  expect(words()).toBe("Send it […] to Lyon.")
  expect(screen.queryByText(/isn’t heard/)).toBeNull()
})

test("keeps the words when it breaks", async () => {
  const voice = setup()
  show(voice.options)
  await click("Start talking")
  voice.say("Keep this", false)
  act(() => voice.session().onError("connection"))
  await pass()
  expect(voice.stop).toHaveBeenCalled()
  expect(field().value).toBe("Keep this")
  expect(screen.getAllByText(/your words are still here/)[0]).toBeTruthy()
  await click("Try again")
  voice.say("and this")
  voice.unplug()
  await pass()
  expect(field().value).toBe("Keep this and this")
  expect(screen.getAllByText(/was disconnected/)[0]).toBeTruthy()
})

test.each([
  ["NotAllowedError", /isn’t allowed/],
  ["NotFoundError", /No microphone found/],
  ["NotReadableError", /Another app/],
])("says why the microphone didn’t start: %s", async (name, text) => {
  const voice = setup()
  voice.options.openMicrophone.mockRejectedValueOnce(new DOMException("", name))
  show(voice.options)
  await click("Start talking")
  expect(screen.getAllByText(text)[0]).toBeTruthy()
  expect(voice.options.recognize).not.toHaveBeenCalled()
  await click("Type instead")
  expect(field().value).toBe("")
})

test("a page without access to microphones says so", async () => {
  await expect(openMicrophone(new AbortController().signal)).rejects.toMatchObject({ name: "NotSupportedError" })
})

test("turns itself off when nobody talks", async () => {
  const voice = setup()
  voice.setLevel(0.1)
  show({ ...voice.options, pauseAfter: 10 })
  await click("Start talking")
  await pass(7000)
  expect(screen.getAllByText(/It’s quiet/)[0]).toBeTruthy()
  await pass(5000)
  expect(voice.stop).toHaveBeenCalled()
  expect(screen.getAllByText(/No words were heard/)[0]).toBeTruthy()
})

test("a loudness that can’t be measured is not called silence", async () => {
  const voice = setup()
  voice.setLevel(undefined)
  show({ ...voice.options, pauseAfter: 10 })
  await click("Start talking")
  await pass(15_000)
  expect(document.querySelector("[data-slot=voice-message]")).toBeNull()
  expect(label()).toContain("Microphone on")
})

test("a held button listens until it is let go", async () => {
  const voice = setup()
  show(voice.options)
  const button = screen.getByRole("button", { name: "Start talking" })
  fireEvent(button, new MouseEvent("pointerdown", { bubbles: true, button: 0 }))
  await pass(300)
  expect(label()).toContain("Microphone on")
  voice.say("Hello.")
  fireEvent.pointerUp(window)
  fireEvent.click(screen.getByRole("button", { name: /Release|Getting/ }))
  await pass()
  expect(field().value).toBe("Hello.")
  expect(voice.options.openMicrophone).toHaveBeenCalledTimes(1)
})

test("a held key works anywhere, and a shortcut with it doesn’t start anything", async () => {
  const voice = setup()
  show({ ...voice.options, holdKey: "Control" })
  fireEvent.keyDown(document.body, { key: "Control" })
  fireEvent.keyDown(document.body, { key: "c", ctrlKey: true })
  await pass(400)
  expect(voice.options.openMicrophone).not.toHaveBeenCalled()
  fireEvent.keyUp(document.body, { key: "Control" })
  fireEvent.keyDown(document.body, { key: "Control" })
  await pass(400)
  voice.say("Hello.")
  fireEvent.keyUp(document.body, { key: "Control" })
  await pass()
  expect(field().value).toBe("Hello.")
})

test("letting go to answer the browser’s question doesn’t leave the microphone on", async () => {
  const voice = setup()
  let allow = (_: VoiceMicrophone) => {}
  voice.options.openMicrophone.mockReturnValueOnce(new Promise((resolve) => (allow = resolve)))
  show({ ...voice.options, holdKey: "F8" })
  fireEvent.keyDown(document.body, { key: "F8" })
  await pass(300)
  fireEvent.blur(window)
  const stop = vi.fn()
  allow({ level: () => 0.5, stop })
  await pass()
  expect(stop).toHaveBeenCalled()
  expect(screen.getAllByText(/ready now/)[0]).toBeTruthy()
})

test("a text that wasn’t sent stays", async () => {
  const voice = setup()
  const onSend = show(voice.options)
  onSend.mockRejectedValueOnce(new Error("offline"))
  await click("Start talking")
  voice.say("Hello.")
  await click("Done talking")
  await click("Send")
  expect(screen.getAllByText(/may not have been sent/)[0]).toBeTruthy()
  expect(field().value).toBe("Hello.")
})

test("the microphone goes off with the component, also while it is still opening", async () => {
  const voice = setup()
  show(voice.options)
  await click("Start talking")
  cleanup()
  expect(voice.stop).toHaveBeenCalledTimes(1)
  expect(voice.session().signal.aborted).toBe(true)

  const late = setup()
  let allow = (_: VoiceMicrophone) => {}
  late.options.openMicrophone.mockReturnValueOnce(new Promise((resolve) => (allow = resolve)))
  show(late.options)
  await click("Start talking")
  cleanup()
  const stop = vi.fn()
  allow({ level: () => 0, stop })
  await pass()
  expect(stop).toHaveBeenCalled()
  expect(late.options.recognize).not.toHaveBeenCalled()
})

function Prompt(options: Omit<UseVoiceInputOptions, "onDone">) {
  const [text, setText] = useState("Hi.")
  const voice = useVoiceInput({ ...options, before: text, onDone: (result) => setText(result.text) })
  return (
    <>
      {voice.open && <VoicePanel voice={voice} />}
      {voice.stage === "idle" && <output>{text}</output>}
      <VoiceButton voice={voice} />
    </>
  )
}

test("in a prompt box, the words go after what is there, and doubts are shown first", async () => {
  const voice = setup()
  render(<Prompt {...voice.options} />)
  await click("Start talking")
  voice.say("It’s me.")
  await click("Done talking")
  expect(document.querySelector("output")!.textContent).toBe("Hi. It’s me.")
  await click("Start talking")
  act(() => voice.session().onWords({ final: true, words: [{ text: "Bye", confidence: 0.1 }] }))
  await click("Done talking")
  expect(field().value).toBe("Hi. It’s me. Bye")
  await click("Use text")
  expect(document.querySelector("output")!.textContent).toBe("Hi. It’s me. Bye")
  await click("Start talking")
  voice.say("Nope")
  await click("Throw away")
  expect(document.querySelector("output")!.textContent).toBe("Hi. It’s me. Bye")
  await click("Bring back 5 words")
  expect(field().value).toBe("Hi. It’s me. Bye Nope")
  await click("Throw away")
  await click("Close")
  expect(document.querySelector("[data-slot=voice-panel]")).toBeNull()
})

test("two at once: starting the second pauses the first", async () => {
  const first = setup()
  const second = setup()
  render(
    <>
      <VoiceInput title="First" onSend={() => {}} {...first.options} />
      <VoiceInput title="Second" onSend={() => {}} {...second.options} />
    </>
  )
  fireEvent.click(screen.getAllByRole("button", { name: "Start talking" })[0]!)
  await pass()
  first.say("Hello.")
  fireEvent.click(screen.getByRole("button", { name: "Start talking" }))
  await pass()
  expect(first.stop).toHaveBeenCalled()
  expect(second.stop).not.toHaveBeenCalled()
  expect(screen.getByRole("region", { name: "First" }).dataset.stage).toBe("paused")
  expect(screen.getByRole("region", { name: "Second" }).dataset.stage).toBe("listening")
})

test("the script says it is one, survives a pause in the middle and never repeats a word", async () => {
  const script = scriptedVoice([{ say: "one two three four five six" }, { say: "seven eight" }])
  show(script)
  await click("Start talking")
  expect(label()).toContain("Scripted voice")
  await pass(1200)
  await click("Pause")
  await pass(600)
  expect(field().value).toMatch(/^one two( three)?$/)
  await click("Keep talking")
  await pass(6000)
  await click("Done talking")
  await pass(600)
  expect(field().value).toBe("one two three four five six seven eight")
})

test("the script loses what is said without a connection", async () => {
  show(scriptedVoice([{ say: "one two" }, { wait: 1 }, { connection: "lost" }, { say: "three four" }, { connection: "on" }, { say: "five" }]))
  await click("Start talking")
  await pass(7000)
  expect(words()).toBe("one two […] five")
})
