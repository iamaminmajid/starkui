import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import OptionSpaceDemo from "@/demo/option-space/demo"
import { judgeNames, nameDirections, startNames } from "@/demo/option-space/names"
import {
  askedSpot,
  compareDirections,
  contours,
  crowdedFifth,
  describePlace,
  emptiestSpot,
  judgeAgainstYou,
  layoutLabels,
  pictureShape,
  placeCard,
  readPlace,
  writePlace,
  type Direction,
  type Directions,
  type Idea,
} from "@/registry/default/lib/option-space/option-space-lib"
import { OptionSpace, type OptionSpaceProps } from "@/registry/default/components/option-space"
import type { Judge, Make } from "@/registry/default/lib/option-space/use-option-space"

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const bold: Direction = { from: "safe", to: "bold" }
const long: Direction = { from: "short", to: "long" }
const warm: Direction = { from: "cold", to: "warm" }
const directions: Directions = { across: bold, up: long }
const idea = (id: string, across?: number, up?: number): Idea => ({
  id,
  text: id,
  by: "ai",
  places: [...(across === undefined ? [] : [{ ...bold, ai: { at: across } }]), ...(up === undefined ? [] : [{ ...long, ai: { at: up } }])],
})
const flush = (ms = 0) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
const button = (name: string | RegExp) => screen.getByRole("button", { name })
const later = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Puts everything at one place, and remembers what it was asked. */
function judgeAt(at: number | null) {
  const asked: { direction: string; ids: string[]; examples: string[] }[] = []
  const judge: Judge = async function* ({ direction, ideas, examples }) {
    asked.push({ direction: `${direction.from}-${direction.to}`, ids: ideas.map(({ id }) => id), examples: examples.map((example) => `${example.idea.id} ${example.at.toFixed(2)}`) })
    for (const { id } of ideas) {
      await later(10)
      yield at === null ? { id, at } : { id, at, why: "It says so." }
    }
  }
  return Object.assign(judge, { asked })
}
const makes = (text: string): Make =>
  async function* () {
    yield { text: text.slice(0, 2) }
    await later(10)
    yield { text }
  }

function show(props: Partial<OptionSpaceProps> = {}) {
  const ideas: Idea[][] = []
  render(
    <OptionSpace
      title="Names"
      defaultIdeas={[idea("Low", 0.1, 0.1), idea("Mid", 0.3, 0.2), idea("Top", 0.2, 0.9)]}
      defaultDirections={directions}
      judge={judgeAt(0.9)}
      make={makes("Fresh")}
      onIdeasChange={(next) => void ideas.push(next)}
      {...props}
    />
  )
  return { latest: () => ideas.at(-1)! }
}

function changeUp(from: string, to: string) {
  fireEvent.click(button(/^Bottom: /))
  fireEvent.change(screen.getByLabelText("Bottom"), { target: { value: from } })
  fireEvent.change(screen.getByLabelText("Top"), { target: { value: to } })
}

test("a direction is the same one the other way round", () => {
  expect(compareDirections(bold, { from: " Safe", to: "BOLD " })).toBe(1)
  expect(compareDirections(bold, { from: "bold", to: "safe" })).toBe(-1)
  expect(compareDirections(bold, long)).toBe(0)
  const turned = readPlace(idea("a", 0.2), { from: "bold", to: "safe" })
  expect(turned.at).toBeCloseTo(0.8)
  const moved = writePlace(idea("a", 0.2), { from: "bold", to: "safe" }, { yours: 0.6 })
  expect(moved.places).toHaveLength(1)
  expect(readPlace(moved, bold)).toMatchObject({ at: 0.4 })
  expect(readPlace(moved, bold).ai!.at).toBeCloseTo(0.2)
})

test("the asked spot follows the map when its directions swap sides", () => {
  const asked = { spot: { across: 0.8, up: 0.1 }, directions }
  expect(askedSpot(asked, { across: long, up: bold })).toEqual({ across: 0.1, up: 0.8 })
  expect(askedSpot(asked, { across: warm, up: bold })).toBeNull()
})

