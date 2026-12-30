import { useState } from "react"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test } from "vitest"

import { SpotCheck, type SpotCheckItem } from "@/registry/default/components/spot-check"
import { pickSample, sampleSizeFor, spotCheckResult, type SpotChecks, type SpotVerdict } from "@/registry/default/lib/spot-check"

afterEach(cleanup)

const ids = (count: number) => Array.from({ length: count }, (_, index) => `${index}`)
const mark = (counts: Partial<Record<SpotVerdict, number>>) => {
  const list = (Object.keys(counts) as SpotVerdict[]).flatMap((verdict) => Array<SpotVerdict>(counts[verdict]!).fill(verdict))
  return Object.fromEntries(list.map((verdict, index) => [`${index}`, { verdict }])) as SpotChecks
}

test("the same seed picks the same sample, without repeats", () => {
  const all = ids(500)
  const sample = pickSample(all, 60, "week-51")
  expect(pickSample(all, 60, "week-51")).toEqual(sample)
  expect(pickSample(all, 60, "week-52")).not.toEqual(sample)
  expect(new Set(sample).size).toBe(60)
  expect(all).toEqual(ids(500))
  expect(pickSample(all, 900, "a")).toHaveLength(500)
  expect(pickSample(all, NaN, "a")).toEqual([])
})

test("every item has the same chance of being picked", () => {
  const picked = Array<number>(20).fill(0)
  for (let seed = 0; seed < 8000; seed++) for (const index of pickSample([...picked.keys()], 5, `${seed}`)) picked[index]!++
  // Expected 2000 each, and 39 is one standard deviation.
  for (const count of picked) expect(Math.abs(count - 2000)).toBeLessThan(39 * 4.5)
})

test("matches published exact intervals when the sample is a tiny part of all", () => {
  // Clopper-Pearson for 0, 1, 2 and 10 wrong.
  for (const [wrong, size, low, high] of [[0, 60, 0, 0.0596], [1, 60, 0.0004, 0.0894], [2, 60, 0.0041, 0.1153], [10, 100, 0.049, 0.1762]] as const) {
    const result = spotCheckResult(ids(size), 10_000_000, mark({ wrong, right: size - wrong }))
    expect(result.fewest / result.total).toBeCloseTo(low, 3)
    expect(result.most / result.total).toBeCloseTo(high, 3)
    expect(result.rate).toBeCloseTo(wrong / size)
  }
})

test("the range holds the true number at least 95% of the time", () => {
  const [total, size] = [40, 12]
  const ways = (n: number, k: number): number => (k < 0 || k > n ? 0 : k === 0 ? 1 : (ways(n - 1, k - 1) * n) / k)
  const ranges = ids(size + 1).map((_, wrong) => spotCheckResult(ids(size), total, mark({ wrong, right: size - wrong })))
  for (let truth = 0; truth <= total; truth++) {
    const held = ranges.reduce(
      (sum, { fewest, most }, wrong) =>
        fewest <= truth && truth <= most ? sum + (ways(truth, wrong) * ways(total - truth, size - wrong)) / ways(total, size) : sum,
      0
    )
    expect(held).toBeGreaterThanOrEqual(0.95 - 1e-9)
  }
})

test("checking everything leaves no doubt", () => {
  expect(spotCheckResult(ids(20), 20, mark({ wrong: 3, right: 17 }))).toMatchObject({ fewest: 3, most: 3 })
  // A total that is too small can't be right.
  expect(spotCheckResult(ids(20), 5, mark({ right: 20 }))).toMatchObject({ total: 20, fewest: 0, most: 0 })
})

test("open and unsure items count both ways", () => {
  const result = spotCheckResult(ids(60), 1240, mark({ right: 50, wrong: 1, unsure: 2 }))
  expect(result).toMatchObject({ open: 7, unsure: 2, rate: 1 / 51 })
  expect(result.fewest).toBe(spotCheckResult(ids(60), 1240, mark({ right: 59, wrong: 1 })).fewest)
  expect(result.mostIfRight).toBe(spotCheckResult(ids(60), 1240, mark({ right: 59, wrong: 1 })).most)
  expect(result.most).toBe(spotCheckResult(ids(60), 1240, mark({ right: 50, wrong: 10 })).most)
  expect(spotCheckResult(ids(60), 1240)).toMatchObject({ rate: null, fewest: 0, most: 1240 })
  expect(spotCheckResult([], 1240, {}, 0.1)).toMatchObject({ fewest: 0, most: 1240, verdict: "unclear" })
})

test("compares with the limit only if the whole range is on one side", () => {
  const verdict = (counts: Parameters<typeof mark>[0]) => spotCheckResult(ids(60), 1240, mark(counts), 0.1).verdict
  expect(verdict({ right: 59, wrong: 1 })).toBe("below")
  expect(verdict({ right: 58, wrong: 2 })).toBe("unclear")
  expect(verdict({ right: 58, wrong: 1, unsure: 1 })).toBe("unclear")
  expect(verdict({ right: 45, wrong: 15 })).toBe("above")
  // Enough wrong ones settle it, whatever is still open.
  expect(verdict({ wrong: 15 })).toBe("above")
})

