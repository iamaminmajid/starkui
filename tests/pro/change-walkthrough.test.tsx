import { execFileSync } from "node:child_process"
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from "vitest"

import { diffText, accountText, request, results } from "@/pro/change-walkthrough/example"
import { readAccount } from "@/registry/pro/change-walkthrough/account"
import { ChangeWalkthrough, type WalkthroughOutcome } from "@/registry/pro/change-walkthrough/change-walkthrough"
import { parseDiff } from "@/registry/pro/change-walkthrough/diff"
import { buildWalkthrough, diffId, matchesPath, takeOut, type AccountStep, type AgentAccount, type Change, type DiffCheck } from "@/registry/pro/change-walkthrough/walkthrough"

afterEach(cleanup)

const oneFile = (path: string, body: string, start = 1) => {
  const rows = body.split("\n")
  const count = (skip: string) => rows.filter((row) => row[0] !== skip).length
  return `diff --git a/${path} b/${path}\n--- a/${path}\n+++ b/${path}\n@@ -${start},${count("+")} +${start},${count("-")} @@\n${body}\n`
}
const step = (extra: Partial<AccountStep> = {}): AccountStep => ({ id: "s", title: "Step", covers: [], ...extra })
const build = (diff: string, account: Partial<AgentAccount> = {}, extra: object = {}) => buildWalkthrough({ diff: parseDiff(diff), account: { steps: [], ...account }, ...extra })
const check = (diff: string, value: DiffCheck) => build(diff, { claims: [{ text: "x", check: value }] }).claims[0]!.status

describe("reading a diff", () => {
  test("a removed line that looks like a file header stays a line", () => {
    const { files, problems } = parseDiff(oneFile("q.sql", " a\n--- old\n+++ new\n b"))
    expect(problems).toEqual([])
    expect(files).toHaveLength(1)
    expect(files[0]!.hunks[0]!.lines.map((line) => line.type + line.text)).toEqual(["samea", "del-- old", "add++ new", "sameb"])
  })

  test("says when the diff is cut off, is a merge, or is no diff at all", () => {
    expect(parseDiff("--- a/x.ts\n+++ b/x.ts\n@@ -1,3 +1,3 @@\n a\n-b\n").problems[0]).toContain("cut off in x.ts")
    expect(parseDiff("diff --cc x.ts\nindex 1,2..3\n").problems[0]).toContain("merge")
    expect(parseDiff("hello").problems[0]).toContain("isn’t a diff")
    expect(parseDiff("").problems).toEqual([])
  })

  test("reads renames, binary files, permissions and unusual names", () => {
    const { files } = parseDiff(
      'diff --git a/a b.ts b/c d.ts\nsimilarity index 100%\nrename from a b.ts\nrename to c d.ts\ndiff --git a/logo.png b/logo.png\nindex 1..2 100644\nBinary files a/logo.png and b/logo.png differ\ndiff --git a/run.sh b/run.sh\nold mode 100644\nnew mode 100755\ndiff --git "a/caf\\303\\251.txt" "b/caf\\303\\251.txt"\nnew file mode 100644\n'
    )
    expect(files.map((file) => [file.path, file.oldPath, file.status, file.binary])).toEqual([
      ["c d.ts", "a b.ts", "renamed", false],
      ["logo.png", "logo.png", "changed", true],
      ["run.sh", "run.sh", "changed", false],
      ["café.txt", "café.txt", "added", false],
    ])
  })
})