test("places in words", () => {
  expect([0.02, 0.25, 0.4, 0.5, 0.6, 0.75, 0.95].map((at) => describePlace(at, bold))).toEqual([
    "very safe",
    "safe",
    "a little safe",
    "between safe and bold",
    "a little bold",
    "bold",
    "very bold",
  ])
})

test("finds the largest hole and the largest crowd", () => {
  const crowd = Array.from({ length: 9 }, (_, index) => ({ across: 0.1 + (index % 3) * 0.05, up: 0.1 + Math.floor(index / 3) * 0.05 }))
  const hole = emptiestSpot(crowd)
  expect(hole.across).toBeGreaterThan(0.5)
  expect(hole.up).toBeGreaterThan(0.4)
  expect(emptiestSpot([])).toEqual({ across: 0.5, up: 0.5 })
  expect(crowdedFifth([...crowd, { across: 0.9, up: 0.9 }])).toMatchObject({ count: 9, corner: { across: 0.1, up: 0.1 } })
  expect(crowdedFifth([])).toBeNull()
})

test("height lines are closed, and a crowd is higher than one idea", () => {
  const size = { width: 600, height: 400 }
  const hills = (points: { x: number; y: number }[]) => contours(points, size, [0.5, 1.5, 2.5], 40)
  const one = hills([{ x: 200, y: 200 }])
  expect(one.map((path) => path.split("Z").length - 1)).toEqual([1, 0, 0])
  expect(hills([{ x: 150, y: 200 }, { x: 450, y: 200 }])[0]!.split("Z").length - 1).toBe(2)
  expect(hills([0, 1, 2].map((n) => ({ x: 200 + n, y: 200 }))).every((path) => path.endsWith("Z"))).toBe(true)
  // The line around one idea is a circle around it.
  const points = [...one[0]!.matchAll(/Q([\d.-]+) ([\d.-]+)/g)].map(([, x, y]) => Math.hypot(Number(x) - 200, Number(y) - 200))
  const expected = 40 * Math.sqrt(2 * Math.log(2))
  for (const radius of points) expect(Math.abs(radius - expected)).toBeLessThan(10)
})

test("written ideas and pictures never cover each other, and lonely ones are larger", () => {
  const size = { width: 900, height: 560 }
  for (const picture of [false, true]) {
    const items = Array.from({ length: 40 }, (_, index) => ({ id: `i${index}`, text: `Night ${index}`, picture, x: 60 + ((index * 137) % 300), y: 60 + ((index * 89) % 260) }))
    items.push({ id: "alone", text: "Alone", picture, x: 700, y: 420 })
    const labels = layoutLabels(items, { area: { x: 0, y: 0, ...size } })
    expect(labels.get("alone")!.size).toBe(Math.max(...[...labels.values()].map((label) => label.size)))
    const boxes = items.flatMap((item) => {
      const label = labels.get(item.id)
      if (!label) return []
      const width = picture ? label.size : item.text.length * label.size * 0.56 + 4
      const height = picture ? label.size * pictureShape : label.size * 1.3
      const x = { right: item.x + 9, left: item.x - 9 - width, above: item.x - width / 2, below: item.x - width / 2, middle: item.x - width / 2 }[label.side]
      const y = { above: item.y - 8 - height, below: item.y + 8, right: item.y - height / 2, left: item.y - height / 2, middle: item.y - height / 2 }[label.side]
      return [{ x, y, width, height }]
    })
    expect(boxes.length).toBeGreaterThan(3)
    boxes.forEach((a, index) =>
      boxes.slice(index + 1).forEach((b) => expect(a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height).toBe(false))
    )
  }
})

test("a card stays inside the area, on the side with room", () => {
  const area = { x: 10, y: 50, width: 980, height: 500 }
  const card = { width: 200, height: 150 }
  expect(placeCard({ x: 300, y: 300 }, card, area, 30)).toEqual({ side: "right", x: 330, y: 260 })
  expect(placeCard({ x: 900, y: 540 }, card, area, 30)).toEqual({ side: "left", x: 670, y: 400 })
  expect(placeCard({ x: 500, y: 20 }, card, area, 30).y).toBe(50)
})

