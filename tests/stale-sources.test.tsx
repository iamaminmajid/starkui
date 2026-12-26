import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { useState } from "react"
import { afterEach, expect, test, vi } from "vitest"

import { SourcesProvider } from "@/registry/default/components/sources"
import { DatedAnswer, StaleSources, StaleSourcesProvider, type StaleSourcesProviderProps } from "@/registry/default/components/stale-sources"
import {
  acceptSource,
  comparePassages,
  duration,
  isAccepted,
  reviewSources,
  staleReasons,
  type AcceptedSources,
  type DatedSource,
} from "@/registry/default/lib/source-freshness"

afterEach(cleanup)

const now = new Date("2026-12-26T10:00:00Z")
const base: DatedSource = {
  id: "prices",
  title: "Price list",
  passage: "Up to 15 kg: €18.40 each.",
  readAt: "2026-12-22T09:00:00Z",
  updatedAt: "2026-10-01",
  latest: { status: "same", at: "2026-12-26T09:55:00Z" },
  usedFor: [{ text: "Each parcel costs €18.40." }],
}
const changed: DatedSource = {
  ...base,
  latest: { status: "changed", at: "2026-12-26T09:55:00Z", changedAt: "2026-12-24T09:00:00Z", passage: "Up to 15 kg: €21.90 each." },
}
const old: DatedSource = { ...base, id: "guide", title: "Customs guide", updatedAt: "2023-03-14", goodForDays: 365 }

test("only a look after the reading counts as a look", () => {
  expect(staleReasons(base, now)).toEqual([])
  expect(staleReasons({ ...base, latest: undefined }, now)).toEqual(["unknown"])
  expect(staleReasons({ ...base, latest: { status: "same", at: "2026-12-21T09:00:00Z" } }, now)).toEqual(["unknown"])
  expect(staleReasons({ ...base, latest: { status: "same", at: "not a date" } }, now)).toEqual(["unknown"])
  expect(staleReasons({ ...base, readAt: "" }, now)).toEqual(["unknown"])
  expect(staleReasons({ ...base, latest: { status: "failed", at: now, why: "No answer." } }, now)).toEqual(["unknown"])
})

test("a new version only matters if the words that were used changed, or nobody read it", () => {
  expect(staleReasons(changed, now)).toEqual(["changed"])
  const look = { status: "changed", at: now } as const
  expect(staleReasons({ ...base, latest: look }, now)).toEqual(["changed"])
  expect(staleReasons({ ...base, latest: { ...look, passage: "Up to 15 kg:\n €18.40  each. " } }, now)).toEqual([])
})

test("age counts from the last update, and a missing date is never treated as recent", () => {
  expect(staleReasons(old, now)).toEqual(["old"])
  expect(staleReasons({ ...old, goodForDays: undefined }, now)).toEqual([])
  expect(staleReasons({ ...old, updatedAt: undefined }, now)).toEqual(["undated"])
  expect(staleReasons({ ...old, latest: undefined }, now)).toEqual(["unknown", "old"])
  // The newest version still has the same words, so they are as recent as that version.
  expect(staleReasons({ ...old, latest: { status: "changed", at: now, changedAt: "2026-12-01", passage: old.passage } }, now)).toEqual([])
})

test("accepting only counts for what the person saw", () => {
  const accepted = acceptSource({}, changed, now)
  expect(isAccepted(accepted, changed, now)).toBe(true)
  expect(isAccepted(accepted, { ...changed, latest: { ...changed.latest!, at: now } }, now)).toBe(true)
  const again: DatedSource = { ...changed, latest: { status: "changed", at: now, changedAt: now, passage: "Up to 15 kg: €25.00 each." } }
  expect(isAccepted(accepted, again, now)).toBe(false)
  expect(isAccepted(accepted, { ...changed, usedFor: [{ text: "Shipping is cheap." }] }, now)).toBe(false)
  const review = reviewSources([changed, old, { ...base, id: "ok" }], accepted, now)
  expect([review.open, review.accepted, review.fine].map((list) => list.map((source) => source.id))).toEqual([["guide"], ["prices"], ["ok"]])
})

test("compares whole words", () => {
  expect(comparePassages("costs €18.40 each", "costs €21.90 each")).toEqual([
    { type: "same", text: "costs " },
    { type: "removed", text: "€18.40" },
    { type: "added", text: "€21.90" },
    { type: "same", text: " each" },
  ])
  const joined = comparePassages("a b c d", "a x y d")
  expect(joined.filter((part) => part.type !== "same").map((part) => part.text.trim())).toEqual(["b c", "x y"])
})

test("durations", () => {
  const day = 864e5
  expect([0, 5 * 60000, 3 * 36e5, day, 59 * day, 365 * day, 1383 * day].map(duration)).toEqual([
    "1 minute",
    "5 minutes",
    "3 hours",
    "1 day",
    "59 days",
    "11 months",
    "3 years",
  ])
})

type SetupProps = Partial<Omit<StaleSourcesProviderProps, "accepted" | "onAcceptedChange">> & { text?: string }

