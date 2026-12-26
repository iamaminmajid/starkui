// The rules behind the permissions screen. No React in here, so your server can use the same file.
// The screen only edits rules. Your server has to call decide() before every action.

/** allow: the agent acts alone. ask: a person approves first. never: not possible. */
export type PermissionMode = "allow" | "ask" | "never"

/** What you store for one action. */
export type PermissionRule = {
  mode: PermissionMode
  /** Only used with "allow". Above this amount the agent has to ask. */
  limit?: number
}

/** Rules by action id. */
export type PermissionRules = Record<string, PermissionRule>

export type PermissionLimit = {
  /** Used when someone switches the action to "allow" and there is no limit yet. */
  default: number
  max?: number
  /** Smallest change, such as 0.01 for cents. Defaults to whole numbers. */
  step?: number
  prefix?: string
  suffix?: string
}

export type PermissionAction = {
  id: string
  label: string
  description?: string
  /** Set this if the action has an amount, such as money or a number of people. */
  limit?: PermissionLimit
  /** Why this can't be changed here, such as "Set by your company". */
  locked?: string
}

/** Decides what happens when an agent wants to act. When something is missing or unclear, it picks the safer answer. */
export function decide(rule: PermissionRule | undefined, amount?: number): PermissionMode {
  if (rule?.mode === "ask") return "ask"
  if (rule?.mode !== "allow") return "never"
  if (rule.limit === undefined) return "allow"
  return amount !== undefined && amount >= 0 && amount <= rule.limit ? "allow" : "ask"
}

export function formatAmount(limit: PermissionLimit | undefined, amount: number) {
  return `${limit?.prefix ?? ""}${amount.toLocaleString("en")}${limit?.suffix ?? ""}`
}

export function describeRule(action: PermissionAction, rule: PermissionRule | undefined) {
  if (rule?.mode === "ask") return "Ask first"
  if (rule?.mode !== "allow") return "Never"
  return rule.limit === undefined ? "Alone" : `Alone, up to ${formatAmount(action.limit, rule.limit)}`
}

/** One sentence for the approval bar. Returns null if the current rule doesn't need a person. */
export function whyAsked(action: PermissionAction, rule: PermissionRule | undefined, amount?: number) {
  if (decide(rule, amount) !== "ask") return null
  if (rule?.mode === "ask") return "This always needs your OK."
  if (amount === undefined || rule?.limit === undefined) return "The amount is not known."
  return `${formatAmount(action.limit, amount)} is over the limit of ${formatAmount(action.limit, rule.limit)}.`
}

export type PermissionChange = {
  action: PermissionAction
  from: PermissionRule | undefined
  to: PermissionRule | undefined
  /** True if the agent may do more without a person than before. */
  freer: boolean
}

const freedom = { never: 0, ask: 1, allow: 2 }

export function findChanges(actions: PermissionAction[], saved: PermissionRules, next: PermissionRules) {
  return actions.flatMap((action): PermissionChange[] => {
    const from = saved[action.id]
    const to = next[action.id]
    const before = from?.mode ?? "never"
    const after = to?.mode ?? "never"
    // A limit only counts while the agent may act alone.
    const limitBefore = from?.limit ?? Infinity
    const limitAfter = to?.limit ?? Infinity
    if (before !== after) return [{ action, from, to, freer: freedom[after] > freedom[before] }]
    if (after === "allow" && limitBefore !== limitAfter) return [{ action, from, to, freer: limitAfter > limitBefore }]
    return []
  })
}
