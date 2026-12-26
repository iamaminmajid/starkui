export type ClaimVerdict = "supported" | "contradicted" | "unchecked" | "no-claim"

export type ClaimEvidence = {
  /** Id of a source in the list next to the text. */
  sourceId: string
  /** The exact words from that source. Use … for parts you leave out. */
  quote?: string
}

/** Plain data, so the model or service that checks the text can write it as JSON. */
export type Claim = {
  id: string
  /** The exact words from the text. Markdown and source markers in between don't matter. */
  text: string
  /** Use "no-claim" for words with nothing to check, such as "Kind regards". */
  verdict: ClaimVerdict
  evidence?: ClaimEvidence[]
  /** Why it is contradicted or could not be checked. */
  note?: string
  /** For a contradicted claim: the wrong words, exactly as in the text, and what the source says instead. */
  correction?: { from: string; to: string }
  /** What a person decided. Set by `settleClaim` and `correctClaim`. */
  settled?: {
    how: "checked" | "kept" | "corrected"
    by?: string
    /** The words before the correction, so it can be undone. */
    before?: string
  }
}

export type CheckedText = { text: string; claims: Claim[] }

export type ClaimSource = {
  id: string
  title: string
  /** False when the agent could not check this source. */
  checked?: boolean
}

export type ReadClaimsOptions = {
  sources: ClaimSource[]
  /** Full text of each source by id. With it, every quote is looked up instead of trusted. */
  sourceTexts?: Record<string, string>
}

export type ClaimStatus = "supported" | "contradicted" | "unchecked" | "settled"

/** Why something counts as not checked. */
export type UncheckedReason = "skipped" | "unsure" | "no-source" | "unchecked-source" | "no-quote" | "wrong-quote"

export type ReadClaim = Claim & {
  status: ClaimStatus
  reason?: UncheckedReason
  /** The source behind `reason`, if there is one. */
  reasonSource?: ClaimSource
  /** Where it is in the Markdown text. */
  start: number
  end: number
  /** End of the source markers that belong to it. */
  markersEnd: number
  /** Ids of the sources the text itself names for this claim. */
  cited: string[]
}

export type ClaimReading = {
  /** In the order of the text, including the parts the checker skipped. */
  claims: ReadClaim[]
  /** Claims whose words are not in the text, for example because someone changed them. */
  missing: Claim[]
  /** Claims a person still has to look at. */
  open: ReadClaim[]
}

/** `text` is for comparing. `shown` has the same length but keeps capitals, which mark where sentences start. */
type Plain = { text: string; shown: string; at: number[] }

const alike: Record<string, string> = {
  "’": "'", "‘": "'", "“": '"', "”": '"', "„": '"', "«": '"', "»": '"', "–": "-", "—": "-", "−": "-", "\u2011": "-", "|": " ",
}

const hide = (match: string) => match.replace(/[^\n]/g, "\0")

