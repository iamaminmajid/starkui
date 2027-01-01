import { useState } from "react"
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import {
  allAgreed,
  applyRoomAction,
  breaksLink,
  compareWordings,
  numberAfter,
  numbersIn,
  problemsOf,
  readRoom,
  rippleOf,
  roomFor,
  sawNow,
  termsDefinedIn,
  whyRefused,
  type Move,
  type Room,
  type RoomAction,
} from "@/registry/default/lib/redline-room/contract"
import { RedlineRoom } from "@/registry/default/components/redline-room"
import RedlineRoomDemo from "@/demo/redline-room/demo"

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

let count = 0
const move = (clauseId: string, by: string, kind: Move["kind"], text: string, more: Partial<Move> = {}): Move => ({ id: `t${++count}`, clauseId, by, kind, text, ...more })
const doing = (clauseId: string, by: string, kind: Move["kind"], text: string, more: Partial<Move> = {}): RoomAction => ({ type: "move", move: move(clauseId, by, kind, text, more) })

const price = "The price is €1.85 per jar (the “Unit Price”). It holds for a year."
const dearer = "The price is €1.95 per jar (the “Unit Price”). It holds for a year."
const late = "Late jars cost 2% less than the Unit Price."
const limit = "Neither side owes more than €74,000."
const court = "Once the limit in clause 3 is reached, a court decides."

const base: Room = {
  title: "Jars",
  sides: [
    { id: "us", name: "Nordlys" },
    { id: "them", name: "Halden" },
  ],
  members: [
    { id: "amin", name: "Amin", side: "us", kind: "person" },
    { id: "bot", name: "Contracts agent", side: "us", kind: "agent" },
    { id: "ruth", name: "Ruth", side: "them", kind: "person" },
    { id: "rbot", name: "Halden’s agent", side: "them", kind: "agent" },
  ],
  clauses: [
    { id: "price", number: "1", title: "Price", text: price, by: "ruth" },
    { id: "late", number: "2", title: "Late", text: late, by: "ruth" },
    { id: "limit", number: "3", title: "Limit", text: limit, by: "ruth" },
    { id: "court", number: "4", title: "Court", text: court, by: "ruth" },
  ],
  moves: [],
  links: [{ id: "l", from: "limit", to: "price", because: "40,000 × €1.85", relies: "€1.85", words: "€74,000", by: "bot" }],
}
const agreed: Room = { ...base, moves: base.clauses.map((clause) => move(clause.id, "amin", "agree", clause.text)) }
const run = (room: Room, ...actions: RoomAction[]) =>
  actions.reduce((now, action) => {
    expect(whyRefused(now, action)).toBeNull()
    return applyRoomAction(now, action)
  }, room)
const read = (room: Room, id: string, as = "amin") => readRoom(room, as).byId.get(id)!
const ids = (room: Room, id: string, text: string) => rippleOf(readRoom(room, "amin"), id, text).map((hit) => `${hit.id}${hit.depth}`)

test("finds clause numbers and defined words", () => {
  expect(numbersIn("See clauses 4, 6 and 9, or Section 4.2 and clause 4A.").map((item) => item.number)).toEqual(["4", "6", "9", "4.2", "4A"])
  expect(numbersIn("Pay within 30 days. 14 clauses.")).toEqual([])
  expect(termsDefinedIn(`A “Unit Price” and a "Term", but not “as is”.`)).toEqual(["Unit Price", "Term"])
})

test("links clauses by number, by defined word and by what an agent noticed", () => {
  const links = readRoom(base, "amin").links.map((link) => `${link.from}>${link.to} ${link.kind}`)
  expect(links.sort()).toEqual(["court>limit number", "late>price term", "limit>price noticed"])
})

test("a change reaches everything that hangs on it, and nothing else", () => {
  expect(ids(agreed, "price", dearer)).toEqual(["late1", "limit1", "court2"])
  // The definition and the amount stay the same, so only words nobody leans on changed.
  expect(ids(agreed, "price", price.replace("a year", "two years"))).toEqual([])
  expect(ids(agreed, "price", price)).toEqual([])
  expect(ids(agreed, "court", "Something else.")).toEqual([])
})

