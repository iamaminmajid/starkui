import { expect, test } from "vitest"

import {
  canCorrect,
  correctClaim,
  hasQuote,
  readClaims,
  settleClaim,
  undoClaim,
  whyUnchecked,
  type Claim,
  type ClaimSource,
} from "@/registry/default/lib/claims"

const sources: ClaimSource[] = [
  { id: "policy", title: "Refund policy" },
  { id: "stock", title: "Warehouse", checked: false },
]
const fine = [{ sourceId: "policy" }]
const claim = (text: string, rest: Partial<Claim> = {}): Claim => ({ id: text, text, verdict: "supported", evidence: fine, ...rest })
const read = (text: string, claims: Claim[], sourceTexts?: Record<string, string>) => readClaims({ text, claims }, { sources, sourceTexts })
const brief = (text: string, claims: Claim[], sourceTexts?: Record<string, string>) =>
  read(text, claims, sourceTexts).claims.map((item) => [text.slice(item.start, item.end), item.status, item.reason].filter(Boolean).join(" | "))

test("text the checker skipped is not checked", () => {
  expect(brief("We refund in full. It takes 5 days.", [claim("We refund in full.")])).toEqual([
    "We refund in full. | supported",
    "It takes 5 days | unchecked | skipped",
  ])
  expect(read("One thing. Another thing.", []).open).toHaveLength(2)
})

test("a skipped half of a sentence shows, small words between claims do not", () => {
  const halves = [claim("The lid was broken"), claim("Mira wrote one day later")]
  expect(brief("The lid was broken, and Mira wrote one day later.", halves)).toHaveLength(2)
  expect(brief("The lid was broken and cost €500.", [halves[0]!])[1]).toBe("and cost €500 | unchecked | skipped")
  expect(brief("It is not true at all that the lid was broken.", [claim("the lid was broken")])[0]).toContain("skipped")
})

test("words with nothing to check are left alone, and so are headings, code and table heads", () => {
  const text = "## Damage\n\nKind regards\n\n```\nconst days = 5\n```\n\n| Item | Price |\n|---|---:|\n| Lid | €84.00 |"
  expect(brief(text, [claim("Kind regards", { verdict: "no-claim" })])).toEqual(["Lid | €84.00 | unchecked | skipped"])
  expect(brief("## Refunds within 30 days", [])).toHaveLength(1)
})

test("finds claims through Markdown and source markers", () => {
  const text = "You get the **full €84.00** back [[policy]] within [14 days](https://example.com/30_days)."
  for (const words of ["You get the full €84.00 back within 14 days", text]) {
    const [found, ...rest] = read(text, [claim(words)]).claims
    expect(rest).toEqual([])
    expect(found!.cited).toEqual(["policy"])
  }
  expect(brief("- You’ll get it\n- [ ] Next *one*", [claim("You'll get it"), claim("Next one")])).toHaveLength(2)
})

test("never matches part of a number or word", () => {
  for (const [text, words] of [
    ["Within 1.14 days", "14 days"],
    ["It costs €84.50 now", "It costs €84"],
    ["It rose by 5% today", "It rose by 5"],
    ["We refunded -5 euros", "5 euros"],
    ["Unpaid orders", "paid orders"],
  ] as const) {
    const { missing, claims } = read(text, [claim(words)])
    expect(missing, text).toHaveLength(1)
    expect(claims.every((item) => item.status === "unchecked")).toBe(true)
  }
})

test("a changed sentence loses its verdict", () => {
  const claims = [claim("Tell us within 14 days.")]
  expect(read("Tell us within 14 days.", claims).open).toEqual([])
  const after = read("Tell us within 40 days.", claims)
  expect(after.open.map((item) => item.reason)).toEqual(["skipped"])
  expect(after.missing).toEqual(claims)
})

test("the same words twice need two claims", () => {
  expect(brief("It is free. Delivery: no. It is free.", [claim("It is free.")]).filter((line) => line.includes("supported"))).toHaveLength(1)
})

test("a verdict needs a source that was checked", () => {
  const reason = (rest: Partial<Claim>) => brief("It is free.", [claim("It is free.", rest)])[0]
  expect(reason({ evidence: [] })).toBe("It is free. | unchecked | no-source")
  expect(reason({ evidence: [{ sourceId: "made-up" }] })).toContain("no-source")
  expect(reason({ evidence: [{ sourceId: "stock" }] })).toContain("unchecked-source")
  expect(reason({ evidence: [{ sourceId: "stock" }, ...fine] })).toContain("supported")
  expect(reason({ verdict: "contradicted", evidence: [] })).toContain("no-source")
  expect(reason({ verdict: "unchecked" })).toContain("unsure")
})

test("with the source's text, an invented quote is caught", () => {
  const texts = { policy: "Damaged goods are refunded in full if reported within 14 days\nof delivery. Photos help." }
  const withQuote = (quote?: string) => read("It is free.", [claim("It is free.", { evidence: [{ sourceId: "policy", quote }] })], texts).claims[0]!
  expect(withQuote("within 14 days of delivery").status).toBe("supported")
  expect(withQuote("within 30 days of delivery").reason).toBe("wrong-quote")
  expect(whyUnchecked(withQuote("within 30 days"))).toContain("not in “Refund policy”")
  expect(withQuote().reason).toBe("no-quote")
  expect(hasQuote(texts.policy, "“Damaged goods … within 14 days”")).toBe(true)
  expect(hasQuote(texts.policy, "Photos help … Damaged goods")).toBe(false)
  expect(hasQuote(texts.policy, "within 1")).toBe(false)
  expect(hasQuote(texts.policy, "…")).toBe(false)
})

test("a correction changes only the claim's words and can be undone", () => {
  const text = "Wait 30 days. Tell us within **30 days** of delivery. [[policy]] Thanks."
  const claims = [
    claim("Tell us within 30 days of delivery.", { verdict: "contradicted", correction: { from: "30 days", to: "14 days" } }),
  ]
  const wrong = read(text, claims).claims.find((item) => item.status === "contradicted")!
  const next = correctClaim({ text, claims }, wrong, "Lea")
  expect(next.text).toBe("Wait 30 days. Tell us within **14 days** of delivery. [[policy]] Thanks.")
  expect(next.claims[0]!.settled).toMatchObject({ how: "corrected", by: "Lea" })
  expect(next.claims[0]).not.toHaveProperty("start")

  const fixed = readClaims(next, { sources }).claims.find((item) => item.status === "settled")!
  const back = undoClaim(next, fixed)
  expect(back.text).toBe(text)
  expect(readClaims(back, { sources }).claims.find((item) => item.id === wrong.id)!.status).toBe("contradicted")
})

test("offers no correction when it can't tell which words to change", () => {
  for (const from of ["31 days", "days", ""]) {
    const claims = [claim("30 days or 40 days.", { verdict: "contradicted", correction: { from, to: "14" } })]
    const [found] = read("30 days or 40 days.", claims).claims
    expect(canCorrect("30 days or 40 days.", found!)).toBe(false)
    expect(correctClaim({ text: "30 days or 40 days.", claims }, found!).text).toBe("30 days or 40 days.")
  }
})

test("a person can settle a skipped part, and an equal one stays open", () => {
  const text = "It is free. Yes. It is free."
  const check = settleClaim({ text, claims: [] }, read(text, []).claims[0]!, "Lea")
  const after = readClaims(check, { sources }).claims
  expect(after.map((item) => item.status)).toEqual(["settled", "unchecked", "unchecked"])
  expect(new Set(after.map((item) => item.id)).size).toBe(3)
})
