import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { useState } from "react"
import { afterEach, expect, test, vi } from "vitest"

import { CallReview, type CallReviewProps } from "@/registry/default/components/call-review"
import {
  advance,
  barsOf,
  findQuote,
  formatClock,
  formatLength,
  gapAt,
  levelsOf,
  pointsToCheck,
  readCall,
  spread,
  textOf,
  wordAt,
  type CallInput,
  type CallLine,
  type CallNote,
} from "@/registry/default/lib/call-review"

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const lines: CallLine[] = [
  { id: "hello", speaker: "agent", from: 0, to: 3, words: "Hello, this is the hotel." },
  { id: "stairs", speaker: "person", from: 4, to: 10, words: [{ text: "One", from: 4, to: 6 }, { text: "can’t", from: 6, to: 8 }, { text: "walk", from: 8, to: 10 }] },
  { id: "parking", speaker: "agent", from: 8, to: 12, words: "Great. Parking is free." },
  { id: "time", speaker: "person", from: 13, to: 16, words: [{ text: "At", from: 13, to: 14 }, { could: ["nine", "five"], from: 14, to: 15 }, { from: 15, to: 16 }] },
  { id: "log", speaker: "agent", from: 18, to: 20, words: "I’ll send a letter." },
  { id: "bye", speaker: "agent", from: 24, to: 28, words: "We will call you back today. Goodbye." },
]
const notes: CallNote[] = [
  { id: "free", kind: "mismatch", line: "parking", quote: "parking is free", record: "€12 a night.", source: "Price list" },
  { id: "letter", kind: "promise", line: "log" },
  { id: "back", kind: "promise", line: "bye", quote: "call you back today", record: "Planned for 15:00." },
]
const input: CallInput = { lines, notes, gaps: [{ from: 17, to: 23, reason: "The line dropped." }], duration: 30 }
const call = readCall(input)
const points = pointsToCheck(call)
const point = (id: string) => points.find((item) => item.id === id)!

test("finds every kind of moment, in order", () => {
  expect(points.map((item) => item.id)).toEqual(["free", "overlap:parking", "words:time", "gap:17", "letter", "back"])
})

test("finds where the agent talked over the person, and what the person was saying", () => {
  const over = point("overlap:parking")
  expect([over.at, over.until, over.start]).toEqual([8, 10, 5])
  expect(textOf(over.lines[0]!.words.slice(over.words![0], over.words![1] + 1))).toBe("walk")
})

const overlaps = (agent: [number, number], person: [number, number]) =>
  pointsToCheck(
    readCall({
      lines: [
        { id: "a", speaker: "agent", from: agent[0], to: agent[1], words: "a" },
        { id: "p", speaker: "person", from: person[0], to: person[1], words: "p" },
      ],
    })
  ).length > 0

test("a short overlap or a person who interrupts is normal, an agent who keeps talking is not", () => {
  expect(overlaps([4.7, 8], [0, 5])).toBe(false)
  expect(overlaps([4, 8], [0, 5])).toBe(true)
  expect(overlaps([0, 5], [4, 8])).toBe(false)
  expect(overlaps([0, 5], [2, 8])).toBe(true)
})

test("unclear words stay marked and are never turned into a guess", () => {
  const line = call.lines.find((item) => item.id === "time")!
  expect(line.words.map((word) => word.state)).toEqual(["clear", "unclear", "unheard"])
  expect(textOf(line.words)).toBe("At [nine or five?] [can’t hear]")
  const rated = readCall({ lines: [{ id: "a", speaker: "person", from: 0, to: 1, words: [{ text: "ten", confidence: 0.4 }, { text: "ok", confidence: 0.9 }] }] })
  expect(textOf(rated.lines[0]!.words)).toBe("[ten?] ok")
  expect(rated.rated).toBe(true)
  expect(readCall({ lines: [lines[0]!] }).rated).toBe(false)
})

