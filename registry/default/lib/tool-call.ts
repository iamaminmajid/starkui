// The rules behind the tool call card. No React in here, so your server can use the same file.
// Anything that is missing counts as not known. It is never treated as "nothing changed".

/** unanswered: the agent called the tool, but no answer came back, for example after a timeout. */
export type ToolCallStatus = "running" | "done" | "failed" | "unanswered"

export type ToolChange = {
  /** What changed, such as "Refunded amount". */
  label: string
  /** Use null if it did not exist before. Leave it out if you don't know. */
  before?: string | null
  /** Use null if it was removed. */
  after: string | null
}

export type ToolEffect =
  /** The tool can't change anything. Decide this in your own code. Don't take the tool's word for it. */
  | { type: "read" }
  /** The tool could have changed something, but you know that it didn't, and why. */
  | { type: "none"; reason: string }
  | {
      type: "changed"
      changes: ToolChange[]
      /** How the agent made sure, such as "Read the payment again." Leave it out if it only trusted the answer. */
      confirmed?: string
      /** Such as "Can't be undone." */
      note?: string
    }

export type ToolCallData = {
  id: string
  /** What the agent did, in plain words, such as "Refund €84.00". */
  title: string
  /** The exact name of the tool, such as "payments.refund". */
  tool: string
  status: ToolCallStatus
  /** Exactly what was sent. Use {} if the tool takes nothing. */
  input?: unknown
  /** Exactly what came back. */
  output?: unknown
  /** The error message, if there was one. */
  error?: string
  /** What came back but never reached the agent, such as "The agent read 20 of 64 emails." */
  notRead?: string
  /** Leave it out if you don't know. The card then says so. */
  effect?: ToolEffect
  seconds?: number
  /** The person who looked at the open questions afterwards. */
  checkedBy?: string
}

/** What nobody has verified about this call, whether or not a person looked at it later. */
export function openQuestions(call: ToolCallData) {
  if (call.status === "running") return []
  const questions: string[] = []

  if (!call.effect) {
    questions.push(
      {
        done: "The tool did not say if it changed anything.",
        failed: "It failed, but it may still have changed something.",
        unanswered: "No answer came back. It may still have changed something.",
      }[call.status]
    )
  } else if (call.effect.type === "changed" && !call.effect.confirmed) {
    questions.push("The agent did not check that the change is really there.")
  }
  if (call.notRead) questions.push(call.notRead)
  if (call.input === undefined) questions.push("What the agent sent was not recorded.")
  if (call.status === "done" && call.output === undefined) questions.push("What came back was not recorded.")
  return questions
}

export const needsCheck = (call: ToolCallData) => !call.checkedBy && openQuestions(call).length > 0

/** Short answer to "did this change anything?". */
export function describeEffect({ status, effect }: ToolCallData) {
  if (status === "running") return effect?.type === "read" ? "Only reads" : "May change something"
  if (!effect) return "Changes not known"
  if (effect.type === "read") return "Only read"
  if (effect.type === "none") return "Nothing changed"
  const count = effect.changes.length
  return count === 0 ? "Changed something" : `Changed ${count} ${count === 1 ? "thing" : "things"}`
}

export const hiddenText = "Hidden"

const secretKey = /passw|passphrase|secret|token|api[-_]?key|private[-_]?key|authorization|cookie|credential/i

/**
 * Copies a value so it is safe to show: hides what looks like a password or key, by its name.
 * Text is not searched, so a key inside a sentence stays visible.
 */
export function hideSecrets(value: unknown, extraKeys: string[] = []): unknown {
  const extra = new Set(extraKeys.map((key) => key.toLowerCase()))
  const walk = (item: unknown, parents: object[]): unknown => {
    if (typeof item === "bigint") return String(item)
    if (typeof item !== "object" || item === null) return item
    if (item instanceof Date) return Number.isNaN(item.getTime()) ? "Invalid date" : item.toISOString()
    if (parents.includes(item)) return "[repeats]"
    const path = [...parents, item]
    if (Array.isArray(item)) return item.map((entry) => walk(entry, path))
    return Object.fromEntries(
      Object.entries(item).map(([key, entry]) => {
        // Numbers and yes/no are not secrets. This keeps "max_tokens: 500" readable.
        const isSecret = secretKey.test(key) && ((typeof entry === "string" && entry !== "") || (typeof entry === "object" && entry !== null))
        return [key, isSecret || extra.has(key.toLowerCase()) ? hiddenText : walk(entry, path)]
      })
    )
  }
  return walk(value, [])
}

/** "order_id" and "orderId" become "Order id". */
export function readableKey(key: string) {
  const words = key.replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim().toLowerCase()
  return words ? words[0]!.toUpperCase() + words.slice(1) : key
}

export function isEmptyValue(value: unknown) {
  if (value === null || value === "") return true
  return typeof value === "object" && !(value instanceof Date) && Object.keys(value as object).length === 0
}
