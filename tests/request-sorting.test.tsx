import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { useState } from "react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import { RequestSorting } from "@/registry/default/components/request-sorting"
import {
  findSimilar,
  HELD,
  markWords,
  moveRequests,
  placeOf,
  readSorting,
  SORTER,
  wrongTurns,
  YOU,
  type RequestMove,
  type SortingRequest,
} from "@/registry/default/lib/request-sorting"
import { corners, roundCorners, toKeyframes } from "@/registry/default/lib/request-sorting-rails"

const now = new Date("2026-12-28T12:00:00Z")
const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000)
const teams = [
  { id: "refunds", name: "Refunds" },
  { id: "invoices", name: "Invoices" },
  { id: "care", name: "Care", people: true },
]
const to = (place: string, by = SORTER, minutes = 5, more: Partial<RequestMove> = {}): RequestMove => ({ to: place, by, at: ago(minutes), reason: "Because.", ...more })
const request = (id: string, moves: RequestMove[] = [], more: Partial<SortingRequest> = {}): SortingRequest => ({
  id,
  from: `Sender ${id}`,
  channel: "mail",
  text: `I was charged twice, ${id}.`,
  receivedAt: ago(10),
  moves,
  ...more,
})
const twice = { words: ["charged twice"] }

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test("finds where every request is", () => {
  const review = readSorting([
    request("new", [], { receivedAt: ago(1) }),
    request("older", [], { receivedAt: ago(4) }),
    request("read", [], { readingAt: ago(1) }),
    request("held", [to(HELD)]),
    request("first", [to("refunds", SORTER, 9)]),
    request("second", [to("refunds", SORTER, 2)]),
    request("done", [to("refunds")], { doneAt: now }),
    request("gone", [to("closed-team")]),
  ])
  const ids = (list: SortingRequest[] = []) => list.map(({ id }) => id)
  expect(ids(review.arriving)).toEqual(["older", "new"])
  expect(review.reading?.id).toBe("read")
  expect(ids(review.held)).toEqual(["held"])
  expect(ids(review.waiting.get("refunds"))).toEqual(["second", "first"])
  expect(ids(review.done.get("refunds"))).toEqual(["done"])
  expect(ids(review.waiting.get("closed-team"))).toEqual(["gone"])
  expect(review.latest?.id).toBe("second")
  expect(review.sorted).toBe(4)
})

test("counts a wrong place only when a team or a person moved it on", () => {
  const turns = (...moves: RequestMove[]) => wrongTurns(request("x", moves)).map(({ from, to, by }) => [from, to, by])
  expect(turns(to("refunds"))).toEqual([])
  expect(turns(to("refunds"), to("invoices", "refunds"))).toEqual([["refunds", "invoices", "refunds"]])
  // Deciding what the sorter held is not a correction. Sending it back to be held is.
  expect(turns(to(HELD), to("care", YOU))).toEqual([])
  expect(turns(to("refunds"), to(HELD, "refunds"))).toEqual([["refunds", HELD, "refunds"]])
  // Taken back by the person.
  expect(turns(to("refunds"), to("care", YOU), to("refunds", YOU))).toEqual([])
  expect(turns(to("refunds"), to("invoices", "refunds"), to("refunds", "invoices"))).toHaveLength(2)
})

test("similar requests share a reason, and were put there by the sorter", () => {
  const all = [
    request("moved", [to("refunds"), to("invoices", YOU)], { words: ["Charged twice"], kind: "Payment" }),
    request("word", [to("refunds")], twice),
    request("kind", [to("refunds")], { kind: "payment" }),
    request("done", [to("refunds")], { ...twice, doneAt: now }),
    request("other", [to("refunds")], { words: ["rug"], kind: "Return" }),
    request("elsewhere", [to("care")], twice),
    request("yours", [to("care"), to("refunds", YOU)], twice),
    request("empty", [to("refunds")], { words: [""], kind: "" }),
  ]
  expect(findSimilar(all, "moved", "refunds").map(({ request, word, kind }) => [request.id, word, kind])).toEqual([
    ["word", "charged twice", undefined],
    ["kind", undefined, "payment"],
    ["done", "charged twice", undefined],
  ])
  expect(findSimilar(all, "nobody", "refunds")).toEqual([])
})

test("moving opens a finished request again, and leaves one alone that is already there", () => {
  const all = [request("a", [to("refunds")], { doneAt: now }), request("b", [to("care")])]
  const next = moveRequests(all, ["a", "b"], to("care", YOU))
  expect(next[0]).toMatchObject({ doneAt: undefined })
  expect(placeOf(next[0]!)).toBe("care")
  expect(next[1]).toBe(all[1])
})

test("marks the words it went by, and reports the ones that are not in the text", () => {
  const { parts, missing } = markWords("Charged twice for a rug", ["charged twice", "twice for", "sofa"])
  expect(parts.map(({ text }) => text).join("")).toBe("Charged twice for a rug")
  expect(parts.filter(({ marked }) => marked).map(({ text }) => text)).toEqual(["Charged twice", " for"])
  expect(missing).toEqual(["sofa"])
})

