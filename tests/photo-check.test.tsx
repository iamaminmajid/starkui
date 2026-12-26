import { useState } from "react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import { PhotoCheck, type PhotoCheckProps } from "@/registry/default/components/photo-check"
import {
  areaBetween,
  checkedMarks,
  coverage,
  doubtOf,
  emptyReview,
  hiddenAreas,
  isOnPhoto,
  markStatus,
  openItems,
  skippedAreas,
  type PhotoMark,
  type PhotoReview,
  type UnclearArea,
} from "@/registry/default/lib/photo-check"

const whole = { x: 0, y: 0, width: 1, height: 1 }
const hole: PhotoMark = { id: "hole", label: "Hole", area: { x: 0.2, y: 0.2, width: 0.1, height: 0.1 } }
const tape: PhotoMark = { id: "tape", label: "Torn tape", area: { x: 0.6, y: 0.2, width: 0.1, height: 0.1 }, doubt: "Maybe light." }
const shelf: UnclearArea = { id: "shelf", area: { x: 0, y: 0.5, width: 0.2, height: 0.5 }, reason: "dark" }
const marks = [hole, tape]

beforeEach(() => {
  // Makes the photo 1000 by 500 pixels.
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, width: 1000, height: 500 } as DOMRect)
  // Fails for made-up events, because no finger is really down.
  HTMLElement.prototype.setPointerCapture = () => {}
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

let review: PhotoReview

function Check(props: Partial<PhotoCheckProps>) {
  const [value, setValue] = useState(emptyReview)
  review = value
  return (
    <PhotoCheck title="Delivery" width={1000} height={500} marks={marks} looked={[whole]} review={value} onReviewChange={setValue} {...props}>
      <img alt="Boxes" />
    </PhotoCheck>
  )
}

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }))
const box = () => screen.getByRole("application", { name: "Place of the mark" })
const photo = () => screen.getByRole("group", { name: "Photo with marks" })
const point = (type: "pointerDown" | "pointerMove" | "pointerUp", target: Element, x: number, y: number) => {
  // jsdom has no pointer events with a position.
  const event = new MouseEvent(type.toLowerCase(), { bubbles: true, cancelable: true, clientX: x, clientY: y })
  fireEvent(target, event)
}

test("only takes fractions as a place on the photo", () => {
  expect(isOnPhoto(whole)).toBe(true)
  expect(isOnPhoto(undefined)).toBe(false)
  expect(isOnPhoto({ x: 200, y: 100, width: 50, height: 50 })).toBe(false)
  expect(isOnPhoto({ ...whole, width: NaN })).toBe(false)
  expect(isOnPhoto({ ...whole, height: 0 })).toBe(false)
})

test("finds the parts nobody looked at", () => {
  expect(skippedAreas([])).toEqual([whole])
  expect(skippedAreas([whole])).toEqual([])
  // Rounded numbers don't leave a thin stripe.
  expect(skippedAreas([{ ...whole, width: 0.333 }, { x: 0.336, y: 0, width: 0.662, height: 1 }])).toEqual([])
  expect(skippedAreas([{ ...whole, width: 0.7 }, { x: 0.7, y: 0, width: 0.3, height: 0.6 }])).toEqual([{ x: 0.7, y: 0.6, width: 0.3, height: 0.4 }])
  // Around one spot in the middle: above, left, right and below, without overlaps.
  const around = skippedAreas([{ x: 0.4, y: 0.4, width: 0.2, height: 0.2 }])
  expect(around).toHaveLength(4)
  expect(around.reduce((sum, area) => sum + area.width * area.height, 0)).toBeCloseTo(0.96)
  // An area with unusable numbers does not count as looked at.
  expect(skippedAreas([{ x: 0, y: 0, width: 1200, height: 900 }])).toEqual([whole])
})

test("says how much of the photo the agent could make out", () => {
  expect(coverage({ looked: [] })).toBe(0)
  expect(coverage({ looked: [whole, whole] })).toBeCloseTo(1)
  expect(coverage({ looked: [whole], unclear: [shelf] })).toBeCloseTo(0.9)
  // A dark part that also wasn't looked at counts once.
  expect(coverage({ looked: [{ x: 0.2, y: 0, width: 0.8, height: 1 }], unclear: [shelf] })).toBeCloseTo(0.8)
})

