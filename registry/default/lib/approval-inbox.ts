// The rules behind the approval inbox. No React in here, so your server can use the same file.
// The screen only decides what is easy to approve. Your server still has to check every approval.

export type ApprovalRisk = "low" | "medium" | "high"

export type ApprovalRequest = {
  /** Unique for each request. If the agent asks again, use a new id. */
  id: string
  /** What will happen, such as "Refund €84.00". */
  title: string
  /** Who or what it is about, such as "Mira Osei, order #20871". */
  detail?: string
  /** Name the action, such as "Refund". Defaults to "Approve". */
  approveLabel?: string
  risk: ApprovalRisk
  /** Whether the action can be taken back afterwards. */
  undoable: boolean
  /** What the agent could not check. An empty list means it checked everything. */
  unchecked: string[]
  /** Why a person is asked, for example from whyAsked() in agent-permissions. */
  reason?: string
  /** When an answer is needed. */
  deadline?: Date | number | string
  /** What happens if nobody answers in time, such as "The parcel leaves with the next truck." */
  ifMissed?: string
  /** The run it came from, if a person can open it. */
  runId?: string
}

const minute = 60_000
const hour = 60 * minute
const day = 24 * hour

const riskOrder: Record<ApprovalRisk, number> = { high: 0, medium: 1, low: 2 }

/** undefined: no deadline. NaN: there is one, but it can't be read. */
function deadlineTime(request: ApprovalRequest) {
  return request.deadline === undefined ? undefined : new Date(request.deadline).getTime()
}

export type Urgency = "overdue" | "soon" | "later" | "unknown" | "none"

/** "soon" is within the next hour. */
export function urgencyOf(request: ApprovalRequest, now: number): Urgency {
  const time = deadlineTime(request)
  if (time === undefined) return "none"
  if (Number.isNaN(time)) return "unknown"
  if (time <= now) return "overdue"
  return time - now <= hour ? "soon" : "later"
}

/**
 * Why a request has to be looked at on its own. Returns null if it is safe to approve together with others.
 * When something is missing or unclear, it is not safe.
 */
export function whyAlone(request: ApprovalRequest, now: number): string | null {
  if (!Array.isArray(request.unchecked) || request.unchecked.length > 0) return "Something was not checked."
  if (request.risk !== "low") return request.risk === "high" ? "High risk." : "Not low risk."
  if (request.undoable !== true) return "Can’t be undone."
  const urgency = urgencyOf(request, now)
  if (urgency === "overdue") return "The deadline has passed."
  if (urgency === "unknown") return "The deadline is not clear."
  return null
}

/** Due within the hour first, by deadline. Then by risk, and by deadline within the same risk. */
export function sortRequests<T extends ApprovalRequest>(requests: T[], now: number): T[] {
  const key = (request: T) => {
    const urgency = urgencyOf(request, now)
    const time = deadlineTime(request)
    return {
      pressing: urgency === "overdue" || urgency === "soon" || urgency === "unknown",
      time: urgency === "unknown" ? now : (time ?? Infinity),
      risk: riskOrder[request.risk] ?? 0,
    }
  }
  const compare = (a: number, b: number) => (a === b ? 0 : a < b ? -1 : 1)
  return [...requests].sort((left, right) => {
    const a = key(left)
    const b = key(right)
    if (a.pressing !== b.pressing) return a.pressing ? -1 : 1
    return a.pressing
      ? compare(a.time, b.time) || compare(a.risk, b.risk)
      : compare(a.risk, b.risk) || compare(a.time, b.time)
  })
}

const span = (ms: number) => {
  if (ms < hour) return `${Math.max(1, Math.round(ms / minute))} min`
  if (ms < day) return `${Math.round(ms / hour)} hr`
  const days = Math.round(ms / day)
  return `${days} ${days === 1 ? "day" : "days"}`
}

export function describeDeadline(request: ApprovalRequest, now: number): string | null {
  const time = deadlineTime(request)
  if (time === undefined) return null
  if (Number.isNaN(time)) return "Deadline not clear"
  return time <= now ? `Overdue by ${span(now - time)}` : `Due in ${span(time - now)}`
}

/** Changes when the request says something else. An approval only counts for what the person saw. */
export function requestVersion(request: ApprovalRequest) {
  const { id, title, detail, approveLabel, risk, undoable, unchecked, reason, ifMissed } = request
  return JSON.stringify([id, title, detail, approveLabel, risk, undoable, unchecked, reason, ifMissed, deadlineTime(request)])
}