describe("laying the account over the diff", () => {
  test("an unexplained edit right next to an explained one is not hidden", () => {
    const diff = oneFile("pay.ts", " a\n+const key = 1\n b\n-const max = 5\n+const max = 50\n c")
    const { steps, never } = build(diff, { steps: [step({ covers: [{ path: "pay.ts", quote: "const key" }] })] })
    expect(steps[0]!.changes).toHaveLength(1)
    expect(never.map((change) => change.lines.find((line) => line.type === "add")!.text)).toEqual(["const max = 50"])
  })

  test("naming a file explains one place in it, but not several", () => {
    const far = " a\n+one\n b\n c\n d\n e\n+two\n f"
    const cover = { steps: [step({ covers: [{ path: "pay.ts" }] })] }
    expect(build(oneFile("src/pay.ts", " a\n+one\n b"), cover).changes.map((change) => change.told)).toEqual(["told"])
    expect(build(oneFile("src/pay.ts", far), cover).changes.map((change) => change.told)).toEqual(["loosely", "loosely"])
  })

  test("line numbers count lines after the change, also where lines were only removed", () => {
    const diff = oneFile("a.ts", " a\n-gone\n b\n c\n d\n e\n+new\n f", 10)
    const told = (lines: [number, number]) => build(diff, { steps: [step({ covers: [{ path: "a.ts", lines }] })] }).changes.map((change) => change.told)
    expect(told([15, 15])).toEqual(["never", "told"])
    expect(told([10, 11])).toEqual(["told", "never"])
  })

  test("reports places the agent names that did not change", () => {
    const { steps } = build(oneFile("a.ts", "+x"), { steps: [step({ covers: [{ path: "b.ts" }, { path: "a.ts", quote: "nope" }] })] })
    expect(steps[0]!.missing).toEqual(["b.ts", "a.ts, “nope”"])
  })

  test("looks up the words of the request instead of trusting them", () => {
    const asked = (value?: string | false) => build("", { steps: [step({ asked: value })] }, { request: "Fix the “login”  page" }).steps[0]!.asked
    expect([asked('fix the "login" page'), asked("Add ads"), asked(false), asked()]).toEqual(["yes", "not-in-request", "own", "unsaid"])
  })

  test("a file name in the account must match a whole name", () => {
    const { never } = build(oneFile("src/discharge.ts", "+x"), { steps: [step({ covers: [{ path: "charge.ts" }] })] })
    expect(never).toHaveLength(1)
    expect([matchesPath("src/a/b.ts", "src/**"), matchesPath("src/a/b.ts", "src/*.ts"), matchesPath("a/b.lock", "*.lock"), matchesPath("tests/a.ts", "tests"), matchesPath("tests2/a.ts", "tests")]).toEqual([true, false, true, true, false])
  })
})

describe("checking claims", () => {
  test("the diff can prove a claim or disprove it", () => {
    const diff = oneFile("src/a.ts", "-old()\n+fresh()") + oneFile("package.json", '-    "a": "^1.0.0",\n+    "a": "^2.0.0",\n+    "b": "^1.0.0",')
    expect(check(diff, { type: "untouched", paths: ["tests"] })).toBe("shown")
    expect(check(diff, { type: "untouched", paths: ["src/**"] })).toBe("wrong")
    expect(check(diff, { type: "only-touches", paths: ["src"] })).toBe("wrong")
    expect(check(diff, { type: "adds", text: "fresh()" })).toBe("shown")
    expect(check(diff, { type: "adds", text: "old()" })).toBe("wrong")
    expect(check(diff, { type: "removes", text: "old()", path: "a.ts" })).toBe("shown")
    expect(check(diff, { type: "no-new-packages" })).toBe("wrong")
    expect(check(diff, { type: "only-moves", paths: ["nothing.ts"] })).toBe("unverified")
  })

  test("an incomplete diff never proves that something is absent", () => {
    const cut = "--- a/x.ts\n+++ b/x.ts\n@@ -1,3 +1,3 @@\n-b\n"
    expect(check(cut, { type: "untouched", paths: ["tests"] })).toBe("unverified")
    expect(check(cut, { type: "adds", text: "zzz" })).toBe("unverified")
    expect(check(cut, { type: "untouched", paths: ["x.ts"] })).toBe("wrong")
  })

  test("a test run counts only for this version of the code", () => {
    const diff = oneFile("a.ts", "+x")
    const status = (result: object) => build(diff, { claims: [{ id: "t", text: "Tests pass" }] }, { results: [{ claimId: "t", by: "CI", passed: true, ...result }] }).claims[0]!.status
    expect(status({ diffId: diffId(parseDiff(diff)) })).toBe("passed")
    expect(status({ diffId: diffId(parseDiff(diff)), passed: false })).toBe("failed")
    expect(status({ diffId: "older" })).toBe("outdated")
    expect(status({})).toBe("outdated")
  })

  test("finds moves only when the text is the same word for word", () => {
    const block = ["export function total(items) {", "  return items.reduce((sum, item) => sum + item.price, 0)", "}"]
    const lines = (sign: string, texts: string[]) => texts.map((text) => sign + text).join("\n")
    const same = oneFile("a.ts", lines("-", block)) + oneFile("b.ts", lines("+", block))
    const edited = oneFile("a.ts", lines("-", block)) + oneFile("b.ts", lines("+", [block[0]!, block[1]!.replace("0", "1"), block[2]!]))
    expect(check(same, { type: "only-moves", paths: ["b.ts"] })).toBe("shown")
    expect(check(edited, { type: "only-moves", paths: ["b.ts"] })).toBe("wrong")
  })
})

