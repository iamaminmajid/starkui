// The rules behind the record changes screen. No React in here, so your server can use the same file.
// The screen only collects decisions. Your server has to save them, and check each record again before it does.

export type RecordValue = string | number | boolean | null

/** One value an agent wants to change in one record. */
export type FieldChange = {
  /** Unique across all records on the screen. */
  id: string
  /** The name you save it under, such as "vat_number". */
  field: string
  /** The name people see, such as "VAT number". */
  label: string
  /** The value when the agent read the record. */
  before: RecordValue
  /** The value the agent wants to save. Use null to empty the field. */
  after: RecordValue
  /** The value in the record now. Set it when someone changed the record after the agent read it. */
  current?: RecordValue
  /** What the agent could not check, such as "The tax office did not answer." */
  unchecked?: string
}

export type ChangedRecord<Change extends FieldChange = FieldChange> = {
  id: string
  title: string
  /** Helps to recognize the record, such as a customer number. */
  detail?: string
  changes: Change[]
}

/** Keeps the values the person saw, so a decision never counts for a value they did not see. */
export type RecordDecision = { accepted: boolean; from: RecordValue; to: RecordValue }

/** Decisions by change id. */
export type RecordDecisions = Record<string, RecordDecision>

/** The value that would be replaced. */
export const valueNow = (change: FieldChange) => (change.current === undefined ? change.before : change.current)

/** True if someone changed this value after the agent read it. */
export const isOutdated = (change: FieldChange) => valueNow(change) !== change.before

/** True if a person has to look at this one by itself. It is left out when they accept everything at once. */
export const needsLook = (change: FieldChange) => Boolean(change.unchecked) || isOutdated(change)

/** All changes that would really change something. */
export const realChanges = <Change extends FieldChange>(records: ChangedRecord<Change>[]) =>
  records.flatMap((record) => record.changes.filter((change) => valueNow(change) !== change.after))

export const decide = (change: FieldChange, accepted: boolean): RecordDecision => ({
  accepted,
  from: valueNow(change),
  to: change.after,
})

/** Returns undefined if there is no decision yet, or if a value is different from what the person saw. */
export function findDecision(change: FieldChange, decisions: RecordDecisions) {
  const decision = Object.hasOwn(decisions, change.id) ? decisions[change.id] : undefined
  return decision && decision.from === valueNow(change) && decision.to === change.after ? decision : undefined
}

/** Accepts what is still open and was checked. Never touches a decision the person already made. */
export function acceptChecked(records: ChangedRecord[], decisions: RecordDecisions): RecordDecisions {
  const next = { ...decisions }
  for (const change of realChanges(records)) {
    if (!needsLook(change) && !findDecision(change, decisions)) next[change.id] = decide(change, true)
  }
  return next
}

export function countDecisions(records: ChangedRecord[], decisions: RecordDecisions) {
  const count = { total: 0, accepted: 0, rejected: 0, open: 0, /** Open, and fine to accept together. */ openChecked: 0 }
  for (const change of realChanges(records)) {
    const decision = findDecision(change, decisions)
    count.total++
    if (decision) count[decision.accepted ? "accepted" : "rejected"]++
    else {
      count.open++
      if (!needsLook(change)) count.openChecked++
    }
  }
  return count
}

export type AcceptedChange = { recordId: string; field: string; from: RecordValue; to: RecordValue }

/**
 * What to send to your server. Only changes the person accepted are in here.
 * Save a value only if the record still holds `from`. If not, someone changed it in the meantime.
 */
export function acceptedChanges(records: ChangedRecord[], decisions: RecordDecisions): AcceptedChange[] {
  return records.flatMap((record) =>
    realChanges([record]).flatMap((change) => {
      const decision = findDecision(change, decisions)
      return decision?.accepted
        ? [{ recordId: record.id, field: change.field, from: decision.from, to: decision.to }]
        : []
    })
  )
}

/** Text around the part that is different. `part` is empty if nothing is different on this side. */
export type SplitText = { start: string; part: string; end: string }

/** Finds the words that are different, so a swapped number in a long address stands out. */
export function splitDifference(before: string, after: string): [SplitText, SplitText] {
  const a = before.split(/([\s,;]+)/)
  const b = after.split(/([\s,;]+)/)
  const shortest = Math.min(a.length, b.length)
  let head = 0
  while (head < shortest && a[head] === b[head]) head++
  let tail = 0
  while (tail < shortest - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++
  const split = (words: string[]) => ({
    start: words.slice(0, head).join(""),
    part: words.slice(head, words.length - tail).join(""),
    end: words.slice(words.length - tail).join(""),
  })
  return [split(a), split(b)]
}
