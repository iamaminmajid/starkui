import { useState } from "react"
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import { UndoLog, type UndoLogProps } from "@/registry/default/components/undo-log"
import { byUrgency, canUndo, formatLeft, shareLeft, undoState, type LoggedAction } from "@/registry/default/lib/undo-log"

const now = new Date(2026, 11, 26, 14, 0).getTime()
const minute = 60_000

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(now)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const make = (id: string, extra: Partial<LoggedAction> = {}): LoggedAction => ({
  id,
  label: `Action ${id}`,
  at: now - minute,
  undo: { can: "yes", until: now + minute },
  restores: "The old value comes back.",
  stays: [],
  ...extra,
})

test("the chance to undo ends exactly at its time", () => {
  expect(undoState(make("a"), now + minute - 1)).toBe("open")
  expect(undoState(make("a"), now + minute)).toBe("ended")
  expect(canUndo(make("a"), now + minute)).toBe(false)
})

test("a time nobody can read is not shown as no limit", () => {
  expect(undoState(make("a", { undo: { can: "yes", until: "soon" } }), now)).toBe("unknown")
  expect(undoState(make("a", { undo: { can: "yes" } }), now)).toBe("open")
})

test("an undo without proof can be tried again, a proven one can't", () => {
  const undone = { at: now }
  expect(undoState(make("a", { undone }), now)).toBe("undone")
  expect(canUndo(make("a", { undone }), now)).toBe(false)
  expect(undoState(make("a", { undone: { ...undone, confirmed: false } }), now)).toBe("unconfirmed")
  expect(canUndo(make("a", { undone: { ...undone, confirmed: false } }), now)).toBe(true)
  expect(canUndo(make("a", { undone: { ...undone, confirmed: false } }), now + minute)).toBe(false)
})

test("time left is rounded down and never negative", () => {
  expect(formatLeft(59_999)).toBe("59s")
  expect(formatLeft(61_000)).toBe("1 min 1s")
  expect(formatLeft(59.9 * minute)).toBe("59 min")
  expect(formatLeft(125 * minute)).toBe("2 hr 5 min")
  expect(formatLeft(47 * 60 * minute)).toBe("1 day")
  expect(formatLeft(-5)).toBe("0s")
  expect(shareLeft(make("a"), now)).toBe(0.5)
  expect(shareLeft(make("a", { undo: { can: "yes" } }), now)).toBeNull()
})

test("what runs out first comes first", () => {
  const list = [
    make("free", { undo: { can: "yes" } }),
    make("event", { undo: { can: "yes", limit: "Until it ships" } }),
    make("late", { undo: { can: "yes", until: now + 9 * minute } }),
    make("soon"),
  ]
  expect(list.sort(byUrgency).map((action) => action.id)).toEqual(["soon", "late", "event", "free"])
})

const row = (id: string) => document.querySelector<HTMLElement>(`[data-action="${id}"]`)!
const group = (name: string) => screen.queryByRole("region", { name })
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }))
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

function Log({ start, onUndo, ...props }: Omit<UndoLogProps, "actions"> & { start: LoggedAction[] }) {
  const [actions, setActions] = useState(start)
  return (
    <UndoLog
      actions={actions}
      onUndo={
        onUndo &&
        (async (action) => {
          const result = await onUndo(action)
          if (!result) setActions((all) => all.map((item) => (item.id === action.id ? { ...item, undone: { at: Date.now(), by: "Lena" } } : item)))
          return result
        })
      }
      {...props}
    />
  )
}

test("shows what undoing does before it happens, then moves it to the others", async () => {
  const onUndo = vi.fn()
  render(<Log start={[make("a", { stays: ["Mira got an email."] })]} onUndo={onUndo} />)
  press("Undo: Action a")
  expect(within(row("a")).getByText("The old value comes back.")).toBeTruthy()
  expect(within(row("a")).getByText("Mira got an email.")).toBeTruthy()
  expect(onUndo).not.toHaveBeenCalled()

  press("Undo this")
  await pass(0)
  expect(onUndo).toHaveBeenCalledTimes(1)
  expect(screen.getByRole("status").textContent).toBe("Undone: Action a")
  await pass(2000)
  expect(within(group("Undone")!).getByText(/Undone by Lena/)).toBeTruthy()
  expect(document.activeElement).toBe(row("a"))
})

test("says so when nobody recorded what stays", () => {
  render(<Log start={[make("a", { stays: undefined, restores: undefined })]} onUndo={vi.fn()} />)
  press("Undo: Action a")
  expect(screen.getByText(/did not record what else/).firstElementChild!.className).toContain("text-attention")
  expect(screen.getByText(/Not recorded/).className).toContain("text-attention")
})

