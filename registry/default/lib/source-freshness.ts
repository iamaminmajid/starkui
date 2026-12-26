// The rules behind the stale source warning. No React in here, so your server can use the same file.
// Anything that is missing counts as not known. A source is never called current without a look at it after it was read.
import { diffArrays } from "diff"

/** What your app found when it looked at the source again. */
export type LatestLook = { at: string | Date } & (
  | { status: "same" }
  | {
      status: "changed"
      changedAt?: string | Date
      changedBy?: string
      /** What the passage says now. Leave it out if nobody has read the new version. */
      passage?: string
    }
  /** It was deleted, moved or withdrawn. `note` can say what is known about that. */
  | { status: "gone"; note?: string }
  /** It could not be opened. `why` is shown to the person. */
  | { status: "failed"; why: string }
)

/** A sentence in the answer that relies on the source. */
export type SourceUse = {
  text: string
  /** What the agent would write now. Shown as a suggestion, the answer itself doesn't change. */
  wouldSay?: string
}

export type DatedSource = {
  /** The same id as in your list of sources. */
  id: string
  title: string
  href?: string
  /** The exact words the agent relied on. */
  passage: string
  readAt: string | Date
  /** When the version the agent read was last updated. Leave it out if you don't know. */
  updatedAt?: string | Date
  /** How long this kind of source can be trusted after an update. Without it, age never leads to a warning. */
  goodForDays?: number
  /** Leave it out if nobody looked again after the agent read it. */
  latest?: LatestLook
  usedFor: SourceUse[]
}

/**
 * changed: the words the agent used are different now, or nobody read the new version. gone: it can't be found any more.
 * unknown: nobody could tell if it changed. old: past `goodForDays`. undated: it should have a date, but has none.
 */
export type StaleReason = "gone" | "changed" | "unknown" | "old" | "undated"

/** Which warnings a person has accepted, by source id. The value stands for exactly what they saw. */
export type AcceptedSources = Record<string, string>

const day = 24 * 60 * 60 * 1000

/** The time in milliseconds, or null if there is no usable date. */
export function timeOf(date: string | Date | undefined) {
  const time = date === undefined ? NaN : new Date(date).getTime()
  return Number.isNaN(time) ? null : time
}

const tidy = (text: string) => text.replace(/\s+/g, " ").trim()

/** The last look, but only if it happened after the agent read the source. An earlier look says nothing about later changes. */
export function validLook(source: DatedSource) {
  const read = timeOf(source.readAt)
  const looked = timeOf(source.latest?.at)
  return read !== null && looked !== null && looked >= read ? source.latest! : null
}

/** The source has a new version, but the words the agent used are still the same in it. */
export function changedElsewhere(source: DatedSource) {
  const look = validLook(source)
  return look?.status === "changed" && look.passage !== undefined && tidy(look.passage) === tidy(source.passage)
}

/** When the words the agent used were last known to be up to date. */
export function currentSince(source: DatedSource) {
  const look = validLook(source)
  const changed = look?.status === "changed" && changedElsewhere(source) ? timeOf(look.changedAt) : null
  return changed ?? timeOf(source.updatedAt)
}

/** Why a person should look at this source, most serious first. Empty when there is nothing to warn about. */
export function staleReasons(source: DatedSource, now: Date): StaleReason[] {
  const look = validLook(source)
  if (look?.status === "gone") return ["gone"]
  if (look?.status === "changed" && !changedElsewhere(source)) return ["changed"]

  const reasons: StaleReason[] = []
  if (!look || look.status === "failed") reasons.push("unknown")
  if (source.goodForDays !== undefined) {
    const since = currentSince(source)
    if (since === null) reasons.push("undated")
    else if (now.getTime() - since > source.goodForDays * day) reasons.push("old")
  }
  return reasons
}

/** Stands for what the person saw. If the source or the answer changes again, it is different and the warning comes back. */
function seenKey(source: DatedSource, now: Date) {
  const look = validLook(source)
  return JSON.stringify([
    staleReasons(source, now),
    tidy(source.passage),
    timeOf(source.updatedAt),
    look?.status === "changed" ? [timeOf(look.changedAt), look.passage === undefined ? null : tidy(look.passage)] : null,
    source.usedFor.map((use) => tidy(use.text)),
  ])
}

export const acceptSource = (accepted: AcceptedSources, source: DatedSource, now: Date): AcceptedSources => ({
  ...accepted,
  [source.id]: seenKey(source, now),
})

export function undoAccept(accepted: AcceptedSources, sourceId: string): AcceptedSources {
  const { [sourceId]: _, ...rest } = accepted
  return rest
}

export const isAccepted = (accepted: AcceptedSources, source: DatedSource, now: Date) =>
  accepted[source.id] === seenKey(source, now)

/** Splits the sources of an answer. Don't act on the answer while `open` has anything in it. */
export function reviewSources(sources: DatedSource[], accepted: AcceptedSources, now: Date) {
  const stale = sources.filter((source) => staleReasons(source, now).length > 0)
  return {
    /** Still needs a person. */
    open: stale.filter((source) => !isAccepted(accepted, source, now)),
    /** A person saw the warning and said the answer is still right. */
    accepted: stale.filter((source) => isAccepted(accepted, source, now)),
    fine: sources.filter((source) => !stale.includes(source)),
  }
}

export type PassagePart = { type: "same" | "removed" | "added"; text: string }

/** What changed between two versions of a passage. Compares whole words, so a price never falls apart into digits. */
export function comparePassages(before: string, after: string): PassagePart[] {
  const words = (text: string) => tidy(text).split(/(\s+)/)
  const parts: PassagePart[] = []
  let removed = ""
  let added = ""
  const flush = () => {
    if (removed.trim()) parts.push({ type: "removed", text: removed })
    if (added.trim()) parts.push({ type: "added", text: added })
    removed = added = ""
  }
  const pieces = diffArrays(words(before), words(after))
  pieces.forEach((piece, index) => {
    const text = piece.value.join("")
    if (piece.removed) removed += text
    else if (piece.added) added += text
    else if (!text.trim() && (removed || added) && index < pieces.length - 1) {
      // Two changes with only a space in between read as one.
      removed += text
      added += text
    } else {
      flush()
      parts.push({ type: "same", text })
    }
  })
  flush()
  return parts
}

/** A length of time in the largest unit that fits, such as "5 minutes", "12 days" or "3 years". */
export function duration(ms: number) {
  const unit = (amount: number, word: string) => `${amount} ${word}${amount === 1 ? "" : "s"}`
  const minutes = Math.floor(Math.max(0, ms) / 60000)
  if (minutes < 60) return unit(Math.max(1, minutes), "minute")
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return unit(hours, "hour")
  const days = Math.floor(hours / 24)
  if (days < 60) return unit(days, "day")
  if (days < 730) return unit(Math.floor(days / 30.44), "month")
  return unit(Math.floor(days / 365.25), "year")
}
