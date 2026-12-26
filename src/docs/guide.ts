import readme from "../../README.md?raw"
import extra from "./extra.md?raw"
import { readExample } from "@/docs/example-files"
import { findItem } from "@/docs/site"

export type CodeBlock = { language: string; code: string }
export type Guide = {
  /** When to use it. */
  about: string
  /** What gets installed besides the screen, in words. */
  installs: string
  code: CodeBlock[]
  /** The list of things to know, and anything else that is not code. */
  notes: string
}

/** Splits Markdown at its "## " headings. Lines inside code are never headings. */
export function splitSections(markdown: string) {
  const sections = new Map<string, string>()
  let heading = ""
  let inCode = false
  for (const line of markdown.split("\n")) {
    if (line.startsWith("```")) inCode = !inCode
    if (!inCode && line.startsWith("## ")) heading = line.slice(3).trim()
    else sections.set(heading, `${sections.get(heading) ?? ""}${line}\n`)
  }
  return sections
}

export function readSection(text: string): Guide {
  const code: CodeBlock[] = []
  const rest = text.replace(/^```(\w*)\n([\s\S]*?)^```$/gm, (_, language: string, block: string) => {
    code.push({ language, code: block.trimEnd() })
    return ""
  })
  const start = rest.search(/^- /m)
  const intro = (start < 0 ? rest : rest.slice(0, start)).trim()
  const notes = start < 0 ? "" : rest.slice(start).trim()
  const installs = intro.search(/\bInstalls /)
  return {
    about: (installs < 0 ? intro : intro.slice(0, installs)).trim(),
    installs: installs < 0 ? "" : intro.slice(installs).trim(),
    code,
    notes: notes.replace(/\n{3,}/g, "\n\n"),
  }
}

const fromReadme = splitSections(readme)
const fromExtra = splitSections(extra)

export function findGuide(name: string): Guide | undefined {
  const main = fromReadme.get(readExample(name)?.heading ?? findItem(name)?.title ?? "")
  const more = fromExtra.get(name)
  if (!main && !more) return undefined
  const [a, b] = [main, more].map((text) => readSection(text ?? ""))
  return {
    about: a!.about || b!.about,
    installs: a!.installs || b!.installs,
    code: [...b!.code, ...a!.code],
    notes: [b!.notes, a!.notes].filter(Boolean).join("\n"),
  }
}
