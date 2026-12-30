import { readFileSync } from "node:fs"
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { DecisionReceipt, type DecisionReceiptProps } from "@/registry/default/components/decision-receipt"
import {
  canonicalReceipt,
  checkSeal,
  decisionText,
  fingerprintReceipt,
  openEvidence,
  receiptFromRun,
  receiptGaps,
  receiptToText,
  type DecisionReceipt as Receipt,
} from "@/registry/default/lib/decision-receipt"
import registry from "../registry.json"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const receipt: Receipt = {
  id: "R-1",
  title: "Refund €84.00",
  agent: "Support",
  approval: { type: "person", name: "Lea", at: "2026-12-24T09:15:00Z" },
  reason: "Over the limit.",
  details: [{ label: "Amount", value: "€84.00", proposed: "€90.00" }],
  evidence: [
    { id: "email", text: "The lid is cracked.", source: { title: "Email", meta: "24 Dec", excerpt: "Cracked right through." }, opened: true },
    { id: "stock", text: "No replacement was sent.", source: { title: "Warehouse", excerpt: "No answer.", checked: false }, opened: false },
  ],
  outcome: "done",
  result: "Sent to the card.",
}
const later = [{ id: "1", evidenceId: "stock", text: "None was sent.", by: "Jonas", at: "2026-12-27T08:00:00Z" }]

const setup = (props: Partial<DecisionReceiptProps> = {}) => render(<DecisionReceipt receipt={receipt} timeZone="UTC" {...props} />)
const seal = (container: HTMLElement) => container.querySelector("[data-slot=decision-receipt-seal]")?.getAttribute("data-state")

/** The receipt is paper, so it brings its own light colors. They have to follow the theme when that changes. */
test("the paper has the same accent as the light theme", () => {
  const { light } = registry.items.find((item) => item.name === "tokens")!.cssVars!
  const code = readFileSync("registry/default/components/decision-receipt.tsx", "utf8")
  for (const name of ["attention", "attention-soft", "success"] as const) expect(code).toContain(`"--${name}": "${light![name]}"`)
})

test("lists everything the receipt can't prove", () => {
  expect(receiptGaps(receipt)).toEqual(["No replacement was sent."])
  expect(receiptGaps(receipt, later)).toEqual([])
  expect(receiptGaps({ ...receipt, approval: undefined, evidence: undefined, outcome: "unconfirmed" })).toEqual([
    "No approval was recorded",
    "No evidence was recorded",
    "Nobody knows if this worked",
  ])
  expect(receiptGaps({ ...receipt, approval: { type: "person", name: "Lea", at: "soon" }, evidence: [] })).toEqual([
    "The time of the decision was not recorded",
    "The agent showed no evidence",
  ])
})

test("evidence without a source is not checked", () => {
  expect(openEvidence({ ...receipt, evidence: [{ id: "a", text: "Trust me" }] })).toHaveLength(1)
})

test("never says a person approved when a rule did, or when they rejected", () => {
  expect(decisionText(receipt)).toBe("Approved by Lea")
  expect(decisionText({ ...receipt, outcome: "rejected" })).toBe("Rejected by Lea")
  expect(decisionText({ ...receipt, approval: { type: "rule", rule: "Up to €50" } })).toContain("not by a person")
  expect(decisionText({ ...receipt, approval: undefined })).toBe("No approval recorded")
})

test("the fingerprint ignores field order and date format, but no change", async () => {
  const mark = await fingerprintReceipt(receipt)
  expect(mark).toMatch(/^[0-9a-f]{64}$/)
  const reordered = Object.fromEntries(Object.entries(receipt).reverse()) as Receipt
  reordered.approval = { at: new Date("2026-12-24T09:15:00Z"), name: "Lea", type: "person" }
  expect(canonicalReceipt(reordered)).toBe(canonicalReceipt(receipt))
  expect(await checkSeal(JSON.parse(JSON.stringify(reordered)), mark.toUpperCase())).toBe("intact")
  expect(await checkSeal({ ...receipt, result: "Sent to the bank." }, mark)).toBe("changed")
  expect(await checkSeal({ ...receipt, evidence: [...receipt.evidence!].reverse() }, mark)).toBe("changed")
  expect(await checkSeal(receipt, " ")).toBe("none")
})

test("says when the browser can't compare the fingerprint", async () => {
  vi.stubGlobal("crypto", {})
  expect(await checkSeal(receipt, "abc")).toBe("unavailable")
})

test("warns when the receipt changes after it was recorded", async () => {
  const fingerprint = await fingerprintReceipt(receipt)
  const { container, rerender } = setup({ fingerprint })
  expect(seal(container)).toBe("checking")
  await waitFor(() => expect(seal(container)).toBe("intact"))
  expect(screen.queryByText(/Don’t rely/)).toBeNull()
  rerender(<DecisionReceipt receipt={{ ...receipt, title: "Refund €184.00" }} fingerprint={fingerprint} />)
  expect(seal(container)).toBe("checking")
  await waitFor(() => expect(seal(container)).toBe("changed"))
  expect(screen.getByText(/Don’t rely/)).toBeTruthy()
})

