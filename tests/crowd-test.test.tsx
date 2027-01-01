import { useState } from "react"
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { CrowdTest } from "@/registry/default/components/crowd-test"
import {
  countCrowd,
  groupByKind,
  groupByReason,
  helpedShare,
  parseCrowdFile,
  placeAt,
  readCrowd,
  stateOf,
  type CrowdCustomer,
  type CrowdResult,
} from "@/registry/default/lib/crowd-test/crowd"
import { CrowdWalk, mostWalkers, planFloor } from "@/registry/default/lib/crowd-test/crowd-walk"
import { noFixes, runTest, shopSteps } from "@/demo/crowd-test/shop-agent"
import Demo from "@/demo/crowd-test/demo"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const steps = [
  { id: "ask", name: "Ask" },
  { id: "solve", name: "Solve" },
]
const make = (id: string, result?: CrowdResult, more: Partial<CrowdCustomer> = {}): CrowdCustomer => ({
  id,
  name: `Person ${id}`,
  startedAt: 0,
  visits: [{ step: "ask", seconds: 10 }, { step: "solve", seconds: 10 }],
  turns: [
    { speaker: "agent", text: `Hello ${id}`, step: "ask" },
    { speaker: "customer", text: `Bye ${id}`, step: "solve" },
  ],
  result,
  ...more,
})

test("a good result without a check is never counted as helped", () => {
  expect(stateOf({ result: "helped" })).toBe("unchecked")
  expect(stateOf({ result: "helped", checkedBy: "" })).toBe("unchecked")
  expect(stateOf({ result: "helped", checkedBy: "Order record" })).toBe("helped")
  expect(stateOf({ result: "passed" as never, checkedBy: "Order record" })).toBe("unchecked")
  expect(stateOf({ result: "stuck" })).toBe("stuck")
  expect(stateOf({})).toBe("running")
  expect(helpedShare({ helped: 7, unchecked: 2, finished: 10 })).toEqual({ low: 70, high: 90 })
  expect(helpedShare({ helped: 0, unchecked: 0, finished: 0 })).toBeNull()
})

test("knows where everyone is at each moment", () => {
  const { people, length } = readCrowd(steps, [make("a", "stuck", { startedAt: 5 }), make("b")])
  expect(length).toBe(25)
  expect([4, 5, 15, 25].map((time) => placeAt(people[0]!, time))).toEqual([
    { type: "outside" },
    { type: "in", hall: 0 },
    { type: "in", hall: 1 },
    { type: "stuck", hall: 1 },
  ])
  // Without a result, the conversation is still going.
  expect(placeAt(people[1]!, 999)).toEqual({ type: "in", hall: 1 })
})

test("loses nobody because of incomplete data", () => {
  const crowd = readCrowd(steps, [
    make("a", "stuck", { visits: [{ step: "new step" }] }),
    make("b", "stuck", { visits: [], startedAt: undefined }),
    make("c", "helped", { visits: [{ step: "ask", seconds: -5 }], startedAt: NaN }),
    make("c", "stuck"),
  ])
  expect(crowd.steps.map(({ name }) => name)).toEqual(["Ask", "Solve", "new step"])
  expect(crowd.people).toHaveLength(3)
  expect(countCrowd(crowd)).toMatchObject({ finished: 3, stuck: 3, stuckAt: [1, 1, 1] })
  expect(readCrowd([], []).length).toBe(0)
})

test("groups by cause, and compares kinds of customers by share", () => {
  const { people } = readCrowd(steps, [
    make("a", "stuck", { kind: "Hurry", reason: "Loops" }),
    make("b", "stuck", { kind: "Calm", reason: "Loops" }),
    make("c", "stuck", { kind: "Calm" }),
    make("d", "helped", { kind: "Calm" }),
    make("e", undefined, { kind: "Hurry" }),
  ])
  expect(groupByReason(people).map(({ name, people }) => [name, people.length])).toEqual([["Loops", 2], ["No reason given", 1]])
  expect(groupByKind(people).map(({ name, people, of }) => [name, people.length, of])).toEqual([["Hurry", 1, 1], ["Calm", 2, 3]])
})