test("two clauses that point to each other don’t go round forever", () => {
  const loop: Room = { ...base, links: [], clauses: [{ ...base.clauses[0]!, text: "See clause 2." }, { ...base.clauses[1]!, text: "See clause 1." }] }
  expect(ids(loop, "price", "New.")).toEqual(["late1"])
})

test("an amount only counts as a whole", () => {
  const link = readRoom(base, "amin").links.find((item) => item.kind === "noticed")!
  expect(breaksLink(link, "It is €1.85.", "It costs €1.85 now.")).toBe(false)
  expect(breaksLink(link, "It is €1.85.", "It is €1.855.")).toBe(true)
})

test("a clause is agreed once a person on each side said yes to the same words", () => {
  expect(read(base, "price")).toMatchObject({ state: "yours", why: "unanswered", settled: false })
  expect(read(agreed, "price")).toMatchObject({ state: "agreed", settled: true })
  expect(allAgreed(agreed)).toBe(true)
  expect(allAgreed(base)).toBe(false)
})

test("an agent can propose, but never agree", () => {
  const offer = run(agreed, doing("price", "rbot", "propose", dearer))
  expect(read(offer, "price")).toMatchObject({ state: "yours", why: "apart", current: price })
  expect(whyRefused(offer, doing("price", "bot", "agree", dearer))).toBe("Only a person can agree.")
  // Not even if it is in the list already.
  const forged = { ...offer, moves: [...offer.moves, move("price", "bot", "agree", dearer)] }
  expect(read(forged, "price").yours).toMatchObject({ text: price, by: "amin" })

  const half = run(offer, doing("price", "amin", "agree", dearer))
  expect(read(half, "price")).toMatchObject({ state: "theirs", why: "agent", current: price })
  expect(read(half, "price", "ruth")).toMatchObject({ state: "yours", why: "agent" })
  const whole = run(half, doing("price", "ruth", "agree", dearer))
  expect(read(whole, "price")).toMatchObject({ state: "agreed", current: dearer })
})

test("an earlier yes stops counting when a clause it hangs on changes", () => {
  const changed = run(agreed, doing("price", "ruth", "propose", dearer), doing("price", "amin", "agree", dearer))
  expect(read(changed, "late")).toMatchObject({ state: "yours", why: "changed" })
  expect(read(changed, "court").state).toBe("agreed")
  expect(allAgreed(changed)).toBe(false)
  // Halden doesn't know about the link our agent noticed.
  expect(read(changed, "limit").state).toBe("yours")
  expect(read(changed, "limit", "ruth").changed.yours).toEqual([])

  const mine = run(changed, doing("late", "amin", "agree", late))
  expect(read(mine, "late")).toMatchObject({ state: "theirs", why: "changed" })
  const both = run(mine, doing("late", "ruth", "agree", late), doing("limit", "amin", "agree", limit))
  expect(allAgreed(both)).toBe(true)
  // Back to the old price: the yes that was given for the new one is open again.
  const back = run(both, doing("price", "amin", "propose", price), doing("price", "ruth", "agree", price))
  expect(read(back, "late").state).toBe("yours")
})

test("a link that a person ruled out no longer counts", () => {
  const without = run(agreed, { type: "link", linkId: "l", by: "amin", right: false })
  expect(ids(without, "price", dearer)).toEqual(["late1"])
  expect(whyRefused(agreed, { type: "link", linkId: "l", by: "bot", right: true })).toBe("Only a person can check a link.")
  expect(whyRefused(agreed, { type: "link", linkId: "l", by: "ruth", right: true })).not.toBeNull()
})

test("refuses a yes to something the person has not seen", () => {
  const saw = sawNow(readRoom(base, "amin"), "late")
  const later = run(base, doing("late", "ruth", "propose", "Late jars are free."))
  expect(whyRefused(later, doing("late", "amin", "agree", late, { saw }))).toBe("Halden changed the wording while you were reading.")
  expect(whyRefused(later, doing("late", "amin", "agree", late))).toBe("This wording is not on the table any more.")

  const other = run(base, doing("price", "ruth", "propose", dearer), doing("price", "amin", "agree", dearer))
  expect(whyRefused(other, doing("late", "amin", "agree", late, { saw }))).toBe("A clause it hangs on changed while you were reading.")
  expect(applyRoomAction(other, doing("late", "amin", "agree", late, { saw }))).toBe(other)
})