test("a note that rests on unclear words, on a log or on nothing says so", () => {
  expect(point("letter").doubts).toEqual(["This is only in the agent’s log, not on the recording."])
  const doubts = (note: Partial<CallNote>) => pointsToCheck(readCall({ ...input, notes: [{ id: "n", kind: "promise", line: "time", ...note }] })).find((item) => item.id === "n")!.doubts
  expect(doubts({})).toEqual(["Some of these words are unclear."])
  expect(doubts({ line: "hello", quote: "free breakfast" })).toEqual(["The transcript doesn’t have these exact words."])
  expect(doubts({ line: "gone" })).toEqual(["This is not in the transcript, so there is nothing to play."])
})

test("finds quotes without minding case and punctuation", () => {
  const line = call.lines.find((item) => item.id === "parking")!
  expect(findQuote(line, "parking IS free")).toEqual([1, 3])
  expect(findQuote(line, "great parking")).toEqual([0, 1])
  expect(findQuote(line, "parking free")).toBeUndefined()
  expect(findQuote(line, "…")).toBeUndefined()
})

test("audio that ends early becomes a gap, and joins one that touches it", () => {
  const short = readCall({ lines, duration: 30, audioLength: 20 })
  expect(short.gaps).toEqual([{ from: 20, to: 30, reason: "The audio file ends before the call does." }])
  expect(gapAt(short, 30)).toBeTruthy()
  expect(readCall({ lines, duration: 30, audioLength: 29.8 })).toMatchObject({ gaps: [], duration: 29.8 })
  expect(readCall({ lines, duration: 30, audioLength: 40 }).duration).toBe(40)
  expect(readCall({ lines, duration: 30, audioLength: Infinity }).duration).toBe(30)
  expect(readCall({ ...input, audioLength: 21 }).gaps).toEqual([{ from: 17, to: 30, reason: "The line dropped." }])
})

test("a line that is partly on the recording is not called log only", () => {
  const partly = readCall({ lines: [lines[5]!], gaps: [{ from: 26, to: 30 }] })
  expect(partly.lines[0]!.logged).toBe(false)
  expect(pointsToCheck(partly)[0]!.lines.map((line) => line.id)).toEqual(["bye"])
})

test("only marks the word being said if it has its own time", () => {
  expect(wordAt(call.lines.find((item) => item.id === "stairs")!, 7)).toBe(1)
  expect(wordAt(call.lines[0]!, 1)).toBe(-1)
})

test("a gap plays in three seconds, and nothing jumps over its start", () => {
  expect(advance(call, 10, 1, 2)).toBe(12)
  expect(advance(call, 16.9, 1)).toBe(17)
  expect(advance(call, 17, 1)).toBe(19)
  expect(advance(call, 22, 5)).toBe(23)
  expect(advance(call, 29, 5)).toBe(30)
})

test("draws loudness for the right voice, and nothing inside a gap", () => {
  const loud = levelsOf([0, 0, 0.5, -0.5, 0.25, 0.25], 3)
  expect(loud).toEqual([0, 1, 0.5])
  expect(levelsOf([], 2)).toEqual([0, 0])
  const bars = barsOf(call, Array.from({ length: 30 }, () => 0.5), 30)
  expect([bars.agent[1], bars.person[1]]).toEqual([0.5, 0])
  expect([bars.agent[9], bars.person[9]]).toEqual([0.5, 0.5])
  expect([bars.agent[19], bars.person[19]]).toEqual([0, 0])
})

test("spreads marks without leaving the drawing", () => {
  expect(spread([50, 52, 200], 300, 20)).toEqual([50, 70, 200])
  expect(spread([0, 298, 300], 300, 20)).toEqual([10, 270, 290])
  const many = spread(Array(20).fill(100), 200, 20)
  expect([many[0], many.at(-1)]).toEqual([5, 195])
})

test("writes times", () => {
  expect([formatClock(0), formatClock(72.9)]).toEqual(["0:00", "1:12"])
  expect([formatLength(2.43), formatLength(9.97), formatLength(60), formatLength(72.4)]).toEqual(["2.4s", "10s", "1 min", "1 min 12s"])
})

