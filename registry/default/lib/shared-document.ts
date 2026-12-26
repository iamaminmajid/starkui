// A document that agents and people write together: who wrote what, what was checked, and which edits clash.
// No React in here, so your server can use the same rules. Every function returns a new document or the same one.

export type Writer = {
  id: string
  name: string
  kind: "agent" | "person"
}

/** A piece of text that is checked as a whole, usually one sentence. */
export type Passage = {
  id: string
  text: string
  /** Ids of everyone who wrote or changed it, in order. */
  by: string[]
  /** Who compared it with the facts. It stops counting as soon as the text changes, so remove it then. */
  check?: { by: string }
  /** What the writer could not verify, such as "If the date also holds for Norway." */
  doubt?: string
  /** True while the text is still being written. */
  writing?: boolean
}

export type DocumentBlock = {
  id: string
  kind?: "heading" | "paragraph"
  passages: Passage[]
}

/** A change that waits for a person. */
export type Suggestion = {
  id: string
  by: string
  passageId: string
  /** The exact words to replace. They must appear once in the passage. Leave it out to add to its end. */
  replace?: string
  /** The new words. Empty removes the old ones. */
  text: string
  reason?: string
  doubt?: string
  /** True while the new words are still being written. */
  writing?: boolean
}

export type SharedText = {
  blocks: DocumentBlock[]
  suggestions: Suggestion[]
}

/**
 * What a person decided. Each one carries the text the person saw.
 * If the document says something else by then, the action does nothing.
 */
export type DocumentAction =
  | {
      type: "decide"
      passageId: string
      accept: string[]
      reject: string[]
      /** What the passage says after this. */
      result: string
    }
  | { type: "check"; passageId: string; text: string }
  | { type: "uncheck"; passageId: string }
  | {
      type: "edit"
      passageId: string
      /** The text before the edit. */
      from: string
      text: string
      /** Suggestions that this edit replaces. */
      reject?: string[]
    }

export type Place = { from: number; to: number }

export const passagesOf = (doc: SharedText) => doc.blocks.flatMap((block) => block.passages)

const findPassage = (doc: SharedText, id: string) => passagesOf(doc).find((passage) => passage.id === id)

/** Where a suggestion belongs in the passage. Null if its words are gone, or appear more than once. */
export function placeOf(passage: Passage, suggestion: Suggestion): Place | null {
  if (suggestion.replace === undefined) return { from: passage.text.length, to: passage.text.length }
  const from = passage.text.indexOf(suggestion.replace)
  if (!suggestion.replace || from < 0 || passage.text.indexOf(suggestion.replace, from + 1) >= 0) return null
  return { from, to: from + suggestion.replace.length }
}

/** The words that go in. Something added to the end gets a space before it. */
export const wordsOf = ({ replace, text }: Suggestion) => (replace === undefined && text && !/^\s/.test(text) ? ` ${text}` : text)

const overlap = (a: Place, b: Place) => (a.from < b.to && b.from < a.to) || a.from === b.from

/** The passage with these suggestions in it. Null if they can't all be used. */
export function readWith(passage: Passage, suggestions: Suggestion[]): string | null {
  const edits: (Place & { text: string })[] = []
  for (const suggestion of suggestions) {
    const place = placeOf(passage, suggestion)
    if (!place || edits.some((edit) => overlap(edit, place))) return null
    edits.push({ ...place, text: wordsOf(suggestion) })
  }
  return edits
    .sort((a, b) => b.from - a.from)
    .reduce((text, edit) => text.slice(0, edit.from) + edit.text + text.slice(edit.to), passage.text)
    .replace(/ {2,}/g, " ")
    .trim()
}

export type PassageEdits = {
  /** Suggestions that still fit the text. Two or more of them are a clash. */
  fitting: Suggestion[]
  /** The words they wanted to change are not there any more. */
  outdated: Suggestion[]
}

export function editsOf(doc: SharedText, passage: Passage): PassageEdits {
  const all = doc.suggestions.filter((suggestion) => suggestion.passageId === passage.id)
  const fits = (suggestion: Suggestion) => placeOf(passage, suggestion) !== null
  return { fitting: all.filter(fits), outdated: all.filter((suggestion) => !fits(suggestion)) }
}

/**
 * - `settled`: a person checked it, or only people wrote it.
 * - `agent`: another agent checked it, but no person did.
 * - `open`: nobody checked it. An agent that checked its own text counts as nobody.
 */
export type CheckState = "settled" | "agent" | "open"

export function checkState(passage: Passage, writers: Writer[]): CheckState {
  const isPerson = (id: string) => writers.find((writer) => writer.id === id)?.kind === "person"
  // A writer nobody knows is treated like an agent, so its text never passes as checked.
  if (passage.by.length > 0 && passage.by.every(isPerson)) return "settled"
  if (!passage.check) return "open"
  if (isPerson(passage.check.by)) return "settled"
  const known = writers.some((writer) => writer.id === passage.check!.by)
  return known && !passage.by.includes(passage.check.by) ? "agent" : "open"
}