test("the same action twice counts once", () => {
  const action = doing("price", "amin", "agree", price)
  const once = run(base, action)
  expect(applyRoomAction(once, action)).toBe(once)
})

test("a draft waits for a person, and can only be sent once", () => {
  const draft = move("late", "bot", "draft", "Late jars are free.", { doubt: "If they accept." })
  const room = run(agreed, { type: "move", move: draft })
  expect(read(room, "late")).toMatchObject({ state: "yours", why: "draft", current: late })
  const send = () => doing("late", "amin", "propose", draft.text, { from: draft.id })
  const sent = run(room, send())
  expect(read(sent, "late")).toMatchObject({ state: "theirs", drafts: [] })
  expect(whyRefused(sent, send())).toBe("Somebody already sent this draft or threw it away.")
  expect(read(run(room, doing("late", "amin", "drop", "", { from: draft.id })), "late").state).toBe("agreed")
})

test("the other side never gets drafts, doubts, remarks or noticed links", () => {
  const secret = "SECRET"
  const room: Room = {
    ...run(
      agreed,
      doing("late", "bot", "draft", secret),
      doing("price", "bot", "propose", dearer, { reason: "Open reason", doubt: secret }),
      { type: "move", move: move("new", "amin", "draft", secret), insert: { after: "late", number: "2A", title: secret } }
    ),
    links: [{ id: "l", from: "limit", to: "price", because: secret, by: "bot" }],
    remarks: [{ id: "r", clauseId: "price", by: "bot", about: price, text: secret }],
  }
  const theirs = JSON.stringify(roomFor(room, "them"))
  expect(theirs).not.toContain(secret)
  expect(theirs).toContain("Open reason")
  expect(JSON.stringify(roomFor(room, "us"))).toContain(secret)
})

test("says what a new wording would leave hanging", () => {
  const now = readRoom(agreed, "amin")
  expect(problemsOf(now, "price", "The price follows clause 9.")).toEqual([
    { kind: "number", clauseId: "price", number: "9" },
    { kind: "term", clauseId: "late", term: "Unit Price" },
  ])
  expect(problemsOf(now, "limit", "")).toEqual([{ kind: "number", clauseId: "court", number: "3" }])
  expect(problemsOf(now, "price", dearer)).toEqual([])
})

test("a new clause gets its own number, and the others keep theirs", () => {
  expect(numberAfter(agreed, "late")).toBe("2A")
  const add: RoomAction = { type: "move", move: move("new", "amin", "propose", "Broken jars are replaced."), insert: { after: "late", number: "2A", title: "Broken" } }
  const room = run(agreed, add)
  expect(room.clauses.map((clause) => clause.number)).toEqual(["1", "2", "2A", "3", "4"])
  expect(numberAfter(room, "late")).toBe("2B")
  expect(numberAfter(room, "new")).toBe("2B")
  expect(read(room, "new")).toMatchObject({ state: "theirs", current: "" })
  expect(read(run(room, doing("new", "ruth", "agree", "Broken jars are replaced.")), "new")).toMatchObject({ state: "agreed", settled: true })
})

test("compares whole words and amounts", () => {
  expect(compareWordings("It costs €1.85 now.", "It costs €1.95 now.").filter((piece) => piece.type === "change")).toEqual([{ type: "change", before: "€1.85", after: "€1.95" }])
  expect(compareWordings("within 60 days.", "within 60 days, or later.").map((piece) => (piece.type === "same" ? piece.text : piece.after)).join("")).toBe("within 60 days, or later.")
})