test("counts down, and moves an action once its time is over", async () => {
  render(<Log start={[make("a", { instead: "Send a correction." })]} onUndo={vi.fn()} />)
  expect(screen.getByText("1 min 0s left")).toBeTruthy()
  await pass(30_000)
  expect(screen.getByText("30s left")).toBeTruthy()
  await pass(30_000)
  expect(within(group("Can’t be undone")!).getByText(/Send a correction/)).toBeTruthy()
  expect(screen.queryByRole("button")).toBeNull()
})

test("keeps the row in place when the time runs out while someone is reading it", async () => {
  const onUndo = vi.fn()
  render(<Log start={[make("a")]} onUndo={onUndo} />)
  press("Undo: Action a")
  await pass(61_000)
  expect(group("Can still be undone")).toBeTruthy()
  expect(within(row("a")).getByText("The time ran out. Nothing was undone.")).toBeTruthy()
  expect(screen.queryByRole("button", { name: "Undo this" })).toBeNull()
  press("Close")
  expect(group("Can’t be undone")).toBeTruthy()
  expect(onUndo).not.toHaveBeenCalled()
})

test("does not start after the end, even if the screen is a moment behind", () => {
  const onUndo = vi.fn()
  render(<Log start={[make("a")]} onUndo={onUndo} />)
  press("Undo: Action a")
  vi.setSystemTime(now + minute)
  press("Undo this")
  expect(onUndo).not.toHaveBeenCalled()
})

test("a refusal is certain, an error is not", async () => {
  const onUndo = vi.fn(async (action: LoggedAction) => {
    if (action.id === "a") return { refused: "The parcel was packed." }
    throw new Error("offline")
  })
  render(<Log start={[make("a"), make("b")]} onUndo={onUndo} />)
  press("Undo: Action a")
  press("Undo this")
  await pass(0)
  expect(within(row("a")).getByText("Not undone. The parcel was packed.")).toBeTruthy()
  expect(within(row("a")).queryByRole("button", { name: "Try again" })).toBeNull()
  expect(within(row("a")).queryByText("The old value comes back.")).toBeNull()
  press("Close")
  expect(group("Can’t be undone")!.contains(row("a"))).toBe(true)

  press("Undo: Action b")
  press("Undo this")
  await pass(0)
  expect(within(row("b")).getByRole("button", { name: "Try again" })).toBeTruthy()
  press("Close")
  expect(group("Check these yourself")!.contains(row("b"))).toBe(true)
  expect(within(row("b")).getByText(/Not confirmed/)).toBeTruthy()
})

test("a second click while it is running does nothing", async () => {
  const onUndo = vi.fn(() => new Promise<void>(() => {}))
  render(<Log start={[make("a")]} onUndo={onUndo} />)
  press("Undo: Action a")
  const confirm = screen.getByRole("button", { name: "Undo this" })
  fireEvent.click(confirm)
  fireEvent.click(confirm)
  await pass(0)
  expect(onUndo).toHaveBeenCalledTimes(1)
  // It started in time, so the end of the time doesn't matter any more.
  await pass(2 * minute)
  expect(within(row("a")).getByText("Undoing")).toBeTruthy()
})

test("goes by the server's clock when the device is wrong", () => {
  render(<Log start={[make("a")]} serverTime={now + 45_000} onUndo={vi.fn()} />)
  expect(screen.getByText("15s left")).toBeTruthy()
})

test("shows doubts, unknown limits and unknown actions in blue", () => {
  render(
    <Log
      start={[
        make("a", { doubt: "Two house numbers.", undo: { can: "yes", limit: "Until it is packed" } }),
        make("b", { undo: { can: "unknown", reason: "The carrier doesn’t say." } }),
      ]}
      onUndo={vi.fn()}
    />
  )
  expect(within(row("a")).getByText("Exact time not known").className).toContain("text-attention")
  expect(within(row("a")).getByText("Not checked:").className).toContain("text-attention")
  expect(within(row("b")).getByText(/The carrier doesn’t say/).firstElementChild!.className).toContain("text-attention")
  expect(within(row("b")).queryByRole("button")).toBeNull()
})

test("without onUndo it only shows", () => {
  render(<Log start={[make("a")]} />)
  expect(screen.queryByRole("button")).toBeNull()
  expect(screen.getByText("1 min 0s left")).toBeTruthy()
})
