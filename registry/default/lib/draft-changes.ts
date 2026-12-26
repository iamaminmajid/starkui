// Finds what a person changed in a draft. No React in here, so your server can use the same file,
// for example to store what was changed before the draft went out.
import { diffWordsWithSpace } from "diff"

/** The text of every field, by field id. */
export type DraftText = Record<string, string>

export type DraftChange = {
  type: "change"
  /** What the agent wrote. Empty if the person only added something. */
  before: string
  /** What it says now. Empty if the person only removed something. */
  after: string
  /** Where `after` starts in the current text. */
  start: number
}

export type DraftPart = { type: "same"; text: string; start: number } | DraftChange

/** Text fields in the browser only use \n. Without this, a draft with \r\n would look changed on every line. */
export const cleanLines = (text: string) => text.replace(/\r\n?/g, "\n")

/** Splits the current text into parts that are the same as the agent's text and parts that were changed. */
export function compareDraft(original: string, current: string): DraftPart[] {
  const before = cleanLines(original)
  const after = cleanLines(current)
  // A complete rewrite of a long text is slow to compare word by word, and unreadable. Show it as one change.
  const pieces = diffWordsWithSpace(before, after, { maxEditLength: 1500 }) ?? [
    { value: before, removed: true, added: false },
    { value: after, removed: false, added: true },
  ]

  const parts: DraftPart[] = []
  let start = 0
  for (const { value, added, removed } of pieces) {
    if (!added && !removed) {
      parts.push({ type: "same", text: value, start })
      start += value.length
      continue
    }
    let change = parts.at(-1)
    const gap = change
    const earlier = parts.at(-2)
    if (gap?.type === "same" && /^[^\S\n]+$/.test(gap.text) && earlier?.type === "change") {
      // Two changes with only a space in between read as one.
      parts.pop()
      earlier.before += gap.text
      earlier.after += gap.text
      change = earlier
    } else if (change?.type !== "change") {
      change = { type: "change", before: "", after: "", start }
      parts.push(change)
    }
    if (removed) change.before += value
    else {
      change.after += value
      start += value.length
    }
  }
  return parts
}

/** Puts back what the agent wrote in one place and keeps the other changes. */
export function undoChange(current: string, { before, after, start }: DraftChange) {
  const text = cleanLines(current)
  return text.slice(0, start) + before + text.slice(start + after.length)
}

export function countChanges(original: DraftText, current: DraftText) {
  return Object.keys(original).reduce(
    (sum, id) =>
      sum + compareDraft(original[id]!, current[id] ?? "").filter((part) => part.type === "change").length,
    0
  )
}

/**
 * True while words the agent could not check are still in the draft.
 * Words that were never in the agent's text also count as open, because then nobody changed them.
 */
export function isDoubtOpen(doubt: { fieldId: string; text: string }, original: DraftText, current: DraftText) {
  const words = cleanLines(doubt.text)
  const wasThere = cleanLines(original[doubt.fieldId] ?? "").includes(words)
  return !wasThere || cleanLines(current[doubt.fieldId] ?? "").includes(words)
}