test("points out what is easy to miss", () => {
  const notices = (path: string, body: string) => build(oneFile(path, body)).changes.flatMap((change) => change.notices.map((notice) => notice.type))
  expect(notices("a.test.ts", "-test('x', run)\n+test.skip('x', run)")).toEqual(["test-off"])
  expect(notices("a.test.ts", "-  expect(a).toBe(1)")).toEqual(["fewer-checks"])
  expect(notices("a.ts", "+// @ts-ignore")).toEqual(["check-silenced"])
  expect(notices("a.ts", "+try { go() } catch {\n+}")).toEqual(["error-hidden"])
  expect(notices("a.ts", "-  throw new Error('no')")).toEqual(["fewer-stops"])
  expect(notices("a.ts", "+fetch('https://new.example.com/x')")).toEqual(["address"])
  expect(notices("a.ts", "-fetch('https://a.example.com/x')\n+fetch('https://a.example.com/y')")).toEqual([])
  expect(notices(".github/workflows/ci.yml", "-  - run: npm test")).toEqual(["pipeline"])
})

describe("reading the agent's text", () => {
  const diff = parseDiff(oneFile("src/pay.ts", " a\n+const paymentKey = 1\n b\n c\n d\n e\n+const limit = 9\n f"))

  test("a pull request text becomes steps, and leaves out what it doesn't mention", () => {
    const { account, format } = readAccount("Safer payments\n\n- Adds a `paymentKey` in `src/pay.ts`. Two clicks charge once.\n- Updates `docs/pay.md`", diff)
    expect(format).toBe("prose")
    expect(account.summary).toBe("Safer payments")
    expect(account.steps.map((entry) => entry.title)).toEqual(["Adds a paymentKey in src/pay.ts", "Updates docs/pay.md"])
    expect(account.steps[0]!.claims).toEqual([{ text: "Two clicks charge once." }])
    const story = buildWalkthrough({ diff, account })
    expect(story.changes.map((change) => change.told)).toEqual(["told", "loosely"])
    expect(story.steps[1]!.missing).toEqual(["docs/pay.md"])
  })

  test("reads JSON inside a code block and says what it could not use", () => {
    const { account, problems } = readAccount('```json\n{"steps":[{"title":"A","covers":["src/pay.ts",{"x":1}],"claims":[{"text":"ok","check":{"type":"magic"}}]},{"why":"no title"}]}\n```', diff)
    expect(account.steps).toHaveLength(1)
    expect(account.steps[0]!.covers).toEqual([{ path: "src/pay.ts" }])
    expect(problems).toHaveLength(2)
  })

  test("broken JSON explains nothing", () => {
    const { account, problems } = readAccount('{"steps":[{"title":"A"', diff)
    expect(account.steps).toEqual([])
    expect(problems[0]).toContain("broken JSON")
  })
})