function Live({ start, onAction }: { start: Room; onAction?: (action: RoomAction) => void }) {
  const [room, setRoom] = useState(start)
  return (
    <RedlineRoom
      room={room}
      you="amin"
      onAction={(action) => {
        onAction?.(action)
        setRoom((now) => applyRoomAction(now, action))
      }}
    />
  )
}
const offered = run(agreed, doing("price", "rbot", "propose", dearer, { reason: "Energy costs more." }))
const click = async (name: string | RegExp) => act(async () => void fireEvent.click(screen.getByRole("button", { name })))
const hitClauses = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>("[data-hit]")].map((item) => `${item.dataset.clause}${item.dataset.hit}`)

test("lights up what hangs on the wording on the table, and says who said what", async () => {
  const { container } = render(<Live start={offered} />)
  expect(hitClauses(container)).toEqual(["late1", "limit1", "court2"])
  expect(within(screen.getByRole("list", { name: "Who stands behind it" })).getByText("no person yet")).toBeTruthy()
  // The wording is one click away, and only one thing is open at a time.
  expect(screen.queryByText("Energy costs more.")).toBeNull()
  await click("Why")
  expect(screen.getByText("Energy costs more.")).toBeTruthy()
  await click("2 clauses affected")
  expect(screen.queryByText("Energy costs more.")).toBeNull()
  expect(within(container.querySelector<HTMLElement>("[data-slot=redline-room-ripple]")!).getAllByRole("button").map((item) => item.textContent)).toEqual([
    "2Late · Uses “Unit Price”",
    "3Limit · 40,000 × €1.85?",
    "4Court",
  ])
  await click("1 not checked here")
  await click("Not linked")
  expect(hitClauses(container)).toEqual(["late1"])
  expect(screen.queryByRole("button", { name: /not checked/ })).toBeNull()
})

test("accepting an agent’s wording still waits for a person on the other side", async () => {
  render(<Live start={offered} />)
  await click("Accept theirs")
  expect(screen.getByText("3 of 4 agreed, 1 with Halden")).toBeTruthy()
})

test("typing lights up clauses before anything is sent", async () => {
  const sent = vi.fn()
  const { container } = render(<Live start={agreed} onAction={sent} />)
  expect(hitClauses(container)).toEqual([])
  await click("Reopen")
  const field = screen.getByLabelText("Your wording")
  fireEvent.change(field, { target: { value: "The price follows clause 9." } })
  expect(hitClauses(container)).toEqual(["late1", "limit1", "court2"])
  expect(screen.getByText("Clause 1 points to clause 9, which would not be there.")).toBeTruthy()
  expect(screen.getByText("Clause 2 uses “Unit Price”, and no clause would explain it.")).toBeTruthy()
  expect(sent).not.toHaveBeenCalled()
  fireEvent.change(field, { target: { value: dearer } })
  await click("Send to Halden")
  expect(sent).toHaveBeenCalledTimes(1)
  expect(screen.queryByLabelText("Your wording")).toBeNull()
  expect(screen.getByText("3 of 4 agreed, 1 with Halden")).toBeTruthy()
})

test("asks for another look when the wording changed while the person was typing", async () => {
  const sent = vi.fn()
  const { rerender } = render(<RedlineRoom room={offered} you="amin" onAction={sent} />)
  await click("Change")
  fireEvent.change(screen.getByLabelText("Your wording"), { target: { value: "The price is €1.90." } })
  rerender(<RedlineRoom room={run(offered, doing("price", "ruth", "propose", "The price is €2.00."))} you="amin" onAction={sent} />)
  expect(screen.getByText("Halden changed their wording while you were writing.")).toBeTruthy()
  expect(screen.queryByRole("button", { name: "Send to Halden" })).toBeNull()
  await click("I have read the new wording")
  expect((screen.getByLabelText("Your wording") as HTMLTextAreaElement).value).toBe("The price is €1.90.")
  await click("Send to Halden")
  expect(sent).toHaveBeenCalledTimes(1)
})

test("keeps what the person wrote when sending fails", async () => {
  render(<RedlineRoom room={agreed} you="amin" onAction={() => Promise.reject(new Error("offline"))} />)
  await click("Reopen")
  fireEvent.change(screen.getByLabelText("Your wording"), { target: { value: dearer } })
  await click("Send to Halden")
  expect(screen.getByRole("alert").textContent).toBe("That may not have arrived. Try again.")
  expect((screen.getByLabelText("Your wording") as HTMLTextAreaElement).value).toBe(dearer)
})

