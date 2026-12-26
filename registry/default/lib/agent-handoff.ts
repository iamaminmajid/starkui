export type HandoffFact = {
  id: string
  text: string
  /** Where the agent read this. A fact without a source counts as not checked. */
  source?: {
    title: string
    /** Short extra, such as a date or "Section 3". */
    meta?: string
    /** The exact passage, or why it could not be checked. */
    excerpt?: string
    /** Set to false when the source is only a claim, or the agent could not open it. */
    checked?: boolean
  }
}

export type HandoffTry = {
  id: string
  label: string
  /** What came out of it, such as "Only talks to a named contact". */
  result: string
  outcome: "worked" | "failed" | "unfinished"
}

export type HandoffQuestion = {
  id: string
  question: string
  /** Why it matters or why the agent could not settle it. */
  why?: string
  /** Who can probably answer it. */
  who?: string
}

/** Plain data, so an agent can write it as JSON and a server can store it. */
export type Handoff = {
  /** What still has to be done, such as "Find the missing refund". */
  title: string
  /** Why the agent stopped. */
  reason: string
  /**
   * What the agent already changed or sent. Use an empty list when it changed nothing.
   * Leave it out when that isn't known; the person is then told to check.
   */
  changes?: { id: string; label: string; detail?: string }[]
  open: HandoffQuestion[]
  known: HandoffFact[]
  tried: HandoffTry[]
}

/** Answers by question id. */
export type HandoffAnswers = Record<string, string>

export function isChecked(fact: HandoffFact) {
  return fact.source !== undefined && fact.source.checked !== false
}

/** Splits the open questions into answered and still open. An answer of only spaces doesn't count. */
export function sortQuestions(handoff: Handoff, answers: HandoffAnswers = {}) {
  const answered = handoff.open.filter((item) => answers[item.id]?.trim())
  return { answered, unanswered: handoff.open.filter((item) => !answered.includes(item)) }
}

export const outcomeText: Record<HandoffTry["outcome"], string> = {
  worked: "Done",
  failed: "Didn’t work",
  unfinished: "Not finished",
}

export const unknownChanges = "The agent didn’t say if it changed anything. Check before you act."
export const noQuestions = "The agent didn’t say what is still open."

/** The whole handoff as plain text, for a ticket, a chat message or the agent's next prompt. */
export function handoffToText(handoff: Handoff, answers: HandoffAnswers = {}) {
  const section = (title: string, lines: string[]) => [title, ...lines.map((line) => `- ${line}`)].join("\n")

  return [
    `${handoff.title}\n${handoff.reason}`,
    section(
      "Still open",
      handoff.open.length === 0
        ? [noQuestions]
        : handoff.open.map(({ id, question, why, who }) => {
            const answer = answers[id]?.trim()
            const extra = answer ? `Answer: ${answer}` : [why, who && `Ask: ${who}`].filter(Boolean).join(" ")
            return extra ? `${question} ${extra}` : question
          })
    ),
    section(
      "Already changed",
      handoff.changes === undefined
        ? [unknownChanges]
        : handoff.changes.length === 0
          ? ["Nothing"]
          : handoff.changes.map(({ label, detail }) => (detail ? `${label} (${detail})` : label))
    ),
    handoff.known.length > 0 &&
      section(
        "Known",
        handoff.known.map((fact) => {
          const from = [fact.source?.title, fact.source?.meta].filter(Boolean).join(", ")
          const tag = [!isChecked(fact) && "NOT CHECKED", from].filter(Boolean).join(": ")
          return `${fact.text} [${tag}]`
        })
      ),
    handoff.tried.length > 0 &&
      section("Tried", handoff.tried.map(({ label, result, outcome }) => `${label}: ${outcomeText[outcome]}. ${result}`)),
  ]
    .filter(Boolean)
    .join("\n\n")
}