describe("the patch, applied by real git", () => {
  let folder = ""
  const git = (...args: string[]) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "core.autocrlf=false", "-c", "commit.gpgsign=false", ...args], { cwd: folder, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] })
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(folder, path)), { recursive: true })
    writeFileSync(join(folder, path), text)
  }
  const tree = () =>
    Object.fromEntries(
      readdirSync(folder, { recursive: true, encoding: "utf8" })
        .filter((path) => !path.startsWith(".git") && statSync(join(folder, path)).isFile())
        .sort()
        .map((path) => [path, `${statSync(join(folder, path)).mode & 0o111 ? "x" : "-"} ${readFileSync(join(folder, path), "latin1")}`])
    )
  const numbered = (count: number, change: Record<number, string | null> = {}) =>
    Array.from({ length: count }, (_, at) => (change[at] === undefined ? `line ${at}` : change[at])).filter((line) => line !== null).join("\n") + "\n"
  let before: ReturnType<typeof tree>
  let changes: Change[]

  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), "walkthrough-"))
    git("init", "-q")
    write("many.txt", numbered(60))
    write("old name.txt", numbered(30))
    write("deleted.txt", "bye\nnow\n")
    write("empty-gone.txt", "")
    write("no-end.txt", "a\nb")
    write("gets-end.txt", "a\nb")
    write("windows.txt", "a\r\nb\r\nc\r\n")
    write("run.sh", "echo hi\n")
    write("café.txt", "un\n")
    write("emptied.txt", "one\ntwo\n")
    git("add", "-A")
    git("commit", "-qm", "before")
    before = tree()
    write("many.txt", numbered(60, { 2: "changed 2", 4: "changed 4\nextra", 20: null, 21: null, 40: "-- 40", 59: "last" }))
    renameSync(join(folder, "old name.txt"), join(folder, "new name.txt"))
    write("new name.txt", numbered(30, { 10: "ten" }))
    rmSync(join(folder, "deleted.txt"))
    rmSync(join(folder, "empty-gone.txt"))
    write("empty-new.txt", "")
    write("dir/new.txt", "hello\nthere")
    write("no-end.txt", "a\nc")
    write("gets-end.txt", "a\nb\n")
    write("windows.txt", "a\r\nB\r\nc\r\n")
    chmodSync(join(folder, "run.sh"), 0o755)
    write("café.txt", "deux\n")
    write("emptied.txt", "")
    git("add", "-A")
    git("commit", "-qm", "after")
    const diff = parseDiff(git("diff", "-M", "HEAD~1", "HEAD"))
    expect(diff.problems).toEqual([])
    changes = buildWalkthrough({ diff, account: { steps: [] } }).changes
  })
  afterEach(() => {
    git("reset", "-q", "--hard")
    git("clean", "-fdq")
  })
  afterAll(() => rmSync(folder, { recursive: true, force: true }))

  const apply = (list: Change[]) => {
    const { patch, byHand } = takeOut(list)
    expect(byHand).toEqual([])
    execFileSync("git", ["apply", "-"], { cwd: folder, input: patch, stdio: ["pipe", "pipe", "pipe"] })
  }

  test("taking out everything gives back the old files, byte for byte", () => {
    apply(changes)
    expect(tree()).toEqual(before)
  })

  test("taking out one change leaves exactly the others", () => {
    const lines = (list: Change[]) => list.flatMap((change) => change.lines.filter((line) => line.type !== "same").map((line) => `${line.type} ${line.text}`)).sort()
    expect(changes.length).toBeGreaterThan(12)
    for (const change of changes) {
      apply([change])
      git("add", "-A")
      const left = buildWalkthrough({ diff: parseDiff(git("diff", "-M", "--cached", "HEAD~1")), account: { steps: [] } }).changes
      // An undone rename shows its edits the same way, so the lines are what counts.
      expect(lines(left), change.file.path).toEqual(lines(changes.filter((other) => other !== change)))
      git("reset", "-q", "--hard")
      git("clean", "-fdq")
    }
  })
})

test("a binary file can't be undone with a patch, and says so", () => {
  const { changes } = build("diff --git a/x.png b/x.png\nindex 1..2 100644\nBinary files a/x.png and b/x.png differ\n")
  expect(takeOut(changes).byHand).toHaveLength(1)
  expect(takeOut(changes).patch).toBe("")
})

