// Sorts past actions by what an autonomy level would have done with them. No React in here, so your server can
// use the same file. The rules are those of the permissions screen, and your server enforces them with decide().

import {
  decide,
  formatAmount,
  whyAsked,
  type PermissionAction,
  type PermissionMode,
  type PermissionRules,
} from "@/registry/default/lib/agent-permissions"

export type AutonomyLevel = {
  id: string
  label: string
  /** One sentence on what this level means. */
  description?: string
  /** What the agent may do at this level, by the id of the kind of action. No rule means never. */
  rules: PermissionRules
}

export type PastAction = {
  id: string
  /** What the agent did or wanted to do, such as "Refund Emil Berg €24". */
  title: string
  /** The id of the kind of action. Leave it out if the log doesn't say. */
  kind?: string
  /** Leave it out if it was not recorded. Never fill in 0. */
  amount?: number
  /** The day in the person's time zone, such as "2026-12-14". */
  day: string
  /** Such as "14:05". Only shown. */
  time?: string
  /** What a person decided about it. undone: the agent did it alone, and someone reversed it. */
  person?: { verdict: "approved" | "rejected" | "undone"; by?: string; note?: string }
}

/** unknown: the log leaves out something the rule needs. */
export type AutonomyResult = PermissionMode | "unknown"

export type SortedAction = { action: PastAction; result: AutonomyResult; why: string }

/** What your server has to enforce: the rules of the level, with the ones set by hand on top. */
export function rulesFor(level: AutonomyLevel, exceptions: PermissionRules = {}): PermissionRules {
  return { ...level.rules, ...exceptions }
}

const isAmount = (amount: number | undefined): amount is number => amount !== undefined && Number.isFinite(amount) && amount >= 0

/** What these rules would have done with a past action. It never guesses when the log is incomplete. */
export function sortAction(action: PastAction, kinds: PermissionAction[], rules: PermissionRules): SortedAction {
  const kind = kinds.find((entry) => entry.id === action.kind)
  if (!kind) {
    const why = "The log does not say what kind of action this was. If that happens again, it is not allowed."
    return { action, result: "unknown", why }
  }
  const rule = rules[kind.id]
  if (rule?.mode === "allow" && rule.limit !== undefined && !isAmount(action.amount)) {
    const why = `It is allowed up to ${formatAmount(kind.limit, rule.limit)}, but the amount was not recorded. If that happens again, it asks.`
    return { action, result: "unknown", why }
  }
  const result = decide(rule, action.amount)
  const why =
    result === "ask"
      ? (whyAsked(kind, rule, action.amount) ?? "")
      : result === "never"
        ? `“${kind.label}” is not allowed.`
        : rule?.limit === undefined
          ? `“${kind.label}” needs no OK.`
          : `${formatAmount(kind.limit, action.amount!)} is within the limit of ${formatAmount(kind.limit, rule.limit)}.`
  return { action, result, why }
}

export const sortActions = (actions: PastAction[], kinds: PermissionAction[], rules: PermissionRules) =>
  actions.map((action) => sortAction(action, kinds, rules))

/** True if a person stopped it or took it back. */
export const wasRefused = (action: PastAction) => action.person?.verdict === "rejected" || action.person?.verdict === "undone"

export type AutonomySummary = Record<AutonomyResult, number> & {
  /** The agent would have done these alone, although a person said no. */
  against: SortedAction[]
  unsorted: SortedAction[]
}

export function summarize(sorted: SortedAction[]): AutonomySummary {
  const count = (result: AutonomyResult) => sorted.filter((entry) => entry.result === result).length
  return {
    allow: count("allow"),
    ask: count("ask"),
    never: count("never"),
    unknown: count("unknown"),
    against: sorted.filter((entry) => entry.result === "allow" && wasRefused(entry.action)),
    unsorted: sorted.filter((entry) => entry.result === "unknown"),
  }
}

export type AutonomyMove = { id: string; label: string; from: AutonomyResult; to: AutonomyResult; count: number }

/** What would be handled differently, counted by kind of action. Both lists have to hold the same actions in the same order. */
export function findMoves(before: SortedAction[], after: SortedAction[], kinds: PermissionAction[]): AutonomyMove[] {
  const moves = new Map<string, AutonomyMove>()
  after.forEach(({ action, result: to }, index) => {
    const from = before[index]?.result
    if (from === undefined || from === to) return
    const id = `${action.kind} ${from} ${to}`
    const move = moves.get(id) ?? { id, label: kinds.find((kind) => kind.id === action.kind)?.label ?? "Other", from, to, count: 0 }
    moves.set(id, { ...move, count: move.count + 1 })
  })
  return [...moves.values()].sort((a, b) => b.count - a.count)
}