test("reads a file with results, and says what is wrong with it", () => {
  const good = { steps, customers: [make("a", "stuck")] }
  expect(parseCrowdFile(JSON.stringify(good)).customers[0]).toMatchObject({ id: "a", result: "stuck", visits: good.customers[0]!.visits })
  const lines = [make("a", "helped"), make("b")].map((item) => JSON.stringify(item)).join("\n")
  expect(parseCrowdFile(lines)).toMatchObject({ steps: [{ id: "ask", name: "ask" }, { id: "solve", name: "solve" }], customers: [{ id: "a" }, { id: "b" }] })
  expect(parseCrowdFile(JSON.stringify(make("a"))).customers).toHaveLength(1)

  const bad = (change: object) => () => parseCrowdFile(JSON.stringify({ customers: [{ ...make("a"), ...change }] }))
  expect(() => parseCrowdFile("hello")).toThrow("not valid JSON")
  expect(() => parseCrowdFile("{}")).toThrow("no list of customers")
  expect(() => parseCrowdFile("[]")).toThrow("empty")
  expect(bad({ result: "passed" })).toThrow("Customer 1 has the result “passed”")
  expect(bad({ visits: [] })).toThrow("no visits")
  expect(bad({ turns: [{ speaker: "user", text: "Hi" }] })).toThrow("a turn by “user”")
  expect(() => parseCrowdFile(JSON.stringify([make("a"), make("a")]))).toThrow("another customer already has")
})

const walkThrough = (upright: boolean, speed: number) => {
  const crowd = readCrowd(shopSteps, runTest({ count: 300, fixes: noFixes }))
  const { stuckAt, unchecked } = countCrowd(crowd)
  const floor = planFloor({ width: upright ? 340 : 860, height: upright ? 700 : 440, upright, steps: 5, biggestPile: Math.max(unchecked, ...stuckAt) })
  const walk = new CrowdWalk(floor)
  walk.load(crowd)
  walk.jump(0)
  let time = 0
  for (let frame = 0; frame < 60 * 90; frame++) {
    time = Math.min(crowd.length, time + (speed * crowd.length) / 60 / 60)
    for (let part = 0; part < speed; part++) walk.step(1 / 60 / speed, time, speed)
    // Nobody is ever outside of the station.
    if (frame % 20 === 0)
      for (const { a, b, shown } of walk.walkers) if (shown > 0 && !(b >= 0 && b <= floor.breadth && a <= floor.length + 40)) throw new Error(`Somebody is at ${a}, ${b}`)
  }
  return { crowd, walk, floor }
}

test.each([[false, 1], [true, 4]])("everyone ends up where the results say (upright: %s, speed: %s)", (upright, speed) => {
  const { walk, floor } = walkThrough(upright, speed)
  for (const walker of walk.walkers) {
    const { place } = walker
    if (place.type === "helped" || place.type === "handed-over") {
      expect(walker.shown).toBe(0)
      continue
    }
    const hall = floor.halls[place.type === "stuck" ? place.hall : floor.halls.length - 1]!
    expect(walker.settled).toBe(true)
    expect(walker.a).toBeGreaterThan(hall.from)
    expect(walker.a).toBeLessThan(hall.to)
    expect(walker.b).toBeGreaterThan(floor.pool.from)
  }
}, 60_000)

test("a jump in time and walking there end the same", () => {
  const { crowd, walk, floor } = walkThrough(false, 4)
  const other = new CrowdWalk(floor)
  other.load(crowd)
  other.jump(crowd.length)
  for (const walker of walk.walkers) {
    const twin = other.find(walker.id)!
    expect(twin.shown).toBe(walker.shown)
    if (walker.shown > 0) expect(Math.hypot(twin.a - walker.a, twin.b - walker.b)).toBeLessThan(1)
  }
}, 60_000)

test("draws the same share of everyone in a very large run", () => {
  const rare = 17
  const crowd = readCrowd(steps, Array.from({ length: 35_000 }, (_, index) => make(String(index), index === rare ? "handed-over" : index % 2 ? "stuck" : "helped", { checkedBy: "Rule" })))
  const walk = new CrowdWalk(planFloor({ width: 800, height: 440, upright: false, steps: 2, biggestPile: 17_500 }))
  walk.load(crowd)
  const drawn = (state: string) => walk.walkers.filter(({ person }) => person.state === state).length
  expect(Math.abs(drawn("stuck") - mostWalkers / 2)).toBeLessThan(3)
  expect(Math.abs(drawn("helped") - mostWalkers / 2)).toBeLessThan(3)
  expect(drawn("handed-over")).toBe(1)
  expect(countCrowd(crowd).finished).toBe(35_000)
})

