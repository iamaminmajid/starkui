import { useState } from "react"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test } from "vitest"

import { ClaimCheck, type ClaimCheckProps } from "@/registry/default/components/claim-check"
import { SourcesProvider, type Source } from "@/registry/default/components/sources"
import { StreamingAnswer, type HtmlNode } from "@/registry/default/components/streaming-answer"
import type { CheckedText, Claim } from "@/registry/default/lib/claims"

afterEach(cleanup)

const sources: Source[] = [
  { id: "policy", title: "Refund policy", meta: "Section 3", excerpt: "Reported within 14 days." },
  { id: "stock", title: "Warehouse", excerpt: "No answer", checked: false },
]
const text = "You get your money back. [[policy]] Tell us within **30 days** of delivery. [[policy]]\n\nIt takes 5 days. [[stock]]"
const claims: Claim[] = [
  { id: "money", text: "You get your money back.", verdict: "supported", evidence: [{ sourceId: "policy", quote: "refunded in full" }] },
  {
    id: "days",
    text: "Tell us within 30 days of delivery.",
    verdict: "contradicted",
    evidence: [{ sourceId: "policy", quote: "within 14 days of delivery" }],
    correction: { from: "30 days", to: "14 days" },
  },
]

function Checked({ start = { text, claims }, ...props }: Partial<ClaimCheckProps> & { start?: CheckedText }) {
  const [value, setValue] = useState(start)
  return (
    <SourcesProvider sources={sources}>
      <ClaimCheck person="Lea" onChange={setValue} {...value} {...props} />
    </SourcesProvider>
  )
}
const tags = (container: HTMLElement) => [...container.querySelectorAll("[data-slot=claim-tag]")].map((tag) => tag.getAttribute("aria-label"))
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }))
const note = () => document.querySelector<HTMLElement>("[data-slot=claim-note]")

test("every claim gets a tag in place of its source tags", () => {
  const { container } = render(<Checked />)
  expect(tags(container)).toEqual(["Backed up: Refund policy", "Contradicted", "Not checked"])
  expect(container.querySelector("[data-slot=source-tag]")).toBeNull()
  expect(container.querySelector("[data-slot=claim-summary]")!.textContent).toContain("1 contradicted1 not checked1 backed up")
})

test("a correction goes into the text, keeps focus and can be undone", () => {
  const { container } = render(<Checked />)
  press("Contradicted")
  expect(note()!.textContent).toContain("The text says 30 days. The source says 14 days.")
  press("Change to “14 days”")
  expect(container.textContent).toContain("within 14 days of delivery.")
  expect(tags(container)[1]).toBe("Corrected by Lea")
  expect(document.activeElement?.getAttribute("aria-label")).toBe("Corrected by Lea")
  press("Undo")
  expect(tags(container)[1]).toBe("Contradicted")
})

test("Review and Next walk through what is open, and nothing is left after deciding", () => {
  const { container } = render(<Checked />)
  press("Review 2")
  expect(document.activeElement?.getAttribute("aria-label")).toBe("Contradicted")
  press("Next")
  expect(note()!.textContent).toContain("said nothing about this")
  expect(note()!.textContent).toContain("The text itself points to Warehouse")
  press("I checked this")
  press("Next")
  press("Keep the text")
  expect(tags(container).slice(1)).toEqual(["Kept by Lea", "Checked by Lea"])
  expect(screen.queryByRole("button", { name: /Review|Next/ })).toBeNull()
})

test("clicking the words opens the claim, Escape closes it", () => {
  render(<Checked />)
  fireEvent.click(screen.getByText("money"))
  expect(note()!.getAttribute("aria-label")).toBe("Backed up")
  fireEvent.keyDown(within(note()!).getByRole("button", { name: "Close" }), { key: "Escape" })
  expect(note()).toBeNull()
})

test("nothing is called unchecked while the check is still running", () => {
  const { container, rerender } = render(<Checked start={{ text, claims: claims.slice(0, 1) }} checking />)
  expect(tags(container)).toEqual(["Backed up: Refund policy"])
  expect(container.textContent).toContain("Checking 1 of 3")
  press("Backed up: Refund policy")
  expect(screen.queryByRole("button", { name: /Keep|I checked/ })).toBeNull()
  rerender(<Checked checking={false} />)
  expect(tags(container)).toEqual(["Backed up: Refund policy", "Not checked", "Not checked"])
})

test("words stay on the page when verdicts arrive, so they don't fade in twice", () => {
  const show = (now: Claim[], checking: boolean) => (
    <SourcesProvider sources={sources}>
      <ClaimCheck text={text} claims={now} checking={checking} />
    </SourcesProvider>
  )
  const { container, rerender } = render(show([], true))
  const words = [...container.querySelectorAll(".animate-agent-word")]
  rerender(show(claims, false))
  expect(words.length).toBe(16)
  expect(words.filter((word) => !container.contains(word)).map((word) => word.textContent)).toEqual([])
})

test("works in lists, tables, links and code, and keeps notes out of paragraphs", () => {
  const long = [
    "# Costs 5 euros",
    "- one is *here*\n  - nested is here",
    "1. first\n\n   second part",
    "| Item | Price |\n|---|---|\n| Lid | €84.00 |",
    "> quoted words",
    "Read [the policy](https://example.com)",
    "Use `sku_1`",
  ].join("\n\n")
  const { container } = render(<Checked start={{ text: long, claims: [] }} />)
  const all = container.querySelectorAll<HTMLElement>("[data-slot=claim-tag]")
  expect(all).toHaveLength(9)
  for (const tag of all) {
    expect(tag.closest("a, code")).toBeNull()
    fireEvent.click(tag)
    expect(note()!.closest("p, table, a, span, h3")).toBeNull()
  }
})

test("read-only without onChange", () => {
  render(<Checked onChange={undefined} />)
  press("Contradicted")
  expect(screen.queryByRole("button", { name: /Change|Keep/ })).toBeNull()
})

test("claims whose words are gone are listed", () => {
  const { container } = render(<Checked start={{ text: "All new.", claims }} />)
  expect(container.querySelector("[data-slot=claim-missing]")!.textContent).toContain("Tell us within 30 days of delivery.")
})

test("StreamingAnswer tells decorate where every word is", () => {
  const long = "\n\n## A *b* c\n\nThe **big lid**, the [big](https://big.example) one. [[policy]] Yes\n\n- one `two` three\n\n| big | big |\n|---|---|\n| lid | lid |\n\nEnd"
  const wrong: string[] = []
  let words = 0
  const check = (node: HtmlNode, offset: number) => {
    if (node.tagName === "span" && node.data) {
      words++
      const word = node.children![0]!.value!
      if (long.slice(offset + node.data.start, offset + node.data.end) !== word) wrong.push(word)
    }
    node.children?.forEach((child) => check(child, offset))
  }
  render(
    <SourcesProvider sources={sources}>
      <StreamingAnswer text={long} decorate={check} />
    </SourcesProvider>
  )
  expect(words).toBe(18)
  expect(wrong).toEqual([])
})