describe("on screen", () => {
  const { account } = readAccount(accountText, parseDiff(diffText))
  const show = (extra: Partial<React.ComponentProps<typeof ChangeWalkthrough>> = {}) => render(<ChangeWalkthrough diff={diffText} account={account} request={request} results={results} {...extra} />)
  const open = (name: RegExp) => fireEvent.click(within(screen.getByRole("navigation", { name: "Steps" })).getByRole("button", { name }))

  test("the example hides eight changes, and two of its claims are not true", () => {
    show()
    expect(screen.getByText("8 changes it never mentioned")).toBeTruthy()
    expect(screen.getByText(/Not true. package.json adds nanoid/)).toBeTruthy()
    open(/never told you/)
    expect(screen.getAllByRole("article")).toHaveLength(8)
    expect(screen.getByRole("article", { name: /refund.test.ts/ }).textContent).toContain("Switches off a test")
    expect(screen.getByRole("article", { name: /charge.ts/ }).textContent).toContain("MAX_CHARGE_CENTS")
  })

  test("accuses nobody while the account is still coming in", () => {
    const { container } = show({ writing: true, account: { ...account, steps: account.steps.slice(0, 1) } })
    expect(screen.queryByText(/never/)).toBeNull()
    expect(container.querySelectorAll("[data-tone=open]")).toHaveLength(0)
    expect(container.querySelectorAll("[data-tone=waiting]").length).toBeGreaterThan(0)
  })

  test("a review ends with a patch, and with what is still open", async () => {
    const finished = vi.fn<(outcome: WalkthroughOutcome) => void>()
    show({ onFinish: finished })
    open(/never told you/)
    fireEvent.click(screen.getByRole("button", { name: /Keep the change in package.json/ }))
    fireEvent.click(screen.getByRole("button", { name: /Take out the change in src\/payments\/retry.ts/ }))
    fireEvent.click(screen.getByRole("button", { name: /Put back what was removed in .github/ }))
    open(/What you decide/)
    expect(screen.getByText("5 unexplained changes without a decision")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: /I checked this: Two requests/ }))
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Finish review" })))
    const outcome = finished.mock.calls[0]![0]
    expect(outcome.takeOut.map((change) => change.file.path)).toEqual([".github/workflows/check.yml", "src/payments/retry.ts"])
    expect(outcome.patch).toContain("-  const { tries = 8")
    expect(outcome.patch).toContain("+      - run: npm run typecheck")
    expect([outcome.keep.length, outcome.undecided.length, outcome.openClaims.length]).toEqual([1, 5, 4])
    expect(outcome.diffId).toBe(diffId(parseDiff(diffText)))
  })

  test("orange goes away once every unexplained change has a decision", () => {
    const { container } = show()
    const orange = () => container.querySelectorAll("[data-tone^=open]").length
    expect(orange()).toBe(8)
    open(/never told you/)
    fireEvent.click(screen.getByRole("button", { name: /Keep the change in package.json/ }))
    expect(orange()).toBe(7)
    fireEvent.click(screen.getByRole("button", { name: "Undo all 7" }))
    expect(orange()).toBe(0)
    expect(screen.getByText("8 changes it never mentioned, all decided")).toBeTruthy()
  })

  test("a person can't check away a claim that the diff proves wrong", () => {
    show()
    expect(screen.queryByRole("button", { name: /I checked this: No new packages/ })).toBeNull()
  })

  test("decisions don't carry over when the code changes", () => {
    const { rerender } = show()
    open(/never told you/)
    fireEvent.click(screen.getByRole("button", { name: /Keep the change in src\/payments\/retry.ts/ }))
    expect(screen.getByText("You keep this")).toBeTruthy()
    rerender(<ChangeWalkthrough diff={diffText.replace("tries = 8", "tries = 80")} account={account} request={request} />)
    expect(screen.queryByText("You keep this")).toBeNull()
  })

  test("says when sending failed, and lets you try again", async () => {
    show({ onFinish: () => Promise.reject(new Error("offline")) })
    open(/What you decide/)
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Finish review" })))
    expect(screen.getByText("Not sent. Try again.")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Finish review" })).toBeTruthy()
  })

  test("shows a warning for a diff that can't be read, and works without an account", () => {
    render(<ChangeWalkthrough diff="nonsense" account={{ steps: [] }} />)
    expect(screen.getByRole("alert").textContent).toContain("isn’t a diff")
    cleanup()
    render(<ChangeWalkthrough diff={diffText} account={{ steps: [] }} />)
    expect(screen.getByText("The agent didn’t explain any of this.")).toBeTruthy()
  })
})
