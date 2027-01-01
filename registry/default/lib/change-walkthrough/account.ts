import type { ParsedDiff } from "@/registry/default/lib/change-walkthrough/diff"
import { namesFile, type AccountClaim, type AccountStep, type AgentAccount, type Cover, type DiffCheck } from "@/registry/default/lib/change-walkthrough/walkthrough"

/** Give this to the agent after its work, together with the request. `readAccount` reads the answer. */
export const accountInstructions = `Explain the change you just made to the person who has to review it.
Answer with JSON only, in this shape:
{
  "summary": "one sentence",
  "steps": [{
    "title": "what you did, in a few words",
    "why": "why it was needed",
    "asked": "the exact words of the request this answers, or false if nobody asked for it",
    "covers": [{ "path": "src/file.ts", "quote": "words copied from one changed line" }],
    "claims": [{ "text": "something you say is true", "check": { ... } }]
  }],
  "claims": [{ "text": "something you say about the whole change" }]
}
List every change you made, also small ones and ones nobody asked for. Give one cover for each separate place in a file.
"check" is optional. Use it only when the diff itself can prove the claim:
{ "type": "untouched", "paths": ["src/billing/**"] }
{ "type": "only-touches", "paths": ["src/checkout/**"] }
{ "type": "adds", "text": "words", "path": "src/file.ts" }
{ "type": "removes", "text": "words", "path": "src/file.ts" }
{ "type": "only-moves", "paths": ["src/moved.ts"] }
{ "type": "no-new-packages" }`

export type AccountReading = {
  account: AgentAccount
  /** What could not be used, in plain words. */
  problems: string[]
  /** `prose` is read by looking for file names and code words, so it is less exact. */
  format: "structured" | "prose"
}

type Loose = Record<string, unknown>
const isObject = (value: unknown): value is Loose => typeof value === "object" && value !== null && !Array.isArray(value)
const asText = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : undefined)
const asList = (value: unknown) => (Array.isArray(value) ? value : [])

function readCheck(value: unknown): DiffCheck | undefined {
  if (!isObject(value)) return
  const paths = asList(value.paths).filter((path): path is string => typeof path === "string" && path !== "")
  const text = asText(value.text)
  switch (value.type) {
    case "untouched":
    case "only-touches":
    case "only-moves":
      return paths.length ? { type: value.type, paths } : undefined
    case "adds":
    case "removes":
      return text ? { type: value.type, text, path: asText(value.path) } : undefined
    case "no-new-packages":
      return { type: "no-new-packages" }
  }
}

function readClaims(value: unknown, problems: string[]): AccountClaim[] {
  return asList(value).flatMap((entry): AccountClaim[] => {
    if (typeof entry === "string" && entry.trim()) return [{ text: entry.trim() }]
    const text = isObject(entry) && asText(entry.text)
    if (!isObject(entry) || !text) {
      problems.push("One claim has no text.")
      return []
    }
    const check = readCheck(entry.check)
    if (entry.check !== undefined && entry.check !== null && !check) problems.push(`The check for “${text}” can’t be run.`)
    return [{ id: asText(entry.id), text, check }]
  })
}

function readCover(value: unknown): Cover | null {
  if (typeof value === "string") return value.trim() ? { path: value.trim() } : null
  if (!isObject(value)) return null
  const lines = asList(value.lines).map(Number)
  const cover: Cover = {
    path: asText(value.path),
    quote: asText(value.quote),
    lines: lines.length === 2 && lines.every(Number.isInteger) ? [Math.min(...lines), Math.max(...lines)] : undefined,
  }
  return cover.path || cover.quote ? cover : null
}

function readStructured(data: Loose): AccountReading {
  const problems: string[] = []
  const steps = asList(data.steps).flatMap((entry, at): AccountStep[] => {
    if (!isObject(entry) || !asText(entry.title)) {
      problems.push(`Step ${at + 1} has no title and is left out.`)
      return []
    }
    return [
      {
        // Its own number, because two steps with one id would share their changes.
        id: `step-${at + 1}`,
        title: asText(entry.title)!,
        why: asText(entry.why),
        asked: entry.asked === false ? false : asText(entry.asked),
        covers: asList(entry.covers).flatMap((cover) => readCover(cover) ?? []),
        claims: readClaims(entry.claims, problems),
      },
    ]
  })
  return { account: { summary: asText(data.summary), steps, claims: readClaims(data.claims, problems) }, problems, format: "structured" }
}