test("a new direction asks the AI for every idea, and going back costs nothing", async () => {
  const judge = judgeAt(0.9)
  show({ judge })
  await flush(100)
  expect(judge.asked).toEqual([])
  changeUp("cold", "warm")
  fireEvent.click(button("Place 3 ideas"))
  await flush(15)
  expect(screen.getByRole("status", { name: "The AI is placing ideas" })).toBeTruthy()
  expect(button(/^Top\. Being placed/)).toBeTruthy()
  await flush(100)
  expect(button("Top. Safe, very warm, the AI’s guess")).toBeTruthy()
  changeUp("long", "short")
  fireEvent.click(button("Use this direction"))
  await flush(100)
  expect(judge.asked.map(({ direction }) => direction)).toEqual(["cold-warm"])
  expect(button("Top. Safe, very long, the AI’s guess")).toBeTruthy()
})

test("both directions can't be the same", () => {
  show()
  changeUp("bold", "safe")
  expect(screen.getByText(/already goes from safe to bold/)).toBeTruthy()
  expect((button("Use this direction") as HTMLButtonElement).disabled).toBe(true)
})

test("ideas the AI can't place leave the map and say so, until a person places them", async () => {
  show({ judge: judgeAt(null) })
  changeUp("sweet", "salty")
  fireEvent.click(button("Place 3 ideas"))
  await flush(100)
  expect(screen.queryByRole("button", { name: /^Top\. / })).toBeNull()
  fireEvent.click(button("3 not placed"))
  fireEvent.click(button("Top"))
  expect(screen.getByText("Where does “Top” go?")).toBeTruthy()
  const map = button("Pick a spot on the map for Top")
  fireEvent.keyDown(map, { key: "ArrowRight" })
  fireEvent.click(map)
  expect(button("2 not placed")).toBeTruthy()
  expect(button("Top. Between safe and bold, between sweet and salty, placed by you")).toBeTruthy()
  expect(screen.getByRole("group", { name: "Top" })).toBeTruthy()
})

test("an AI that breaks off leaves a note, and only the rest is asked again", async () => {
  let calls = 0
  const asked: string[][] = []
  const judge: Judge = async function* ({ ideas }) {
    asked.push(ideas.map(({ id }) => id))
    yield { id: ideas[0]!.id, at: 0.5 }
    if (++calls === 1) throw new Error("offline")
    for (const { id } of ideas.slice(1)) yield { id, at: 0.5 }
  }
  show({ judge })
  changeUp("cold", "warm")
  fireEvent.click(button("Place 3 ideas"))
  await flush(50)
  expect(screen.getByText(/The AI broke off, 2 left/)).toBeTruthy()
  fireEvent.click(button("Place the rest"))
  await flush(50)
  expect(asked).toEqual([["Low", "Mid", "Top"], ["Mid", "Top"]])
  expect(screen.queryByText(/broke off/)).toBeNull()
})

test("makes an idea for the emptiest spot, and admits it when the AI places it elsewhere", async () => {
  const requests: Parameters<Make>[0][] = []
  const judge = judgeAt(0.1)
  const make: Make = (request) => {
    requests.push(request)
    return makes("Fresh")(request)
  }
  const { latest } = show({ judge, make })
  fireEvent.click(button("Find the emptiest spot"))
  fireEvent.click(button(/^Make the missing idea/))
  await flush(5)
  expect(button("Stop making this idea")).toBeTruthy()
  await flush(200)
  const { spot, nearest, words } = requests[0]!
  expect(spot.across).toBeGreaterThan(0.5)
  expect(nearest).toHaveLength(3)
  expect(words).toMatch(/bold/i)
  const fresh = latest().find(({ text }) => text === "Fresh")!
  expect(fresh.asked!.spot).toEqual(spot)
  expect(judge.asked.map(({ direction }) => direction).sort()).toEqual(["safe-bold", "short-long"])
  expect(readPlace(fresh, bold).at).toBeCloseTo(0.1)
  expect(screen.getByRole("group", { name: "Fresh" })).toBeTruthy()
  expect(screen.getByText("Missed your spot")).toBeTruthy()
  fireEvent.click(button("Try again"))
  await flush(200)
  expect(requests[1]!.spot).toEqual(spot)
  expect(screen.getByText(/came up with “Fresh” again/)).toBeTruthy()
})

