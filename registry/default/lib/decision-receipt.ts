// The rules behind the decision receipt. No React in here, so your server can use the same file.
// A receipt says what was known when the decision was made. Anything found out later is kept apart from it.

import type { PastRun, RunApproval, RunOutcome } from "@/registry/default/lib/run-history"

export type ReceiptDetail = {
  label: string
  /** What was approved, exactly as it was carried out. */
  value: string
  /** What the agent proposed, if the person changed it before approving. */
  proposed?: string
}

export type ReceiptEvidence = {
  id: string
  /** What the agent claimed, such as "The lid arrived cracked." */
  text: string
  /** Where it read this. Evidence without a source counts as not checked. */
  source?: {
    title: string
    /** Short extra, such as a date or "Section 3". */
    meta?: string
    /** The exact passage, or why it could not be checked. */
    excerpt?: string
    /** Set to false when the agent could not check this. */
    checked?: boolean
  }
  /** If the person opened this before deciding. Leave it out if you didn't record that. */
  opened?: boolean
}

/** Plain data, so your server can store it. */
export type DecisionReceipt = {
  /** The number people can refer to, such as "R-2041". */
  id: string
  title: string
  agent: string
  /** Who decided. Leave it out if nothing was recorded. The receipt then says so. */
  approval?: RunApproval
  /** Why a person was asked, such as "€84 is over the limit of €50." */
  reason?: string
  /** What the person wrote when deciding. */
  note?: string
  details?: ReceiptDetail[]
  /** Leave it out if it was not recorded. Use an empty list if the agent showed none. */
  evidence?: ReceiptEvidence[]
  outcome: RunOutcome
  /** What changed, or what went wrong. */
  result?: string
}

/** Something a person found out after the decision. It never changes the receipt itself. */
export type LaterCheck = {
  id: string
  /** The evidence this settles. */
  evidenceId?: string
  text: string
  by: string
  at?: string | Date
}

export type SealState =
  | "checking"
  /** Same as when it was recorded. */
  | "intact"
  /** Something in the receipt is different now. */
  | "changed"
  /** There is no fingerprint to compare with. */
  | "none"
  /** This browser can't compare it. Browsers only allow it on https and localhost. */
  | "unavailable"

export const wasChecked = (item: ReceiptEvidence) => item.source !== undefined && item.source.checked !== false

/** Evidence that was not checked at the time and that nobody has settled since. */
export function openEvidence(receipt: DecisionReceipt, later: LaterCheck[] = []) {
  return (receipt.evidence ?? []).filter((item) => !wasChecked(item) && !later.some((check) => check.evidenceId === item.id))
}

const parseDate = (at: string | Date | undefined) => {
  const date = at === undefined ? undefined : new Date(at)
  return date && !Number.isNaN(date.getTime()) ? date : undefined
}

/** Everything this receipt can't prove. Empty when nothing is missing. */
export function receiptGaps(receipt: DecisionReceipt, later: LaterCheck[] = []) {
  const { approval, evidence, outcome } = receipt
  const gaps: string[] = []
  if (!approval) gaps.push("No approval was recorded")
  if (approval?.type === "person" && !parseDate(approval.at)) gaps.push("The time of the decision was not recorded")
  if (!evidence) gaps.push("No evidence was recorded")
  if (evidence?.length === 0) gaps.push("The agent showed no evidence")
  if (outcome === "unconfirmed") gaps.push("Nobody knows if this worked")
  return [...gaps, ...openEvidence(receipt, later).map((item) => item.text)]
}

/** Such as "Approved by Lea Brandt". */
export function decisionText({ approval, outcome }: DecisionReceipt) {
  if (!approval) return "No approval recorded"
  if (approval.type === "person") return `${outcome === "rejected" ? "Rejected" : "Approved"} by ${approval.name}`
  if (approval.type === "rule") return outcome === "rejected" ? "Rejected by a rule" : "Allowed by a rule, not by a person"
  return "No approval needed"
}

/** Only says "approved" if a person did. */
export function detailsTitle({ approval, outcome }: DecisionReceipt) {
  if (outcome === "rejected") return "What the agent wanted to do"
  return approval?.type === "person" ? "What was approved" : "The action"
}

export const outcomeText: Record<RunOutcome, string> = {
  done: "Done",
  failed: "Failed",
  rejected: "Not carried out",
  stopped: "Stopped",
  unconfirmed: "Not confirmed",
}

export const sealText: Record<SealState, string> = {
  checking: "Comparing with the record",
  intact: "Unchanged since it was recorded",
  changed: "Changed after it was recorded",
  none: "No fingerprint, so a later change would not show",
  unavailable: "Could not be compared in this browser",
}

