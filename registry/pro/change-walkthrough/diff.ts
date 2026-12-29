/** Reads a git diff, and writes a patch that takes chosen parts of it back out. No git needed. */

export type DiffLine = {
  type: "add" | "del" | "same"
  text: string
  /** Line number before the change. Missing on added lines. */
  old?: number
  /** Line number after the change. Missing on removed lines. */
  new?: number
  /** The file ends here without a line break. */
  noEol?: boolean
}

export type DiffHunk = { oldStart: number; newStart: number; lines: DiffLine[] }

export type DiffFile = {
  path: string
  /** Where the file was before. The same as `path` unless it was renamed or copied. */
  oldPath: string
  status: "added" | "deleted" | "renamed" | "copied" | "changed"
  oldMode?: string
  newMode?: string
  /** The diff has no text for it, so nobody can read this change here. */
  binary: boolean
  hunks: DiffHunk[]
}

export type ParsedDiff = {
  files: DiffFile[]
  /** What could not be read, in plain words. Never leave these out: they are changes nobody sees. */
  problems: string[]
}

/** Git writes unusual names as "caf\303\251.txt", byte by byte. */
function unquote(name: string) {
  if (!/^".*"$/.test(name)) return name
  const bytes: number[] = []
  const named: Record<string, number> = { n: 10, t: 9, r: 13, a: 7, b: 8, f: 12, v: 11, '"': 34, "\\": 92 }
  const encoder = new TextEncoder()
  for (const [part, octal, letter] of name.slice(1, -1).matchAll(/\\([0-7]{3})|\\(.)|[^\\]+/g)) {
    if (octal) bytes.push(parseInt(octal, 8))
    else if (letter) bytes.push(named[letter] ?? letter.charCodeAt(0))
    else bytes.push(...encoder.encode(part))
  }
  return new TextDecoder().decode(new Uint8Array(bytes))
}