/** Blanks out everything a reader doesn't see. Keeps the length, so positions still fit the Markdown. */
function maskMarkdown(markdown: string, isWholeText: boolean) {
  if (isWholeText) {
    markdown = markdown
      .replace(/^ {0,3}(`{3,}|~{3,})[^\n]*(?:\n(?! {0,3}\1)[^\n]*)*(?:\n {0,3}\1[^\n]*)?/gm, hide)
      .replace(/^[ \t]*\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/gm, hide)
  }
  // A number at the start of a claim may be a date, such as "29. Dezember", so it only counts as a list in the whole text.
  const lineStart = isWholeText
    ? /^[ \t]*(?:>[ \t]?)*(?:(?:[-*+]|\d{1,9}[.)])[ \t]+)?(?:\[[ x]\][ \t]+)?(?:#{1,6}[ \t]+)?/gim
    : /^[ \t]*(?:>[ \t]?)*(?:[-*+][ \t]+)?(?:\[[ x]\][ \t]+)?(?:#{1,6}[ \t]+)?/gim
  return markdown
    .replace(lineStart, hide)
    .replace(/[ \t]*\[\[[^[\]]+\]\]/g, hide)
    .replace(/\]\([^()\s]*(?:\([^()\s]*\)[^()\s]*)*(?:\s+"[^"\n]*")?\)/g, hide)
    .replace(/!?\[|\]/g, hide)
    .replace(/<\/?[a-z][a-z0-9-]*(?:\s[^>\n]*)?\/?>/gi, hide)
    .replace(/\\(?=[!-/:-@[-`{-~])|[*`]|~~/g, hide)
    .replace(/(?<![\p{L}\p{N}])_+|_+(?![\p{L}\p{N}])/gu, hide)
}

/** The words a reader sees, with the position of every character in the Markdown. */
function toPlain(masked: string, start = 0, end = masked.length): Plain {
  const plain: Plain = { text: "", shown: "", at: [] }
  for (let i = start; i < end; i++) {
    const char = masked[i]!
    if (char === "\0") continue
    let next = alike[char] ?? char
    if (/\s/.test(next)) {
      if (plain.text === "" || plain.text.endsWith(" ")) continue
      next = " "
    }
    const lower = next.toLowerCase()
    plain.text += lower.length === 1 ? lower : next
    plain.shown += next
    plain.at.push(i)
  }
  if (plain.text.endsWith(" ")) {
    plain.text = plain.text.slice(0, -1)
    plain.shown = plain.shown.slice(0, -1)
    plain.at.pop()
  }
  return plain
}

/** A claim or quote as a reader sees it, without Markdown. */
export function claimWords(text: string) {
  return maskMarkdown(text, false).replaceAll("\0", "").replace(/\s+/g, " ").trim()
}

const isWord = (char = "") => /[\p{L}\p{N}]/u.test(char)

/** Finds whole words only, so "14 days" is never found in "1.14 days", nor "€84" in "€84.50". */
function findAll(text: string, words: string) {
  const found: number[] = []
  if (!words) return found
  for (let at = text.indexOf(words); at !== -1; at = text.indexOf(words, at + 1)) {
    const before = text.slice(Math.max(0, at - 2), at)
    const after = text.slice(at + words.length, at + words.length + 2)
    const cutsStart = isWord(words[0]) && (isWord(before.at(-1)) || (/^\d/.test(words) && /(?:\d[.,:/]|-)$/.test(before)))
    const cutsEnd = isWord(words.at(-1)) && (isWord(after[0]) || (/\d$/.test(words) && /^(?:[.,:/]\d| ?[%‰])/.test(after)))
    if (!cutsStart && !cutsEnd) found.push(at)
  }
  return found
}

/** Looks a quote up in the full text of its source. Parts around "…" have to follow each other. */
export function hasQuote(sourceText: string, quote: string) {
  const plain = (text: string) => toPlain(text).text
  const text = plain(sourceText)
  const parts = quote
    .split(/\[?(?:…|\.{3})\]?/)
    .map((part) => plain(part).replace(/^["'\s]+|["'\s]+$/g, ""))
    .filter(Boolean)
  let from = 0
  for (const part of parts) {
    const at = findAll(text, part).find((index) => index >= from)
    if (at === undefined) return false
    from = at + part.length
  }
  return parts.length > 0
}

type Unit = { start: number; end: number; kind: "text" | "row" | "title" }

/** Paragraphs, list items, table rows and headings. A sentence never runs across two of them. */
function toUnits(markdown: string, masked: string) {
  const units: Unit[] = []
  let open = false
  let inTable = false
  let at = 0
  for (const line of markdown.split("\n")) {
    const end = at + line.length
    const last = units.at(-1)
    if (!masked.slice(at, end).replaceAll("\0", "").trim()) {
      // A line of dashes makes the line above it a table header or a heading.
      if (/^[\s|:-]*-[\s|:-]*$/.test(line) && last && last.end === at - 1) {
        inTable = line.includes("|") || markdown.slice(last.start, last.end).includes("|")
        last.kind = "title"
      } else inTable = false
      open = false
    } else if (inTable) {
      units.push({ start: at, end, kind: "row" })
    } else if (/^\s*#{1,6}\s/.test(line)) {
      units.push({ start: at, end, kind: "title" })
      open = false
    } else if (!open || /^\s*(?:>\s*)*(?:[-*+]|\d{1,9}[.)])\s/.test(line)) {
      units.push({ start: at, end, kind: "text" })
      open = true
    } else {
      last!.end = end
    }
    at = end + 1
  }
  return units
}

const sentences = new Intl.Segmenter(undefined, { granularity: "sentence" })

/** Everything no claim covers. Short leftovers inside a checked sentence, such as "and so", don't count. */
function findSkipped(markdown: string, masked: string, taken: { start: number; end: number }[]) {
  const skipped: { start: number; end: number }[] = []
  for (const unit of toUnits(markdown, masked)) {
    const plain = toPlain(masked, unit.start, unit.end)
    const parts =
      unit.kind === "text"
        ? [...sentences.segment(plain.shown)].map(({ index, segment }) => ({ index, segment }))
        : [{ index: 0, segment: plain.text }]
    for (const { index, segment } of parts) {
      const runs: number[][] = [[]]
      for (let i = index; i < index + segment.length; i++) {
        const at = plain.at[i]!
        if (taken.some((range) => at >= range.start && at < range.end)) runs.push([])
        else runs.at(-1)!.push(i)
      }
      for (const run of runs) {
        while (run.length && !/[^\s.,;:!?'"()-]/.test(plain.text[run[0]!]!)) run.shift()
        while (run.length && !isWord(plain.text[run.at(-1)!])) run.pop()
        if (run.length === 0) continue
        const words = plain.text.slice(run[0]!, run.at(-1)! + 1)
        const whole = runs.length === 1 && unit.kind !== "title"
        if (!/[\p{L}\p{N}]/u.test(words)) continue
        if (whole || /\p{N}/u.test(words) || (unit.kind !== "title" && words.split(" ").length >= 5)) {
          skipped.push({ start: plain.at[run[0]!]!, end: plain.at[run.at(-1)!]! + 1 })
        }
      }
    }
  }
  return skipped
}

/** A verdict only counts with a source that was checked and, if its text is known, a quote that is really in it. */
function judge(claim: Claim, { sources, sourceTexts }: ReadClaimsOptions): Pick<ReadClaim, "status" | "reason" | "reasonSource"> {
  if (claim.settled) return { status: "settled" }
  if (claim.verdict !== "supported" && claim.verdict !== "contradicted") return { status: "unchecked", reason: "unsure" }

  let problem: Pick<ReadClaim, "reason" | "reasonSource"> = { reason: "no-source" }
  for (const { sourceId, quote } of claim.evidence ?? []) {
    const source = sources.find((item) => item.id === sourceId)
    if (!source) continue
    const text = sourceTexts && Object.hasOwn(sourceTexts, sourceId) ? sourceTexts[sourceId] : undefined
    if (source.checked === false) problem = { reason: "unchecked-source", reasonSource: source }
    else if (text === undefined) return { status: claim.verdict }
    else if (!quote?.trim()) problem = { reason: "no-quote", reasonSource: source }
    else if (!hasQuote(text, quote)) problem = { reason: "wrong-quote", reasonSource: source }
    else return { status: claim.verdict }
  }
  return { status: "unchecked", ...problem }
}

const marker = /\[\[([^[\]]+)\]\]/g

/**
 * Places every claim in the text and decides what counts as checked.
 * Text that no claim covers is returned as not checked too, so nothing passes just because the checker skipped it.
 */
export function readClaims({ text, claims }: CheckedText, options: ReadClaimsOptions): ClaimReading {
  const masked = maskMarkdown(text, true)
  const plain = toPlain(masked)
  const taken: { start: number; end: number }[] = []
  const placed: ReadClaim[] = []
  const missing: Claim[] = []

  for (const claim of claims) {
    const words = toPlain(maskMarkdown(claim.text, false)).text
    const range = findAll(plain.text, words)
      .map((at) => ({ start: plain.at[at]!, end: plain.at[at + words.length - 1]! + 1 }))
      .find(({ start, end }) => !taken.some((other) => start < other.end && end > other.start))
    if (!range) {
      if (claim.verdict !== "no-claim") missing.push(claim)
      continue
    }
    taken.push(range)
    if (claim.verdict !== "no-claim" || claim.settled) {
      placed.push({ ...claim, ...range, ...judge(claim, options), markersEnd: range.end, cited: [] })
    }
  }

  const ids = new Set(claims.map((claim) => claim.id))
  for (const range of findSkipped(text, masked, taken)) {
    const words = text.slice(range.start, range.end)
    // Named after the words, so it stays the same when something else in the text changes.
    let id = `skipped:${words}`
    while (ids.has(id)) id += "+"
    ids.add(id)
    placed.push({
      id,
      text: words,
      verdict: "unchecked",
      status: "unchecked",
      reason: "skipped",
      ...range,
      markersEnd: range.end,
      cited: [],
    })
  }

  placed.sort((a, b) => a.start - b.start)
  for (const claim of placed) {
    // Markers right behind the claim belong to it, with at most the end of the sentence in between.
    const behind = text.slice(claim.end).match(/^[\s.,;:!?)*_"'”’]*?(?:[ \t]*\[\[[^[\]]+\]\])+/)?.[0]
    if (behind && !behind.includes("\n")) claim.markersEnd = claim.end + behind.length
    claim.cited = [...new Set([...text.slice(claim.start, claim.markersEnd).matchAll(marker)].map((match) => match[1]!))]
  }

  return {
    claims: placed,
    missing,
    open: placed.filter(({ status }) => status === "contradicted" || status === "unchecked"),
  }
}

export const verdictText: Record<Exclude<ClaimStatus, "settled">, string> = {
  supported: "Backed up",
  contradicted: "Contradicted",
  unchecked: "Not checked",
}

/** Says why something counts as not checked. */
export function whyUnchecked({ reason, reasonSource, verdict, note }: ReadClaim) {
  const said = verdict === "contradicted" ? "contradicted" : "backed up"
  const source = `“${reasonSource?.title}”`
  switch (reason) {
    case "skipped":
      return "The checker said nothing about this."
    case "no-source":
      return `The checker called this ${said}, but gave no source.`
    case "unchecked-source":
      return `The checker relied on ${source}, which could not be checked itself.`
    case "no-quote":
      return `The checker called this ${said}, but gave no exact words from ${source}.`
    case "wrong-quote":
      return `The checker quoted words that are not in ${source}.`
    default:
      return note ?? "The checker could not confirm this or rule it out."
  }
}

const settledText = { checked: "Checked", kept: "Kept", corrected: "Corrected" }

export function settledBy({ settled }: Claim) {
  return settled ? `${settledText[settled.how]} by ${settled.by ?? "a person"}` : ""
}

function replaceClaim(claims: Claim[], old: ReadClaim, next: Claim) {
  return claims.some((claim) => claim.id === old.id)
    ? claims.map((claim) => (claim.id === old.id ? next : claim))
    : [...claims, next]
}

/** Drops what was only worked out from the text, so it is never stored. */
function toClaim({ status: _s, reason: _r, reasonSource: _q, start: _a, end: _b, markersEnd: _m, cited: _c, ...claim }: ReadClaim): Claim {
  return claim
}

/** A person checked this themselves, or keeps it although a source says otherwise. */
export function settleClaim({ text, claims }: CheckedText, claim: ReadClaim, by?: string): CheckedText {
  const how = claim.status === "contradicted" ? "kept" : "checked"
  return { text, claims: replaceClaim(claims, claim, { ...toClaim(claim), settled: { how, by } }) }
}

/** The corrected words, or null when the wrong words are not in the claim exactly once. Then a person has to rewrite it. */
function corrected(text: string, claim: ReadClaim) {
  const { from, to } = claim.correction ?? {}
  if (claim.status !== "contradicted" || !from || !to) return null
  const parts = text.slice(claim.start, claim.end).split(from)
  return parts.length === 2 ? parts.join(to) : null
}

export function canCorrect(text: string, claim: ReadClaim) {
  return corrected(text, claim) !== null
}

/** Puts what the source says into the text. Changes nothing when `canCorrect` is false. */
export function correctClaim({ text, claims }: CheckedText, claim: ReadClaim, by?: string): CheckedText {
  const words = corrected(text, claim)
  if (words === null) return { text, claims }
  const before = text.slice(claim.start, claim.end)
  return {
    text: text.slice(0, claim.start) + words + text.slice(claim.end),
    claims: replaceClaim(claims, claim, { ...toClaim(claim), text: words, settled: { how: "corrected", by, before } }),
  }
}

/** Takes back what a person decided, and puts the old words back after a correction. */
export function undoClaim({ text, claims }: CheckedText, claim: ReadClaim): CheckedText {
  const { settled, ...rest } = toClaim(claim)
  const before = settled?.before
  if (before === undefined) return { text, claims: replaceClaim(claims, claim, rest) }
  return {
    text: text.slice(0, claim.start) + before + text.slice(claim.end),
    claims: replaceClaim(claims, claim, { ...rest, text: before }),
  }
}
