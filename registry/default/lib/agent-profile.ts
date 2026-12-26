// The rules behind the agent profile. No React in here, so your server can use the same file.
// Anything that is missing counts as not known. It is never treated as zero or as fine.

import type { PermissionRule } from "@/registry/default/lib/agent-permissions"

export type DateValue = string | number | Date

/** How often something was done, and how often a person looked at it and had to correct it. */
export type TrackRecord = {
  total: number
  /** How many of them a person checked. */
  checked: number
  /** How many of the checked ones a person had to correct. Count each run once. */
  corrected: number
}

/** The runs in one stretch of time, such as a week. */
export type RecordPeriod = TrackRecord & { from: DateValue; to?: DateValue }

/** change: can also read. unknown: nobody could find out what it allows. none: worth saying that it can't see this. */
export type AccessLevel = "change" | "read" | "none" | "unknown"

export type AgentAccess = {
  id: string
  /** Such as "Orders" or "Support inbox". */
  label: string
  level: AccessLevel
  /** What is covered, or why it is not known. */
  detail?: string
  /** Personal data in there, such as "Names and addresses". */
  personalData?: string
  /** Null if it was never used. Leave it out if you don't know. */
  lastUsed?: DateValue | null
}

/**
 * A mistake people had to correct. Has the same shape as the results of `summarizeMistakes` from the corrections log,
 * so you can pass those in directly.
 */
export type ProfileMistake = {
  mistake: { id: string; label: string }
  state: "back" | "maybe-back" | "repeats" | "untested" | "holding" | "few"
  runs: number
  runsSinceFix: number
}

/** Keeps the numbers possible: never more checked than done, or more corrected than checked. */
export function cleanRecord({ total, checked, corrected }: TrackRecord): TrackRecord {
  const whole = (value: number) => (Number.isFinite(value) ? Math.max(0, value) : 0)
  const done = whole(total)
  const seen = Math.min(done, whole(checked))
  return { total: done, checked: seen, corrected: Math.min(seen, whole(corrected)) }
}

export function sumRecords(records: TrackRecord[]): TrackRecord {
  return records.map(cleanRecord).reduce(
    (sum, record) => ({
      total: sum.total + record.total,
      checked: sum.checked + record.checked,
      corrected: sum.corrected + record.corrected,
    }),
    { total: 0, checked: 0, corrected: 0 }
  )
}

/**
 * unknown: nothing was recorded. unused: not done in this time. unchecked: done, but nobody looked.
 * few: too few checks to tell. often: corrected often. fine: checked enough, and rarely corrected.
 */
export type RecordState = "unknown" | "unused" | "unchecked" | "few" | "often" | "fine"

export type RecordLimits = {
  /** From which share of the checked work it counts as corrected often. Defaults to 0.2, one in five. */
  oftenFrom?: number
  /** Below this many checks, nothing is said about how good the agent is. Defaults to 5. */
  minChecked?: number
}

export function rateRecord(record: TrackRecord | undefined, { oftenFrom = 0.2, minChecked = 5 }: RecordLimits = {}): RecordState {
  if (!record) return "unknown"
  const { total, checked, corrected } = cleanRecord(record)
  if (total === 0) return "unused"
  if (checked === 0) return "unchecked"
  if (checked < minChecked) return "few"
  return corrected > 0 && corrected / checked >= oftenFrom ? "often" : "fine"
}

/** True if the agent acts without a person, although people often have to correct it. */
export const isTooFree = (rule: PermissionRule | undefined, state: RecordState) => rule?.mode === "allow" && state === "often"

const mistakeOrder: ProfileMistake["state"][] = ["back", "maybe-back", "repeats", "untested"]

/** The mistakes that still need a person, most pressing first. */
export function openMistakes(mistakes: ProfileMistake[]) {
  return mistakes
    .filter((item) => mistakeOrder.includes(item.state))
    .sort((a, b) => mistakeOrder.indexOf(a.state) - mistakeOrder.indexOf(b.state) || b.runs - a.runs)
}
