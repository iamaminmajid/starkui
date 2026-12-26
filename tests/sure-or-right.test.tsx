import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { useState } from "react"
import { afterEach, expect, test, vi } from "vitest"

import { SureOrRight, type SureOrRightProps } from "@/registry/default/components/sure-or-right"
import { effectOf, furthestOff, groupBySureness, likelyRange, skipsReview, tally, type ReviewLine, type SureCase, type SureVerdict } from "@/registry/default/lib/sure-or-right"

afterEach(cleanup)

let next = 0
const make = (count: number, sure: number | undefined, verdict?: SureVerdict): SureCase[] =>
  Array.from({ length: count }, () => {
    const id = `c${next++}`
    return { id, title: `Mail ${id}`, answer: "Refund", sure, verdict, by: verdict && "Ada", note: verdict === "wrong" ? "It was an order." : undefined }
  })
const cases = [
  ...make(12, 0.95, "right"), ...make(8, 0.95, "wrong"), ...make(5, 0.95), ...make(1, 0.95, "unsure"),
  ...make(15, 0.82, "right"), ...make(5, 0.82, "wrong"),
  ...make(3, 0.65, "right"), ...make(1, 0.65, "wrong"),
  ...make(2, undefined, "right"),
]

test("the likely range matches known values, and is never a single point", () => {
  const [low, high] = likelyRange(8, 10)
  expect(low).toBeCloseTo(0.49, 2)
  expect(high).toBeCloseTo(0.943, 2)
  expect(likelyRange(5, 5)[0]).toBeCloseTo(0.566, 2)
  expect(likelyRange(5, 5)[1]).toBe(1)
  expect(likelyRange(0, 5)[0]).toBe(0)
  expect(likelyRange(0, 0)).toEqual([0, 1])
})

test("unchecked and unclear cases never count as right", () => {
  expect(tally(cases.slice(0, 26))).toMatchObject({ total: 26, right: 12, wrong: 8, unsure: 1, unchecked: 5, judged: 20, rate: 0.6 })
  expect(tally(make(4, 0.9))).toMatchObject({ rate: null, unchecked: 4, range: [0, 1] })
})

test("a case on the edge goes to the higher group and skips review", () => {
  for (const edge of [0.6, 0.7, 0.8, 0.9]) {
    expect(groupBySureness(make(1, edge)).find((group) => group.total === 1)!.from).toBe(edge)
    expect(skipsReview(edge, edge)).toBe(true)
  }
  expect(groupBySureness(make(1, 1)).at(-1)!.total).toBe(1)
  expect(skipsReview(0.8499, 0.85)).toBe(false)
})

test("without a usable sureness, or without a line, nothing skips review", () => {
  for (const sure of [undefined, NaN, 92, -0.1]) expect(skipsReview(sure, 0)).toBe(false)
  for (const line of [null, NaN]) expect(skipsReview(1, line)).toBe(false)
  expect(groupBySureness(make(3, 92)).every((group) => group.total === 0)).toBe(true)
})

test("reads a group only when enough of it was checked", () => {
  const read = (...all: SureCase[][]) => groupBySureness(all.flat(), 0.9)[0]!.reading
  expect(read(make(12, 0.95, "right"), make(8, 0.95, "wrong"))).toBe("over")
  expect(read(make(1, 0.95, "right"), make(8, 0.95, "wrong"))).toBe("few")
  expect(read(make(19, 0.95, "right"), make(1, 0.95, "wrong"))).toBe("fits")
  expect(groupBySureness(make(30, 0.55, "right"), 0.5)[0]!.reading).toBe("under")
  expect(furthestOff(groupBySureness(cases))!.from).toBe(0.9)
  expect(furthestOff(groupBySureness(make(5, 0.9, "wrong")))).toBeUndefined()
})

test("every case is on one side of the line", () => {
  const { skipped, reviewed } = effectOf(cases, 0.8)
  expect(skipped).toMatchObject({ total: 46, wrong: 13, unchecked: 5, unsure: 1 })
  expect(reviewed.total).toBe(cases.length - 46)
  expect(effectOf(cases, null).skipped.total).toBe(0)
})

function View({ onSave = () => {}, ...props }: Partial<SureOrRightProps>) {
  const [line, setLine] = useState<ReviewLine>(0.9)
  const [saved, setSaved] = useState<ReviewLine>(0.9)
  return (
    <SureOrRight
      cases={cases}
      line={line}
      onLineChange={setLine}
      saved={saved}
      onSave={async (to) => {
        await onSave(to)
        setSaved(to)
      }}
      noun={["mail", "mails"]}
      minutesEach={2}
      {...props}
    />
  )
}
const slider = () => screen.getByRole<HTMLInputElement>("slider", { name: "How sure it must be to skip review" })
const move = (to: number) => fireEvent.change(slider(), { target: { value: String(to) } })
const slips = () => document.querySelectorAll('button [data-mark="wrong"][data-skips]').length