function Setup({ sources = [changed, old], text = "Costs €18.40. [[prices]] Fine. [[ok]]", ...props }: SetupProps) {
  const [accepted, setAccepted] = useState<AcceptedSources>({})
  return (
    <SourcesProvider sources={[...sources, { ...base, id: "ok", title: "Weights" }].map(({ id, title }) => ({ id, title, excerpt: "" }))}>
      <StaleSourcesProvider sources={sources} accepted={accepted} onAcceptedChange={setAccepted} now={now} {...props}>
        <DatedAnswer text={text} />
        <StaleSources />
      </StaleSourcesProvider>
    </SourcesProvider>
  )
}
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }))
const row = (title: string) => screen.getByRole("button", { name: new RegExp(`^${title}`) })

test("flags the claim, shows the change and opens the first warning", () => {
  render(<Setup />)
  expect(screen.getByText("Parts of this answer may be out of date")).toBeTruthy()
  expect(screen.getByRole("status").textContent).toContain("2 of 2 sources need you")
  expect(screen.getAllByRole("button", { name: /Show why/ }).length).toBe(1)
  expect(row("Price list").getAttribute("aria-expanded")).toBe("true")
  expect(document.querySelector("del")?.textContent).toContain("€18.40")
  expect(document.querySelector("ins")?.textContent).toContain("€21.90")
  press(/^Customs guide/)
  press(/Show why/)
  expect(row("Price list").getAttribute("aria-expanded")).toBe("true")
  expect(document.activeElement).toBe(row("Price list"))
})

test("accepting moves on to the next warning and can be undone", () => {
  render(<Setup />)
  press("The answer is still right: Price list")
  expect(row("Customs guide").getAttribute("aria-expanded")).toBe("true")
  expect(document.activeElement).toBe(row("Customs guide"))
  press("The answer is still right: Customs guide")
  expect(screen.getByText("You checked every warning")).toBeTruthy()
  expect(document.activeElement?.tagName).toBe("H2")
  press(/^Price list/)
  press("Undo: Price list")
  expect(screen.getByRole("status").textContent).toContain("1 of 2 sources needs you")
})

test("fixing a source asks the app, and says so when it didn't help or failed", async () => {
  const onResolve = vi.fn().mockResolvedValueOnce("Nothing newer found.").mockRejectedValueOnce(new Error("offline"))
  render(<Setup sources={[old]} onResolve={onResolve} />)
  expect(screen.getByText("Sources like this are only trusted for a year after an update.")).toBeTruthy()
  await act(async () => press("Find a newer source: Customs guide"))
  expect(onResolve).toHaveBeenCalledWith(old, "replace")
  expect(screen.getByRole("alert").textContent).toBe("Nothing newer found.")
  await act(async () => press("Find a newer source: Customs guide"))
  expect(screen.getByRole("alert").textContent).toContain("not confirmed")
  expect(screen.getByText("Parts of this answer may be out of date")).toBeTruthy()
})

test("a fixed source leaves the warnings and focus goes to the result", async () => {
  function App() {
    const [sources, setSources] = useState([changed])
    return <Setup sources={sources} onResolve={async () => setSources([base])} />
  }
  render(<App />)
  await act(async () => press("Update the answer: Price list"))
  expect(screen.getByText("The sources still say the same")).toBeTruthy()
  expect(document.activeElement?.tagName).toBe("H2")
  expect(screen.queryByRole("button", { name: /Show why/ })).toBeNull()
})

test("does not warn about sources that are still being looked at, and never says all is fine before that", () => {
  const waiting = { ...base, latest: undefined }
  const { rerender } = render(<Setup sources={[waiting, old]} checking />)
  expect(screen.getByRole("status").textContent).toBe("1 of 2 looked at")
  expect(screen.queryByText(/still say the same/)).toBeNull()
  expect(document.querySelectorAll("[data-slot=stale-source]").length).toBe(1)
  // The check ended without an answer for this one.
  rerender(<Setup sources={[waiting, old]} />)
  expect(document.querySelectorAll("[data-slot=stale-source]").length).toBe(2)
  expect(screen.getByText("Not yet")).toBeTruthy()
})

test("says what is missing", () => {
  const { rerender } = render(<Setup sources={[{ ...changed, usedFor: [], updatedAt: undefined }]} />)
  expect(screen.getByText(/Nobody recorded which parts/)).toBeTruthy()
  expect(screen.getByText("Not known")).toBeTruthy()
  rerender(<Setup sources={[]} />)
  expect(screen.getByText("This answer has no sources")).toBeTruthy()
})

test("lists the sources that still say the same, also when other parts changed", () => {
  const elsewhere: DatedSource = { ...base, latest: { status: "changed", at: now, changedAt: "2026-12-24", passage: base.passage } }
  render(<Setup sources={[elsewhere]} />)
  press(/1 source still says what the agent read/)
  expect(within(screen.getByRole("region", { name: /still say the same/ })).getByText(/Other parts of it changed/)).toBeTruthy()
})

test("locked keeps the warnings readable but takes the buttons away", () => {
  render(<Setup sources={[changed]} onResolve={async () => {}} locked />)
  expect(screen.getByText("Parts of this answer may be out of date")).toBeTruthy()
  expect(document.querySelector("ins")).toBeTruthy()
  expect(screen.queryByRole("button", { name: /Update the answer|still right/ })).toBeNull()
})
