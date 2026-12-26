import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { EvidenceMap, type EvidenceMapProps } from "@/registry/default/components/evidence-map"
import type { Claim } from "@/registry/default/lib/claims"
import { fallsWithout, findOrigin, readEvidence, type MapSource } from "@/registry/default/lib/evidence-map"

afterEach(cleanup)

const sources: MapSource[] = [
  { id: "offer", title: "Offer" },
  { id: "lab", title: "Lab test" },
  { id: "blog", title: "Blog", basedOn: "magazine" },
  { id: "magazine", title: "Magazine", basedOn: "brochure" },
  { id: "brochure", title: "Brochure" },
  { id: "certificate", title: "Certificate", checked: false },
]
const sourceTexts = {
  offer: "A lid costs 3 euros. We deliver 2,500 lids.",
  lab: "Bamboo is harder. It swells less.",
  blog: "It swells less!",
  magazine: "They say it swells less.",
  brochure: "It swells less.",
}
const text = "A lid costs 3 euros. Bamboo swells less. Bamboo is hard. It is safe for food. We get 4,000 lids. Nobody will notice."
const claim = (id: string, words: string, verdict: Claim["verdict"], ...evidence: [string, string?][]): Claim => ({
  id,
  text: words,
  verdict,
  evidence: evidence.map(([sourceId, quote]) => ({ sourceId, quote })),
})
const claims: Claim[] = [
  claim("price", "A lid costs 3 euros.", "supported", ["offer", "A lid costs 3 euros"]),
  claim("swell", "Bamboo swells less.", "supported", ["blog", "It swells less"], ["magazine", "it swells less"]),
  claim("hard", "Bamboo is hard.", "supported", ["lab", "Bamboo is harder"], ["brochure", "It swells less"], ["offer", "made up"]),
  claim("food", "It is safe for food.", "supported", ["certificate", "safe"]),
  claim("deliver", "We get 4,000 lids.", "contradicted", ["offer", "We deliver 2,500 lids"]),
]
const read = (list = claims, texts: Record<string, string> | undefined = sourceTexts) => readEvidence({ text, claims: list }, { sources, sourceTexts: texts })
const footings = (reading: ReturnType<typeof read>) => reading.claims.map((item) => item.footing)

const show = (props: Partial<EvidenceMapProps> = {}) =>
  render(<EvidenceMap text={text} claims={claims} sources={sources} sourceTexts={sourceTexts} {...props} />)
const claimButton = (words: string) => screen.getAllByRole("button").find((item) => item.dataset.slot === "evidence-claim" && item.textContent!.includes(words))!
const sourceButton = (words: string) => screen.getAllByRole("button").find((item) => item.dataset.slot === "evidence-source" && item.textContent!.includes(words))!
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }))
const details = () => document.querySelector<HTMLElement>("[data-slot=evidence-details]")

test("copies of the same source count once, and skipped text is a gap", () => {
  const reading = read()
  expect(footings(reading)).toEqual(["single", "single", "shared", "none", "against", "none"])
  expect(reading.claims[1]!.links).toHaveLength(1)
  expect(reading.claims[5]!.claim.reason).toBe("skipped")
})

test("a quote that is not in its source doesn't hold anything up", () => {
  const hard = read().claims[2]!
  expect(hard.links.find((link) => link.origin === "offer")!.kind).toBe("broken")
  expect(hard.links.find((link) => link.origin === "offer")!.passages[0]!.problem).toBe("wrong-quote")
})

test("one good quote is enough for a line, whatever order they come in", () => {
  for (const evidence of [[["blog", "It swells less"], ["magazine", "made up"]], [["magazine", "made up"], ["blog", "It swells less"]]] as [string, string][][]) {
    const [link] = read([claim("swell", "Bamboo swells less.", "supported", ...evidence)]).claims.find((item) => item.claim.id === "swell")!.links
    expect(link!.kind).toBe("holds")
    expect(link!.passages.filter((passage) => passage.problem)).toHaveLength(1)
  }
})

test("sources without a full text are named", () => {
  expect(read().notLookedUp).toEqual([])
  const { lab: _, ...rest } = sourceTexts
  expect(read(claims, rest).notLookedUp.map((source) => source.id)).toEqual(["lab"])
})

test("origins: names that are not in the list, and sources that point at each other", () => {
  const all: MapSource[] = [
    { id: "a", title: "A", basedOn: "Press release" },
    { id: "b", title: "B", basedOn: " press release " },
    { id: "c", title: "C", basedOn: "d" },
    { id: "d", title: "D", basedOn: "c" },
    { id: "e", title: "E", basedOn: "d" },
    { id: "f", title: "F", basedOn: "f" },
  ]
  expect(all.map((source) => findOrigin(source, all).key)).toEqual(["origin:press release", "origin:press release", "c", "c", "c", "f"])
})