const plain = (text: string) =>
  text
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\*\*|__|`/g, "")
    .trim()

/** Splits at sentence ends, but not inside "charge.ts" or "e.g. this". */
const sentences = (text: string) => plain(text).split(/(?<=[.!?])\s+(?=[A-Z“"])/).map((entry) => entry.trim()).filter(Boolean)

/** File names, and code words in backticks that really are on a changed line. */
function findCovers(text: string, diff: ParsedDiff): Cover[] {
  const covers: Cover[] = []
  const ticked = [...text.matchAll(/`([^`\n]+)`/g)].map((found) => found[1]!.trim())
  const pathlike = [...text.matchAll(/(?:[\w@.()[\]-]+\/)*[\w@.()[\]-]*\w\.[a-z]\w{0,9}\b/gi)].map((found) => found[0])
  const names = [...new Set([...ticked, ...pathlike])]
  const files = names.filter((name) => diff.files.some((file) => namesFile(file, name)))
  for (const path of files) covers.push({ path })
  for (const word of new Set(ticked)) {
    if (files.includes(word)) continue
    const quote = word.replace(/\(\)$/, "")
    if (quote.length < 3) continue
    for (const path of files.length ? files : [undefined]) {
      const probe = diff.files.some(
        (file) => (path === undefined || namesFile(file, path)) && file.hunks.some((hunk) => hunk.lines.some((line) => line.type !== "same" && line.text.includes(quote)))
      )
      if (probe) covers.push({ path, quote })
    }
  }
  // A path with a folder that isn't in the diff is a claim about a file that didn't change.
  for (const name of ticked) if (/^[\w@.-]+(\/[\w@.-]+)+\.\w+$/.test(name) && !files.includes(name)) covers.push({ path: name })
  return covers
}

function readProse(text: string, diff: ParsedDiff): AccountReading {
  type Block = { title?: string; body: string[] }
  const rows = text.replace(/\r/g, "").replace(/```[\s\S]*?```/g, "").split("\n")
  const hasHeadings = rows.some((row) => /^#{2,6}\s/.test(row))
  const intro: string[] = []
  const blocks: Block[] = []
  for (const row of rows) {
    const heading = row.match(/^#{1,6}\s+(.+)/)
    const bullet = row.match(/^(?:[-*+]|\d+[.)])\s+(.+)/)
    if (heading) {
      if (/^#\s/.test(row) && blocks.length === 0) intro.push(heading[1]!)
      else blocks.push({ title: heading[1]!, body: [] })
    } else if (bullet && !hasHeadings) blocks.push({ body: [bullet[1]!] })
    else if (row.trim()) (blocks.at(-1)?.body ?? intro).push(row.trim().replace(/^(?:[-*+]|\d+[.)])\s+(\[[ x]\]\s*)?/, ""))
  }
  // No headings and no list: every line of the text is about something.
  if (blocks.length === 0) for (const row of intro.splice(1)) blocks.push({ body: [row] })
  if (blocks.length === 0 && intro.length) blocks.push({ body: intro.splice(0) })

  const steps = blocks.map((block, at): AccountStep => {
    const all = [block.title ?? "", ...block.body].join("\n")
    // Several list entries under one heading are separate statements.
    const said = block.body.flatMap(sentences)
    const title = plain(block.title ?? said.shift() ?? "")
    return { id: `step-${at + 1}`, title: title.replace(/[.:]$/, ""), covers: findCovers(all, diff), claims: said.map((entry) => ({ text: entry })) }
  })
  return { account: { summary: intro.length ? plain(intro.join(" ")) : undefined, steps }, problems: [], format: "prose" }
}

/** Reads what the agent wrote: the JSON that `accountInstructions` asks for, or any commit message or pull request text. */
export function readAccount(text: string, diff: ParsedDiff): AccountReading {
  const [from, to] = [text.indexOf("{"), text.lastIndexOf("}")]
  const looksStructured = /^\s*(```\w*\s*)?\{/.test(text) || /"steps"\s*:/.test(text)
  if (looksStructured) {
    try {
      const data: unknown = JSON.parse(text.slice(from, to + 1))
      if (isObject(data) && Array.isArray(data.steps)) return readStructured(data)
    } catch {
      // Handled below: broken JSON must not be read as if it were a story.
    }
    return { account: { steps: [] }, problems: ["The agent’s account is broken JSON, so none of it is used."], format: "structured" }
  }
  return readProse(text, diff)
}
