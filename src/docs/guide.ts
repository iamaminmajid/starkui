const files = import.meta.glob<string>(["../../docs/components/*.md", "!../../docs/components/README.md"], { query: "?raw", import: "default", eager: true })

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

/** Reads a guide: when to use the component, code, then a list. */
export function readGuide(text: string): Guide {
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

/** The guide in docs/components, without its title. */
export function findGuide(name: string): Guide | undefined {
  const text = files[`../../docs/components/${name}.md`]
  return text === undefined ? undefined : readGuide(text.replace(/^# .*\n/, ""))
}
