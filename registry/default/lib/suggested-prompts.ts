export type BlankOption = {
  id: string
  /** Goes into the sentence. */
  label: string
  /** Helps to choose, such as "2 open tickets". */
  detail?: string
}

/** A part of a suggestion that the person fills in. Without options or a date, they type it. */
export type PromptBlank = {
  /** What goes here, such as "customer". By default, the word between the brackets. */
  label?: string
  options?: BlankOption[]
  /** Lets the person pick a day, also next to options such as "last week". */
  date?: boolean | { min?: string; max?: string }
  /** Filled in from the start: the id of an option, a day such as "2026-12-24", or text. */
  value?: string
}

/** It has no functions or elements in it, so you can store it. */
export type SuggestedPrompt = {
  id: string
  /** What the AI gets. Put blanks in brackets, such as "Write to [customer] about the delay". */
  text: string
  /** What the AI will look at, such as "this invoice". Can hold the same blanks as the text. */
  looksAt?: string[]
  /** Settings for the blanks in this text, by the word between the brackets. */
  blanks?: Record<string, PromptBlank>
  /** Access or data the AI doesn't have. Always visible, before anything is picked. */
  missing?: {
    text: string
    /** True if the suggestion can't work without it. It can't be picked then. */
    blocks?: boolean
    /** Adds a button, such as "Connect calendar". */
    fixLabel?: string
  }
  /** Saved by the person. */
  own?: boolean
  /** The suggestion that this one was saved from. */
  from?: string
}

export type PickedPrompt = {
  id: string
  /** The whole sentence with every blank filled in. */
  text: string
  /** What was filled in: the id of an option, a day, or text. */
  values: Record<string, string>
  prompt: SuggestedPrompt
}

export type PromptPart = { text: string; blank?: undefined } | { blank: string; text?: undefined }

/** Cuts a text at its blanks. A Markdown link such as `[this](https://…)` is not a blank. */
export function promptParts(text: string): PromptPart[] {
  const parts: PromptPart[] = []
  let end = 0
  for (const match of text.matchAll(/\[([^[\]\n]{1,40})\](?!\()/g)) {
    const blank = match[1]!.trim()
    if (!blank) continue
    if (match.index > end) parts.push({ text: text.slice(end, match.index) })
    parts.push({ blank })
    end = match.index + match[0].length
  }
  if (end < text.length) parts.push({ text: text.slice(end) })
  return parts
}

/** The names of the blanks, each one once. */
export const blankNames = (text: string) => [...new Set(promptParts(text).flatMap((part) => part.blank ?? []))]

export const fillPrompt = (text: string, show: (blank: string) => string) =>
  promptParts(text)
    .map((part) => part.text ?? show(part.blank))
    .join("")

const isDay = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))

/** "2026-12-24" as "24 December 2026". Read as a day without a time zone, so it never moves. */
export const dayText = (day: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(day))

export function isAllowedDay({ date }: PromptBlank, day: string) {
  if (!date || !isDay(day)) return false
  const { min, max } = date === true ? {} : date
  return (!min || day >= min) && (!max || day <= max)
}

/** What a value looks like in the sentence. Empty if it is not filled in, or if the option is gone. */
export function blankText(blank: PromptBlank, value = ""): string {
  const option = blank.options?.find((item) => item.id === value)
  if (option) return option.label
  if (isAllowedDay(blank, value)) return dayText(value)
  return blank.options || blank.date ? "" : value.trim()
}

/** "a", "a and b", "a, b and c". */
export const listText = (items: string[]) =>
  items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`

/**
 * Makes a copy for the person to keep. What they filled in stays filled in and can still be changed,
 * except single days, because those would soon be old.
 */
export function keepPrompt(prompt: SuggestedPrompt, blanks: Record<string, PromptBlank>, values: Record<string, string>, id: string): SuggestedPrompt {
  const kept = blankNames(prompt.text).map((name) => {
    const blank = blanks[name] ?? {}
    const { value: _, ...rest } = blank
    const value = values[name]
    return [name, value && blankText(blank, value) && !isAllowedDay(blank, value) ? { ...rest, value } : rest] as const
  })
  const { blanks: _, ...rest } = prompt
  return { ...rest, id, own: true, from: prompt.id, ...(kept.length > 0 && { blanks: Object.fromEntries(kept) }) }
}

const plain = (text: string) => text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()

/** Options that hold every word. Accents don't matter. */
export function matchOptions(options: BlankOption[], query: string) {
  const words = plain(query).split(/\s+/).filter(Boolean)
  return options.filter((option) => words.every((word) => plain(`${option.label} ${option.detail ?? ""}`).includes(word)))
}
