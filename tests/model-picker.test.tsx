import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { useState } from "react"
import { afterEach, expect, test, vi } from "vitest"

import { ModelPicker, type ModelPickerProps } from "@/registry/default/components/model-picker"
import { findModels, fitOf, formatSeconds, largest, levelFor, readingOf, type ModelChoice, type PickerModel, type ThinkingLevel } from "@/registry/default/lib/model-picker"

afterEach(cleanup)

const levels: ThinkingLevel[] = [{ id: "off", label: "Off" }, { id: "short", label: "Short" }, { id: "long", label: "Long" }]
const models: PickerModel[] = [
  { id: "deep", name: "Déep", goodFor: "Hard problems", goodAt: ["Code"], thinking: { short: { time: 14, cost: 4 }, long: { time: 40 } }, can: { picture: true } },
  { id: "quick", name: "Quick", goodFor: "Short replies", goodAt: ["Writing"], time: 1, cost: 0, can: { picture: false } },
  { id: "new", name: "Newcomer", goodFor: "Stories", goodAt: ["Writing"], time: { value: 5, estimated: true } },
  { id: "team", name: "Teamer", goodFor: "Proofs", time: 9, cost: 9, can: { picture: true }, needsPlan: "Team plan" },
  { id: "down", name: "Downer", goodFor: "Translating", time: 3, cost: 1, can: { picture: true }, unavailable: "Down until 15:00" },
]
const picture = { id: "picture", label: "read the picture" }
const byId = (id: string) => models.find((model) => model.id === id)!

test("says what a model can't do, and what nobody knows", () => {
  expect(fitOf(byId("deep"), [picture])).toEqual({ state: "ready", problems: [], unknowns: [] })
  expect(fitOf(byId("quick"), [picture])).toMatchObject({ state: "blocked", problems: ["Can’t read the picture"] })
  expect(fitOf(byId("quick")).state).toBe("ready")
  expect(fitOf(byId("new"), [picture])).toEqual({ state: "ready", problems: [], unknowns: ["Not known if it can read the picture"] })
  expect(fitOf(byId("team"))).toMatchObject({ state: "plan", problems: ["Needs the Team plan"] })
  expect(fitOf(byId("down"))).toMatchObject({ state: "blocked", problems: ["Down until 15:00"] })
  expect(fitOf(byId("deep"), [{ id: "constructor", label: "x" }]).unknowns).toHaveLength(1)
})

test("falls back to the next lower thinking level", () => {
  expect(levelFor(byId("deep"), "long", levels)).toBe("long")
  expect(levelFor(byId("deep"), "off", levels)).toBe("short")
  expect(levelFor({ ...byId("deep"), thinking: { off: {}, short: {} } }, "long", levels)).toBe("short")
  expect(levelFor(byId("deep"), undefined, levels)).toBe("short")
  expect(levelFor(byId("quick"), "long", levels)).toBeUndefined()
})

test("never fills in a missing or impossible number", () => {
  expect(readingOf(byId("deep"), "cost", "long")).toBeNull()
  expect(readingOf({ ...byId("quick"), time: NaN }, "time")).toBeNull()
  expect(readingOf({ ...byId("quick"), time: -1 }, "time")).toBeNull()
  expect(readingOf(byId("quick"), "cost")).toEqual({ value: 0, estimated: false })
  expect(largest(models, "time", (model) => levelFor(model, "long", levels))).toBe(40)
  expect(largest(models, "time", (model) => levelFor(model, "short", levels))).toBe(14)
  expect(largest([], "time", () => undefined)).toBe(0)
})

test("searches, filters and sorts with missing numbers last", () => {
  const ids = (query: Parameters<typeof findModels>[1]) => findModels(models, query).map((model) => model.id)
  expect(ids({ search: "deep" })).toEqual(["deep"])
  expect(ids({ search: "stories new" })).toEqual(["new"])
  expect(ids({ goodAt: "Writing" })).toEqual(["quick", "new"])
  expect(ids({ sort: "cost", levels })).toEqual(["quick", "down", "deep", "team", "new"])
  expect(ids({ sort: "time", wanted: "long", levels }).at(-1)).toBe("deep")
})

test("writes seconds without odd carry-overs", () => {
  expect([0.94, 9.96, 38, 59.7, 80, 120].map(formatSeconds)).toEqual(["0.9s", "10s", "38s", "1 min", "1 min 20s", "2 min"])
})

const changed = vi.fn<(value: ModelChoice) => void>()
function Picker({ start = { model: "deep", thinking: "short" }, ...props }: Partial<ModelPickerProps> & { start?: ModelChoice }) {
  const [value, setValue] = useState(start)
  return <ModelPicker models={models} levels={levels} value={value} onValueChange={(next) => { changed(next); setValue(next) }} {...props} />
}
const trigger = () => screen.getByRole("button", { name: /^Model:/ })
const openList = () => {
  changed.mockClear()
  fireEvent.click(trigger())
  return screen.getByRole("listbox")
}
const option = (name: RegExp) => screen.getByRole("option", { name })

test("works by keyboard, and gives focus back", () => {
  render(<Picker auto={{}} />)
  const list = openList()
  expect(document.activeElement).toBe(list)
  expect(list.getAttribute("aria-activedescendant")).toBe(option(/Hard problems/).id)
  fireEvent.keyDown(list, { key: "ArrowDown" })
  fireEvent.keyDown(list, { key: "Enter" })
  expect(changed).toHaveBeenCalledWith({ model: "quick" })
  expect(screen.queryByRole("dialog")).toBeNull()
  expect(document.activeElement).toBe(trigger())
  fireEvent.click(trigger())
  fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" })
  expect(screen.queryByRole("dialog")).toBeNull()
})

