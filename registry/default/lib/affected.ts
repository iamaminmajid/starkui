// The rules behind the "who will be affected" screen. No React in here, so your server can use the same file.
// The screen only collects decisions. Your server has to act on `affectedIds()`, not run the search again.

/** One person or record the action touches. */
export type AffectedItem = {
  /** Unique across all groups on the screen. */
  id: string
  /** Such as a customer's name or an order number. */
  name: string
  /** Helps to recognize it, such as a customer number. */
  detail?: string
  /** What happens to this one, if it isn't the same for all, such as "+€480 a month". */
  effect?: string
  /** Why this one is different from the rest, such as "Already canceled." Items with the same text are shown together. */
  unusual?: string
  /** What could not be checked about this one, such as "The contract could not be opened." */
  unchecked?: string
}

export type AffectedGroup = {
  id: string
  /** Such as "Customers". */
  label: string
  /** What happens to them, such as "Get the email today". */
  effect: string
  items: AffectedItem[]
  /** How many there really are, if `items` doesn't hold all of them. Use null if nobody could count them. */
  total?: number | null
  /** The action can't skip anyone in this group. The person can only confirm that they saw the unusual ones. */
  allOrNothing?: boolean
}

/** Something the agent looked for to find the unusual ones. */
export type AffectedCheck = {
  /** Such as "Fixed prices in contracts". */
  label: string
  /** Why it could not be checked, such as "The support inbox did not answer." */
  unchecked?: string
}

/** Keeps what the person saw, so keeping someone never counts for something they did not see. */
export type AffectedDecision = { included: boolean; seen: string }

/** Decisions by item id. */
export type AffectedDecisions = Record<string, AffectedDecision>

/** included: the action touches it. left-out: it doesn't. open: a person has to look first. */
export type AffectedState = "included" | "left-out" | "open"

/** True if a person has to look at this one before the action may touch it. */
export const needsLook = (item: AffectedItem) => Boolean(item.unusual || item.unchecked)

// The effect on the group is part of it too: keeping someone for an email is not keeping them for a price change.
const seenText = (group: AffectedGroup, item: AffectedItem) =>
  JSON.stringify([group.effect, item.name, item.detail, item.effect, item.unusual, item.unchecked].map((text) => text ?? null))

export const decideAffected = (group: AffectedGroup, item: AffectedItem, included: boolean): AffectedDecision => ({
  included,
  seen: seenText(group, item),
})

export function stateOf(group: AffectedGroup, item: AffectedItem, decisions: AffectedDecisions): AffectedState {
  const decision = Object.hasOwn(decisions, item.id) ? decisions[item.id] : undefined
  // Leaving someone out stays, even if their details change. The person has to take it back.
  if (decision?.included === false && !group.allOrNothing) return "left-out"
  if (!needsLook(item)) return "included"
  return decision?.included && decision.seen === seenText(group, item) ? "included" : "open"
}

/** How many are not in the list. Returns null if nobody could count them. */
export const unlistedIn = (group: AffectedGroup) =>
  group.total === null ? null : Math.max(0, (group.total ?? 0) - group.items.length)

export function countAffected(groups: AffectedGroup[], decisions: AffectedDecisions) {
  const count = {
    included: 0,
    leftOut: 0,
    /** Unusual or not checked, and nobody decided yet. */
    open: 0,
    /** Included, although something about them could not be checked. */
    includedUnchecked: 0,
    /** Known to exist, but not in the list. Nobody can see who they are. */
    unlisted: 0,
    /** Groups that nobody could count. */
    uncounted: 0,
  }
  for (const group of groups) {
    const unlisted = unlistedIn(group)
    if (unlisted === null) count.uncounted++
    else count.unlisted += unlisted
    for (const item of group.items) {
      const state = stateOf(group, item, decisions)
      if (state === "open") count.open++
      else if (state === "left-out") count.leftOut++
      else {
        count.included++
        if (item.unchecked) count.includedUnchecked++
      }
    }
  }
  return count
}

/**
 * What to send to your server. Anyone left out or not decided yet is not in here, and neither is anyone who isn't in the list.
 * Act on exactly these ids. A new search could find people the person never saw.
 */
export const affectedIds = (groups: AffectedGroup[], decisions: AffectedDecisions) =>
  groups.flatMap((group) => group.items.filter((item) => stateOf(group, item, decisions) === "included").map((item) => item.id))

/** Changes whenever the list does. Use it as the `key` of the approval bar, so a countdown stops when someone is added. */
export const affectedVersion = (groups: AffectedGroup[]) =>
  JSON.stringify(
    groups.map((group) => [
      group.id,
      group.total === undefined ? group.items.length : group.total,
      Boolean(group.allOrNothing),
      group.items.map((item) => [item.id, seenText(group, item)]),
    ])
  )

export type AffectedException = { key: string; group: AffectedGroup; items: AffectedItem[]; unusual?: string; unchecked?: string }

/** The ones a person has to look at. Those with the same reason are together, in the order they came in. */
export function findExceptions(groups: AffectedGroup[]): AffectedException[] {
  const found = new Map<string, AffectedException>()
  for (const group of groups) {
    for (const item of group.items) {
      if (!needsLook(item)) continue
      const key = JSON.stringify([group.id, item.unusual ?? null, item.unchecked ?? null])
      const exception = found.get(key)
      if (exception) exception.items.push(item)
      else found.set(key, { key, group, items: [item], unusual: item.unusual, unchecked: item.unchecked })
    }
  }
  return [...found.values()]
}