test("a missing fingerprint is not shown as fine", () => {
  const { container } = setup()
  expect(seal(container)).toBe("none")
  expect(screen.getByText(/a later change would not show/)).toBeTruthy()
})

test("does not count a missing approval twice", () => {
  setup({ receipt: { ...receipt, approval: undefined } })
  expect(screen.getByText("No approval recorded").parentElement?.textContent).toBe("No approval recorded, 1 more thing not checked or recorded")
  expect(screen.queryByText("What was approved")).toBeNull()
})

test("a later check keeps saying that it was not checked then", () => {
  const { rerender } = setup()
  expect(screen.getByText("1 not checked")).toBeTruthy()
  expect(screen.getByText(/1 thing not checked or recorded/)).toBeTruthy()
  rerender(<DecisionReceipt receipt={receipt} later={later} timeZone="UTC" />)
  expect(screen.queryByText("1 not checked")).toBeNull()
  expect(screen.getByRole("button", { name: "Not checked then" })).toBeTruthy()
  expect(screen.getByText(/Found out later by Jonas, 27 Dec 2026/)).toBeTruthy()
})

test("shows what the person opened, what they changed and the year and time zone", () => {
  setup()
  expect(screen.getByText("Opened before deciding")).toBeTruthy()
  expect(screen.getByText("Shown, but not opened before deciding")).toBeTruthy()
  expect(screen.getByText("The agent proposed €90.00")).toBeTruthy()
  expect(screen.getByText(/24 Dec 2026, 09:15 UTC/)).toBeTruthy()
})

test("copies the link and the whole text", async () => {
  const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("denied"))
  vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } })
  setup({ link: "https://example.com/r/1", later })
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Copy link" })))
  expect(writeText).toHaveBeenLastCalledWith("https://example.com/r/1")
  expect(screen.getByRole("button", { name: "Copied" })).toBeTruthy()
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Copy text" })))
  expect(writeText).toHaveBeenLastCalledWith(receiptToText(receipt, { later, seal: "none", timeZone: "UTC" }))
  expect(screen.getByRole("button", { name: "Couldn’t copy" })).toBeTruthy()
})

test("the text carries the gaps and the warning", () => {
  const text = receiptToText(receipt, { seal: "changed", fingerprint: "abc", timeZone: "UTC" })
  expect(text).toMatch(/^WARNING: This receipt was changed/)
  expect(text).toContain("NOT CHECKED OR NOT RECORDED\n- No replacement was sent.")
  expect(text).toContain("Approved by Lea, 24 Dec 2026, 09:15 UTC")
  expect(text).toContain("No replacement was sent. [NOT CHECKED THEN: Warehouse] No answer. Not opened before deciding.")
  expect(text).toContain("Amount: €84.00 (the agent proposed €90.00)")
  expect(text).toContain("Fingerprint (SHA-256): abc\nChanged after it was recorded.")
})

test("prints only the receipt, with every passage open, and cleans up", async () => {
  const print = vi.fn()
  vi.stubGlobal("print", print)
  setup()
  fireEvent.click(screen.getByRole("button", { name: "Print or save as PDF" }))
  expect(print).toHaveBeenCalledTimes(1)
  const paper = document.querySelector("body > [data-receipt-paper]")!
  expect(paper.querySelectorAll("button")).toHaveLength(0)
  expect(paper.querySelectorAll("[inert]")).toHaveLength(0)
  act(() => void window.dispatchEvent(new Event("afterprint")))
  expect(document.querySelector("[data-receipt-paper]")).toBeNull()
})

test("makes a receipt from a run and keeps its open points", () => {
  const run = {
    id: "r1",
    title: "Correct the VAT",
    agent: "Billing",
    startedAt: "2026-12-25T10:00:00Z",
    outcome: "done" as const,
    approval: { type: "person" as const, name: "Jonas", at: "2026-12-25T10:05:00Z" },
    openPoints: [{ id: "export", label: "Two invoices may be exported", detail: "The export could not be opened." }],
  }
  const made = receiptFromRun(run, { id: "R-7", evidence: [{ id: "law", text: "The rate is 19%.", source: { title: "Tax table" } }] })
  expect(made.id).toBe("R-7")
  expect(made.evidence?.map((item) => item.id)).toEqual(["law", "export"])
  expect(receiptGaps(made)).toEqual(["Two invoices may be exported"])
  expect(receiptFromRun({ ...run, openPoints: undefined }).evidence).toBeUndefined()
})
