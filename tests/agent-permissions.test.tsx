import { useState } from "react"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { AgentPermissions, PermissionChanges, type PermissionGroup } from "@/registry/default/components/agent-permissions"
import { decide, findChanges, whyAsked, type PermissionRules } from "@/registry/default/lib/agent-permissions"

afterEach(cleanup)

const refund = { id: "refund", label: "Refund", limit: { default: 50, max: 1000, prefix: "€" } }
const plan = { id: "plan", label: "Change plan" }
const groups: PermissionGroup[] = [
  { label: "Money", actions: [refund, plan, { id: "delete", label: "Delete", locked: "Set by your company" }] },
]

test("decides, and picks the safer answer when something is unclear", () => {
  const rule = { mode: "allow", limit: 50 } as const
  expect(decide(rule, 50)).toBe("allow")
  expect(decide(rule, 50.01)).toBe("ask")
  expect(decide(rule)).toBe("ask")
  expect(decide(rule, NaN)).toBe("ask")
  expect(decide(rule, -5)).toBe("ask")
  expect(decide({ mode: "allow", limit: NaN }, 1)).toBe("ask")
  expect(decide({ mode: "allow" })).toBe("allow")
  expect(decide({ mode: "never", limit: 50 }, 1)).toBe("never")
  expect(decide(undefined, 1)).toBe("never")
  expect(decide({ mode: "typo" } as never, 1)).toBe("never")
})

test("explains why a person is asked", () => {
  expect(whyAsked(refund, { mode: "allow", limit: 50 }, 84)).toBe("€84 is over the limit of €50.")
  expect(whyAsked(plan, { mode: "ask" })).toBe("This always needs your OK.")
  expect(whyAsked(refund, { mode: "allow", limit: 100 }, 84)).toBeNull()
})

test("knows which changes give more freedom", () => {
  const check = (from: PermissionRules[string], to: PermissionRules[string]) =>
    findChanges([refund], { refund: from }, { refund: to }).map((change) => change.freer)
  expect(check({ mode: "ask" }, { mode: "allow", limit: 1 })).toEqual([true])
  expect(check({ mode: "allow", limit: 50 }, { mode: "allow", limit: 60 })).toEqual([true])
  expect(check({ mode: "allow", limit: 50 }, { mode: "allow" })).toEqual([true])
  expect(check({ mode: "allow", limit: 50 }, { mode: "allow", limit: 40 })).toEqual([false])
  expect(check({ mode: "ask", limit: 50 }, { mode: "ask", limit: 99 })).toEqual([])
})

function Screen({ onSave }: { onSave: (rules: PermissionRules) => Promise<void> }) {
  const [saved, setSaved] = useState<PermissionRules>({ refund: { mode: "ask" }, plan: { mode: "ask" } })
  const [rules, setRules] = useState(saved)
  return (
    <>
      <AgentPermissions groups={groups} rules={rules} onRulesChange={setRules} />
      <PermissionChanges
        groups={groups}
        saved={saved}
        rules={rules}
        onSave={async (next) => {
          await onSave(next)
          setSaved(next)
        }}
        onDiscard={() => setRules(saved)}
      />
    </>
  )
}
const pick = (group: string, name: string) =>
  fireEvent.click([...screen.getByRole("radiogroup", { name: group }).querySelectorAll("label")].find((l) => l.textContent === name)!)
const save = () => act(async () => void fireEvent.click(screen.getByRole("button", { name: "Save" })))

test("saves the rules shown, and keeps the changes if saving fails", async () => {
  const onSave = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(undefined)
  render(<Screen onSave={onSave} />)
  expect(screen.queryByRole("button", { name: "Save" })).toBeNull()

  pick("Refund", "Alone")
  const field = screen.getByLabelText<HTMLInputElement>("Limit for: Refund")
  expect(field.value).toBe("50")
  fireEvent.change(field, { target: { value: "120" } })
  screen.getByText("Alone, up to €120")

  await save()
  screen.getByText("Not saved. Try again.")
  await save()
  expect(onSave).toHaveBeenLastCalledWith({ refund: { mode: "allow", limit: 120 }, plan: { mode: "ask" } })
  screen.getByText("Saved")
})

test("an empty or too high limit is never used", () => {
  render(<Screen onSave={vi.fn()} />)
  pick("Refund", "Alone")
  const field = screen.getByLabelText<HTMLInputElement>("Limit for: Refund")
  for (const value of ["", "5000", "-1"]) {
    fireEvent.change(field, { target: { value } })
    screen.getByText("Alone, up to €50")
    expect(field.getAttribute("aria-invalid")).toBe("true")
  }
  fireEvent.blur(field)
  expect(field.value).toBe("50")
})

test("locked actions can't be changed, and going back leaves no change", () => {
  render(<Screen onSave={vi.fn()} />)
  expect(screen.queryByRole("radiogroup", { name: "Delete" })).toBeNull()
  pick("Change plan", "Alone")
  pick("Change plan", "Ask first")
  expect(screen.queryByRole("button", { name: "Save" })).toBeNull()
})