function Review({ onChecked, ...props }: Partial<CallReviewProps> & { onChecked?: (ids: string[]) => void }) {
  const [checked, setChecked] = useState<string[]>([])
  return (
    <CallReview
      title="Friday’s booking"
      agent="Booking agent"
      person="Jonas Weil"
      {...input}
      checked={checked}
      onCheckedChange={(ids) => {
        setChecked(ids)
        onChecked?.(ids)
      }}
      {...props}
    />
  )
}
const slider = () => screen.getByRole<HTMLInputElement>("slider")
const seek = (time: number) => fireEvent.change(slider(), { target: { value: String(time) } })
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }))
const moment = () => within(document.querySelector<HTMLElement>("[data-slot=call-review-moment]")!)
const frame = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

test("without audio it says so, and draws no made-up waveform", () => {
  render(<Review />)
  expect(screen.getByText(/There is no sound here/).className).toContain("text-attention")
  expect(document.querySelector("[data-slot=call-review-wave]")).toBeNull()
  // Drawn twice: once pale, once uncovered while it plays. The line inside the gap is not drawn.
  expect(document.querySelectorAll("[data-slot=call-review-turn]").length).toBe(10)
})

test("follows along, word by word", () => {
  render(<Review />)
  seek(9)
  expect([...document.querySelectorAll("[data-active]")].map((row) => row.getAttribute("data-line"))).toEqual(["stairs", "parking"])
  expect(document.querySelector("[data-current]")?.textContent).toBe("walk")
  expect(slider().getAttribute("aria-valuetext")).toBe("0:09 of 0:30, Jonas Weil and Booking agent")
  seek(19)
  expect(slider().getAttribute("aria-valuetext")).toContain("No audio")
  fireEvent.click(screen.getByText("can’t"))
  expect(slider().value).toBe("6")
})

test("shows unclear and lost words as such", () => {
  render(<Review />)
  expect(screen.getByText("nine or five?").getAttribute("data-state")).toBe("unclear")
  expect(screen.getByText(/can’t hear 1s/).getAttribute("data-state")).toBe("unheard")
  press(/^Unclear words/)
  expect(moment().getByText(/“nine” or “five”. The speech recognition couldn’t make it out./)).toBeTruthy()
})

test("puts what was said next to the records", () => {
  render(<Review />)
  press(/^Doesn’t match the records/)
  expect(moment().getByText("“Parking is free.”")).toBeTruthy()
  expect(moment().getByText("€12 a night.")).toBeTruthy()
  expect(moment().getByText("Price list")).toBeTruthy()
  press(/^A promise, 0:18/)
  expect(moment().getByText("The records").className).toContain("text-attention")
  expect(moment().getByText("This is only in the agent’s log, not on the recording.")).toBeTruthy()
})

test("two moments at the same time can both be opened", () => {
  render(<Review />)
  press(/^Doesn’t match the records/)
  expect(moment().getByText("Doesn’t match the records")).toBeTruthy()
  expect(screen.getByRole("button", { name: "Next: Talked over Jonas Weil for 2s" })).toBeTruthy()
  press(/^Talked over Jonas Weil for 2s/)
  expect(moment().getByText("Talked over Jonas Weil for 2s")).toBeTruthy()
})

test("a person ticks moments off and goes to the next one", () => {
  const onChecked = vi.fn()
  render(<Review onChecked={onChecked} />)
  expect(screen.getByText("6 moments to check")).toBeTruthy()
  for (let left = 5; left >= 0; left--) {
    press(/^Next: /)
    press("Mark as checked")
    if (left > 0) expect(screen.getByText(`${left} ${left === 1 ? "moment" : "moments"} to check`)).toBeTruthy()
  }
  expect(new Set(onChecked.mock.lastCall![0])).toEqual(new Set(points.map((item) => item.id)))
  expect(screen.getByText("You checked every marked moment")).toBeTruthy()
  expect(screen.queryByRole("button", { name: /^Next: / })).toBeNull()
  press("Checked")
  expect(screen.getByText("1 moment to check")).toBeTruthy()
})