test("travels along the shared rail and ends where the element is", () => {
  const way = roundCorners(corners({ x: 0, y: 0 }, { x: 200, y: 100 }, { across: true, at: 50 }))
  expect(way.some(({ x, y }) => y === 50 && x > 0 && x < 200)).toBe(true)
  const { frames, length } = toKeyframes(way)
  expect(length).toBeGreaterThan(270)
  expect(frames[0]).toEqual({ translate: "-200.0px -100.0px", offset: 0 })
  expect(frames.at(-1)).toEqual({ translate: "0.0px 0.0px", offset: 1 })
  expect(toKeyframes(roundCorners([{ x: 1, y: 1 }, { x: 1, y: 1 }])).frames).toEqual([])
})

function Live({ start, onMove }: { start: SortingRequest[]; onMove?: (ids: string[], to: string) => void | Promise<void> }) {
  const [requests, setRequests] = useState(start)
  return (
    <RequestSorting
      now={now}
      teams={teams}
      requests={requests}
      onMove={async (ids, place) => {
        await onMove?.(ids, place)
        setRequests((all) => moveRequests(all, ids, to(place, YOU, 0, { reason: undefined })))
      }}
    />
  )
}
const button = (name: string | RegExp, inside: HTMLElement = document.body) => within(inside).getByRole("button", { name })
const click = (element: HTMLElement) => act(async () => void fireEvent.click(element))
const chipsAt = (place: string) => [...document.querySelectorAll<HTMLElement>(`[data-place="${place}"] [data-request]`)].map((chip) => chip.dataset.request)

const three = [
  request("1", [to("refunds")], twice),
  request("2", [to("refunds")], twice),
  request("3", [to("refunds")], { ...twice, doneAt: now }),
  request("4", [to("refunds")], { words: ["4"] }),
]

test("shows why a request went somewhere, and what is not certain", async () => {
  render(<Live start={[request("1", [to("refunds", SORTER, 5, { reason: "They want money back." })], { words: ["charged twice", "broken"], unchecked: ["the date"] })]} />)
  await click(button(/^Sender 1/))
  expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Sender 1" }))
  expect(screen.getByText("They want money back.")).toBeTruthy()
  expect(document.querySelector("mark")!.textContent).toBe("charged twice")
  expect(screen.getByText("Not checked:").parentElement!.textContent).toBe("Not checked: the date")
  expect(screen.getByText(/went by “broken”, but the request doesn’t say that/)).toBeTruthy()
  fireEvent.keyDown(document.activeElement!, { key: "Escape" })
  expect(document.activeElement).toBe(button(/^Sender 1/))
})

test("a move shows similar requests, and finished ones are not picked by themselves", async () => {
  const onMove = vi.fn()
  render(<Live start={three} onMove={onMove} />)
  await click(button(/^Sender 1/))
  await click(button("Invoices", screen.getByRole("group", { name: "Move it to" })))
  expect(onMove).toHaveBeenLastCalledWith(["1"], "invoices")
  expect(chipsAt("invoices")).toEqual(["1"])
  expect(screen.getByText("2 similar requests at Refunds may be in the wrong place too")).toBeTruthy()
  expect(screen.getAllByRole("checkbox").map((box) => (box as HTMLInputElement).checked)).toEqual([true, false])
  expect(button(/^Sender 2, Mail, may be in the wrong place/).dataset.doubt).toBe("true")
  fireEvent.click(screen.getByRole("checkbox", { name: /Sender 3/ }))
  await click(button("Move 2 to Invoices"))
  expect(onMove).toHaveBeenLastCalledWith(["2", "3"], "invoices")
  expect(chipsAt("refunds")).toEqual(["4"])
  await click(button("Undo"))
  expect(onMove).toHaveBeenLastCalledWith(["2", "3"], "refunds")
})

test("offers what the sorter could not choose between, and undo holds it again", async () => {
  render(<Live start={[request("1", [to(HELD, SORTER, 5, { between: ["invoices", "care", "unknown"] })])]} />)
  expect(chipsAt(HELD)).toEqual(["1"])
  await click(button(/^Sender 1/))
  const choice = screen.getByRole("group", { name: "The sorter could not choose between these" })
  expect(within(choice).getAllByRole("button").map((item) => item.textContent)).toEqual(["Invoices", "Care"])
  await click(button("Care", choice))
  expect(chipsAt("care")).toEqual(["1"])
  expect(screen.queryByText(/went wrong first/)).toBeNull()
  await click(button("Undo"))
  expect(chipsAt(HELD)).toEqual(["1"])
  expect(screen.getByRole("group", { name: "The sorter could not choose between these" })).toBeTruthy()
})

