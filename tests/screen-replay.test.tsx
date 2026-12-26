import { useState } from "react"
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { ScreenReplay, type ScreenReplayProps } from "@/registry/default/components/screen-replay"
import {
  advance,
  describeStep,
  formatClock,
  formatLength,
  gapAt,
  pointerAt,
  pointsToCheck,
  readReplay,
  removeSecrets,
  resultOf,
  stretchesOf,
  typedAt,
  typedState,
  type ReplayFrame,
  type ReplayInput,
  type ReplayStep,
} from "@/registry/default/lib/screen-replay"

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const target = { x: 100, y: 50, width: 200, height: 40 }
const other = { x: 100, y: 150, width: 200, height: 40 }
const click = (id: string, at: number, extra: object = {}): ReplayStep => ({ id, kind: "click", at, name: id, target, ...extra })
const type = (id: string, at: number, extra: object = {}): ReplayStep => ({ id, kind: "type", at, name: id, target, ...extra })
const page = (at: number, name = `page ${at}`): ReplayFrame => ({ at, page: name })
const read = (input: Partial<ReplayInput>) => readReplay({ steps: [], frames: [page(0)], ...input })

test("sorts steps and frames, and finds the length", () => {
  const replay = read({ steps: [click("b", 9), click("a", 2)], frames: [page(5), page(0)] })
  expect(replay.steps.map((step) => step.id)).toEqual(["a", "b"])
  expect(replay.frames.map((frame) => frame.at)).toEqual([0, 5])
  expect(replay.duration).toBeCloseTo(10.2)
})

test("a gap lasts until there is a new picture", () => {
  const replay = read({ frames: [page(0), page(12)], gaps: [{ from: 4, to: 8 }], duration: 20 })
  expect(replay.gaps).toEqual([{ from: 4, to: 12 }])
  expect(gapAt(replay, 11.9)).toBeTruthy()
  expect(gapAt(replay, 12)).toBeUndefined()
  // Without a new picture, nobody knows what the screen looked like until the end.
  const cut = read({ gaps: [{ from: 4, to: 8 }], duration: 20 })
  expect(cut.gaps).toEqual([{ from: 4, to: 20 }])
  expect(gapAt(cut, 20)).toBeTruthy()
})

test("time before the first picture is a gap, and touching gaps become one", () => {
  expect(read({ frames: [], duration: 10 }).gaps).toEqual([{ from: 0, to: 10 }])
  const replay = read({ frames: [page(3), page(9)], gaps: [{ from: 1, to: 2 }, { from: 5, to: 7 }, { from: 6, to: 8, reason: "Lost" }], duration: 10 })
  expect(replay.gaps).toEqual([{ from: 0, to: 3 }, { from: 5, to: 9, reason: "Lost" }])
})

test("knows if a click had a visible result", () => {
  const replay = read({
    steps: [click("works", 2), click("dead", 5), click("cut", 9), click("inside", 11), click("told", 21, { result: "none" }), click("last", 25)],
    frames: [page(0), page(3), page(20), page(22)],
    gaps: [{ from: 10, to: 20 }],
    duration: 30,
  })
  const results = Object.fromEntries(replay.steps.map((step) => [step.id, resultOf(step, replay)]))
  expect(results).toEqual({ works: "seen", dead: "none", cut: "unrecorded", inside: "unrecorded", told: "none", last: "none" })
  expect(resultOf(type("a", 1), replay)).toBeUndefined()
})

test("lists what a person should look at", () => {
  const replay = read({
    steps: [click("fine", 1), click("dead", 4), click("send", 7, { check: "This sends it." }), type("Note", 9), click("late", 14, { check: "This pays." })],
    frames: [page(0), page(2), page(8)],
    gaps: [{ from: 12, to: 15 }],
    duration: 15,
  })
  const points = pointsToCheck(replay)
  expect(points.map((point) => point.id)).toEqual(["dead", "send", "Note", "gap:12", "late"])
  expect(points.map((point) => point.unverified)).toEqual([true, false, true, true, true])
  expect(points[1]!.reasons).toEqual(["This sends it."])
  expect(points[4]!.reasons.join(" ")).toContain("only in the agent’s log")
})

test("hides private fields by name, by content and when nobody named them", () => {
  const state = (name: string | undefined, text: string | undefined, secret?: boolean) =>
    typedState({ id: "a", kind: "type", at: 0, name, text, secret })
  for (const name of ["Password", "Card number", "CVC", "Security code", "Expiry date", "IBAN", "PIN", "One-time code"]) expect(state(name, "1234")).toBe("hidden")
  for (const name of ["Email", "Shipping address", "Opinion", "Quantity"]) expect(state(name, "1234")).toBe("shown")
  expect(state("Notes", "Pay with 4242 4242 4242 4242")).toBe("hidden")
  expect(state("Notes", "Call 4242 4242 4242 4243")).toBe("shown")
  expect(state(undefined, "hello")).toBe("hidden")
  expect(state("Email", undefined)).toBe("missing")
  expect(state("Password", "open", false)).toBe("shown")
  expect(state("Email", "a@b.example", true)).toBe("hidden")
})

