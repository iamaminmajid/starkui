// The rules behind the access request. No React in here, so your server can use the same file.
// The screen only asks. Your server has to call isAllowed() before every action, and close the access itself.

export type DateValue = string | number | Date

export type AccessPart = {
  id: string
  /** Such as "See his payments". */
  label: string
  /** What is in there, such as "Amount, date and status". */
  detail?: string
  /** change: the agent can change something with it, not only look. */
  kind: "read" | "change"
  /** The agent can finish without it. It starts switched off. */
  optional?: boolean
  /** What the agent can't do if the person leaves this out. */
  without?: string
  /** What nobody could check about this part, such as "if it only opens this one customer". */
  unchecked?: string
}

export type AccessRequest = {
  /** Use a new id for every request. An answer only counts for the request the person saw. */
  id: string
  /** Such as "Open the payment records". */
  title: string
  /** The name of the agent, such as "Support". */
  agent: string
  parts: AccessPart[]
  /** How long the agent asks for. A person can allow less, never more. */
  minutes: number
}

/** What the person picked. */
export type AccessChoice = { parts: string[]; minutes: number }

export type AccessEnd = {
  at: DateValue
  /** time: it ran out. task: the agent was finished. person: someone took it back. */
  reason: "time" | "task" | "person"
  /** Who took it back. */
  by?: string
}

/** What you store once someone said yes. */
export type AccessGrant = {
  parts: string[]
  from: DateValue
  until: DateValue
  /** Who allowed it. */
  by?: string
  /** Set this only once the access is really closed. Until then the screen says that nobody confirmed it. */
  ended?: AccessEnd
}

export type AccessUse = {
  id: string
  at: DateValue
  /** What the agent did, such as "Opened payment 7741". */
  label: string
  /** Which part it used. Leave it out if you don't know. It then shows as not checked. */
  partId?: string
  running?: boolean
}

const toTime = (value: DateValue) => new Date(value).getTime()
const isDuration = (minutes: number) => Number.isFinite(minutes) && minutes > 0

/** The times a person can pick: what the agent asked for, and shorter ones. Never longer. */
export function timeOptions(asked: number, options: number[] = [5, 15, 60, 240, 1440]) {
  const valid = [...new Set(options.filter(isDuration))].sort((a, b) => a - b)
  // Without a usable time in the request, only the shortest is left.
  if (!isDuration(asked)) return valid.slice(0, 1)
  return [...valid.filter((minutes) => minutes < asked).slice(-3), asked]
}

/**
 * Turns the person's choice into a grant. Never gives more than the agent asked for, whatever the browser sent.
 * Returns null if there is nothing left to allow.
 */
export function createGrant(request: AccessRequest, choice: AccessChoice, now: DateValue = Date.now(), by?: string): AccessGrant | null {
  const parts = request.parts.map((part) => part.id).filter((id) => choice.parts.includes(id))
  const most = timeOptions(request.minutes).at(-1)
  if (parts.length === 0 || most === undefined || !isDuration(choice.minutes)) return null
  const from = toTime(now)
  return {
    parts,
    from: new Date(from).toISOString(),
    until: new Date(from + Math.min(choice.minutes, most) * 60_000).toISOString(),
    ...(by !== undefined && { by }),
  }
}

/** Call this before every action. Anything missing or unclear means no. */
export function isAllowed(grant: AccessGrant | null | undefined, partId: string, now: DateValue = Date.now()) {
  if (!grant || grant.ended || !grant.parts.includes(partId)) return false
  return toTime(now) >= toTime(grant.from) && toTime(now) < toTime(grant.until)
}

/** overdue: the time is up, but nobody confirmed that the access was closed. */
export type AccessState = "active" | "overdue" | "ended"

export function accessState(grant: AccessGrant, now: DateValue = Date.now()): AccessState {
  if (grant.ended) return "ended"
  return toTime(now) < toTime(grant.until) ? "active" : "overdue"
}

/** outside: not covered by what the person allowed. unknown: not enough was recorded to tell. */
export type AccessUseCheck = "inside" | "outside" | "unknown"

/** Compares what the agent did with what it was allowed to do. */
export function checkUse(grant: AccessGrant, use: AccessUse): AccessUseCheck {
  if (use.partId !== undefined && !grant.parts.includes(use.partId)) return "outside"
  const at = toTime(use.at)
  const from = toTime(grant.from)
  const end = Math.min(toTime(grant.until), grant.ended ? toTime(grant.ended.at) : Infinity)
  if (at < from || at > end) return "outside"
  return use.partId === undefined || Number.isNaN(at) || Number.isNaN(from) || Number.isNaN(end) ? "unknown" : "inside"
}
