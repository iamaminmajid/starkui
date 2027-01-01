import { diffWordsWithSpace } from "diff"

import { shortHash, undoPatch, type DiffFile, type DiffHunk, type DiffLine, type ParsedDiff, type UndoPart } from "@/registry/default/lib/change-walkthrough/diff"

/** Where the agent says a step happened. The more exact, the more changes count as explained. */
export type Cover = {
  /** A file in the diff. The end of the path is enough. */
  path?: string
  /** Lines after the change, such as [40, 58]. */
  lines?: [number, number]
  /** Words from a changed line. Safer than line numbers, which models often get wrong. */
  quote?: string
}

/** Something the diff itself can prove or disprove. */
export type DiffCheck =
  | { type: "untouched"; paths: string[] }
  | { type: "only-touches"; paths: string[] }
  | { type: "adds"; text: string; path?: string }
  | { type: "removes"; text: string; path?: string }
  /** Everything in these files was moved there or away, word for word. */
  | { type: "only-moves"; paths: string[] }
  | { type: "no-new-packages" }

export type AccountClaim = {
  id?: string
  /** What the agent says, in its own words. */
  text: string
  check?: DiffCheck
}

export type AccountStep = {
  id: string
  title: string
  why?: string
  /** The words of the request this step answers. They are looked up. `false`: the agent says nobody asked. */
  asked?: string | false
  covers: Cover[]
  claims?: AccountClaim[]
}

/** The agent's own account of the change. Nothing in it is taken as true. */
export type AgentAccount = { summary?: string; steps: AccountStep[]; claims?: AccountClaim[] }

/** What something other than the agent found out, such as a test run. */
export type CheckResult = {
  claimId: string
  /** Who or what checked it, such as "Test run 4182". */
  by: string
  passed: boolean
  /** `diffId(diff)` of the version that was checked. Without it, the result can't count. */
  diffId?: string
  detail?: string
}

export type Notice = { type: "test-off" | "fewer-checks" | "check-silenced" | "error-hidden" | "fewer-stops" | "package" | "address" | "secret" | "pipeline" | "deleted" | "executable"; text: string }

export type ShownLine = DiffLine & { moved?: string }

/** One place in the diff: lines that belong together, or something that happened to a whole file. */
export type Change = {
  /** Made from the content, so a decision never carries over to different code. */
  key: string
  file: DiffFile
  /** With a few unchanged lines around them. Empty when the file itself changed. */
  lines: ShownLine[]
  /** What happened to the file itself, such as "Renamed from a.ts". */
  fileNote?: string
  added: number
  removed: number
  /** `told`: the agent points at it. `loosely`: it only names the file. `never`: it says nothing. */
  told: "told" | "loosely" | "never"
  steps: string[]
  notices: Notice[]
  /** Every changed line was only moved. */
  movedOnly: boolean
  spacingOnly: boolean
  generated: boolean
  parts: UndoPart[]
}

export type ClaimStatus = "shown" | "wrong" | "passed" | "failed" | "outdated" | "unverified"
export type ReadClaim = { key: string; stepId?: string; text: string; status: ClaimStatus; detail?: string; /** The changes that prove it or disprove it. */ at?: string[] }

export type ReadStep = Omit<AccountStep, "claims" | "asked"> & {
  asked: "yes" | "not-in-request" | "own" | "unsaid"
  askedWords?: string
  changes: Change[]
  claims: ReadClaim[]
  /** The agent points at these, but the diff has nothing there. */
  missing: string[]
}

export type Walkthrough = {
  diffId: string
  changes: Change[]
  steps: ReadStep[]
  /** Claims about the whole change. */
  claims: ReadClaim[]
  /** The ones with a notice come first. */
  never: Change[]
  loosely: Change[]
  added: number
  removed: number
  problems: string[]
}

const contextLines = 3
/** Edits this close belong together, unless the agent explains only one of them. */
const joinGap = 2

export const flat = (text: string) => text.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim()

