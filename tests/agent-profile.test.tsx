import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { AgentProfile, type AgentProfileProps } from "@/registry/default/components/agent-profile"
import { isTooFree, openMistakes, rateRecord, sumRecords, type ProfileMistake } from "@/registry/default/lib/agent-profile"

afterEach(cleanup)

const record = (total: number, checked: number, corrected: number) => ({ total, checked, corrected })
const mistake = (id: string, state: ProfileMistake["state"], runs = 1): ProfileMistake => ({
  mistake: { id, label: `Mistake ${id}` },
  state,
  runs,
  runsSinceFix: 1,
})

function show(props: Partial<AgentProfileProps> = {}) {
  return render(
    <AgentProfile
      name="Support"
      purpose="Answers customers."
      owner="Lea"
      groups={[{ label: "Money", actions: [{ id: "refund", label: "Refund", limit: { default: 50, prefix: "€" } }] }]}
      rules={{ refund: { mode: "allow", limit: 50 } }}
      records={{ refund: record(20, 10, 1) }}
      access={[{ id: "orders", label: "Orders", level: "read" }]}
      periods={[{ from: "2026-12-01T12:00:00Z", ...record(20, 10, 1) }]}
      timeZone="UTC"
      {...props}
    />
  )
}

test("does not judge an agent on missing or few checks", () => {
  expect(rateRecord(undefined)).toBe("unknown")
  expect(rateRecord(record(0, 0, 0))).toBe("unused")
  expect(rateRecord(record(9, 0, 0))).toBe("unchecked")
  expect(rateRecord(record(9, 4, 4))).toBe("few")
  expect(rateRecord(record(9, 5, 1))).toBe("often")
  expect(rateRecord(record(9, 6, 1))).toBe("fine")
  expect(rateRecord(record(9, 5, 0), { oftenFrom: 0 })).toBe("fine")
})

test("impossible numbers never show more corrections than checks", () => {
  expect(sumRecords([record(5, 9, 12), record(NaN, 1, 1), record(3, -1, 0)])).toEqual(record(8, 5, 5))
})

test("only an agent that acts alone is called too free", () => {
  expect(isTooFree({ mode: "allow" }, "often")).toBe(true)
  expect(isTooFree({ mode: "ask" }, "often")).toBe(false)
  expect(isTooFree({ mode: "allow" }, "few")).toBe(false)
})

test("keeps only mistakes that need a person, most pressing first", () => {
  const list = [mistake("a", "holding"), mistake("b", "repeats", 3), mistake("c", "few"), mistake("d", "repeats", 9), mistake("e", "back")]
  expect(openMistakes(list).map((item) => item.mistake.id)).toEqual(["e", "d", "b"])
})

test("an action without a rule is listed under Never", () => {
  show({ rules: {} })
  within(screen.getByRole("list", { name: "Never" })).getByText("Refund")
  expect(screen.queryByRole("list", { name: "Alone" })).toBeNull()
})

test("points out an often corrected action and opens its permission", () => {
  const onOpenPermissions = vi.fn()
  const { unmount } = show({ records: { refund: record(20, 10, 4) }, onOpenPermissions })
  screen.getByText(/Often corrected, and still acts alone/)
  screen.getByText("Corrected 4 of 10 checked")
  fireEvent.click(screen.getByRole("button", { name: "Change permission: Refund" }))
  expect(onOpenPermissions).toHaveBeenLastCalledWith("refund")
  fireEvent.click(screen.getByRole("button", { name: "Permissions" }))
  expect(onOpenPermissions).toHaveBeenLastCalledWith()
  unmount()
  show({ records: { refund: record(20, 10, 4) }, rules: { refund: { mode: "ask" } } })
  expect(screen.queryByText(/still acts alone/)).toBeNull()
})

test("says what is not known instead of leaving it out", () => {
  show({ owner: undefined, records: {}, periods: undefined, access: [], lastChange: { at: "2026-12-01T12:00:00Z", text: "New rule.", checkedSince: 0 } })
  screen.getByText("Nobody is named")
  screen.getByText("Corrections not recorded")
  screen.getByText("No runs were recorded, so nobody can tell.")
  screen.getByText("No access was recorded. That does not mean it has none.")
  screen.getByText("Nobody has checked a run since.")
})

test("an action with nothing to correct shows no record", () => {
  show({ records: { refund: null } })
  expect(screen.queryByText("Corrections not recorded")).toBeNull()
})

test("says how much nobody checked", () => {
  const { unmount } = show({ periodLabel: "this month" })
  screen.getByText("Corrected in 1 of 10 checked runs")
  screen.getByText(/Nobody checked the other 10/)
  unmount()
  show({ periods: [{ from: 0, ...record(4, 0, 0) }], periodLabel: "this month" })
  screen.getByText("Nobody checked any of its 4 runs this month.")
})

test("access nobody could look up comes first", () => {
  show({ access: [{ id: "a", label: "Orders", level: "change", lastUsed: null }, { id: "b", label: "Carrier", level: "unknown" }] })
  const rows = within(screen.getByRole("region", { name: "What it can reach" })).getAllByRole("listitem")
  expect(rows[0]!.textContent).toContain("CarrierNot known")
  expect(rows[1]!.textContent).toContain("Never used")
})

test("each period can be read without seeing the chart", () => {
  show({
    periods: [
      { from: "2026-12-01T12:00:00Z", to: "2026-12-07T12:00:00Z", ...record(12, 9, 2) },
      { from: "2026-12-08T12:00:00Z", ...record(1, 1, 0) },
    ],
  })
  screen.getByRole("button", { name: "1 Dec to 7 Dec: 12 runs, 2 corrected, 3 not checked" })
  const last = screen.getByRole("button", { name: "8 Dec: 1 run, 0 corrected, 0 not checked" })
  screen.getByText("Checked, nothing to correct")
  fireEvent.focus(last)
  screen.getByText("8 Dec: 1 run, 0 corrected, 0 not checked")
  fireEvent.blur(last)
  screen.getByText("Checked, nothing to correct")
})

test("opens the log at the mistake a person picked", () => {
  const onOpenCorrections = vi.fn()
  show({ mistakes: [mistake("a", "back"), mistake("b", "few")], onOpenCorrections })
  expect(screen.queryByText("Mistake b")).toBeNull()
  fireEvent.click(screen.getByRole("button", { name: /Mistake a/ }))
  expect(onOpenCorrections).toHaveBeenCalledWith("a")
})
