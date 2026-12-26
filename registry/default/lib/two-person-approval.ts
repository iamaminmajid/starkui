// The rules behind the two-person approval. No React in here, so your server can use the same file.
// The screen protects nothing by itself. Call canRun() on your server right before the action.

export type Person = {
  /** From your server's login. Two approvals with the same id count as one person. */
  id: string
  name: string
}

export type ApprovalPoint = {
  id: string
  /** What the agent bases this on, such as "The invoice was not paid before." */
  text: string
  /** Where it read this. A point without a source counts as not checked. */
  source?: {
    title: string
    /** Short extra, such as a date. */
    meta?: string
    /** The exact passage, or why it could not be checked. */
    excerpt?: string
    /** Set to false when the agent could not check this. */
    checked?: boolean
  }
}

export type TwoPersonRequest = {
  /** Unique for each request. If the agent asks again, use a new id. */
  id: string
  /** What will happen, such as "Pay €18,400.00 to Nordfracht". */
  title: string
  /** Name the action, such as "Pay". */
  approveLabel: string
  /** Why two people are needed, such as "The bank account is new." */
  reason?: string
  /** Whether the action can be taken back afterwards. Leave it out if you don't know. */
  undoable?: boolean
  /** Exactly what will be carried out. `before` is the value it replaces. */
  details: { label: string; value: string; before?: string }[]
  points: ApprovalPoint[]
  /** Who asked the agent to do this. They can't approve it. */
  requestedBy?: Person
  /** Who may approve. Leave it out if anyone who can open this may. */
  approvers?: Person[]
}

export type PointCheck = {
  result: "right" | "wrong"
  /** How the person checked it, or what is wrong, in their own words. */
  note?: string
}

/** By point id. A point that is missing was not checked by this person. */
export type PointChecks = Record<string, PointCheck>

/** What one person decided. Plain data, so your server can store it. */
export type PersonDecision = {
  person: Person
  at: string | Date
  /** From requestVersion(). A decision only counts for what the person saw. */
  version: string
  checks: PointChecks
  note?: string
}

/** Changes when the request says something else, or something different would be carried out. */
export function requestVersion(request: TwoPersonRequest) {
  const { id, title, approveLabel, reason, undoable, details, points, requestedBy } = request
  return JSON.stringify([
    id,
    title,
    approveLabel,
    reason,
    undoable,
    details.map(({ label, value, before }) => [label, value, before]),
    points.map(({ id, text, source }) => [id, text, source && [source.title, source.meta, source.excerpt, source.checked]]),
    requestedBy?.id,
  ])
}

const getCheck = (checks: PointChecks, id: string) => (Object.hasOwn(checks, id) ? checks[id] : undefined)

export const checkOf = (decision: PersonDecision, point: ApprovalPoint) => getCheck(decision.checks, point.id)

/** Points this person marked as wrong. They can't approve while there are any. */
export function wrongPoints(request: TwoPersonRequest, checks: PointChecks) {
  return request.points.filter((point) => getCheck(checks, point.id)?.result === "wrong")
}

/** Why this person can't be one of the two at all. Null if they can. */
export function whyExcluded(request: TwoPersonRequest, person: Person): string | null {
  if (request.requestedBy?.id === person.id) return "You asked for this, so two other people have to approve it."
  if (request.approvers && !request.approvers.some(({ id }) => id === person.id)) return "You are not on the list of people who may approve this."
  return null
}

export type TwoPersonReview = {
  /** Who is needed next. "approved" means two different people approved this exact request. */
  stage: "first" | "second" | "approved"
  /** The approvals that count, oldest first. Never more than two. */
  counted: PersonDecision[]
  /** Approvals for an earlier version of the request. They no longer count. */
  outdated: PersonDecision[]
}

const timeOf = (decision: PersonDecision) => new Date(decision.at).getTime() || 0

export function reviewApprovals(request: TwoPersonRequest, approvals: PersonDecision[]): TwoPersonReview {
  const version = requestVersion(request)
  const counted: PersonDecision[] = []
  const outdated: PersonDecision[] = []
  for (const approval of [...approvals].sort((a, b) => timeOf(a) - timeOf(b))) {
    if (whyExcluded(request, approval.person)) continue
    if (approval.version !== version) outdated.push(approval)
    else if (wrongPoints(request, approval.checks).length === 0 && !counted.some(({ person }) => person.id === approval.person.id)) counted.push(approval)
  }
  return {
    stage: counted.length === 0 ? "first" : counted.length === 1 ? "second" : "approved",
    counted: counted.slice(0, 2),
    // Someone who approved again after the change is no longer missing.
    outdated: outdated.filter(({ person }) => !counted.some((approval) => approval.person.id === person.id)),
  }
}

/** Why this person can't approve now. Null if they can. */
export function whyCannotApprove(request: TwoPersonRequest, approvals: PersonDecision[], person: Person): string | null {
  const excluded = whyExcluded(request, person)
  if (excluded) return excluded
  const { stage, counted } = reviewApprovals(request, approvals)
  if (stage === "approved") return "Two people already approved this."
  if (counted.some((approval) => approval.person.id === person.id)) return "You approved this. The second approval has to come from someone else."
  return null
}

/** For your server, right before the action: two different people approved exactly this, and nobody rejected it. */
export function canRun(request: TwoPersonRequest, approvals: PersonDecision[], rejection?: PersonDecision) {
  return !rejection && reviewApprovals(request, approvals).stage === "approved"
}

export const agentChecked = (point: ApprovalPoint) => point.source !== undefined && point.source.checked !== false

/** What neither the agent nor any of these people checked. */
export function uncheckedPoints(request: TwoPersonRequest, checks: PointChecks[]) {
  return request.points.filter((point) => !agentChecked(point) && !checks.some((all) => getCheck(all, point.id)?.result === "right"))
}

/** Who could still approve, if the request says who may. */
export function possibleApprovers(request: TwoPersonRequest, approvals: PersonDecision[]) {
  const { counted } = reviewApprovals(request, approvals)
  return request.approvers?.filter((person) => !whyExcluded(request, person) && !counted.some((approval) => approval.person.id === person.id))
}