test("says how many to check", () => {
  expect(sampleSizeFor(10_000_000, 0.1)).toBe(36)
  expect(sampleSizeFor(20, 0.1)).toBeLessThanOrEqual(20)
  expect(sampleSizeFor(1000, 0.1, 0.1)).toBeNull()
  expect(sampleSizeFor(1_000_000, 0.1, 0.05)).toBeGreaterThan(100)
  expect(sampleSizeFor(1_000_000, 0.1, 0.3)).toBeLessThan(60)
})

const items: SpotCheckItem[] = [
  { id: "a", title: "Email A", input: "Where is my parcel?", output: "Delivery" },
  { id: "b", title: "Email B", output: "Refund", evidence: null },
  { id: "c", title: "Email C", output: "Damage" },
]

function Screen({ start = {}, ...props }: { start?: SpotChecks } & Partial<Parameters<typeof SpotCheck>[0]>) {
  const [checks, setChecks] = useState(start)
  return (
    <>
      <SpotCheck items={items} total={1240} noun={["email", "emails"]} checks={checks} onChecksChange={setChecks} {...props} />
      <output>{JSON.stringify(checks)}</output>
    </>
  )
}
const stored = () => JSON.parse(document.querySelector("output:not([role])")!.textContent!)
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }))
const title = () => screen.getByRole("article").querySelector("h3")

test("goes through the sample and moves on after Right", () => {
  render(<Screen />)
  screen.getByText("3 left to check")
  screen.getByText("3 of 1,240 emails, picked at random")
  press("Right")
  expect(stored()).toEqual({ a: { verdict: "right" } })
  expect(title()?.textContent).toBe("Email B")
  // Not a button, so a held Enter key can't check the next one.
  expect(document.activeElement).toBe(title())
  screen.getByText("Nothing. The agent left no evidence for this one.")
  screen.getByText(/The colored part comes from 2 not checked yet/)
})

test("stays for a note after Wrong, and Enter moves on", () => {
  render(<Screen />)
  press("Wrong")
  const note = screen.getByLabelText("What is wrong?")
  expect(document.activeElement).toBe(note)
  fireEvent.change(note, { target: { value: "It is a refund" } })
  fireEvent.keyDown(note, { key: "Enter", repeat: true })
  expect(title()?.textContent).toBe("Email A")
  fireEvent.keyDown(note, { key: "Enter" })
  expect(title()?.textContent).toBe("Email B")
  expect(stored()).toEqual({ a: { verdict: "wrong", note: "It is a refund" } })
  expect(within(screen.getByRole("region", { name: /^Wrong/ })).getByRole("button").textContent).toContain("It is a refund")
})

test("number keys work in the card, but not while typing", () => {
  render(<Screen />)
  fireEvent.keyDown(title()!, { key: "1", repeat: true })
  expect(stored()).toEqual({})
  fireEvent.keyDown(title()!, { key: "3" })
  expect(stored()).toEqual({ a: { verdict: "unsure" } })
  fireEvent.keyDown(screen.getByLabelText("What would you need to know?"), { key: "1" })
  expect(stored()).toEqual({ a: { verdict: "unsure" } })
})

test("ends with the result, and a check can be changed or taken back", () => {
  render(<Screen start={{ a: { verdict: "right" }, b: { verdict: "wrong", note: "Old" } }} />)
  expect(title()?.textContent).toBe("Email C")
  press("Right")
  expect(screen.queryByRole("article")).toBeNull()
  expect(document.activeElement?.textContent).toMatch(/are wrong$/)
  press(/Email B/)
  // Pressing the same one again takes it back.
  press("Wrong")
  expect(stored()).toEqual({ a: { verdict: "right" }, c: { verdict: "right" } })
  screen.getByText("1 left to check")
  press("Can’t tell")
  expect(stored().b).toEqual({ verdict: "unsure" })
})

test("stepping through does not steal the focus for the note", () => {
  render(<Screen start={{ b: { verdict: "wrong" } }} />)
  const next = screen.getByRole("button", { name: "Next in the sample" })
  next.focus()
  fireEvent.click(next)
  expect(title()?.textContent).toBe("Email B")
  expect(document.activeElement).toBe(next)
})

test("says when the limit can't be judged and how many would do", () => {
  const sample = ids(60).map((id) => ({ id, title: id, output: "" }))
  const { rerender } = render(<SpotCheck items={sample} total={1240} limit={0.1} checks={mark({ right: 58, wrong: 2 })} onChecksChange={() => {}} />)
  screen.getByText("Can’t tell if fewer than 10% are wrong")
  screen.getByText(/a new sample of about \d+ could tell/)
  rerender(<SpotCheck items={sample} total={1240} limit={0.1} checks={mark({ right: 59, wrong: 1 })} onChecksChange={() => {}} />)
  screen.getByText("Fewer than 10% are wrong")
})

test("locked shows the checks without a way to change them", () => {
  render(<Screen start={{ a: { verdict: "wrong", note: "Late" } }} locked />)
  expect(screen.queryByRole("article")).toBeNull()
  press(/Email A/)
  expect(within(screen.getByRole("article")).queryByRole("button", { name: "Right" })).toBeNull()
  fireEvent.keyDown(title()!, { key: "1" })
  expect(stored().a.verdict).toBe("wrong")
})
