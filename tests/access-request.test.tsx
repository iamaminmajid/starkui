import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import { AccessRequest, type AccessRequestProps } from "@/registry/default/components/access-request"
import {
  accessState,
  checkUse,
  createGrant,
  isAllowed,
  timeOptions,
  type AccessGrant,
  type AccessRequest as Request,
} from "@/registry/default/lib/access-request"

const start = new Date("2026-12-26T10:00:00Z")
const later = (minutes: number) => new Date(start.getTime() + minutes * 60_000).toISOString()

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(start)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const request: Request = {
  id: "r1",
  title: "Open the payments",
  agent: "Support",
  minutes: 60,
  parts: [
    { id: "see", label: "See payments", kind: "read", without: "I can’t check it.", unchecked: "if it opens only one customer." },
    { id: "card", label: "See the card", kind: "read" },
    { id: "cancel", label: "Cancel a charge", kind: "change", optional: true },
  ],
}
const grant: AccessGrant = { parts: ["see"], from: later(0), until: later(15), by: "Lea" }

const setup = (props: Partial<AccessRequestProps> = {}) => {
  const handlers = { onAllow: vi.fn(), onDeny: vi.fn(), onTakeBack: vi.fn() }
  const all = { request, timeZone: "UTC", uses: [], ...handlers, ...props }
  const view = render(<AccessRequest {...all} />)
  return {
    ...handlers,
    card: () => view.container.querySelector<HTMLElement>("[data-slot=access-request]")!,
    update: (next: Partial<AccessRequestProps>) => view.rerender(<AccessRequest {...all} {...next} />),
  }
}
const box = (name: string) => screen.getByRole<HTMLInputElement>("checkbox", { name })
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>("button", { name })
const press = (name: string | RegExp) => act(async () => void fireEvent.click(button(name)))
const fails = () => Promise.reject(new Error("offline"))

test("a grant never holds more than the agent asked for", () => {
  expect(createGrant(request, { parts: ["see", "admin"], minutes: 9999 }, start, "Lea")).toEqual({
    parts: ["see"],
    from: later(0),
    until: later(60),
    by: "Lea",
  })
  expect(createGrant(request, { parts: ["admin"], minutes: 5 }, start)).toBeNull()
  expect(createGrant(request, { parts: ["see"], minutes: NaN }, start)).toBeNull()
  expect(createGrant(request, { parts: ["see"], minutes: -5 }, start)).toBeNull()
  // A request without a usable time gets the shortest one.
  expect(createGrant({ ...request, minutes: Infinity }, { parts: ["see"], minutes: 60 }, start)!.until).toBe(later(5))
})

test("only shorter times than asked are offered", () => {
  expect(timeOptions(60)).toEqual([5, 15, 60])
  expect(timeOptions(1440)).toEqual([15, 60, 240, 1440])
  expect(timeOptions(3)).toEqual([3])
  expect(timeOptions(NaN)).toEqual([5])
})

test("every action needs an open grant for exactly that part", () => {
  expect(isAllowed(grant, "see", later(14))).toBe(true)
  expect(isAllowed(grant, "see", later(15))).toBe(false)
  expect(isAllowed(grant, "see", later(-1))).toBe(false)
  expect(isAllowed(grant, "card", later(1))).toBe(false)
  expect(isAllowed(null, "see", later(1))).toBe(false)
  expect(isAllowed({ ...grant, until: "soon" }, "see", later(1))).toBe(false)
  expect(isAllowed({ ...grant, ended: { at: later(2), reason: "person" } }, "see", later(1))).toBe(false)
})

test("time running out is not the same as being closed", () => {
  expect(accessState(grant, later(14))).toBe("active")
  expect(accessState(grant, later(15))).toBe("overdue")
  expect(accessState({ ...grant, ended: { at: later(15), reason: "time" } }, later(15))).toBe("ended")
})

test("finds what the agent did outside the grant", () => {
  const use = { id: "1", label: "x", partId: "see", at: later(5) }
  expect(checkUse(grant, use)).toBe("inside")
  expect(checkUse(grant, { ...use, partId: "card" })).toBe("outside")
  expect(checkUse(grant, { ...use, at: later(16) })).toBe("outside")
  expect(checkUse({ ...grant, ended: { at: later(4), reason: "person" } }, use)).toBe("outside")
  expect(checkUse(grant, { ...use, partId: undefined })).toBe("unknown")
  expect(checkUse(grant, { ...use, at: "?" })).toBe("unknown")
})

