import { useState } from "react"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { CompareAttempts, type ComparedAttempt, type CompareAttemptsProps } from "@/registry/default/components/compare-attempts"
import { bestOn, breaksLimit, scaleOf, tradeOffs, uncheckedIn, type Measure } from "@/registry/default/lib/attempts"

afterEach(cleanup)

const km: Measure = { id: "km", label: "Driving", better: "less", format: (value) => `${value} km`, limit: 300 }
const kept: Measure = { id: "kept", label: "Promises kept", better: "more", format: (value) => `${value}`, limit: 5 }
const measures = [km, kept]
const a: ComparedAttempt = { id: "a", name: "Short", status: "done", values: { km: { value: 200 }, kept: { value: 6 } }, unchecked: ["The low bridge"] }
const b: ComparedAttempt = { id: "b", name: "Safe", status: "done", values: { km: { value: 260 }, kept: { value: 9 } }, detail: "All stops" }
const c: ComparedAttempt = { id: "c", name: "Split", status: "working", now: "Placing stop 3", values: { km: { value: 90 } } }

const setup = (props: Partial<CompareAttemptsProps> = {}) => {
  const onPick = vi.fn()
  function Test() {
    const [pickedId, setPickedId] = useState<string | null>(props.pickedId ?? null)
    return (
      <CompareAttempts
        task="Plan the route"
        attempts={[a, b]}
        measures={measures}
        {...props}
        pickedId={pickedId}
        onPick={(id) => {
          onPick(id)
          setPickedId(id)
        }}
      />
    )
  }
  const view = render(<Test />)
  return { onPick, status: () => view.container.querySelector("[data-slot=compare-attempts]")?.getAttribute("data-status") }
}
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>("button", { name })

test("finds the best in either direction, and marks ties", () => {
  expect(bestOn(km, [a, b])).toEqual(["a"])
  expect(bestOn(kept, [a, b])).toEqual(["b"])
  expect(bestOn(km, [a, { ...a, id: "a2" }, b])).toEqual(["a", "a2"])
})

test("unfinished, estimated and over-limit values are never the best", () => {
  expect(bestOn(km, [a, b, c])).toEqual(["a"])
  expect(bestOn(km, [{ ...a, values: { km: { value: 200, checked: false } } }, b])).toEqual(["b"])
  expect(bestOn(km, [{ ...a, values: { km: { value: 310 } } }, { ...b, values: { km: { value: 320 } } }])).toEqual([])
})

test("nothing is the best when there is nothing to compare or all are the same", () => {
  expect(bestOn(km, [a, c])).toEqual([])
  expect(bestOn(km, [a, { ...a, id: "a2" }])).toEqual([])
})

test("a limit works in both directions and allows the exact value", () => {
  expect([300, 301].map((value) => breaksLimit(km, value))).toEqual([false, true])
  expect([5, 4].map((value) => breaksLimit(kept, value))).toEqual([false, true])
})

test("bars share a scale that fits the limit and never divides by zero", () => {
  expect(scaleOf(km, [a, b])).toBe(300)
  expect(scaleOf({ ...km, limit: undefined }, [a, b])).toBe(260)
  expect(scaleOf({ ...km, limit: undefined }, [])).toBe(1)
})

test("compares with the strongest finished attempt and says when a number is an estimate", () => {
  const strong: ComparedAttempt = { ...b, id: "s", name: "Strong", values: { km: { value: 220, checked: false } } }
  const { gains, losses } = tradeOffs(a, [a, b, strong, c], measures)
  expect(gains).toMatchObject([{ measure: { id: "km" }, by: 20, direction: "less", than: { id: "s" }, estimate: true }])
  expect(losses).toMatchObject([{ measure: { id: "kept" }, by: 3, direction: "less", than: { id: "b" }, estimate: false }])
})

test("counts estimates as unchecked", () => {
  expect(uncheckedIn({ ...a, values: { km: { value: 1, checked: false } } }, measures)).toEqual(["The low bridge", "Driving is an estimate"])
})