/** A date with year and time zone, because people in other places read the receipt too. */
export function formatMoment(at: string | Date | undefined, timeZone?: string) {
  const date = parseDate(at)
  if (!date) return null
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(date)
}

/** Makes a receipt from a run in the run history. Points the agent could not check become unchecked evidence. */
export function receiptFromRun(run: PastRun, extra: Partial<DecisionReceipt> = {}): DecisionReceipt {
  const { id, title, agent, approval, outcome, result, openPoints } = run
  const open = openPoints?.map(
    (point): ReceiptEvidence => ({
      id: point.id,
      text: point.label,
      ...(point.detail && { source: { title: "Not checked", excerpt: point.detail, checked: false } }),
    })
  )
  const evidence = extra.evidence || open ? [...(extra.evidence ?? []), ...(open ?? [])] : undefined
  return { id, title, agent, approval, outcome, result, ...extra, evidence }
}

const sortKeys = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(sortKeys)
  if (value === null || typeof value !== "object" || value instanceof Date) return value
  return Object.fromEntries(
    Object.entries(value)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([key, entry]) => [key, sortKeys(entry)])
  )
}

/** The same receipt always gives the same text, whatever the order of its fields or the way its time is written. */
export function canonicalReceipt(receipt: DecisionReceipt) {
  const { approval } = receipt
  const at = approval?.type === "person" ? parseDate(approval.at) : undefined
  return JSON.stringify(sortKeys(at ? { ...receipt, approval: { ...approval, at: at.toISOString() } } : receipt))
}

/** SHA-256 of the receipt. Make it on your server when the decision is recorded, and store it apart from the receipt. */
export async function fingerprintReceipt(receipt: DecisionReceipt) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonicalReceipt(receipt)))
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("")
}

export async function checkSeal(receipt: DecisionReceipt, fingerprint: string | undefined): Promise<SealState> {
  if (!fingerprint?.trim()) return "none"
  try {
    return (await fingerprintReceipt(receipt)) === fingerprint.trim().toLowerCase() ? "intact" : "changed"
  } catch {
    return "unavailable"
  }
}

export type ReceiptTextOptions = { later?: LaterCheck[]; fingerprint?: string; seal?: SealState; timeZone?: string }

/** The whole receipt as plain text, for an email or a ticket. */
export function receiptToText(receipt: DecisionReceipt, { later = [], fingerprint, seal, timeZone }: ReceiptTextOptions = {}) {
  const { approval, evidence, details = [] } = receipt
  const section = (title: string, lines: string[]) => [title, ...lines.map((line) => `- ${line}`)].join("\n")
  const gaps = receiptGaps(receipt, later)
  const when = approval?.type === "person" && (formatMoment(approval.at, timeZone) ?? "time not recorded")

  return [
    seal === "changed" && "WARNING: This receipt was changed after it was recorded.",
    [
      `Receipt ${receipt.id}: ${receipt.title}`,
      [decisionText(receipt), when].filter(Boolean).join(", "),
      approval?.type === "rule" && `Rule: ${approval.rule}`,
      approval?.type === "none" && `Why not: ${approval.reason}`,
      `Agent: ${receipt.agent}`,
      receipt.reason && `Why a person was asked: ${receipt.reason}`,
      receipt.note && `Their note: ${receipt.note}`,
      `Result: ${[outcomeText[receipt.outcome], receipt.result].filter(Boolean).join(". ")}`,
    ]
      .filter(Boolean)
      .join("\n"),
    gaps.length > 0 && section("NOT CHECKED OR NOT RECORDED", gaps),
    details.length > 0 &&
      section(
        detailsTitle(receipt),
        details.map(({ label, value, proposed }) => `${label}: ${value}${proposed === undefined ? "" : ` (the agent proposed ${proposed})`}`)
      ),
    evidence &&
      evidence.length > 0 &&
      section(
        "Evidence at the time",
        evidence.map((item) => {
          const from = [item.source?.title, item.source?.meta].filter(Boolean).join(", ")
          const tag = [!wasChecked(item) && "NOT CHECKED THEN", from].filter(Boolean).join(": ")
          const opened = item.opened === undefined ? "" : item.opened ? " Opened before deciding." : " Not opened before deciding."
          return `${item.text} [${tag}]${item.source?.excerpt ? ` ${item.source.excerpt}` : ""}${opened}`
        })
      ),
    later.length > 0 &&
      section(
        "Found out later",
        later.map((check) => `${check.text} (${[check.by, formatMoment(check.at, timeZone) ?? "time not recorded"].join(", ")})`)
      ),
    [fingerprint?.trim() && `Fingerprint (SHA-256): ${fingerprint.trim()}`, seal && seal !== "checking" && `${sealText[seal]}.`]
      .filter(Boolean)
      .join("\n"),
  ]
    .filter(Boolean)
    .join("\n\n")
}