/** The version of a change. The same code gives the same id, whatever git printed around it. */
export const diffId = (diff: ParsedDiff) =>
  shortHash(
    diff.files
      .map((file) => [file.status, file.oldPath, file.path, file.oldMode, file.newMode, file.binary, ...file.hunks.flatMap((hunk) => [hunk.oldStart, hunk.newStart, ...hunk.lines.map((line) => line.type[0] + line.text)])].join("\n"))
      .join("\0")
  )

/** `src/pay/**`, `*.lock`, a folder such as `tests/`, or an exact path. */
export function matchesPath(path: string, pattern: string) {
  const clean = pattern.replace(/^\.?\//, "")
  if (!/[*?]/.test(clean)) return path === clean || path.startsWith(clean.replace(/\/?$/, "/"))
  const source = clean
    .split(/(\*\*\/|\*\*|\*|\?)/)
    .map((part) => ({ "**/": "(?:.*/)?", "**": ".*", "*": "[^/]*", "?": "[^/]" })[part] ?? part.replace(/[.+^${}()|[\]\\]/g, "\\$&"))
    .join("")
  return new RegExp(`^${source}$`).test(clean.includes("/") ? path : path.slice(path.lastIndexOf("/") + 1))
}

/** "charge.ts" is enough to mean "src/payments/charge.ts", but not "discharge.ts". */
export function namesFile(file: DiffFile, name: string) {
  const clean = name.replace(/^\.?\//, "").replace(/:\d+(-\d+)?$/, "")
  return clean !== "" && [file.path, file.oldPath].some((path) => path === clean || path.endsWith(`/${clean}`) || (/[*?]/.test(clean) && matchesPath(path, clean)))
}

const isTest = (path: string) => /(^|\/)(tests?|__tests__|spec)\/|[._-](test|spec)\.|(^|\/)test_[^/]*$|_test\.\w+$/.test(path)
const isGenerated = (path: string) =>
  /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lock|Cargo\.lock|poetry\.lock|uv\.lock|Gemfile\.lock|composer\.lock|go\.sum)$|\.min\.(js|css)$|\.snap$|(^|\/)(dist|node_modules|vendor)\//.test(path)
const isPipeline = (path: string) => /(^|\/)(\.github\/(workflows|actions)|\.circleci|\.husky)\/|(^|\/)(\.gitlab-ci\.yml|Jenkinsfile|CODEOWNERS)$/.test(path)

const turnsTestOff = /\b(it|test|describe|suite)\.(skip|only|todo)\b|\bx(it|describe)\(|@pytest\.mark\.(skip|xfail)|@(Disabled|Ignore)\b|\bt\.Skip\(|#\[ignore\]/
const asserts = /\b(expect|assert\w*)\s*[.(!]|^\s*assert\s|\bt\.(Error|Fatal)f?\(/
const silences = /eslint-disable|@ts-(ignore|nocheck|expect-error)|biome-ignore|#\s*(type:\s*ignore|noqa)|\/\/\s*nolint|#\[allow\(|\bas any\b/
const hidesError = /catch\s*(\([^)]*\))?\s*\{\s*(\/\/.*|\/\*.*\*\/\s*)?\}|except(\s+\w+)?:\s*pass\b|\.catch\(\s*\(\w*\)\s*=>\s*(\{\s*\}|null|undefined)\s*\)/
const stops = /^\s*(if\s*\(.*\)\s*)?(throw|raise|panic!?\()\b/
const secret = /\b(sk_live_\w{8,}|AKIA[0-9A-Z]{16}|gh[pousr]_\w{30,}|xox[abprs]-[\w-]{10,})|-----BEGIN [A-Z ]*PRIVATE KEY-----/
const packageLine = /^\s*"(@?[\w./-]+)":\s*"([~^>=<v]*\d[\w.+-]*|workspace:.*|\*|latest)",?\s*\r?$/

const packagesIn = (lines: DiffLine[], type: DiffLine["type"]) =>
  new Map(
    lines.flatMap((line) => {
      const found = line.type === type ? line.text.match(packageLine) : null
      return found && found[1] !== "version" ? [[found[1]!, found[2]!] as const] : []
    })
  )
const isPackageFile = (path: string) => /(^|\/)package\.json$/.test(path)

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`

/** Patterns that are easy to miss in a big change. They find what to read closely, not what is wrong. */
function findNotices(file: DiffFile, own: DiffLine[], moved: Map<DiffLine, string>): Notice[] {
  const lines = own.filter((line) => !moved.has(line))
  const added = lines.filter((line) => line.type === "add").map((line) => line.text)
  const removed = lines.filter((line) => line.type === "del").map((line) => line.text)
  const count = (texts: string[], pattern: RegExp) => texts.filter((text) => pattern.test(text)).length
  const more = (pattern: RegExp) => count(added, pattern) > count(removed, pattern)
  const notices: Notice[] = []
  const add = (type: Notice["type"], text: string) => notices.push({ type, text })

  if (isGenerated(file.path)) return []
  if (more(turnsTestOff)) add("test-off", "Switches off a test")
  const fewer = count(removed, asserts) - count(added, asserts)
  if (isTest(file.path) && fewer > 0) add("fewer-checks", `Tests check ${plural(fewer, "thing")} less`)
  if (more(silences)) add("check-silenced", "Silences a code check")
  if (hidesError.test(added.join("\n")) && !hidesError.test(removed.join("\n"))) add("error-hidden", "Hides an error")
  if (!isTest(file.path) && count(removed, stops) > count(added, stops)) add("fewer-stops", "No longer stops with an error")
  if (count(added, secret)) add("secret", "Looks like a secret key")
  if (isPackageFile(file.path)) {
    const before = packagesIn(lines, "del")
    for (const [name, version] of packagesIn(lines, "add")) {
      const old = before.get(name)
      if (old === undefined) add("package", `Adds the package ${name}`)
      else if (old !== version) add("package", `Moves ${name} from ${old} to ${version}`)
    }
  }
  const hosts = (texts: string[]) => new Set(texts.flatMap((text) => [...text.matchAll(/\bhttps?:\/\/([\w.-]+\.[a-z]{2,})/gi)].map((found) => found[1]!)))
  const known = hosts(removed)
  if (!isTest(file.path)) for (const host of hosts(added)) if (!known.has(host) && host !== "www.w3.org") add("address", `Adds the address ${host}`)
  if (isPipeline(file.path)) add("pipeline", "Changes how code is checked or released")
  return notices
}

/** Marks blocks that disappear in one place and turn up in another, word for word. */
function findMoves(files: DiffFile[]) {
  const moved = new Map<DiffLine, string>()
  const gone = new Map<string, { file: DiffFile; lines: DiffLine[]; at: number }[]>()
  const runs = (type: "add" | "del") =>
    files.flatMap((file) =>
      isGenerated(file.path)
        ? []
        : file.hunks.flatMap((hunk) => {
            const found: { file: DiffFile; lines: DiffLine[] }[] = []
            hunk.lines.forEach((line, at) => {
              if (line.type !== type) return
              if (hunk.lines[at - 1]?.type === type) found.at(-1)!.lines.push(line)
              else found.push({ file, lines: [line] })
            })
            return found
          })
    )
  for (const run of runs("del"))
    run.lines.forEach((line, at) => {
      const text = line.text.trim()
      if (text.length < 4) return
      const places = gone.get(text) ?? []
      // Very common lines would make this slow, and say nothing about a move.
      if (places.length < 20) gone.set(text, [...places, { ...run, at }])
    })
  for (const { file, lines } of runs("add"))
    for (let at = 0; at < lines.length; at++) {
      let best: { file: DiffFile; pairs: [DiffLine, DiffLine][] } | null = null
      for (const place of gone.get(lines[at]!.text.trim()) ?? []) {
        const pairs: [DiffLine, DiffLine][] = []
        for (let step = 0; ; step++) {
          const [here, there] = [lines[at + step], place.lines[place.at + step]]
          if (!here || !there || moved.has(there) || here.text.trim() !== there.text.trim()) break
          pairs.push([here, there])
        }
        while (pairs.length && !pairs.at(-1)![0].text.trim()) pairs.pop()
        if (pairs.length > (best?.pairs.length ?? 0)) best = { file: place.file, pairs }
      }
      if (!best || best.pairs.length < 3 || best.pairs.map(([line]) => line.text.replace(/\W/g, "")).join("").length < 30) continue
      for (const [here, there] of best.pairs) {
        moved.set(here, best.file.path)
        moved.set(there, file.path)
      }
      at += best.pairs.length - 1
    }
  return moved
}

function fileNote(file: DiffFile) {
  const notes: string[] = []
  if (file.status === "renamed") notes.push(`Renamed from ${file.oldPath}`)
  if (file.status === "copied") notes.push(`Copied from ${file.oldPath}`)
  if (file.oldMode && file.newMode && file.oldMode !== file.newMode)
    notes.push(file.newMode.endsWith("755") ? "Can now be run as a program" : `Permissions changed from ${file.oldMode} to ${file.newMode}`)
  if (file.binary) notes.push(`${{ added: "New file", deleted: "Deleted" }[file.status as string] ?? "Changed"}. The diff doesn’t show what is inside`)
  else if (notes.length === 0 && file.hunks.length === 0) notes.push({ added: "New empty file", deleted: "Empty file deleted" }[file.status as string] ?? "Changed, but the diff doesn’t show how")
  return notes.length ? notes.join(". ") : undefined
}

type Match = { stepId: string; at: number; exact: boolean }

const sameText = (line: DiffLine, quote: string) => {
  const [text, wanted] = [flat(line.text), flat(quote)]
  // A single name has to be the whole word, so "id" doesn't match "width".
  if (/^[\w$]+$/.test(wanted)) return new RegExp(`(^|[^\\w$])${wanted.replace(/\$/g, "\\$")}($|[^\\w$])`).test(text)
  return wanted !== "" && text.includes(wanted)
}

function touches(cover: Cover, file: DiffFile, run: DiffLine[], around: { before?: DiffLine; after?: DiffLine }): "exact" | "file" | null {
  if (cover.path !== undefined && !namesFile(file, cover.path)) return null
  if (cover.quote) return run.some((line) => sameText(line, cover.quote!)) ? "exact" : null
  if (cover.lines) {
    const numbers = run.flatMap((line) => line.new ?? [])
    // Removed lines have no new number, so the lines on both sides of the gap count.
    const from = numbers[0] ?? around.before?.new ?? around.after?.new ?? 0
    const to = numbers.at(-1) ?? around.after?.new ?? from
    return cover.lines[0] <= to && cover.lines[1] >= from ? "exact" : null
  }
  return cover.path === undefined ? null : "file"
}

const coverName = ({ path, lines, quote }: Cover) =>
  [path, lines && `line${lines[0] === lines[1] ? ` ${lines[0]}` : `s ${lines[0]} to ${lines[1]}`}`, quote && `“${quote}”`].filter(Boolean).join(", ")

const changed = (file: DiffFile) => file.hunks.flatMap((hunk) => hunk.lines.filter((line) => line.type !== "same"))

function runCheck(check: DiffCheck, diff: ParsedDiff, moved: Map<DiffLine, string>): Pick<ReadClaim, "status" | "detail"> & { files?: DiffFile[]; words?: string } {
  const { files } = diff
  const names = (list: DiffFile[]) => {
    const paths = [...new Set(list.map((file) => file.path))]
    return paths.length > 2 ? `${paths.slice(0, 2).join(", ")} and ${paths.length - 2} more` : paths.join(" and ")
  }
  const inPaths = (file: DiffFile, paths: string[]) => paths.some((path) => matchesPath(file.path, path) || matchesPath(file.oldPath, path))
  const wrong = (detail: string, where?: DiffFile[]) => ({ status: "wrong" as const, detail, files: where })
  // Part of the diff is missing, so "it isn't in there" can't be said. What is there can still prove a claim wrong.
  const shown = (detail: string, where?: DiffFile[], words?: string) =>
    diff.problems.length ? { status: "unverified" as const, detail: "The diff is incomplete, so it can’t show this" } : { status: "shown" as const, detail, files: where, words }
  const unsure = (detail: string) => ({ status: "unverified" as const, detail })

  switch (check.type) {
    case "untouched": {
      if (check.paths.length === 0) return unsure("The agent doesn’t say which files")
      const hit = files.filter((file) => inPaths(file, check.paths))
      return hit.length ? wrong(`${names(hit)} changed`, hit) : shown(`No file changed that matches ${check.paths.join(" or ")}`)
    }
    case "only-touches": {
      if (check.paths.length === 0) return unsure("The agent doesn’t say which files")
      const outside = files.filter((file) => !check.paths.some((path) => matchesPath(file.path, path)))
      return outside.length ? wrong(`${names(outside)} changed too`, outside) : shown(`Every changed file matches ${check.paths.join(" or ")}`)
    }
    case "adds":
    case "removes": {
      if (!flat(check.text)) return unsure("The agent doesn’t say what to look for")
      const [type, other] = check.type === "adds" ? (["add", "del"] as const) : (["del", "add"] as const)
      const places = files.filter((file) => check.path === undefined || namesFile(file, check.path))
      const has = (kind: DiffLine["type"]) => places.filter((file) => changed(file).some((line) => line.type === kind && sameText(line, check.text)))
      const found = has(type)
      if (found.length === 0) return diff.problems.length ? unsure("Not found, but the diff is incomplete") : wrong(`No ${type === "add" ? "added" : "removed"} line contains “${check.text}”`)
      if (has(other).length) return unsure(`“${check.text}” is on both added and removed lines`)
      return shown(`“${check.text}” is on ${type === "add" ? "an added" : "a removed"} line in ${names(found)}`, found, check.text)
    }
    case "only-moves": {
      const places = files.filter((file) => inPaths(file, check.paths))
      const lines = places.flatMap(changed).filter((line) => line.text.trim())
      if (lines.length === 0) return unsure("The diff has no changed lines in these files")
      const left = lines.filter((line) => !moved.has(line))
      return left.length ? wrong(`${plural(left.length, "line")} in ${names(places)} ${left.length === 1 ? "was" : "were"} not just moved`, places) : shown(`All ${plural(lines.length, "line")} were moved word for word`, places)
    }
    case "no-new-packages": {
      const lines = files.filter((file) => isPackageFile(file.path)).flatMap(changed)
      const before = packagesIn(lines, "del")
      const fresh = [...packagesIn(lines, "add").keys()].filter((name) => !before.has(name))
      if (fresh.length) return wrong(`package.json adds ${fresh.join(", ")}`, files.filter((file) => isPackageFile(file.path) && packagesIn(changed(file), "add").has(fresh[0]!)))
      return files.some((file) => /(^|\/)(package\.json|requirements.*\.txt|pyproject\.toml|go\.mod|Cargo\.toml|Gemfile|composer\.json|pom\.xml|build\.gradle(\.kts)?)$/.test(file.path) && !isPackageFile(file.path))
        ? unsure("Only package.json files can be checked for this")
        : shown("No package.json gets a new package")
    }
  }
}

export type WalkthroughInput = { diff: ParsedDiff; account: AgentAccount; request?: string; results?: CheckResult[] }

/** Lays the agent's account over the real diff. Whatever the account leaves out ends up in `never`. */
export function buildWalkthrough({ diff, account, request, results = [] }: WalkthroughInput): Walkthrough {
  const version = diffId(diff)
  const moved = findMoves(diff.files)
  const changes: Change[] = []
  const seen = new Map<string, number>()
  const usedCovers = new Set<Cover>()

  const matchesFor = (file: DiffFile, run: DiffLine[], around: { before?: DiffLine; after?: DiffLine }) => {
    const matches: Match[] = []
    account.steps.forEach((step, at) => {
      const kinds = step.covers.map((cover) => {
        const kind = touches(cover, file, run, around)
        if (kind) usedCovers.add(cover)
        return kind
      })
      if (kinds.some(Boolean)) matches.push({ stepId: step.id, at, exact: kinds.includes("exact") })
    })
    const exact = matches.filter((match) => match.exact)
    return exact.length ? exact : matches
  }

  const push = (file: DiffFile, base: Omit<Change, "key" | "file" | "told" | "steps" | "generated" | "added" | "removed" | "movedOnly" | "spacingOnly">, matches: Match[], own: DiffLine[]) => {
    const id = shortHash([file.path, file.oldPath, base.fileNote, file.binary && version, ...own.map((line) => line.type + line.text)].join("\n"))
    const again = seen.get(id) ?? 0
    seen.set(id, again + 1)
    const [adds, dels] = (["add", "del"] as const).map((type) => own.filter((line) => line.type === type))
    const bare = (lines: DiffLine[]) => lines.map((line) => line.text).join("").replace(/\s+/g, "")
    changes.push({
      ...base,
      key: again ? `${id}-${again}` : id,
      file,
      added: adds!.length,
      removed: dels!.length,
      told: matches.length === 0 ? "never" : matches.some((match) => match.exact) ? "told" : "loosely",
      steps: matches.map((match) => match.stepId),
      generated: isGenerated(file.path),
      movedOnly: own.length > 0 && own.every((line) => moved.has(line) || !line.text.trim()) && own.some((line) => moved.has(line)),
      spacingOnly: own.length > 0 && bare(adds!) === bare(dels!),
    })
  }

  for (const file of diff.files) {
    // First every separate run of changed lines, so an unexplained one can't hide behind its neighbor.
    const runs = file.hunks.flatMap((hunk) => {
      const found: { hunk: DiffHunk; from: number; to: number; matches: Match[] }[] = []
      hunk.lines.forEach((line, at) => {
        if (line.type === "same") return
        if (at > 0 && hunk.lines[at - 1]!.type !== "same") found.at(-1)!.to = at + 1
        else found.push({ hunk, from: at, to: at + 1, matches: [] })
      })
      return found
    })
    for (const run of runs)
      run.matches = matchesFor(file, run.hunk.lines.slice(run.from, run.to), { before: run.hunk.lines[run.from - 1], after: run.hunk.lines[run.to] })

    const note = fileNote(file)
    const places = runs.filter((run, at) => at === 0 || run.hunk !== runs[at - 1]!.hunk || run.from - runs[at - 1]!.to > joinGap).length
    // Naming the file is enough when there is only one thing in it that could be meant.
    const whole = file.status === "added" || file.status === "deleted" || (note ? runs.length === 0 : places <= 1)
    const settle = (matches: Match[]) => (whole ? matches.map((match) => ({ ...match, exact: true })) : matches)

    if (note) {
      const matches: Match[] = account.steps.flatMap((step, at) => {
        const covers = step.covers.filter((cover) => cover.path !== undefined && namesFile(file, cover.path))
        covers.forEach((cover) => !cover.lines && !cover.quote && usedCovers.add(cover))
        return covers.length ? [{ stepId: step.id, at, exact: true }] : []
      })
      const notices: Notice[] = note.includes("run as a program") ? [{ type: "executable", text: "Can now be run as a program" }] : []
      push(file, { lines: [], fileNote: note, notices, parts: file.binary || file.status === "copied" ? [] : [{ file }] }, matches, [])
    }

    const sign = (matches: Match[]) => matches.map((match) => `${match.stepId}${match.exact}`).join()
    const groups: (typeof runs)[] = []
    for (const run of runs) {
      const last = groups.at(-1)?.at(-1)
      if (last && last.hunk === run.hunk && run.from - last.to <= joinGap && sign(last.matches) === sign(run.matches)) groups.at(-1)!.push(run)
      else groups.push([run])
    }
    for (const group of groups) {
      const { hunk } = group[0]!
      const [from, to] = [group[0]!.from, group.at(-1)!.to]
      const isOwn = (at: number) => group.some((run) => at >= run.from && at < run.to)
      const lines: ShownLine[] = []
      const own: DiffLine[] = []
      for (let at = Math.max(0, from - contextLines); at < Math.min(hunk.lines.length, to + contextLines); at++) {
        const line = hunk.lines[at]!
        if (isOwn(at)) {
          own.push(line)
          lines.push({ ...line, moved: moved.get(line) })
        } else if (line.type === "same") lines.push(line)
        // Another change starts here. It is shown on its own.
        else if (at > to) break
        else lines.length = 0
      }
      const notices = findNotices(file, own, moved)
      if (file.status === "deleted") notices.unshift({ type: "deleted", text: "Deletes the file" })
      push(file, { lines, notices, parts: group.map((run) => ({ file, hunk, from: run.from, to: run.to })) }, settle(group[0]!.matches), own)
    }
  }

  const readClaims = (claims: AccountClaim[] = [], stepId?: string): ReadClaim[] =>
    claims.map((claim) => {
      const base = { key: shortHash([version, stepId, claim.id, claim.text].join("\n")), stepId, text: claim.text }
      const own = claim.id === undefined ? [] : results.filter((result) => result.claimId === claim.id)
      const current = own.filter((result) => result.diffId === version)
      const failed = current.find((result) => !result.passed)
      const run = claim.check && runCheck(claim.check, diff, moved)
      const spots = run?.files?.length
        ? changes.filter((change) => run.files!.includes(change.file) && (run.words === undefined || change.lines.some((line) => line.type !== "same" && sameText(line, run.words!))))
        : undefined
      const checked = run && { status: run.status, detail: run.detail, at: spots?.map((change) => change.key) }
      if (checked?.status === "wrong") return { ...base, ...checked }
      const withDetail = (result: CheckResult, text: string) => [text, result.detail].filter(Boolean).join(". ")
      if (failed) return { ...base, status: "failed", detail: withDetail(failed, failed.by) }
      const passed = current.find((result) => result.passed)
      if (passed) return { ...base, status: "passed", detail: withDetail(passed, passed.by) }
      if (checked?.status === "shown") return { ...base, ...checked }
      const old = own[0]
      if (old) return { ...base, status: "outdated", detail: `${old.by} checked ${old.diffId ? "an earlier version of this code" : "it, but not which version of the code"}` }
      return { ...base, status: "unverified", detail: checked?.detail }
    })

  const wanted = flat(request ?? "").toLowerCase()
  const steps = account.steps.map(({ claims, asked, ...step }): ReadStep => {
    const words = typeof asked === "string" ? flat(asked).toLowerCase() : ""
    return {
      ...step,
      asked: asked === false ? "own" : !words ? "unsaid" : wanted.includes(words) ? "yes" : "not-in-request",
      askedWords: typeof asked === "string" ? asked : undefined,
      changes: changes.filter((change) => change.steps.includes(step.id)),
      claims: readClaims(claims, step.id),
      missing: step.covers.filter((cover) => !usedCovers.has(cover)).map(coverName).filter(Boolean),
    }
  })

  return {
    diffId: version,
    changes,
    steps,
    claims: readClaims(account.claims),
    never: changes.filter((change) => change.told === "never").sort((a, b) => Math.sign(b.notices.length) - Math.sign(a.notices.length)),
    loosely: changes.filter((change) => change.told === "loosely"),
    added: changes.reduce((sum, change) => sum + change.added, 0),
    removed: changes.reduce((sum, change) => sum + change.removed, 0),
    problems: diff.problems,
  }
}

/** Without the quotes and commas around the words, which say nothing here. */
const shortText = (texts: string[]) => {
  const text = texts.map((part) => flat(part).replace(/^[\s,;"'`]+|[\s,;"'`]+$/g, "")).filter(Boolean).join(", ")
  return text.length > 24 ? null : text
}

/** What a change comes down to, in a few characters: "2" became "8". Null when it takes more than that. */
export function gistOf(change: Change): { before: string; after: string } | null {
  const own = change.lines.filter((line) => line.type !== "same")
  if (own.length !== 2 || own[0]!.type !== "del" || own[1]!.type !== "add") return null
  const parts = diffWordsWithSpace(own[0]!.text, own[1]!.text)
  if (!parts.some((part) => !part.added && !part.removed && part.value.trim().length > 3)) return null
  const pick = (type: "added" | "removed") => shortText(parts.filter((part) => part[type]).map((part) => part.value))
  const [before, after] = [pick("removed"), pick("added")]
  return before === null || after === null || before + after === "" ? null : { before, after }
}

/** A patch that takes these changes out of the code as it is now. Files the diff can't show are listed instead. */
export function takeOut(changes: Change[]) {
  return {
    patch: undoPatch(changes.flatMap((change) => change.parts)),
    byHand: changes.filter((change) => change.parts.length === 0),
  }
}