test("without a source, only claims with nothing else fall", () => {
  const reading = read()
  expect(fallsWithout(reading, ["offer"])).toEqual(["price"])
  expect(fallsWithout(reading, ["brochure"])).toEqual(["swell"])
  expect(fallsWithout(reading, ["lab", "brochure"])).toEqual(["swell", "hard"])
  expect(fallsWithout(reading, [])).toEqual([])
})

test("a person's decision is not a gap, and a correction counts as backed up", () => {
  const settled = claims.map((item): Claim =>
    item.id === "deliver" ? { ...item, settled: { how: "corrected", by: "Lea" } } : item.id === "food" ? { ...item, settled: { how: "checked", by: "Lea" } } : item
  )
  const reading = read(settled)
  expect(footings(reading)).toEqual(["single", "single", "shared", "settled", "settled", "none"])
  expect(reading.claims[4]!.links[0]!.kind).toBe("holds")
})

test("draws one line for each independent source, and a loose end where nothing is", () => {
  const { container } = show()
  const kinds = [...container.querySelectorAll("[data-slot=evidence-line]")].map((line) => line.getAttribute("data-kind"))
  expect(kinds).toEqual(["holds", "holds", "holds", "holds", "broken", "broken", "against"])
  expect(container.querySelectorAll("[data-slot=evidence-gap]")).toHaveLength(1)
  expect(claimButton("costs").textContent).toContain("Only Offer")
  expect(claimButton("swells").textContent).toContain("2 sources, one origin")
  expect(claimButton("food").textContent).toContain("Certificate was not checked")
  expect(claimButton("notice").textContent).toContain("The checker skipped this")
  expect(screen.getByRole("group", { name: "Show only" }).textContent).toBe("1 contradicted2 with nothing behind them2 on a single source1 on several")
})

test("a claim opens its passages, and Escape goes back to it", () => {
  const onOpenClaim = vi.fn()
  show({ onOpenClaim })
  fireEvent.click(claimButton("swells"))
  expect(details()!.textContent).toContain("all of them go back to “Brochure”")
  expect(details()!.querySelectorAll("figure")).toHaveLength(2)
  press("Open the claim")
  expect(onOpenClaim).toHaveBeenCalledWith("swell")
  fireEvent.keyDown(details()!, { key: "Escape" })
  expect(details()).toBeNull()
  expect(document.activeElement).toBe(claimButton("swells"))
})

test("leaving a source out shows what falls, and it can be put back", () => {
  const { container } = show()
  fireEvent.click(sourceButton("Brochure"))
  press("See the answer without it")
  expect(details()).toBeNull()
  expect(container.textContent).toContain("Without Brochure, 1 more claim would have nothing behind it.")
  expect(claimButton("swells").textContent).toContain("Nothing left")
  expect(claimButton("is hard").textContent).toContain("Only Lab test left")
  expect(container.querySelectorAll("[data-slot=evidence-gap]")).toHaveLength(2)
  press("Put back")
  expect(claimButton("swells").textContent).toContain("one origin")
})

test("nothing is called a gap while the check is still running", () => {
  const { container, rerender } = show({ claims: claims.slice(0, 1), checking: true })
  expect(container.textContent).toContain("Checking 1 of 6 claims")
  expect(claimButton("notice").dataset.footing).toBe("waiting")
  expect(container.querySelector("[data-slot=evidence-gap]")).toBeNull()
  expect(container.textContent).not.toContain("nothing behind")
  rerender(<EvidenceMap text={text} claims={claims.slice(0, 1)} sources={sources} sourceTexts={sourceTexts} />)
  expect(claimButton("notice").dataset.footing).toBe("none")
})

test("says what the map leaves out", () => {
  const { container } = show({ claims: [...claims, claim("gone", "Old words.", "supported", ["lab"])], sourceTexts: undefined })
  expect(container.textContent).toContain("the words are not in the answer: “Old words.”")
  expect(container.textContent).toContain("Not checked: the quotes from Offer")
})

test("the lines never add to the height they are measured from, even when the page overrides the styles", () => {
  const style = document.head.appendChild(document.createElement("style"))
  style.textContent = "* { position: static }"
  // jsdom has no layout. As in a browser, the map is as tall as its text plus everything in it that takes up room.
  const height = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
    const lines = this.querySelector<SVGElement>(":scope > svg")
    return 500 + (lines && getComputedStyle(lines).position === "static" ? Number(lines.getAttribute("height")) : 0)
  })
  try {
    show()
    expect(sourceButton("Offer").closest("[data-spot]")!.closest("ul")!.parentElement!.querySelector(":scope > svg")!.getAttribute("height")).toBe("500")
  } finally {
    height.mockRestore()
    style.remove()
  }
})