export type DocumentCounts = { passages: number; open: number; edits: number; clashes: number }

export function countDocument(doc: SharedText, writers: Writer[]): DocumentCounts {
  const counts = { passages: 0, open: 0, edits: 0, clashes: 0 }
  for (const passage of passagesOf(doc)) {
    const { fitting, outdated } = editsOf(doc, passage)
    counts.passages++
    if (checkState(passage, writers) !== "settled") counts.open++
    if (fitting.length > 1) counts.clashes++
    else counts.edits += fitting.filter((suggestion) => !suggestion.writing).length
    counts.edits += outdated.length
  }
  return counts
}

/** Ids of the passages that wait for a person, from top to bottom. Text that is still being written can wait. */
export function waitingPassages(doc: SharedText, writers: Writer[]): string[] {
  return passagesOf(doc)
    .filter((passage) => {
      const { fitting, outdated } = editsOf(doc, passage)
      if (fitting.length > 1 || outdated.length > 0 || fitting.some((suggestion) => !suggestion.writing)) return true
      return !passage.writing && checkState(passage, writers) !== "settled"
    })
    .map((passage) => passage.id)
}

const withWriters = (by: string[], added: string[]) => [...by.filter((id) => !added.includes(id)), ...new Set(added)]

function replacePassage(doc: SharedText, next: Passage, gone: string[]): SharedText {
  const removed = next.text === ""
  return {
    blocks: doc.blocks
      .map((block) =>
        block.passages.some((passage) => passage.id === next.id)
          ? { ...block, passages: block.passages.flatMap((passage) => (passage.id !== next.id ? [passage] : removed ? [] : [next])) }
          : block
      )
      .filter((block) => block.passages.length > 0),
    suggestions: doc.suggestions.filter((item) => !gone.includes(item.id) && !(removed && item.passageId === next.id)),
  }
}

/** Does what a person decided. Returns the same document if the person saw something else than what it says now. */
export function applyAction(doc: SharedText, action: DocumentAction, person: string, writers: Writer[]): SharedText {
  const passage = findPassage(doc, action.passageId)
  if (!passage || passage.writing) return doc

  if (action.type === "check") {
    return action.text === passage.text ? replacePassage(doc, { ...passage, check: { by: person } }, []) : doc
  }
  if (action.type === "uncheck") return replacePassage(doc, { ...passage, check: undefined }, [])
  if (action.type === "edit") {
    if (action.from !== passage.text) return doc
    const text = action.text.trim()
    const next = text === passage.text ? passage : { ...passage, text, by: withWriters(passage.by, [person]), check: { by: person }, doubt: undefined }
    return replacePassage(doc, next, action.reject ?? [])
  }

  const accepted = doc.suggestions.filter((item) => item.passageId === passage.id && action.accept.includes(item.id))
  if (accepted.length !== action.accept.length || accepted.some((item) => item.writing)) return doc
  const gone = [...action.accept, ...action.reject]
  if (accepted.length === 0) return replacePassage(doc, passage, gone)
  const text = readWith(passage, accepted)
  if (text === null || text !== action.result) return doc

  // Accepting an edit is not the same as checking the sentence. It only stays checked if it was before,
  // and if the agent had no doubts about the new words.
  const wasSettled = checkState(passage, writers) === "settled"
  const doubts = accepted.flatMap((item) => item.doubt ?? [])
  const doubt = [...(wasSettled ? [] : [passage.doubt]), ...doubts].filter(Boolean).join(" ") || undefined
  const by = withWriters(passage.by, accepted.map((item) => item.by))
  return replacePassage(doc, { ...passage, text, by, doubt, check: wasSettled && doubts.length === 0 ? { by: person } : undefined }, gone)
}

/** Cuts a text at every place, so each part can be drawn on its own. */
export function splitText(text: string, places: Place[]): (Place & { text: string })[] {
  const cuts = [0, text.length, ...places.flatMap((place) => [place.from, place.to])]
  const sorted = [...new Set(cuts.map((at) => Math.min(text.length, Math.max(0, at))))].sort((a, b) => a - b)
  return sorted.slice(1).map((to, index) => ({ from: sorted[index]!, to, text: text.slice(sorted[index]!, to) }))
}

export type StripPart = {
  id: string
  /** Start and length as a share of the whole document, from 0 to 1. */
  start: number
  size: number
}

/** The document as one line, for showing where everyone is. */
export function stripOf(doc: SharedText): StripPart[] {
  const passages = passagesOf(doc)
  // Short passages stay wide enough to see.
  const sizes = passages.map((passage) => Math.max(24, passage.text.length))
  const total = sizes.reduce((sum, size) => sum + size, 0)
  let start = 0
  return passages.map((passage, index) => {
    const part = { id: passage.id, start: start / total, size: sizes[index]! / total }
    start += sizes[index]!
    return part
  })
}
