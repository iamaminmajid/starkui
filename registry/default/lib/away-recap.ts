// The rules behind the away recap. No React in here, so your server can use the same file.
// A recap that leaves something out without saying so is worse than none. What is missing or unclear is shown.

/**
 * needs-you: it waits for a person. done: it worked. failed: it did not.
 * unconfirmed: the agent acted, but nobody knows if it worked. That needs a person too.
 */
export type RecapOutcome = "needs-you" | "unconfirmed" | "failed" | "done"

export type RecapItem = {
  id: string
  title: string
  /** Who did it, such as "Billing". */
  agent?: string
  outcome: RecapOutcome
  /** When it ended, or when it started to wait for a person. */
  at?: string | Date
  /** What changed, what went wrong or what the person has to decide. One sentence. */
  result?: string
  /** What the agent could not check. An empty list means it checked everything. */
  unchecked: string[]
  /** When an answer is needed. Only for things that need a person. */
  deadline?: string | Date
}

/** A time in which nothing was recorded, for example because the server was down. */
export type RecapGap = {
  from: string | Date
  /** Leave it out if it still goes on. */
  to?: string | Date
  /** Why, such as "The server was restarting." */
  reason?: string
}

/** Reads a date. Broken and missing dates are both "not known". */
export function toDate(value: string | Date | undefined | null) {
  if (value === undefined || value === null) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

const needsPerson = (item: RecapItem) => item.outcome === "needs-you" || item.outcome === "unconfirmed"

/** What is still open on an item. Work that doesn't say what it checked is not treated as checked. */
export function uncheckedPoints(item: RecapItem): string[] {
  if (Array.isArray(item.unchecked)) return item.unchecked
  return item.outcome === "done" ? ["The agent did not say what it checked"] : []
}

export type DeadlineState = "passed" | "ahead" | "unclear"

export function deadlineState(item: RecapItem, now: Date): DeadlineState | null {
  if (item.deadline === undefined || item.outcome !== "needs-you") return null
  const date = toDate(item.deadline)
  if (!date) return "unclear"
  return date <= now ? "passed" : "ahead"
}

export type Recap = {
  /** By deadline, then the longest wait first. Includes what already waited before the person left. */
  needsYou: RecapItem[]
  failed: RecapItem[]
  /** Done, but the agent could not check everything. */
  doneUnchecked: RecapItem[]
  /** Done, with nothing left open. */
  done: RecapItem[]
}

/**
 * Sorts out what happened since the person left. Older items are dropped, unless they still need a person.
 * Items without a readable time stay, because nobody can tell if the person saw them.
 */
export function buildRecap(items: RecapItem[], since: Date | null, now: Date): Recap {
  const time = (item: RecapItem) => toDate(item.at)?.getTime()
  const kept = items.filter((item) => needsPerson(item) || !since || (time(item) ?? Infinity) >= since.getTime())

  const due = (item: RecapItem) => {
    const state = deadlineState(item, now)
    return state === null ? Infinity : state === "unclear" ? now.getTime() : toDate(item.deadline)!.getTime()
  }
  const compare = (a: number, b: number) => (a === b ? 0 : a < b ? -1 : 1)
  const newestFirst = (a: RecapItem, b: RecapItem) => compare(time(b) ?? Infinity, time(a) ?? Infinity)

  const done = kept.filter((item) => item.outcome === "done").sort(newestFirst)
  return {
    needsYou: kept.filter(needsPerson).sort((a, b) => compare(due(a), due(b)) || compare(time(a) ?? 0, time(b) ?? 0)),
    failed: kept.filter((item) => item.outcome === "failed").sort(newestFirst),
    doneUnchecked: done.filter((item) => uncheckedPoints(item).length > 0),
    done: done.filter((item) => uncheckedPoints(item).length === 0),
  }
}

/** The gaps that fall into the time away, cut to it. A gap with an unreadable start counts from when the person left. */
export function gapsWhileAway(gaps: RecapGap[], since: Date | null, until: Date) {
  return gaps
    .flatMap((gap) => {
      const start = toDate(gap.from) ?? since
      const end = toDate(gap.to) ?? until
      const from = start && since && start < since ? since : start
      const to = end > until ? until : end
      return from && from < to ? [{ from, to, open: toDate(gap.to) === null, reason: gap.reason }] : []
    })
    .sort((a, b) => a.from.getTime() - b.from.getTime())
}

/** Such as "38 min", "14 hr" or "3 days". */
export function describeSpan(from: Date, to: Date) {
  const minutes = Math.max(1, Math.round((to.getTime() - from.getTime()) / 60_000))
  if (minutes < 60) return `${minutes} min`
  const hours = Math.round(minutes / 60)
  return hours < 48 ? `${hours} hr` : `${Math.round(hours / 24)} days`
}

const dayKey = (date: Date, timeZone?: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date)

/** Calendar days between two moments, not blocks of 24 hours. */
function daysBetween(from: Date, to: Date, timeZone?: string) {
  const noon = (date: Date) => Date.parse(`${dayKey(date, timeZone)}T12:00:00Z`)
  return Math.round((noon(to) - noon(from)) / 86_400_000)
}

/** Such as "06:10", "Thu 17:50" or "3 Dec 17:50". Only as much date as is needed. */
export function shortTime(date: Date, now: Date, timeZone?: string) {
  const clock = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit" }).format(date)
  const days = daysBetween(date, now, timeZone)
  if (days === 0) return clock
  const day = new Intl.DateTimeFormat("en-GB", days > 0 && days < 7 ? { timeZone, weekday: "short" } : { timeZone, day: "numeric", month: "short" })
  return `${day.format(date)} ${clock}`
}

/** Such as "Thu 19:14 to 20:32". Names the day again only if it is another one. */
export function describeRange(from: Date, to: Date, now: Date, timeZone?: string) {
  const end = dayKey(from, timeZone) === dayKey(to, timeZone) ? shortTime(to, to, timeZone) : shortTime(to, now, timeZone)
  return `${shortTime(from, now, timeZone)} to ${end}`
}