test("doubts a mark without a place, or in a part the agent could not see", () => {
  const hidden = hiddenAreas({ looked: [{ ...whole, width: 0.8 }], unclear: [shelf] })
  const at = (x: number, y: number) => doubtOf({ ...hole, area: { x, y, width: 0.05, height: 0.05 } }, hidden)
  expect(at(0.4, 0.4)).toBeUndefined()
  expect(at(0.05, 0.7)).toMatch(/too dark/)
  expect(at(0.9, 0.4)).toMatch(/did not look at/)
  expect(doubtOf({ ...hole, area: undefined }, hidden)).toMatch(/did not say where/)
  expect(doubtOf(tape, hidden)).toBe("Maybe light.")
})

test("only marks a person decided about are used", () => {
  const added = { id: "person:1", label: "Strap", area: whole }
  const done: PhotoReview = { marks: { hole: { verdict: "confirmed", label: "Tear" } }, added: [added], looked: [] }
  expect(checkedMarks(marks, done)).toEqual([{ ...hole, label: "Tear" }, added])
  expect(markStatus(hole, done)).toBe("corrected")
  expect(openItems({ marks, looked: [whole], unclear: [shelf] }, done)).toEqual(["tape", "shelf"])
})

test("draws an area from any corner and keeps it on the photo", () => {
  expect(areaBetween({ x: 0.5, y: 0.6 }, { x: 0.2, y: 0.1 })).toEqual({ x: 0.2, y: 0.1, width: 0.3, height: 0.5 })
  expect(areaBetween({ x: 0.9, y: 0.9 }, { x: 1.4, y: 1.4 })).toEqual({ x: 0.9, y: 0.9, width: 0.1, height: 0.1 })
  expect(isOnPhoto(areaBetween({ x: 1, y: 1 }, { x: 1, y: 1 }))).toBe(true)
})

test("goes from mark to mark until nothing is left, without focusing a Confirm button", () => {
  render(<Check unclear={[shelf]} />)
  expect(screen.getByText("3 to check")).toBeTruthy()
  press("Confirm")
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Torn tape, not checked" }))
  expect(screen.getByText("Maybe light.")).toBeTruthy()
  press("Remove")
  expect(screen.getByText("Too dark to make out")).toBeTruthy()
  press("Nothing here")
  expect(screen.getByText(/nothing left to check/)).toBeTruthy()
  expect(review).toEqual({ marks: { hole: { verdict: "confirmed" }, tape: { verdict: "removed" } }, added: [], looked: ["shelf"] })
  // Both can be taken back.
  press("Undo")
  press("Torn tape, removed by you")
  press("Undo")
  expect(screen.getByText("2 to check")).toBeTruthy()
})

test("corrects a label, and saving without a change is a confirmation", () => {
  render(<Check suggestions={["Tear"]} />)
  press("Correct")
  expect(document.activeElement).toBe(screen.getByLabelText("What is it really?"))
  press("Tear")
  press("Save")
  expect(review.marks.hole).toEqual({ verdict: "confirmed", label: "Tear" })
  press("Correct")
  press("Save")
  expect(review.marks.tape).toEqual({ verdict: "confirmed" })
  press("Tear, corrected by you")
  expect(screen.getByText(/The agent called it “Hole”/)).toBeTruthy()
})

test("adds a mark with the keyboard only", () => {
  render(<Check />)
  press("Add a mark")
  expect(document.activeElement).toBe(box())
  const start = parseFloat(box().style.left)
  fireEvent.keyDown(box(), { key: "ArrowRight" })
  expect(parseFloat(box().style.left)).toBeCloseTo(start + 1)
  const wide = parseFloat(box().style.width)
  fireEvent.keyDown(box(), { key: "ArrowRight", shiftKey: true })
  expect(parseFloat(box().style.width)).toBeCloseTo(wide + 1)
  fireEvent.keyDown(box(), { key: "Enter" })
  const input = screen.getByLabelText("What did the agent miss?")
  expect(document.activeElement).toBe(input)
  fireEvent.change(input, { target: { value: " Loose strap " } })
  press("Add")
  expect(review.added).toMatchObject([{ id: "person:1", label: "Loose strap" }])
  expect(screen.getByText("You added this. The agent missed it.")).toBeTruthy()
  // The agent's own marks are still open.
  expect(screen.getByText("2 to check")).toBeTruthy()
  press("Remove")
  expect(review.added).toEqual([])
})