test("plays only the part around a moment", async () => {
  vi.useFakeTimers()
  render(<Review />)
  press(/^Unclear words/)
  expect(slider().value).toBe("13")
  press("Play this part")
  await frame(1000)
  expect(Number(slider().value)).toBeGreaterThan(13.8)
  await frame(5000)
  expect(Number(slider().value)).toBeCloseTo(16.3)
  expect(screen.getByRole("button", { name: "Play" })).toBeTruthy()
})

test("plays with a clock, waits while dragging and stops at the end", async () => {
  vi.useFakeTimers()
  render(<Review />)
  press("Play")
  await frame(1000)
  expect(Number(slider().value)).toBeGreaterThan(0.8)
  expect(Number(slider().value)).toBeLessThan(1.1)
  fireEvent.pointerDown(slider())
  seek(28)
  await frame(500)
  expect(slider().value).toBe("28")
  fireEvent.pointerUp(slider())
  await frame(4000)
  expect(slider().value).toBe("30")
  press("Play again")
  await frame(200)
  expect(Number(slider().value)).toBeLessThan(1)
})

/** jsdom can't play audio, so this plays the part of the browser. */
function fakeAudio(length: number) {
  const state = { time: 0, paused: true, ended: false }
  const media = HTMLMediaElement.prototype
  const property = (name: string, get: () => unknown, set?: (value: never) => void) => vi.spyOn(media, name as never, "get").mockImplementation(get as never) && set && vi.spyOn(media, name as never, "set" as never).mockImplementation(set as never)
  property("duration", () => length)
  property("paused", () => state.paused)
  property("ended", () => state.ended)
  property("currentTime", () => state.time, (value: number) => void Object.assign(state, { time: value, ended: false }))
  const play = vi.spyOn(media, "play").mockImplementation(async () => void (state.paused = false))
  const pause = vi.spyOn(media, "pause").mockImplementation(() => void (state.paused = true))
  return { state, play, pause }
}

test("with audio, the audio decides where it is, and a clock only fills the gaps", async () => {
  vi.useFakeTimers()
  const { state, play } = fakeAudio(26)
  render(<Review src="/call.mp3" />)
  expect(screen.queryByText(/no sound/)).toBeNull()
  expect(screen.getByText(/, 10s without audio/)).toBeTruthy()
  seek(14)
  expect(state.time).toBe(14)
  press("Play")
  await frame(100)
  expect(play).toHaveBeenCalledTimes(1)
  state.time = 15.5
  await frame(50)
  expect(slider().value).toBe("15.5")
  state.time = 17.02
  await frame(100)
  expect(state.paused).toBe(true)
  await frame(3200)
  expect(play).toHaveBeenCalledTimes(2)
  expect(state.time).toBe(23)
  // Paused from outside, such as with a key on the keyboard.
  state.paused = true
  await frame(50)
  expect(screen.getByRole("button", { name: "Play" })).toBeTruthy()
})

test("audio that can't be loaded is not passed off as playing", () => {
  render(<Review src="/gone.mp3" />)
  fireEvent.error(document.querySelector("audio")!)
  expect(screen.getByText(/The audio could not be loaded/)).toBeTruthy()
})

test("says when nobody rated the transcript, or there is none", () => {
  const { rerender } = render(<Review lines={[lines[0]!]} notes={[]} gaps={[]} />)
  expect(screen.getByText(/doesn’t say which words were unclear/)).toBeTruthy()
  expect(document.querySelector("[data-slot=call-review-moment]")).toBeNull()
  rerender(<Review lines={[]} notes={[]} gaps={[]} />)
  expect(screen.getByText("There is no transcript of this call.")).toBeTruthy()
})

test("opens at a line or a note", () => {
  const { rerender } = render(<Review openAt="back" />)
  expect(slider().value).toBe("24")
  expect(moment().getByText("Planned for 15:00.")).toBeTruthy()
  rerender(<Review openAt="stairs" />)
  expect(slider().value).toBe("4")
})
