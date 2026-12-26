// The rules behind the run history. No React in here, so your server can use the same file.
// Anything that is missing counts as not known. It is never treated as zero or as fine.

/**
 * done: it worked. failed: it did not. rejected: a person said no. stopped: a person ended it.
 * unconfirmed: the agent acted, but nobody knows if it worked. Use it when a request got no answer.
 */
export type RunOutcome = "done" | "failed" | "rejected" | "stopped" | "unconfirmed"

export type RunApproval =
  /** A person decided. For a rejected run, this is who rejected it. */
  | { type: "person"; name: string; at?: string | Date }
  /** A permission let the agent act alone. `rule` says which one, such as "Refunds up to €50". */
  | { type: "rule"; rule: string }
  /** No approval was needed, and why, such as "Only read data". */
  | { type: "none"; reason: string }

/** Something the agent could not verify. */
export type OpenPoint = {
  id: string
  label: string
  detail?: string
  /** The person who checked it afterwards. */
  checkedBy?: string
}

export type PastRun = {
  id: string
  title: string
  agent: string
  startedAt: string | Date
  seconds?: number
  outcome: RunOutcome
  /** What changed, or what went wrong. */
  result?: string
  /** What the AI itself cost, not the money it moved. Leave it out if you don't know. */
  cost?: number
  /** Leave it out if nothing was recorded. The run then shows as not checked. */
  approval?: RunApproval
  openPoints?: OpenPoint[]
}

export type RunView = "all" | "unchecked" | "failed"

export const openPointsLeft = (run: PastRun) => (run.openPoints ?? []).filter((point) => !point.checkedBy)

/** Why a person should still look at this run. Empty when there is nothing left to check. */
export function whyUnchecked(run: PastRun) {
  const reasons: string[] = []
  if (run.outcome === "unconfirmed") reasons.push("Nobody knows if this worked")
  if (!run.approval) reasons.push("No approval was recorded")
  return [...reasons, ...openPointsLeft(run).map((point) => point.label)]
}

export function inView(run: PastRun, view: RunView) {
  if (view === "failed") return run.outcome === "failed"
  if (view === "unchecked") return whyUnchecked(run).length > 0
  return true
}

/** Finds runs by title, agent, result or the person who decided. Every word has to match. */
export function searchRuns(runs: PastRun[], query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return runs.filter((run) => {
    const person = run.approval?.type === "person" ? run.approval.name : ""
    const text = [run.title, run.agent, run.result, person].join(" ").toLowerCase()
    return words.every((word) => text.includes(word))
  })
}

const hasCost = (run: PastRun) => run.cost !== undefined && Number.isFinite(run.cost)

export function summarizeRuns(runs: PastRun[]) {
  return {
    total: runs.length,
    failed: runs.filter((run) => inView(run, "failed")).length,
    unchecked: runs.filter((run) => inView(run, "unchecked")).length,
    cost: runs.reduce((sum, run) => sum + (hasCost(run) ? run.cost! : 0), 0),
    /** Runs that are not part of `cost`, because nobody recorded theirs. */
    unknownCost: runs.filter((run) => !hasCost(run)).length,
  }
}

const dayKey = (date: Date, timeZone?: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date)

/** Groups runs by calendar day, newest first. */
export function groupByDay(runs: PastRun[], now: Date, timeZone?: string) {
  const today = dayKey(now, timeZone)
  // Count back from the calendar date, not by 24 hours, so days with a clock change stay right.
  const before = new Date(`${today}T12:00:00Z`)
  before.setUTCDate(before.getUTCDate() - 1)
  const yesterday = before.toISOString().slice(0, 10)

  const days = new Map<string, { key: string; label: string; runs: PastRun[] }>()
  const sorted = runs
    .map((run) => ({ run, date: new Date(run.startedAt) }))
    .sort((a, b) => (b.date.getTime() || 0) - (a.date.getTime() || 0))

  for (const { run, date } of sorted) {
    const known = !Number.isNaN(date.getTime())
    const key = known ? dayKey(date, timeZone) : "unknown"
    if (!days.has(key)) {
      const sameYear = key.slice(0, 4) === today.slice(0, 4)
      const label = !known
        ? "Date not known"
        : key === today
          ? "Today"
          : key === yesterday
            ? "Yesterday"
            : new Intl.DateTimeFormat("en-GB", {
                timeZone,
                weekday: "long",
                day: "numeric",
                month: "long",
                year: sameYear ? undefined : "numeric",
              }).format(date)
      days.set(key, { key, label, runs: [] })
    }
    days.get(key)!.runs.push(run)
  }
  return [...days.values()]
}