test("draws a mark, moves it and resizes it", () => {
  render(<Check />)
  press("Add a mark")
  fireEvent.change(screen.getByLabelText("What did the agent miss?"), { target: { value: "Dent" } })
  // The box starts in the middle, where nothing has to be, so it has to be placed first.
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Add" }).disabled).toBe(true)
  // Drawing works on top of the box that waits in the middle.
  point("pointerDown", box(), 500, 250)
  point("pointerMove", photo(), 700, 350)
  point("pointerUp", photo(), 700, 350)
  expect(box().style).toMatchObject({ left: "50%", top: "50%", width: "20%", height: "20%" })
  point("pointerDown", box(), 600, 300)
  point("pointerMove", photo(), 500, 300)
  point("pointerUp", photo(), 500, 300)
  expect(box().style.left).toBe("40%")
  point("pointerDown", box().querySelector("[data-corner=nw]")!, 400, 250)
  point("pointerMove", photo(), 300, 200)
  point("pointerUp", photo(), 300, 200)
  press("Add")
  expect(review.added[0]!.area).toEqual({ x: 0.3, y: 0.4, width: 0.3, height: 0.3 })
})

test("a press on the photo puts the box there", () => {
  render(<Check />)
  press("Add a mark")
  point("pointerDown", photo(), 200, 250)
  point("pointerUp", photo(), 200, 250)
  expect(parseFloat(box().style.left) + parseFloat(box().style.width) / 2).toBeCloseTo(20)
})

test("a mark found in a hidden part also counts that part as looked at, and Escape changes nothing", () => {
  render(<Check marks={[]} unclear={[shelf]} />)
  press("Mark something")
  fireEvent.keyDown(box(), { key: "Escape" })
  expect(review).toEqual(emptyReview)
  press("Mark something")
  fireEvent.keyDown(box(), { key: "ArrowUp" })
  fireEvent.change(screen.getByLabelText("What did the agent miss?"), { target: { value: "Open box" } })
  press("Add")
  expect(review.looked).toEqual(["shelf"])
  expect(screen.getByText(/You looked at the rest/)).toBeTruthy()
})

test("keeps a mark without a usable place, and says so", () => {
  render(<Check marks={[{ ...hole, area: { x: 120, y: 80, width: 40, height: 40 } }]} />)
  expect(screen.queryByRole("button", { name: /^Hole/ })).toBeNull()
  expect(screen.getByText("The agent did not say where this is.")).toBeTruthy()
  press("Correct")
  press("Save")
  expect(isOnPhoto(review.marks.hole!.area)).toBe(true)
  expect(screen.getByRole("button", { name: "Hole, corrected by you" })).toBeTruthy()
})

test("while the agent looks, unseen parts are not a problem yet and nothing can be changed", () => {
  const { rerender } = render(<Check looking looked={[{ ...whole, width: 0.5 }]} marks={[hole]} />)
  expect(screen.getByText("Looking at the photo")).toBeTruthy()
  expect(screen.queryByRole("button", { name: "Not looked at" })).toBeNull()
  expect(screen.queryByRole("button", { name: "Confirm" })).toBeNull()
  rerender(<Check looked={[{ ...whole, width: 0.5 }]} marks={[hole]} />)
  expect(screen.getByRole("button", { name: "Not looked at" })).toBeTruthy()
  expect(screen.getByText(/make out 50% of the photo/)).toBeTruthy()
})

test("locked shows everything and changes nothing", () => {
  render(<Check locked />)
  expect(screen.getByRole("button", { name: "Hole, not checked" })).toBeTruthy()
  for (const name of ["Confirm", "Correct", "Remove", "Add a mark"]) expect(screen.queryByRole("button", { name })).toBeNull()
})