test("remembers the thinking level after a model without one", () => {
  render(<Picker start={{ model: "deep", thinking: "long" }} />)
  openList()
  fireEvent.click(option(/Short replies/))
  openList()
  expect(screen.getByText("Quick has no setting for how much it thinks.")).toBeTruthy()
  fireEvent.click(option(/Hard problems/))
  expect(changed).toHaveBeenCalledWith({ model: "deep", thinking: "long" })
})

test("changing how much it thinks keeps the list open and changes the numbers", () => {
  render(<Picker />)
  openList()
  expect(option(/Hard problems/).textContent).toContain("14s")
  expect(screen.getByRole<HTMLInputElement>("radio", { name: "Off" }).disabled).toBe(true)
  fireEvent.click(screen.getByRole("radio", { name: "Long" }))
  expect(changed).toHaveBeenCalledWith({ model: "deep", thinking: "long" })
  expect(option(/Hard problems/).textContent).toMatch(/40s.*Not known/)
  expect(trigger().textContent).toContain("Long")
})

test("a model that can't do the request can't be picked, and says why", () => {
  render(<Picker needs={[picture]} />)
  openList()
  const blocked = within(screen.getByRole("group", { name: "Can’t be used now" }))
  expect(blocked.getAllByRole("option").map((entry) => entry.getAttribute("aria-disabled"))).toEqual(["true", "true"])
  fireEvent.click(option(/Can’t read the picture/))
  expect(changed).not.toHaveBeenCalled()
  fireEvent.click(option(/Not known if it can read the picture/))
  expect(changed).toHaveBeenCalledWith({ model: "new" })
  expect(trigger().textContent).toContain("Not known if it can read the picture")
})

test("a chosen model that stops fitting warns on the button", () => {
  const { rerender } = render(<Picker start={{ model: "quick" }} />)
  expect(trigger().textContent).not.toContain("Can’t")
  rerender(<Picker start={{ model: "quick" }} needs={[picture]} />)
  expect(trigger().textContent).toContain("Can’t read the picture")
})

test("a model on another plan asks the app instead of being chosen", () => {
  const onNeedsPlan = vi.fn()
  const { rerender } = render(<Picker />)
  openList()
  expect(option(/Team plan/).getAttribute("aria-disabled")).toBe("true")
  rerender(<Picker onNeedsPlan={onNeedsPlan} />)
  fireEvent.click(option(/Team plan/))
  expect(onNeedsPlan).toHaveBeenCalledWith(byId("team"))
  expect(changed).not.toHaveBeenCalled()
})

test("auto says which model it used, or that nobody said", () => {
  const start = { model: "auto" }
  const { rerender } = render(<Picker start={start} auto={{ choosing: true }} />)
  expect(trigger().textContent).toContain("choosing")
  rerender(<Picker start={start} auto={{ used: { model: "deep", thinking: "short", why: "it is hard." } }} />)
  expect(trigger().textContent).toContain("used Déep")
  openList()
  expect(option(/^Picks a model/).textContent).toContain("Last used Déep, Short: it is hard.")
  rerender(<Picker start={start} auto={{ used: {} }} />)
  expect(trigger().textContent).toContain("model not named")
})

test("a chosen model that is no longer in the list asks for a new choice", () => {
  render(<Picker start={{ model: "gone" }} />)
  expect(trigger().textContent).toContain("Choose a model")
})

test("search, filter and sort work together", () => {
  render(<Picker searchFrom={3} auto={{}} />)
  openList()
  const field = screen.getByRole("combobox")
  expect(document.activeElement).toBe(field)
  fireEvent.click(screen.getByRole("button", { name: "Cheapest first" }))
  expect(screen.getAllByRole("option")[1]!.textContent).toContain("Quick")
  fireEvent.click(screen.getByRole("button", { name: "Writing" }))
  expect(screen.getAllByRole("option")).toHaveLength(2)
  fireEvent.change(field, { target: { value: "zzz" } })
  expect(screen.queryByRole("option")).toBeNull()
  fireEvent.keyDown(field, { key: "ArrowDown" })
  fireEvent.keyDown(field, { key: "Enter" })
  expect(changed).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole("button", { name: "Show all" }))
  expect(screen.getAllByRole("option")).toHaveLength(6)
})

test("marks estimated numbers", () => {
  render(<Picker />)
  const list = openList()
  expect(list.querySelectorAll("[data-estimated]")).toHaveLength(1)
  expect(option(/Stories/).textContent).toContain("estimated")
  expect(screen.getByText(/~ is estimated/)).toBeTruthy()
})

test("closes on a click outside", () => {
  render(<Picker />)
  openList()
  fireEvent.pointerDown(document.body)
  expect(screen.queryByRole("dialog")).toBeNull()
})

test("moves to the bottom when the window becomes as narrow as a phone", () => {
  const width = window.innerWidth
  render(<Picker />)
  openList()
  const panel = screen.getByRole("dialog")
  expect(panel.style.bottom).toBe("auto")
  window.innerWidth = 375
  fireEvent(window, new Event("resize"))
  expect([panel.style.top, panel.style.bottom]).toEqual(["auto", "8px"])
  window.innerWidth = width
})