test("hidden text is gone after removeSecrets, and never in a description", () => {
  const steps = [type("Password", 1, { text: "hunter2" }), type("Email", 2, { text: "a@b.example" })]
  expect(JSON.stringify(removeSecrets(steps))).not.toContain("hunter2")
  expect(removeSecrets(steps)[1]).toEqual(steps[1])
  expect(describeStep(steps[0]!)).toBe("Filled in “Password”")
  expect(describeStep(steps[1]!)).toBe("Typed “a@b.example” into “Email”")
})

test("types letter by letter, until a new picture has the text in it", () => {
  const replay = read({ steps: [type("Email", 2, { until: 4, text: "abcd" })], frames: [page(0, "a"), page(6, "a")], duration: 10 })
  expect(typedAt(replay, 1.9)).toEqual([])
  expect(typedAt(replay, 3)[0]).toMatchObject({ text: "ab", typing: true })
  expect(typedAt(replay, 5)[0]).toMatchObject({ text: "abcd", typing: false })
  expect(typedAt(replay, 6)).toEqual([])
})

test("a private field stays covered on every picture of the same page", () => {
  const steps = [type("Password", 2, { until: 3, text: "hunter2" }), type("Card number", 7, { target: other })]
  const replay = read({
    steps,
    frames: [page(0, "form"), page(4, "form"), page(5, "next"), page(9, "pay"), { ...page(12, "saved"), covered: [target] }],
    gaps: [{ from: 6, to: 9 }],
    duration: 15,
  })
  expect(typedAt(replay, 4.5)).toMatchObject([{ state: "hidden", text: "" }])
  expect(typedAt(replay, 5)).toEqual([])
  // Filled in while nothing was recorded. The first picture afterwards may show it.
  expect(typedAt(replay, 9)).toMatchObject([{ id: "Card number", state: "hidden" }])
  expect(typedAt(replay, 12)).toMatchObject([{ box: target, state: "hidden" }])
})

test("the pointer arrives exactly when it clicks", () => {
  const replay = read({ steps: [click("a", 2), click("b", 10, { target: other })], duration: 12 })
  expect(pointerAt(replay, 5)).toEqual({ x: 200, y: 70 })
  const between = pointerAt(replay, 9.6)!
  expect(between.y).toBeGreaterThan(70)
  expect(between.y).toBeLessThan(170)
  expect(pointerAt(replay, 10)).toEqual({ x: 200, y: 170 })
})

test("skips waiting, but keeps a gap long enough to notice", () => {
  const replay = read({ steps: [click("a", 1), click("b", 40)], frames: [page(0), page(41), page(90)], gaps: [{ from: 50, to: 90 }], duration: 92 })
  const stretches = stretchesOf(replay)
  expect(stretches.map((item) => item.kind)).toEqual(["action", "waiting", "action", "waiting", "gap", "action", "action"])
  const [, waiting, , , gap] = stretches
  expect(advance(stretches, 0, 1)).toBeCloseTo(1)
  expect(advance(stretches, waiting!.from, 1)).toBeCloseTo(waiting!.to)
  expect(advance(stretches, gap!.from, 1.5)).toBeCloseTo(70)
  expect(advance(stretches, gap!.from, 3)).toBeCloseTo(90)
  expect(advance(stretches, 0, 1, 2)).toBeCloseTo(2)
  expect(advance(stretches, 0, 999)).toBe(92)
})

test("writes times", () => {
  expect([formatClock(0), formatClock(72.9), formatClock(-3)]).toEqual(["0:00", "1:12", "0:00"])
  expect([formatLength(0.2), formatLength(13.8), formatLength(60), formatLength(72)]).toEqual(["1 s", "14 s", "1 min", "1 min 12 s"])
})

const steps: ReplayStep[] = [
  { id: "open", kind: "open", at: 0, address: "shop.example" },
  type("Password", 2, { until: 3, text: "hunter2" }),
  type("Quantity", 4, { until: 5, text: "40", target: other }),
  click("Dead", 6),
  click("Inside", 12),
  click("Send", 20, { check: "This sends the order." }),
]
const frames = [
  { at: 0, page: "form", address: "shop.example/form", content: <p>The form</p> },
  { at: 15, page: "pay", address: "shop.example/pay", content: <p>Payment</p> },
  { at: 21, page: "done", address: "shop.example/done", content: <p>Thank you</p> },
]

function Player({ onChecked, ...props }: Partial<ScreenReplayProps> & { onChecked?: (ids: string[]) => void }) {
  const [checked, setChecked] = useState<string[]>([])
  return (
    <ScreenReplay
      title="Order lids"
      width={800}
      height={500}
      steps={steps}
      frames={frames}
      gaps={[{ from: 10, to: 15, reason: "The recorder stopped." }]}
      duration={24}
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
const seek = (value: number) => fireEvent.change(slider(), { target: { value: String(value) } })
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }))
const typed = () => [...document.querySelectorAll<HTMLElement>("[data-slot=screen-replay-typed]")]

