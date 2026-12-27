/** Something picked from a menu. `start` and `end` say where it is in the text. */
export type PromptMention = { id: string; trigger: string; label: string; start: number; end: number }

/** Long pasted text, kept out of the text field. */
export type PromptPaste = { id: string; text: string }

/** Everything someone has written but not sent. It has no functions or elements in it, so you can store it. */
export type PromptDraft<Attachment = unknown> = {
  text: string
  mentions: PromptMention[]
  pastes: PromptPaste[]
  /** Yours to fill. They are sent, queued and put back together with the text. */
  attachments: Attachment[]
}

export function newDraft<Attachment = never>(text = ""): PromptDraft<Attachment> {
  return { text, mentions: [], pastes: [], attachments: [] }
}

export const isEmptyDraft = (draft: PromptDraft) => !draft.text.trim() && draft.pastes.length === 0 && draft.attachments.length === 0

/** Removes empty space around the text and keeps the mentions in place. */
export function trimDraft<A>(draft: PromptDraft<A>): PromptDraft<A> {
  const cut = draft.text.length - draft.text.trimStart().length
  return {
    ...draft,
    text: draft.text.trim(),
    mentions: draft.mentions.map((mention) => ({ ...mention, start: mention.start - cut, end: mention.end - cut })),
  }
}

/** Puts one draft in front of another, for example when a queued message goes back into a field that has text. */
export function joinDrafts<A>(first: PromptDraft<A>, second: PromptDraft<A>): PromptDraft<A> {
  const head = first.text && second.text ? `${first.text}\n\n` : first.text
  return {
    text: head + second.text,
    mentions: [
      ...first.mentions,
      ...second.mentions.map((mention) => ({ ...mention, start: mention.start + head.length, end: mention.end + head.length })),
    ],
    pastes: [...first.pastes, ...second.pastes],
    attachments: [...first.attachments, ...second.attachments],
  }
}

/** The whole message as plain text, with pasted pieces first, as they are shown. */
export const draftToText = (draft: PromptDraft) =>
  [...draft.pastes.map((paste) => paste.text), draft.text].filter((part) => part.trim()).join("\n\n")

const mentionText = (mention: Pick<PromptMention, "trigger" | "label">) => mention.trigger + mention.label
const overlaps = (a: { start: number; end: number }, b: { start: number; end: number }) => a.start < b.end && b.start < a.end

/**
 * Applies an edit. Mentions after it move along, and one that was changed becomes normal text.
 * `known` are mentions picked earlier. If one comes back, for example through undo, it is linked again,
 * unless two different things have the same name.
 */
export function editText<A>(draft: PromptDraft<A>, text: string, known: PromptMention[] = []): PromptDraft<A> {
  const before = draft.text
  const shortest = Math.min(before.length, text.length)
  let start = 0
  while (start < shortest && before[start] === text[start]) start++
  let tail = 0
  while (tail < shortest - start && before[before.length - 1 - tail] === text[text.length - 1 - tail]) tail++
  const shift = text.length - before.length
  const changedEnd = text.length - tail

  const mentions = draft.mentions
    .map((mention) => (mention.start >= before.length - tail ? { ...mention, start: mention.start + shift, end: mention.end + shift } : mention))
    .filter((mention) => text.slice(mention.start, mention.end) === mentionText(mention))

  for (const mention of known) {
    const word = mentionText(mention)
    if (known.some((other) => mentionText(other) === word && other.id !== mention.id)) continue
    let at = text.indexOf(word, Math.max(0, start - word.length))
    while (at >= 0 && at < changedEnd) {
      const found = { ...mention, start: at, end: at + word.length }
      if (found.end > start && !mentions.some((other) => overlaps(other, found))) mentions.push(found)
      at = text.indexOf(word, at + word.length)
    }
  }
  return { ...draft, text, mentions: mentions.sort((a, b) => a.start - b.start) }
}

/** Japanese and Chinese keyboards type wide versions of these characters. */
const wide: Record<string, string> = { "＠": "@", "／": "/", "＃": "#" }

export type PromptQuery = { trigger: string; query: string; start: number }

/** Finds what is being looked up at the cursor, such as "@lea". Not in "lea@home.org" or "and/or". */
export function findQuery(
  { text, mentions }: Pick<PromptDraft, "text" | "mentions">,
  cursor: number,
  triggers: { trigger: string; onlyAtStart?: boolean }[]
): PromptQuery | null {
  for (let at = cursor - 1; at >= 0 && at > cursor - 50; at--) {
    const char = text[at]!
    if (char === "\n" || mentions.some((mention) => at >= mention.start && at < mention.end)) return null
    const found = triggers.find((entry) => entry.trigger === (wide[char] ?? char))
    if (!found) continue
    const query = text.slice(at + 1, cursor)
    if (/^\s/.test(query)) return null
    if (/[\p{Script=Latin}\p{N}._+-]$/u.test(text.slice(0, at))) continue
    if (found.onlyAtStart && text.slice(0, at).trim()) continue
    return { trigger: found.trigger, query, start: at }
  }
  return null
}

const plain = (text: string) => text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()

/** Items that hold every word, with those that start with the query first. Accents don't matter. */
export function matchItems<Item extends { label: string; detail?: string; keywords?: string }>(items: Item[], query: string): Item[] {
  const search = plain(query).trim()
  if (!search) return items
  const words = search.split(/\s+/)
  const found = items.filter((item) => {
    const text = plain(`${item.label} ${item.detail ?? ""} ${item.keywords ?? ""}`)
    return words.every((word) => text.includes(word))
  })
  const rank = (item: Item) => {
    const label = plain(item.label)
    return label.startsWith(search) ? 0 : label.includes(search) ? 1 : 2
  }
  return found.sort((a, b) => rank(a) - rank(b))
}

export const countLines = (text: string) => text.split("\n").length