test("moving the line changes the mistakes that slip through, and saves nothing", () => {
  const onSave = vi.fn()
  render(<View onSave={onSave} />)
  expect(screen.getByText("From 90% sure, 8 known mistakes would have slipped through.")).toBeTruthy()
  expect(slips()).toBe(8)
  expect(screen.queryByRole("button", { name: "Save line" })).toBeNull()
  move(80)
  expect(screen.getByText("From 80% sure, 13 known mistakes would have slipped through.")).toBeTruthy()
  expect(slips()).toBe(13)
  expect(screen.getByText(/46 of 52 mails would skip review, 88% less to check, about 1 hr 32 min/)).toBeTruthy()
  expect(screen.getAllByRole("status")[0]!.textContent).toContain("Not checked: 5, and 1 nobody could judge.")
  expect(screen.getByText(/With the line you have now: 26 skip review, 8 known mistakes/)).toBeTruthy()
  expect(slider().getAttribute("aria-valuetext")).toBe("80% sure or more")
  expect(onSave).not.toHaveBeenCalled()
})

test("the last stop means a person checks everything", () => {
  render(<View />)
  move(100)
  expect(slider().getAttribute("aria-valuetext")).toBe("Nothing skips review")
  expect(screen.getByText("A person checks all 52 mails.")).toBeTruthy()
  expect(slips()).toBe(0)
})

test("does not promise a rate when few of the skipped were checked", () => {
  render(<View cases={[...make(4, 0.95, "right"), ...make(20, 0.95)]} />)
  expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Too little is checked to say")
  expect(screen.getByText(/Too few of them were checked to say/)).toBeTruthy()
  expect(screen.getByText("From 90% sure, no known mistake would have slipped through.")).toBeTruthy()
  expect(document.querySelector('[data-reading="few"] [data-part="right"]')!.nextElementSibling!.textContent).not.toContain("%")
})

test("opens the group that is furthest off, and any other one to read its cases", () => {
  render(<View />)
  const chart = within(screen.getByRole("group", { name: "Groups by how sure it said it was" }))
  const worst = chart.getByRole("button", { name: "90 to 100% sure, right in 12 of 20 checked, likely 38 to 79%, Too sure, 5 not checked and 1 nobody could judge" })
  expect(worst.getAttribute("aria-pressed")).toBe("true")
  const panel = () => within(screen.getByRole("region", { name: /sure$/ }))
  expect(panel().getAllByText("Ada found it wrong: It was an order.")).toHaveLength(8)
  fireEvent.click(panel().getByRole("button", { name: "Not known 6" }))
  expect(panel().getAllByText("Nobody checked this one.")).toHaveLength(5)
  fireEvent.click(chart.getByRole("button", { name: /^60 to 70% sure/ }))
  expect(panel().getByRole("heading", { name: "60 to 70% sure" })).toBeTruthy()
  expect(panel().getAllByText(/found it wrong/)).toHaveLength(1)
  expect(panel().getByText("A person checks")).toBeTruthy()
})

test("the table says the same as the chart, and cases without a sureness are listed", () => {
  render(<View />)
  const rows = [...document.querySelectorAll("tbody tr")].map((row) => [...row.children].map((cell) => cell.textContent))
  expect(rows.at(-1)).toEqual(["90–100%on average 95%", "12 of 2060%, too sure", "38 to 79%", "6"])
  expect(rows.at(-4)).toEqual(["60–70%on average 65%", "3 of 4too few", "30 to 96%", "0"])
  expect(screen.getByText("2 without a sureness, always checked")).toBeTruthy()
})

test("a failed save keeps the choice and says so", async () => {
  const onSave = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined)
  render(<View onSave={onSave} />)
  move(80)
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Save line" })))
  expect(screen.getByText("Not saved. The old line still applies.")).toBeTruthy()
  expect(slider().value).toBe("80")
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Try again" })))
  expect(onSave).toHaveBeenLastCalledWith(0.8)
  expect(screen.getByText("Saved")).toBeTruthy()
})

test("says when there is nothing to compare", () => {
  const { rerender } = render(<View cases={[]} />)
  expect(screen.getByText(/There is nothing to compare yet/)).toBeTruthy()
  expect(screen.queryByRole("slider")).toBeNull()
  rerender(<View cases={make(3, undefined, "right")} />)
  expect(screen.getByText(/The agent never said how sure it was/)).toBeTruthy()
})