test("dragging shows the screen, the typing and the click of that moment", () => {
  render(<Player />)
  expect(screen.getByText("The form")).toBeTruthy()
  seek(4.4)
  expect(typed().map((item) => item.textContent)).toEqual(["Hidden", "4"])
  seek(6.1)
  expect(document.querySelector("[data-slot=screen-replay-click]")).toBeTruthy()
  expect(screen.getByText("Clicked “Dead”")).toBeTruthy()
  seek(22)
  expect(screen.getByText("Thank you")).toBeTruthy()
  expect(screen.getByText("shop.example/done")).toBeTruthy()
  expect(typed()).toEqual([])
})

test("a password never gets into the page, at any moment", () => {
  render(<Player />)
  for (let at = 0; at <= 24; at += 0.5) {
    seek(at)
    expect(document.body.innerHTML).not.toContain("hunter2")
  }
  seek(2.5)
  expect(screen.getByText("What was typed is hidden.")).toBeTruthy()
})

test("a gap shows no old picture, and says what only the log claims", () => {
  render(<Player />)
  seek(12.5)
  expect(screen.queryByText("The form")).toBeNull()
  expect(screen.getByText("The recorder stopped.")).toBeTruthy()
  expect(screen.getByText(/Clicked “Inside”. The recording can’t confirm it/).className).toContain("text-attention")
  expect(screen.getByText("Address not recorded")).toBeTruthy()
})

test("jumps to what is worth checking, and a person ticks it off", () => {
  const onChecked = vi.fn()
  render(<Player onChecked={onChecked} />)
  const moments = within(screen.getByRole("group", { name: "Moments to check" }))
  expect(moments.getByText("2 moments to check")).toBeTruthy()
  fireEvent.click(moments.getByRole("button", { name: /Clicked “Send”/ }))
  expect(slider().value).toBe("20")
  expect(screen.getByText("This sends the order.")).toBeTruthy()
  press("Mark as checked")
  expect(onChecked).toHaveBeenLastCalledWith(["Send"])
  expect(moments.getByText("1 moment to check")).toBeTruthy()
  press("Checked")
  expect(onChecked).toHaveBeenLastCalledWith([])
})

test("moves between actions with buttons and keys", () => {
  render(<Player />)
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Previous action" }).disabled).toBe(true)
  press("Next action")
  expect(slider().value).toBe("2")
  press("Next action")
  press("Previous action")
  expect(slider().value).toBe("2")
  fireEvent.keyDown(slider(), { key: "ArrowRight" })
  expect(slider().value).toBe("3")
  fireEvent.keyDown(slider(), { key: "PageUp" })
  expect(slider().getAttribute("aria-valuetext")).toBe("0:04 of 0:24, Typed “40” into “Quantity”")
})

const frame = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

test("plays, pauses while dragging, stops at the end and plays again", async () => {
  vi.useFakeTimers()
  render(<Player />)
  press("Play")
  await frame(1000)
  const reached = Number(slider().value)
  expect(reached).toBeGreaterThan(0.8)
  expect(reached).toBeLessThan(1.1)
  fireEvent.pointerDown(slider())
  seek(5)
  await frame(500)
  expect(slider().value).toBe("5")
  fireEvent.pointerUp(slider())
  await frame(500)
  expect(Number(slider().value)).toBeGreaterThan(5.2)
  await frame(20_000)
  expect(slider().value).toBe("24")
  seek(10)
  await frame(500)
  expect(slider().value).toBe("10")
  seek(24)
  press("Play again")
  await frame(300)
  expect(Number(slider().value)).toBeLessThan(1)
  press("Pause")
  const stopped = slider().value
  await frame(500)
  expect(slider().value).toBe(stopped)
})

test("starts by itself only for people who don't mind motion", async () => {
  vi.useFakeTimers()
  render(<Player autoPlay />)
  await frame(500)
  expect(Number(slider().value)).toBeGreaterThan(0)
  cleanup()
  vi.stubGlobal("matchMedia", () => ({ matches: true }))
  render(<Player autoPlay />)
  await frame(500)
  expect(slider().value).toBe("0")
})

test("opens at a step", () => {
  const { rerender } = render(<Player openAt="Send" />)
  expect(slider().value).toBe("20")
  rerender(<Player openAt="Dead" />)
  expect(slider().value).toBe("6")
})

test("without any recording, it says so instead of showing an empty screen", () => {
  render(<Player frames={[]} gaps={undefined} />)
  expect(screen.getByText("Nobody recorded why.")).toBeTruthy()
  expect(screen.getAllByText("No recording for 24 s").length).toBe(2)
})