test("the keyboard moves the spot and makes an idea there", async () => {
  const { latest } = show()
  const map = button("Pick a spot on the map for a new idea")
  fireEvent.keyDown(map, { key: "ArrowRight" })
  fireEvent.keyDown(map, { key: "ArrowUp" })
  fireEvent.click(map)
  await flush(200)
  const { across, up } = latest().at(-1)!.asked!.spot
  expect([across, up].map((value) => value.toFixed(2))).toEqual(["0.55", "0.55"])
})

test("the first tap only picks the spot, so scrolling on a phone makes nothing by accident", async () => {
  const { latest } = show()
  const map = button("Pick a spot on the map for a new idea")
  fireEvent.pointerDown(map, { pointerType: "touch", clientX: 700, clientY: 300 })
  fireEvent.click(map, { detail: 1, clientX: 700, clientY: 300 })
  await flush(100)
  expect(latest()).toBeUndefined()
  fireEvent.click(button(/^Make the missing idea/))
  await flush(200)
  expect(latest().at(-1)!.text).toBe("Fresh")
})

test("nothing is added when the AI breaks off or is stopped", async () => {
  const make: Make = async function* () {
    yield { text: "Ha" }
    await later(20)
    throw new Error("offline")
  }
  const { latest } = show({ make })
  const map = button("Pick a spot on the map for a new idea")
  fireEvent.click(map)
  fireEvent.click(map)
  await flush(50)
  expect(screen.getByText(/The AI stopped before it was finished/)).toBeTruthy()
  fireEvent.click(button("Try again"))
  await flush(5)
  fireEvent.click(button("Stop making this idea"))
  await flush(100)
  expect(latest()).toBeUndefined()
  expect(screen.queryByText(/stopped before/)).toBeNull()
})

test("a person's place wins, and teaches the AI", async () => {
  const judge = judgeAt(0.7)
  const { latest } = show({ judge })
  // Shift and an arrow key move an idea, so nobody has to drag.
  const low = button(/^Low\./)
  for (let step = 0; step < 10; step++) fireEvent.keyDown(low, { key: "ArrowRight", shiftKey: true })
  expect(readPlace(latest()[0]!, bold).yours).toBeCloseTo(0.4)
  expect(readPlace(latest()[0]!, bold).ai!.at).toBe(0.1)
  expect(judgeAgainstYou(latest(), directions)).toMatchObject({ ideas: 1 })
  fireEvent.click(button(/^The AI was off by 15% of the map/))
  await flush(100)
  expect(judge.asked).toMatchObject([{ direction: "safe-bold", ids: ["Mid", "Top"], examples: ["Low 0.40"] }, { direction: "short-long", ids: ["Mid", "Top"] }])
  expect(readPlace(latest()[0]!, bold).at).toBeCloseTo(0.4)
  expect(readPlace(latest()[1]!, bold).at).toBe(0.7)
  fireEvent.click(button(/^Low\./))
  fireEvent.click(button("Low"))
  fireEvent.click(button("AI’s guess"))
  expect(readPlace(latest()[0]!, bold)).toMatchObject({ at: 0.1, yours: undefined })
})