const cleanPath = (raw: string) => {
  const name = unquote(raw.replace(/\r$/, "").replace(/\t[^"]*$/, ""))
  return name === "/dev/null" ? null : name.replace(/^[abciwo]\//, "")
}

/** "a/x b/x" has no separator a name couldn't also contain, so the two halves are compared. */
function pathsFromGitLine(rest: string): [string, string] | null {
  const quoted = rest.match(/^("(?:[^"\\]|\\.)*"|\S+) ("(?:[^"\\]|\\.)*"|\S+)$/)
  if (quoted) return [cleanPath(quoted[1]!) ?? "", cleanPath(quoted[2]!) ?? ""]
  const half = (rest.length - 1) / 2
  const [before, after] = [cleanPath(rest.slice(0, half)), cleanPath(rest.slice(half + 1))]
  return before && before === after ? [before, before] : null
}

export function parseDiff(text: string): ParsedDiff {
  const rows = text.split("\n")
  const files: DiffFile[] = []
  const problems: string[] = []
  let file: DiffFile | null = null

  const open = (oldPath: string, path: string): DiffFile => {
    const next: DiffFile = { path, oldPath, status: "changed", binary: false, hunks: [] }
    files.push(next)
    return next
  }

  for (let at = 0; at < rows.length; at++) {
    const row = rows[at]!.replace(/\r$/, "")

    if (row.startsWith("diff --git ")) {
      const paths = pathsFromGitLine(row.slice(11))
      file = open(paths?.[0] ?? "", paths?.[1] ?? "")
      continue
    }
    if (/^diff --(cc|combined) /.test(row)) {
      problems.push(`${unquote(row.replace(/^diff --\w+ /, ""))} is a merge of two versions. That kind of diff can’t be read here.`)
      file = null
      continue
    }

    const hunk = row.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/)
    if (hunk && file) {
      let [oldLeft, newLeft] = [Number(hunk[2] ?? 1), Number(hunk[4] ?? 1)]
      let [oldAt, newAt] = [Number(hunk[1]), Number(hunk[3])]
      const lines: DiffLine[] = []
      // Counting is the only safe way to find the end: a removed "-- x" looks just like a file header.
      while ((oldLeft > 0 || newLeft > 0) && at + 1 < rows.length) {
        const line = rows[at + 1]!
        const sign = line[0]
        const body = line.slice(1)
        if (sign === "+" && newLeft > 0) {
          lines.push({ type: "add", text: body, new: newAt++ })
          newLeft--
        } else if (sign === "-" && oldLeft > 0) {
          lines.push({ type: "del", text: body, old: oldAt++ })
          oldLeft--
        } else if ((sign === " " || line === "" || line === "\r") && oldLeft > 0 && newLeft > 0 && !(line === "" && at + 2 >= rows.length)) {
          lines.push({ type: "same", text: body, old: oldAt++, new: newAt++ })
          oldLeft--
          newLeft--
        } else if (sign === "\\" && lines.length > 0) {
          lines.at(-1)!.noEol = true
        } else break
        at++
      }
      if (rows[at + 1]?.startsWith("\\") && lines.length > 0) {
        lines.at(-1)!.noEol = true
        at++
      }
      if (oldLeft > 0 || newLeft > 0) problems.push(`The diff is cut off in ${file.path}. The rest of that change is missing.`)
      file.hunks.push({ oldStart: Number(hunk[1]), newStart: Number(hunk[3]), lines })
      continue
    }

    if (row.startsWith("--- ") && rows[at + 1]?.startsWith("+++ ")) {
      // A plain diff has no "diff --git" line, so this is where its next file starts.
      if (!file || file.hunks.length > 0) file = open("", "")
      const [before, after] = [cleanPath(row.slice(4)), cleanPath(rows[++at]!.slice(4))]
      if (before === null) file.status = "added"
      if (after === null) file.status = "deleted"
      file.path = after ?? before ?? file.path
      file.oldPath = before ?? file.path
      continue
    }
    if (!file || file.hunks.length > 0) continue

    let found: RegExpMatchArray | null
    if ((found = row.match(/^new file mode (\d+)/))) [file.status, file.newMode] = ["added", found[1]]
    else if ((found = row.match(/^deleted file mode (\d+)/))) [file.status, file.oldMode] = ["deleted", found[1]]
    else if ((found = row.match(/^old mode (\d+)/))) file.oldMode = found[1]
    else if ((found = row.match(/^new mode (\d+)/))) file.newMode = found[1]
    else if ((found = row.match(/^(rename|copy) from (.+)/))) {
      file.oldPath = unquote(found[2]!)
      file.status = found[1] === "copy" ? "copied" : "renamed"
    } else if ((found = row.match(/^(?:rename|copy) to (.+)/))) file.path = unquote(found[1]!)
    else if (/^(Binary files .* differ|GIT binary patch)/.test(row)) file.binary = true
  }

  for (const entry of files) if (!entry.path) problems.push("One file in the diff has no readable name.")
  if (files.length === 0 && text.trim()) problems.push("This isn’t a diff that can be read here. Use the output of git diff.")
  return { files, problems }
}

/** A short id for some text. Good for telling versions apart, not for security. */
export function shortHash(text: string) {
  let [a, b] = [0xdeadbeef, 0x41c6ce57]
  for (let at = 0; at < text.length; at++) {
    const code = text.charCodeAt(at)
    a = Math.imul(a ^ code, 2654435761)
    b = Math.imul(b ^ code, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36)
}

/** Which lines of a file to take back. `file` stands for its rename or its new permissions. */
export type UndoPart = { file: DiffFile; hunk?: DiffHunk; from?: number; to?: number }

const quoteName = (name: string) =>
  /["\\\x00-\x1f\x7f]/.test(name)
    ? `"${name.replace(/["\\]/g, "\\$&").replace(/[\x00-\x1f\x7f]/g, (char) => `\\${char.charCodeAt(0).toString(8).padStart(3, "0")}`)}"`
    : name

/** Writes a patch for the code as it is now. `git apply` then takes out exactly these parts and leaves the rest. */
export function undoPatch(parts: UndoPart[]) {
  let patch = ""
  for (const file of new Set(parts.map((part) => part.file))) {
    if (file.binary) continue
    const own = parts.filter((part) => part.file === file)
    const wholeFile = own.some((part) => !part.hunk)
    const removes = file.status === "added"
    const restores = file.status === "deleted"
    const renames = file.status === "renamed" && wholeFile
    const target = renames ? file.oldPath : file.path
    const [a, b] = [quoteName(`a/${file.path}`), quoteName(`b/${target}`)]

    let head = `diff --git ${a} ${b}\n`
    if (removes) head += `deleted file mode ${file.newMode ?? "100644"}\n`
    else if (restores) head += `new file mode ${file.oldMode ?? "100644"}\n`
    else if (wholeFile && file.oldMode && file.newMode && file.oldMode !== file.newMode)
      head += `old mode ${file.newMode}\nnew mode ${file.oldMode}\n`
    if (renames) head += `rename from ${quoteName(file.path)}\nrename to ${quoteName(target)}\n`

    let body = ""
    let shift = 0
    for (const hunk of file.hunks) {
      const ranges = own.filter((part) => part.hunk === hunk)
      if (ranges.length === 0) continue
      const chosen = (at: number) => ranges.some((part) => at >= (part.from ?? 0) && at < (part.to ?? hunk.lines.length))
      const out: string[] = []
      let [before, after] = [0, 0]
      const write = (sign: string, line: DiffLine) => {
        out.push(sign + line.text + (line.noEol ? "\n\\ No newline at end of file" : ""))
        if (sign !== "+") before++
        if (sign !== "-") after++
      }
      let back: DiffLine[] = []
      hunk.lines.forEach((line, at) => {
        if (line.type === "same") {
          back.forEach((entry) => write("+", entry))
          back = []
          write(" ", line)
        } else if (line.type === "add") write(chosen(at) ? "-" : " ", line)
        else if (chosen(at)) back.push(line)
      })
      back.forEach((entry) => write("+", entry))
      const start = restores ? 0 : hunk.newStart
      const newStart = removes ? 0 : restores ? 1 : after === 0 ? start + shift - 1 : before === 0 ? start + shift + 1 : start + shift
      body += `@@ -${start},${before} +${Math.max(newStart, 0)},${after} @@\n${out.join("\n")}\n`
      shift += after - before
    }
    if (body) {
      // A name with a space needs a tab behind it, or git can't tell where the name ends.
      const end = (name: string) => (name.includes(" ") ? "\t" : "")
      head += `--- ${restores ? "/dev/null" : a + end(a)}\n+++ ${removes ? "/dev/null" : b + end(b)}\n`
    }
    patch += head + body
  }
  return patch
}
