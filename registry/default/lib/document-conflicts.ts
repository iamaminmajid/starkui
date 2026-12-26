// The rules for two documents that disagree. No React in here, so your server can use the same file.
// Nothing in here picks a document. Newer, longer or signed is a hint for the person, never a decision.

export type DocumentFact = {
  /** Use the same label in both documents, so they line up. Such as "Last changed" or "Approved by". */
  label: string
  /** Leave it out if you could not find it. It then shows as not known. */
  value?: string
}

export type ConflictingDocument = {
  id: string
  title: string
  /** Opens the full document. */
  href?: string
  /** What helps to decide which document counts. */
  facts?: DocumentFact[]
  /** Which part of the document could not be read. There may be more disagreements in it. */
  unread?: string
}

export type Passage = {
  /** The words that disagree, exactly as they are in `text`. If they are not in there, the person is told. */
  says: string
  /** The sentence from the document, word for word. */
  text: string
  /** What stands right before and after it, so nothing is taken out of context. */
  before?: string
  after?: string
  /** Where it is, such as "Section 4". */
  place?: string
  /** What happens if this passage counts. */
  leadsTo?: string
  /** What could not be checked about this passage, such as a number that is hard to read. */
  unchecked?: string
}

/** One thing the two documents say differently. */
export type DocumentConflict = {
  id: string
  /** What they disagree on, such as "How long can it be sent back?". */
  question: string
  /** By document id. */
  passages: Record<string, Passage>
}

/** `documentId` is null when the person wrote their own answer. `text` is what counts. */
export type ConflictDecision = { documentId: string | null; text: string }

export type DocumentChoice = {
  /** By conflict id. */
  decisions: Record<string, ConflictDecision>
  /** The document that should also count next time these two disagree. */
  nextTime?: string
}

export const noChoice: DocumentChoice = { decisions: {} }

/**
 * The person's decision, if it still holds.
 * If the passage now says something else, nobody has decided on that, so the conflict is open again.
 */
export function decisionOf(conflict: DocumentConflict, choice: DocumentChoice): ConflictDecision | null {
  const decision = choice.decisions[conflict.id]
  if (!decision) return null
  if (decision.documentId === null) return decision.text.trim() ? decision : null
  return conflict.passages[decision.documentId]?.says === decision.text ? decision : null
}

export const openConflicts = (conflicts: DocumentConflict[], choice: DocumentChoice) =>
  conflicts.filter((conflict) => !decisionOf(conflict, choice))

/** Sets or removes one decision. Also forgets `nextTime`, because it was meant for the decisions before. */
export function decide(choice: DocumentChoice, conflictId: string, decision: ConflictDecision | null): DocumentChoice {
  const { [conflictId]: _, ...rest } = choice.decisions
  return { decisions: decision ? { ...rest, [conflictId]: decision } : rest }
}

/** Uses one document for everything that is still open. What the person already decided stays. */
export function pickForRest(conflicts: DocumentConflict[], choice: DocumentChoice, documentId: string): DocumentChoice {
  return openConflicts(conflicts, choice).reduce((next, conflict) => {
    const passage = conflict.passages[documentId]
    return passage ? decide(next, conflict.id, { documentId, text: passage.says }) : next
  }, choice)
}

/** Opens every conflict again that this document had won. */
export function undoDocument(conflicts: DocumentConflict[], choice: DocumentChoice, documentId: string): DocumentChoice {
  return conflicts
    .filter((conflict) => decisionOf(conflict, choice)?.documentId === documentId)
    .reduce((next, conflict) => decide(next, conflict.id, null), choice)
}

/** The document that won every conflict, or null if it was mixed or something is still open. */
export function winningDocument(conflicts: DocumentConflict[], choice: DocumentChoice): string | null {
  const winners = new Set(conflicts.map((conflict) => decisionOf(conflict, choice)?.documentId ?? null))
  return winners.size === 1 ? [...winners][0]! : null
}

/** The document to use without asking next time. Only holds if the person decided everything for it. */
export function documentForNextTime(conflicts: DocumentConflict[], choice: DocumentChoice): string | null {
  return choice.nextTime !== undefined && winningDocument(conflicts, choice) === choice.nextTime ? choice.nextTime : null
}

/** False when the words that disagree are not in the quoted sentence. Then the AI put it in its own words. */
export const isWordForWord = (passage: Passage) => passage.says !== "" && passage.text.includes(passage.says)

/** Splits the sentence, so the words that disagree can be marked. */
export function markPassage(passage: Passage): { text: string; marked: boolean }[] {
  if (!isWordForWord(passage)) return [{ text: passage.text, marked: false }]
  return passage.text
    .split(passage.says)
    .flatMap((text, index) => (index === 0 ? [{ text, marked: false }] : [{ text: passage.says, marked: true }, { text, marked: false }]))
    .filter((part) => part.text !== "")
}

/** What the person should know that the AI did not check about this passage. */
export function passageDoubts(passage: Passage): string[] {
  return [
    ...(isWordForWord(passage) ? [] : [`“${passage.says}” is the AI’s wording. It is not in this passage.`]),
    ...(passage.unchecked ? [passage.unchecked] : []),
  ]
}

/** All labels used by either document, in order. */
export const factLabels = (documents: readonly ConflictingDocument[]) => [
  ...new Set(documents.flatMap((document) => document.facts?.map((fact) => fact.label) ?? [])),
]

export type WhatCounts = {
  conflictId: string
  question: string
  /** Null while nobody has decided. Don't let the agent guess then. */
  text: string | null
  /** The document it comes from, or null for the person's own answer or an open conflict. */
  documentId: string | null
  /** What was not checked about the passage that counts. */
  doubts: string[]
}

/** What the agent should carry on with. */
export function whatCounts(conflicts: DocumentConflict[], choice: DocumentChoice): WhatCounts[] {
  return conflicts.map((conflict) => {
    const decision = decisionOf(conflict, choice)
    const passage = decision?.documentId ? conflict.passages[decision.documentId] : undefined
    return {
      conflictId: conflict.id,
      question: conflict.question,
      text: decision?.text ?? null,
      documentId: decision?.documentId ?? null,
      doubts: passage ? passageDoubts(passage) : [],
    }
  })
}
