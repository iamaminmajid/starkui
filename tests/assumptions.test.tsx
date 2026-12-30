import { useState } from "react"
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { AssumedAnswer, AssumptionList, AssumptionsProvider } from "@/registry/default/components/assumptions"
import { SourcesProvider } from "@/registry/default/components/sources"
import {
  answerAssumption,
  assumptionStatus,
  compareAnswers,
  confirmAssumption,
  valuesToUse,
  type Assumption,
  type AssumptionAnswers,
} from "@/registry/default/lib/assumptions"

afterEach(cleanup)

const terms: Assumption = { id: "terms", label: "Pay after", value: "30", unit: "days", options: ["45", "60"], reason: "On your invoices." }
const sales: Assumption = { id: "sales", label: "Sales", value: "flat", options: ["up"] }

test("a value only counts as changed once the answer uses it", () => {
  const answers = answerAssumption(terms, {}, " 45 ")
  expect(answers.terms).toEqual({ value: "45", assumed: "30" })
  expect(assumptionStatus(terms, answers)).toBe("waiting")
  expect(assumptionStatus({ ...terms, value: "45" }, answers)).toBe("changed")
  expect(assumptionStatus(terms, {})).toBe("assumed")
  expect(assumptionStatus({ ...terms, id: "constructor" }, {})).toBe("assumed")
})

test("going back is not the same as checking", () => {
  const changed = answerAssumption(terms, {}, "45")
  const back = answerAssumption({ ...terms, value: "45" }, changed, "30")
  expect(assumptionStatus(terms, back)).toBe("assumed")
  expect(assumptionStatus(terms, confirmAssumption(terms, back))).toBe("confirmed")
  // The agent quietly uses something else later.
  expect(assumptionStatus({ ...terms, value: "14" }, confirmAssumption(terms, {}))).toBe("waiting")
})

test("sends every value, also the ones nobody touched", () => {
  expect(valuesToUse([terms, sales], answerAssumption(terms, {}, "45"))).toEqual({ terms: "45", sales: "flat" })
  // Not listed right now, but it can come back.
  expect(valuesToUse([sales], answerAssumption(terms, {}, "45"))).toEqual({ terms: "45", sales: "flat" })
})

test("compares answers and reports what nobody asked for", () => {
  const before = { assumptions: [terms, sales, { ...sales, id: "x", label: "X" }], results: [{ label: "Low", value: "9" }, { label: "Same", value: "1" }] }
  const after = {
    assumptions: [{ ...sales, value: "up" }, { ...sales, id: "new", label: "New one" }],
    results: [{ label: "Low", value: "4" }, { label: "Same", value: "1" }],
  }
  const update = compareAnswers(before, after, { terms: "45", sales: "flat", x: "flat" })
  expect(update.lost.map((item) => item.id)).toEqual(["terms"])
  expect(update.removed.map((item) => item.id)).toEqual(["x"])
  expect(update.added.map((item) => item.id)).toEqual(["new"])
  expect(update.moved).toMatchObject([{ before: "flat", after: "up" }])
  expect(update.results).toEqual([{ label: "Low", before: "9", after: "4" }])
})

type Call = { values: Record<string, string>; signal: AbortSignal; finish: (change?: (items: Assumption[]) => Assumption[]) => Promise<void>; fail: () => Promise<void> }

function setup({ locked, start = [terms, sales] }: { locked?: boolean; start?: Assumption[] } = {}) {
  const calls: Call[] = []
  function Demo() {
    const [assumptions, setAssumptions] = useState(start)
    const [answers, setAnswers] = useState<AssumptionAnswers>({})
    return (
      <SourcesProvider sources={[{ id: "bank", title: "Bank", excerpt: "" }]}>
        <AssumptionsProvider
          assumptions={assumptions}
          answers={answers}
          onAnswersChange={setAnswers}
          results={[{ label: "Low", value: assumptions[0]?.value ?? "" }]}
          locked={locked}
          checkValue={(value, { id }) => (id === "terms" && Number.isNaN(Number(value)) ? "Enter a number." : undefined)}
          onUpdate={(values, { signal }) =>
            new Promise<void>((resolve, reject) =>
              calls.push({
                values,
                signal,
                finish: (change) =>
                  act(async () => {
                    setAssumptions(change ?? ((all) => all.map((item) => ({ ...item, value: values[item.id] ?? item.value }))))
                    resolve()
                  }),
                fail: () => act(async () => reject(new Error("no"))),
              })
            )
          }
        >
          <AssumedAnswer text="Fine. [[assume:terms]] Cash. [[bank]] Gone. [[assume:nope]]" />
          <AssumptionList />
        </AssumptionsProvider>
      </SourcesProvider>
    )
  }
  render(<Demo />)
  return calls
}

const row = (name: RegExp) => screen.getByRole("button", { name })
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }))
const outdated = () => document.querySelector("[data-out-of-date]")
const changed = () => within(screen.getByRole("region", { name: "What changed" }))

test("changing one updates the answer and shows what that changed", async () => {
  const calls = setup()
  expect(screen.getByText("2 not checked")).toBeTruthy()
  fireEvent.click(row(/^Pay after/))
  press("45 days")
  expect(calls[0]!.values).toEqual({ terms: "45", sales: "flat" })
  expect(outdated()).toBeTruthy()
  expect(screen.getByText("Updating the answer", { selector: "li span" })).toBeTruthy()
  await calls[0]!.finish()
  expect(outdated()).toBeNull()
  expect(screen.getByText("You changed this from 30 days")).toBeTruthy()
  expect(screen.getByText("1 not checked")).toBeTruthy()
  expect(changed().getByText("Low").nextElementSibling!.textContent).toContain("45")
  expect(screen.getByRole("button", { name: "Set by you: Pay after 45 days" })).toBeTruthy()
})