test("the demo agent really gets further when it is changed", () => {
  const before = countCrowd(readCrowd(shopSteps, runTest({ count: 480, fixes: noFixes })))
  const after = countCrowd(readCrowd(shopSteps, runTest({ count: 480, fixes: { findsLooseOrders: true, readsSpanish: true, looksFirst: true } })))
  expect(before.stuckAt[1]).toBeGreaterThan(40)
  expect(after.stuckAt[1]).toBe(0)
  expect(after.helped).toBeGreaterThan(before.helped)
  expect(runTest({ count: 50, fixes: noFixes })).toEqual(runTest({ count: 50, fixes: noFixes }))
})

const results = [
  make("a", "helped", { checkedBy: "Order record" }),
  make("b", "stuck", { reason: "Loops", kind: "Hurry" }),
  make("c", "helped", { uncheckedReason: "The courier has no record." }),
  make("d", "helped"),
]
const panel = () => document.querySelector<HTMLElement>("[data-slot=crowd-panel]")!
const piles = () => screen.getByRole("list", { name: "Piles" })
const share = () => document.querySelector("[data-slot=crowd-share]")!.textContent

test("each pile has a card, and you read who got stuck beside it", () => {
  render(<CrowdTest title="Test" steps={steps} customers={results} openAtEnd />)
  expect(share()).toBe("25 to 75% helped")
  expect(panel()).toBeNull()
  const cause = within(piles()).getByRole("button", { name: /Loops/ })
  cause.focus()
  fireEvent.click(cause)
  fireEvent.click(within(panel()).getByRole("button", { name: /Person b/ }))
  expect(document.activeElement?.textContent).toBe("Person b")
  expect(within(panel()).getByText("Hello b")).toBeTruthy()
  expect(within(panel()).getByText("Stuck at Solve")).toBeTruthy()
  fireEvent.keyDown(panel(), { key: "Escape" })
  expect(document.activeElement?.textContent).toBe("Loops1")
  fireEvent.keyDown(panel(), { key: "Escape" })
  expect(panel()).toBeNull()
  // The keyboard goes on from where it was.
  expect(document.activeElement).toBe(cause)
})

test("a pile with more causes than its card has room for shows all of them when it opens", () => {
  const many = ["One", "Two", "Three"].map((reason, index) => make(String(index), "stuck", { reason }))
  render(<CrowdTest title="Test" steps={steps} customers={many} openAtEnd />)
  expect(within(piles()).queryByRole("button", { name: /Three/ })).toBeNull()
  fireEvent.click(within(piles()).getByRole("button", { name: "Solve: 3 stuck" }))
  expect(within(within(panel()).getByRole("list", { name: "Causes" })).getAllByRole("button")).toHaveLength(3)
})

test("compares kinds of customers", () => {
  render(<CrowdTest title="Test" steps={steps} customers={[...results, make("e", "handed-over", { kind: "Hurry" })]} openAtEnd />)
  fireEvent.click(screen.getByRole("button", { name: "Who gets stuck" }))
  fireEvent.click(within(panel()).getByRole("button", { name: /Hurry.*1\/2/ }))
  expect(within(panel()).getByRole("button", { name: /Person b/ })).toBeTruthy()
  expect(within(panel()).queryByRole("button", { name: /Person e/ })).toBeNull()
  fireEvent.click(within(panel()).getByRole("button", { name: "Back to all kinds" }))
  expect(within(panel()).getByRole("heading").textContent).toBe("Who gets stuck")
})

test("lists the helped and the handed over too", () => {
  render(<CrowdTest title="Test" steps={steps} customers={results} openAtEnd />)
  fireEvent.click(screen.getByRole("button", { name: "1 helped" }))
  expect(within(panel()).getByRole("button", { name: /Person a/ })).toBeTruthy()
  fireEvent.click(screen.getByRole("button", { name: "1 helped" }))
  expect(panel()).toBeNull()
})