test("shows what nobody checked before anything is selected", () => {
  const { status } = setup()
  expect(status()).toBe("ready")
  expect(screen.getByRole("status").textContent).toBe("Pick from 2 results")
  expect(screen.getByText("The low bridge")).toBeTruthy()
  expect(screen.getByText("Nothing reported")).toBeTruthy()
  expect(screen.queryByRole("button", { name: /^Use this/ })).toBeNull()
})

test("selecting shows gains and losses, picking and undoing keep the focus", () => {
  const { onPick, status } = setup()
  fireEvent.click(button("Short"))
  expect(onPick).not.toHaveBeenCalled()
  const verdict = within(screen.getByRole("group", { name: "Short" }))
  expect(verdict.getByText(/60 km less than Safe/)).toBeTruthy()
  expect(verdict.getByText(/3 less than Safe/)).toBeTruthy()
  expect(verdict.getByText(/The low bridge/)).toBeTruthy()
  fireEvent.click(button("Use this one"))
  expect(onPick).toHaveBeenLastCalledWith("a")
  expect(status()).toBe("picked")
  expect(document.activeElement).toBe(button("Undo"))
  expect(button("Safe").disabled).toBe(true)
  fireEvent.click(button("Undo"))
  expect(onPick).toHaveBeenLastCalledWith(null)
  expect(document.activeElement).toBe(button("Use this one"))
})

test("while one still works, picking says that it stops, and nothing is asked of the person", () => {
  const { status } = setup({ attempts: [a, b, c] })
  expect(status()).toBe("working")
  expect(screen.getByRole("status").textContent).toBe("Trying 3 ways, 2 finished")
  fireEvent.click(button("Short"))
  expect(button("Use this, stop the other")).toBeTruthy()
  expect(screen.getByText(/Split is still working, so this can change/)).toBeTruthy()
  fireEvent.click(button("Split"))
  expect(screen.queryByRole("button", { name: /^Use this/ })).toBeNull()
  expect(screen.getByText("Not known yet")).toBeTruthy()
})

test("stops one attempt and moves the focus to it", () => {
  const onStop = vi.fn()
  setup({ attempts: [a, c], onStop })
  expect(screen.queryByRole("button", { name: "Stop Short" })).toBeNull()
  fireEvent.click(button("Stop Split"))
  expect(onStop).toHaveBeenCalledWith("c")
  expect(document.activeElement).toBe(button("Split"))
})

test("a failed attempt gives its reason and can't be used", () => {
  const failed: ComparedAttempt = { ...c, status: "failed", reason: "The map did not load." }
  const { status } = setup({ attempts: [failed, { ...failed, id: "d", name: "Other" }] })
  expect(status()).toBe("failed")
  expect(screen.getByRole("status").textContent).toBe("No attempt finished")
  expect(screen.getAllByText(/The map did not load/)).toHaveLength(2)
  fireEvent.click(button("Split"))
  expect(screen.queryByRole("button", { name: /^Use this/ })).toBeNull()
})

test("warns about a broken limit where the person decides", () => {
  setup({ attempts: [{ ...a, values: { km: { value: 340 } } }, b] })
  fireEvent.click(button("Short"))
  expect(screen.getByText("Driving is over the limit:").parentElement?.textContent).toContain("340 km instead of 300 km")
  cleanup()
  setup({ attempts: [{ ...a, values: { kept: { value: 3 } } }, b] })
  fireEvent.click(button("Short"))
  expect(screen.getByText("Promises kept is below the minimum:")).toBeTruthy()
})

test("locked shows the pick without a way to change it, and the whole result still opens", () => {
  setup({ locked: true, pickedId: "b" })
  expect(screen.queryByRole("button", { name: "Undo" })).toBeNull()
  expect(screen.getByText("All stops").closest("[inert]")).toBeTruthy()
  fireEvent.click(button("Whole result"))
  expect(screen.getByText("All stops").closest("[inert]")).toBeNull()
})