test("undo makes the old answer again and leaves the value unchecked", async () => {
  const calls = setup()
  fireEvent.click(row(/^Pay after/))
  press("45 days")
  await calls[0]!.finish()
  press("Undo the change to Pay after")
  expect(calls[1]!.values.terms).toBe("30")
  await calls[1]!.finish()
  expect(screen.getByText("2 not checked")).toBeTruthy()
})

test("a second change stops the first and sends both", async () => {
  const calls = setup()
  fireEvent.click(row(/^Pay after/))
  press("45 days")
  fireEvent.click(row(/^Sales/))
  press("up")
  expect(calls[0]!.signal.aborted).toBe(true)
  expect(calls[1]!.values).toEqual({ terms: "45", sales: "up" })
  await calls[0]!.fail()
  expect(screen.queryByText(/No new answer/)).toBeNull()
  await calls[1]!.finish()
  expect(changed().getByText("Pay after")).toBeTruthy()
  expect(changed().getByText("Sales")).toBeTruthy()
})

test("picking the old value again stops the update, checking another one does not", async () => {
  const calls = setup()
  fireEvent.click(row(/^Pay after/))
  press("45 days")
  fireEvent.click(row(/^Sales/))
  press("flat is right")
  expect(calls).toHaveLength(1)
  expect(calls[0]!.signal.aborted).toBe(false)
  fireEvent.click(row(/^Pay after/))
  press("30 days")
  expect(calls).toHaveLength(1)
  expect(calls[0]!.signal.aborted).toBe(true)
  expect(outdated()).toBeNull()
  expect(screen.getByText("1 not checked")).toBeTruthy()
})

test("a failed update says the old answer is still there and can be tried again", async () => {
  const calls = setup()
  fireEvent.click(row(/^Pay after/))
  press("60 days")
  await calls[0]!.fail()
  expect(screen.getByText(/^Out of date\. Pay after: this still uses 30 days/)).toBeTruthy()
  expect(screen.getByText("No new answer came back. You still see the old one.")).toBeTruthy()
  press("Try again")
  expect(calls[1]!.values.terms).toBe("60")
  await calls[1]!.finish()
  expect(outdated()).toBeNull()
})

test("says so when the new answer ignored the person or dropped the value", async () => {
  const calls = setup()
  fireEvent.click(row(/^Pay after/))
  press("45 days")
  await calls[0]!.finish((all) => all)
  expect(screen.getByText("The new answer ignored your value.")).toBeTruthy()
  expect(outdated()).toBeTruthy()
  press("Try again")
  await calls[1]!.finish((all) => all.slice(1))
  expect(screen.getByText(/doesn’t say if it used your value for Pay after/)).toBeTruthy()
})

test("a new assumption is reported until it is checked", async () => {
  const calls = setup()
  fireEvent.click(row(/^Pay after/))
  press("45 days")
  await calls[0]!.finish((all) => [{ ...all[0]!, value: "45" }, { ...sales, id: "rate", label: "Rate", value: "32" }])
  expect(changed().getByText("No longer needed: Sales")).toBeTruthy()
  expect(changed().getByText("New, not checked:").parentElement!.textContent).toBe("New, not checked: Rate")
  fireEvent.click(row(/^Rate/))
  press("32 is right")
  expect(changed().queryByText(/New, not checked/)).toBeNull()
})

test("typed values are checked before they are sent", () => {
  const calls = setup()
  fireEvent.click(row(/^Pay after/))
  const field = screen.getByRole("textbox", { name: "Another value for Pay after" })
  fireEvent.change(field, { target: { value: "soon" } })
  fireEvent.submit(field)
  expect(screen.getByRole("alert").textContent).toBe("Enter a number.")
  expect(calls).toHaveLength(0)
  fireEvent.change(field, { target: { value: "21" } })
  fireEvent.submit(field)
  expect(calls[0]!.values.terms).toBe("21")
})

test("a tag opens its row, and unknown tags show nothing", () => {
  setup()
  press("Assumed, not checked: Pay after 30 days")
  const head = row(/^Pay after/)
  expect(head.getAttribute("aria-expanded")).toBe("true")
  expect(document.activeElement).toBe(head)
  expect(document.querySelectorAll("[data-slot=assumption-tag]")).toHaveLength(1)
  expect(screen.getByRole("button", { name: "Source: Bank" })).toBeTruthy()
})

test("confirming keeps focus on the row", () => {
  const calls = setup()
  fireEvent.click(row(/^Pay after/))
  press("30 days is right")
  expect(document.activeElement).toBe(row(/^Pay after/))
  expect(screen.getByText("You said this is right")).toBeTruthy()
  expect(calls).toHaveLength(0)
})

test("locked shows no controls, and an empty list makes no promise", () => {
  setup({ locked: true })
  fireEvent.click(row(/^Pay after/))
  expect(screen.queryByRole("button", { name: "45 days" })).toBeNull()
  cleanup()
  setup({ start: [] })
  expect(screen.getByText(/listed no assumptions/)).toBeTruthy()
})

test("leaving the page stops the update", () => {
  const calls = setup()
  fireEvent.click(row(/^Pay after/))
  press("45 days")
  const error = vi.spyOn(console, "error")
  cleanup()
  expect(calls[0]!.signal.aborted).toBe(true)
  expect(error).not.toHaveBeenCalled()
})