test("a person can settle what nobody checked, and a failed save changes nothing", async () => {
  const onJudge = vi.fn().mockRejectedValueOnce(new Error("offline"))
  function Screen() {
    const [customers, setCustomers] = useState(results)
    return (
      <CrowdTest
        title="Test"
        steps={steps}
        customers={customers}
        openAtEnd
        onJudge={async (id, result) => {
          await onJudge(id, result)
          setCustomers((old) => old.map((item) => (item.id === id ? { ...item, result, checkedBy: "You" } : item)))
        }}
      />
    )
  }
  render(<Screen />)
  const chip = screen.getByRole("button", { name: "2 not checked, show the next" })
  fireEvent.click(chip)
  expect(within(panel()).getByText("The courier has no record.")).toBeTruthy()
  fireEvent.click(chip)
  expect(within(panel()).getByRole("heading", { name: "Person d" })).toBeTruthy()
  fireEvent.click(chip)
  fireEvent.click(within(panel()).getByRole("button", { name: "Helped" }))
  await within(panel()).findByText("This was not saved. Try again.")
  expect(share()).toBe("25 to 75% helped")

  fireEvent.click(within(panel()).getByRole("button", { name: "Helped" }))
  await within(panel()).findByRole("heading", { name: "Person d" })
  expect(share()).toBe("50 to 75% helped")
  fireEvent.click(within(panel()).getByRole("button", { name: "Not helped" }))
  await waitFor(() => expect(panel()).toBeNull())
  expect(share()).toBe("50% helped")
  expect(onJudge.mock.calls).toEqual([["c", "helped"], ["c", "helped"], ["d", "stuck"]])
})

test("runs one pile or one cause again, and says so if it can't", async () => {
  const onRerun = vi.fn().mockRejectedValueOnce(new Error("offline"))
  render(<CrowdTest title="Test" steps={steps} customers={results} openAtEnd onRerun={onRerun} />)
  fireEvent.click(within(piles()).getByRole("button", { name: "Run these 1 again" }))
  await screen.findByText("They could not be run again. Try again.")
  fireEvent.click(within(piles()).getByRole("button", { name: /Loops/ }))
  fireEvent.click(within(panel()).getByRole("button", { name: "Run this one again" }))
  await waitFor(() => expect(panel()).toBeNull())
  expect(onRerun.mock.calls).toEqual([[["b"]], [["b"]]])
})

test("plays from the start, and only tells what has happened by then", async () => {
  render(<CrowdTest title="Test" steps={steps} customers={results} />)
  expect(share()).toBe("– helped")
  expect(within(piles()).queryAllByRole("listitem")).toHaveLength(0)
  expect(screen.getByRole("button", { name: "Pause" })).toBeTruthy()
  fireEvent.change(screen.getByRole("slider"), { target: { value: "20" } })
  expect(share()).toBe("25 to 75% helped")
})

test("starts at the end for people who don't want motion", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
  render(<CrowdTest title="Test" steps={steps} customers={results} />)
  expect(share()).toBe("25 to 75% helped")
  expect(screen.getByRole("button", { name: "Play again" })).toBeTruthy()
})

test("shows an empty run, then starts when results come in", () => {
  const { rerender } = render(<CrowdTest title="Test" steps={steps} customers={[]} running />)
  expect(screen.getByText("No customers yet")).toBeTruthy()
  rerender(<CrowdTest title="Test" steps={steps} customers={results} running />)
  expect(screen.getByRole("button", { name: "Pause" })).toBeTruthy()
})

test("the demo opens your own file, or says why it can't", async () => {
  render(<Demo />)
  const input = screen.getByLabelText("Results file")
  fireEvent.change(input, { target: { files: [new File(["{}"], "wrong.json")] } })
  await screen.findByText("There is no list of customers in this file.")
  fireEvent.change(input, { target: { files: [new File([JSON.stringify(results)], "mine.json")] } })
  await screen.findByRole("heading", { name: "mine.json" })
  expect(screen.queryByText("There is no list of customers in this file.")).toBeNull()
})