test("lists what went to the wrong place first", async () => {
  render(<Live start={[...three, request("5", [to("refunds"), to("invoices", "refunds", 1, { reason: "Nothing was sent back." })])]} />)
  await click(button("1 went wrong first"))
  const list = screen.getByRole("list", { name: "Went to the wrong place first" })
  expect(list.textContent).toContain("Refunds sent it on to Invoices. Nothing was sent back.")
})

test("says when a move failed, and leaves the request where it was", async () => {
  render(<Live start={three} onMove={() => Promise.reject(new Error("offline"))} />)
  await click(button(/^Sender 1/))
  await click(button("Care", screen.getByRole("group", { name: "Move it to" })))
  expect(screen.getByRole("alert").textContent).toBe("It was not moved. Try again.")
  expect(chipsAt("refunds")).toContain("1")
})

test("a full place shows the newest and the next one, and a missing team stays visible", async () => {
  const many = Array.from({ length: 8 }, (_, index) => request(`${index}`, [to("refunds", SORTER, index)]))
  render(<Live start={[...many, request("x", [to("closed")])]} />)
  expect(chipsAt("refunds")).toEqual(["0", "1", "2", "7"])
  expect(chipsAt("closed")).toEqual(["x"])
  await click(button("4 more"))
  expect(within(screen.getByRole("list", { name: "Refunds" })).getAllByRole("button")).toHaveLength(8)
})

test("says that the sorter stopped, and lets the person sort by hand", async () => {
  const onMove = vi.fn()
  render(<RequestSorting now={now} teams={teams} requests={[request("1")]} onMove={onMove} stopped="The mail server is down." />)
  expect(screen.getByText(/The mail server is down/)).toBeTruthy()
  await click(button(/^Sender 1/))
  await click(button("Care", screen.getByRole("group", { name: "Move it to" })))
  expect(onMove).toHaveBeenCalledWith(["1"], "care")
})

const box = (left: number): DOMRect => ({ left, right: left + 100, top: 0, bottom: 100, width: 100, height: 100, x: left, y: 0, toJSON: () => ({}) })
const pointer = (target: EventTarget, type: string, x: number, pointerType = "mouse") =>
  act(async () => {
    const event = new MouseEvent(type, { bubbles: true, button: 0, clientX: x, clientY: 50 })
    Object.assign(event, { pointerId: 1, pointerType })
    target.dispatchEvent(event)
  })

test("a mouse can drag it, Escape cancels, and a finger does not drag", async () => {
  const onMove = vi.fn()
  render(<Live start={three} onMove={onMove} />)
  document.querySelectorAll("[data-drop]").forEach((target, index) => (target.getBoundingClientRect = () => box(index * 100)))
  const chip = button(/^Sender 1/)
  await pointer(chip, "pointerdown", 50)
  await pointer(window, "pointermove", 150)
  fireEvent.keyDown(window, { key: "Escape" })
  await pointer(window, "pointerup", 150)
  expect(onMove).not.toHaveBeenCalled()
  await pointer(chip, "pointerdown", 50, "touch")
  await pointer(window, "pointermove", 150)
  await pointer(window, "pointerup", 150)
  expect(onMove).not.toHaveBeenCalled()
  await pointer(chip, "pointerdown", 50)
  await pointer(window, "pointermove", 150)
  await pointer(window, "pointerup", 150)
  expect(onMove).toHaveBeenCalledWith(["1"], "invoices")
  expect(screen.getByRole("heading", { name: "Moved Sender 1 to Invoices" })).toBeTruthy()
})

// The page has no sizes in this test environment, so they are made up here.
const sizes = { offsetWidth: 100, offsetHeight: 30, clientWidth: 900 }
let animate: ReturnType<typeof vi.fn>
beforeEach(() => {
  animate = vi.fn(() => ({}))
})

test.each([
  ["travels along the rails", false],
  ["does not travel with reduced motion", true],
])("%s", async (_, reduced) => {
  for (const [name, value] of Object.entries(sizes)) vi.spyOn(HTMLElement.prototype, name as "offsetWidth", "get").mockReturnValue(value)
  vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(function (this: HTMLElement) {
    return this.closest("[data-place=invoices]") ? 300 : 10
  })
  vi.stubGlobal("matchMedia", () => ({ matches: reduced }))
  Element.prototype.animate = animate as unknown as Element["animate"]
  HTMLElement.prototype.scrollIntoView = () => {}
  try {
    render(<Live start={three} />)
    expect(animate).not.toHaveBeenCalled()
    await click(button(/^Sender 1/))
    await click(button("Invoices", screen.getByRole("group", { name: "Move it to" })))
    expect(chipsAt("invoices")).toEqual(["1"])
    expect(animate.mock.contexts.some((element) => (element as HTMLElement).dataset?.request === "1")).toBe(!reduced)
  } finally {
    vi.restoreAllMocks()
    delete (Element.prototype as Partial<Element>).animate
    delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView
  }
})