test("lists everything nobody checked, and goes there", async () => {
  const draft = move("late", "bot", "draft", "Late jars are free.", { doubt: "If they accept." })
  const { container } = render(<Live start={run(offered, { type: "move", move: draft })} />)
  await click("2 not checked")
  const rows = () => within(container.querySelector<HTMLElement>("[data-slot=redline-room-unchecked]")!)
  await act(async () => void fireEvent.click(rows().getByRole("button", { name: /If they accept/ })))
  expect(container.querySelector("[data-slot=redline-room-unchecked]")).toBeNull()
  expect(within(container.querySelector<HTMLElement>('[data-clause="late"]')!).getByText("If they accept.")).toBeTruthy()
  // Sending it doesn’t make it checked.
  await click("Send draft")
  expect(screen.getByRole("button", { name: /^2 not checked$/ })).toBeTruthy()
})

test("one clause is open at a time, and Escape closes from the inside out", async () => {
  const { container } = render(<Live start={offered} />)
  const open = () => [...container.querySelectorAll<HTMLElement>("[data-slot=redline-room-open]")].map((item) => item.closest<HTMLElement>("[data-clause]")!.dataset.clause)
  expect(open()).toEqual(["price"])
  await click("Late")
  expect(open()).toEqual(["late"])
  await click("What happened")
  const escape = () => fireEvent.keyDown(container.querySelector("[data-slot=redline-room]")!, { key: "Escape" })
  escape()
  expect(screen.getByRole("button", { name: "What happened" }).getAttribute("aria-expanded")).toBe("false")
  expect(open()).toEqual(["late"])
  escape()
  expect(open()).toEqual([])
  expect(hitClauses(container)).toEqual([])
})

test("adds a clause", async () => {
  render(<Live start={agreed} />)
  await click("Add a clause after 1")
  expect((screen.getByRole("button", { name: "Send to Halden" }) as HTMLButtonElement).disabled).toBe(true)
  fireEvent.change(screen.getByLabelText("Name of the new clause"), { target: { value: "Broken jars" } })
  fireEvent.change(screen.getByLabelText("Your wording"), { target: { value: "Halden replaces them." } })
  await click("Send to Halden")
  expect(screen.getByRole("button", { name: /^1A Broken jars\. With Halden/ })).toBeTruthy()
})

test("shows both sides, tracked changes, or what counts now", async () => {
  const { container } = render(<Live start={offered} />)
  const clause = () => within(container.querySelector<HTMLElement>('[data-clause="price"]')!)
  expect(container.querySelector("[data-slot=redline-room-fork]")!.textContent).toBe("Halden: €1.95. You: €1.85. ")
  await click("Changes")
  expect(clause().getByText("€1.85").tagName).toBe("DEL")
  expect(clause().getByText("€1.95").tagName).toBe("INS")
  await click("Current")
  expect(clause().getByText(price)).toBeTruthy()
})

test("only shows the contract without onAction", () => {
  render(<RedlineRoom room={offered} you="amin" />)
  expect(screen.queryByRole("button", { name: /Accept|^Change$|Reopen|Add a clause|Not linked/ })).toBeNull()
})

test("the demo plays the other side, and the new limit follows from the new price", async () => {
  vi.useFakeTimers()
  const { container } = render(<RedlineRoomDemo />)
  await click("Accept theirs")
  await act(async () => void (await vi.advanceTimersByTimeAsync(12000)))
  expect(screen.getByText("7 of 12 agreed, 1 with Halden Glass")).toBeTruthy()
  await click(/^10 Limit of liability\./)
  expect(container.querySelector("[data-slot=redline-room-open]")!.textContent).toContain("4€1.85 €1.95 … whole first 12 months of the")
  await click("Why")
  expect(screen.getByText("One year of jars is now 40,000 × €1.95 = €78,000.")).toBeTruthy()
  await click(/^\d not checked here$/)
  vi.useRealTimers()
  await waitFor(() => expect(screen.getByText(/Whether the limit was meant to be one year/)).toBeTruthy())
})