test("dragging moves an idea, and a drag over the empty map makes nothing", async () => {
  const { latest } = show()
  const low = button(/^Low\./)
  low.setPointerCapture = () => {}
  fireEvent.pointerDown(low, { button: 0, clientX: 100, clientY: 500 })
  fireEvent.pointerMove(low, { clientX: 600, clientY: 350 })
  fireEvent.pointerUp(low, { clientX: 600, clientY: 350 })
  fireEvent.click(low, { detail: 1, clientX: 600, clientY: 350 })
  expect(readPlace(latest()[0]!, bold).yours).toBeCloseTo(0.5, 1)
  expect(readPlace(latest()[0]!, long).yours).toBeCloseTo(0.5, 1)
  expect(screen.getByRole("group", { name: "Low" })).toBeTruthy()
  fireEvent.click(button("Pick a spot on the map for a new idea"), { detail: 1 })
  expect(screen.queryByRole("group", { name: "Low" })).toBeNull()
  const map = button("Pick a spot on the map for a new idea")
  fireEvent.pointerDown(map, { clientX: 100, clientY: 100 })
  fireEvent.click(map, { detail: 1, clientX: 400, clientY: 200 })
  await flush(100)
  expect(latest()).toHaveLength(3)
})

test("arrow keys go to the closest idea in that direction", () => {
  show()
  const low = button(/^Low\./)
  act(() => low.focus())
  fireEvent.keyDown(low, { key: "ArrowUp" })
  expect(document.activeElement).toBe(button(/^Mid\./))
  fireEvent.keyDown(button(/^Mid\./), { key: "ArrowUp" })
  expect(document.activeElement).toBe(button(/^Top\./))
})

test("keep, use, remove, undo and add", async () => {
  const onUse = vi.fn()
  const { latest } = show({ onUse, useLabel: "Copy" })
  fireEvent.click(button(/^Mid\./))
  fireEvent.click(button("Keep this idea"))
  fireEvent.click(button("Copy 1 idea"))
  await flush()
  expect(onUse.mock.calls[0]![0].map(({ id }: Idea) => id)).toEqual(["Mid"])
  expect(within(screen.getByRole("list", { name: "Kept ideas" })).getAllByRole("button")).toHaveLength(1)
  fireEvent.click(within(screen.getByRole("group", { name: "Mid" })).getByRole("button", { name: "Mid" }))
  fireEvent.click(button("Remove Mid"))
  expect(latest()).toHaveLength(2)
  fireEvent.click(button("Undo"))
  expect(latest().map(({ id }) => id)).toEqual(["Low", "Mid", "Top"])
  fireEvent.click(button("Add your own idea"))
  fireEvent.change(screen.getByRole("textbox", { name: "Add your own idea" }), { target: { value: " Mine " } })
  fireEvent.click(button("Add"))
  await flush(100)
  expect(latest().at(-1)).toMatchObject({ text: "Mine", by: "person" })
  expect(button(/^Mine\. Very bold, very long/)).toBeTruthy()
})

test("the demo judges every name on every suggested direction, and says no to others", async () => {
  vi.useRealTimers()
  for (const direction of nameDirections) {
    const results = []
    const controller = new AbortController()
    for await (const result of judgeNames({ direction, ideas: startNames.slice(0, 2), examples: [], signal: controller.signal })) results.push(result)
    expect(results.every(({ at }) => at !== null && at >= 0 && at <= 1)).toBe(true)
  }
  const [result] = [await judgeNames({ direction: { from: "sweet", to: "salty" }, ideas: startNames.slice(0, 1), examples: [], signal: new AbortController().signal })[Symbol.asyncIterator]().next()]
  expect(result.value.at).toBeNull()
})

test("the demo makes names and posters", async () => {
  render(<OptionSpaceDemo />)
  await flush(1000)
  expect(screen.getByText(/^\d+ of 40 crowd together$/)).toBeTruthy()
  fireEvent.click(button("Not checked"))
  expect(screen.getByText("Nobody checked if any of these names are already taken.")).toBeTruthy()
  fireEvent.click(button("Find the emptiest spot"))
  fireEvent.click(button(/^Make the missing name/))
  await flush(6000)
  expect(button("Keep this name")).toBeTruthy()
  fireEvent.click(button("posters"))
  await flush(5000)
  fireEvent.click(button("Find the emptiest spot"))
  fireEvent.click(button(/^Make the missing poster/))
  await flush(6000)
  expect(screen.getByRole("group", { name: "Poster 41" })).toBeTruthy()
})