test("optional parts start off, and the person can allow less", async () => {
  const { onAllow } = setup()
  expect(box("See payments").checked).toBe(true)
  expect(box("Cancel a charge").checked).toBe(false)
  expect(screen.getByText(/if it opens only one customer/)).toBeTruthy()
  fireEvent.click(box("See the card"))
  fireEvent.click(screen.getByRole("radio", { name: "15 min" }))
  expect(screen.getByText(/Ends at 10:15/)).toBeTruthy()
  await press("Allow for 15 min")
  expect(onAllow).toHaveBeenCalledExactlyOnceWith({ parts: ["see"], minutes: 15 })
})

test("says what is lost without a part, and nothing can't be allowed", () => {
  setup()
  expect(screen.queryByText(/I can’t check it/)).toBeNull()
  fireEvent.click(box("See payments"))
  expect(screen.getByText(/I can’t check it/)).toBeTruthy()
  fireEvent.click(box("See the card"))
  expect(button(/^Allow/).disabled).toBe(true)
  expect(button("Don’t allow").disabled).toBe(false)
})

test("a new request starts over instead of keeping the old choice", () => {
  const { update } = setup()
  fireEvent.click(box("Cancel a charge"))
  update({ request: { ...request, id: "r2" } })
  expect(box("Cancel a charge").checked).toBe(false)
})

test("an unconfirmed yes says the access may be open, and so does a no after it", async () => {
  setup({ onAllow: fails, onDeny: fails })
  await press("Don’t allow")
  expect(screen.getAllByText(/may not have arrived/).length).toBeGreaterThan(0)
  await press(/^Allow/)
  expect(screen.getAllByText(/may already be open/).length).toBeGreaterThan(0)
  await press("Don’t allow")
  expect(screen.getAllByText(/may still be open/).length).toBeGreaterThan(0)
})

test("counts down, then says that nobody confirmed the end", async () => {
  const { card, onTakeBack } = setup({ grant })
  expect(screen.getByText("15 min left")).toBeTruthy()
  act(() => void vi.advanceTimersByTime(14.5 * 60_000))
  expect(screen.getByText("30 seconds left")).toBeTruthy()
  act(() => void vi.advanceTimersByTime(31_000))
  expect(card().dataset.status).toBe("overdue")
  expect(screen.getByText("Nobody confirmed that the access was closed.")).toBeTruthy()
  await press("Close it now")
  expect(onTakeBack).toHaveBeenCalledOnce()
})

test("taking back only counts once it is confirmed", async () => {
  const { card, update } = setup({ grant, onTakeBack: fails })
  await press("Take back")
  expect(card().dataset.status).toBe("active")
  expect(screen.getByText(/Support may still have access/)).toBeTruthy()
  update({ grant: { ...grant, ended: { at: later(3), reason: "person", by: "Lea" } } })
  expect(card().dataset.status).toBe("ended")
  expect(screen.getByText("Taken back by Lea at 10:03.")).toBeTruthy()
  expect(screen.queryByRole("button")).toBeNull()
})

test("an open grant wins over a no", () => {
  expect(setup({ grant, denied: true }).card().dataset.status).toBe("active")
})

test("shows what it did, and never hides what was outside", () => {
  const uses = Array.from({ length: 8 }, (_, index) => ({ id: String(index), at: later(1), label: `Step ${index}`, partId: index === 0 ? "card" : "see" }))
  const { update } = setup({ grant, uses })
  expect(screen.getByText("Step 0")).toBeTruthy()
  expect(screen.getByText("Outside what was allowed")).toBeTruthy()
  expect(screen.queryByText("Step 1")).toBeNull()
  fireEvent.click(button("Show 2 earlier"))
  expect(screen.getByText("Step 1")).toBeTruthy()
  update({ uses: undefined })
  expect(screen.getByText(/not recorded/)).toBeTruthy()
})

test("a closed access says what closing can't undo", () => {
  const ended = { ...grant, ended: { at: later(3), reason: "task" as const } }
  const { update } = setup({ grant: ended })
  expect(screen.getByText("It never used it.")).toBeTruthy()
  expect(screen.queryByText(/may still know/)).toBeNull()
  update({ uses: [{ id: "1", at: later(1), label: "Opened one", partId: "see" }] })
  expect(screen.getByText("The agent may still know what it read.")).toBeTruthy()
})
