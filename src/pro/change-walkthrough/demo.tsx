import { useEffect, useMemo, useState } from "react"
import { RotateCcw } from "lucide-react"

import { accountInstructions, readAccount } from "@/registry/pro/change-walkthrough/account"
import { ChangeWalkthrough, type WalkthroughOutcome } from "@/registry/pro/change-walkthrough/change-walkthrough"
import { parseDiff } from "@/registry/pro/change-walkthrough/diff"
import { cn } from "@/lib/utils"
import { accountText, diffText, request, results } from "./example"

export const title = "Change Walkthrough"
export const summary = "Turns an agent’s big code change into a story, and shows what the agent never told you."
export const useWhen = "a coding agent made a huge change, and a developer has to know what it did, including what nobody asked for."

const button =
  "inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-[0.8125rem] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50 [&_svg]:size-3.5"
const field =
  "w-full resize-y rounded-xl border bg-card px-3.5 py-3 text-base shadow-xs placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring md:text-[0.8125rem]/5"

const example = readAccount(accountText, parseDiff(diffText)).account

const calm = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? true

function Example() {
  const [told, setTold] = useState(() => (calm() ? example.steps.length : 0))
  const writing = told < example.steps.length

  useEffect(() => {
    if (!writing) return
    const timer = setTimeout(() => setTold(told + 1), told === 0 ? 1100 : 750)
    return () => clearTimeout(timer)
  }, [told, writing])

  const account = useMemo(() => ({ ...example, claims: writing ? [] : example.claims, steps: example.steps.slice(0, told) }), [told, writing])

  return (
    <>
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-2 text-[0.8125rem] text-muted-foreground">
        <span>Made-up shop, with a real git diff.</span>
        <button type="button" disabled={writing} onClick={() => setTold(0)} className={cn(button, "hover:bg-muted hover:text-foreground")}>
          <RotateCcw aria-hidden />
          Replay
        </button>
      </div>
      <Walk diff={diffText} account={account} request={request} results={results} writing={writing} />
    </>
  )
}

function Walk(props: React.ComponentProps<typeof ChangeWalkthrough>) {
  const [outcome, setOutcome] = useState<WalkthroughOutcome>()
  return (
    <>
      <ChangeWalkthrough {...props} onReviewChange={() => setOutcome(undefined)} onFinish={setOutcome} />
      {outcome && (
        <p role="status" className="text-[0.8125rem] text-pretty text-muted-foreground">
          Nothing was sent, because this is a demo. Your app would get {outcome.takeOut.length} to take out with a patch of {outcome.patch.split("\n").length - 1} lines, {outcome.keep.length} to
          keep, {outcome.undecided.length} undecided and {outcome.openClaims.length} open claims.
        </p>
      )}
    </>
  )
}

function Own() {
  const [text, setText] = useState({ request: "", diff: "", account: "" })
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const reading = useMemo(() => (open ? readAccount(text.account, parseDiff(text.diff)) : null), [open, text])
  const change = (name: keyof typeof text) => (event: React.ChangeEvent<HTMLTextAreaElement>) => setText({ ...text, [name]: event.target.value })

  if (reading)
    return (
      <>
        <div className="flex min-h-9 flex-wrap items-center justify-between gap-2 text-[0.8125rem] text-muted-foreground">
          <span>{reading.format === "prose" ? "Read from plain text, by looking for file names and code words." : "Read from the agent’s JSON."}</span>
          <button type="button" onClick={() => setOpen(false)} className={cn(button, "hover:bg-muted hover:text-foreground")}>
            Change the text
          </button>
        </div>
        {reading.problems.length > 0 && <p className="text-[0.8125rem] text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden">{reading.problems.join(" ")}</p>}
        <Walk diff={text.diff} account={reading.account} request={text.request || undefined} />
      </>
    )

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        setOpen(true)
      }}
      className="space-y-4 text-[0.8125rem]"
    >
      <p className="text-pretty text-muted-foreground">Everything is read in this browser. Nothing is sent anywhere.</p>
      <label className="block space-y-1.5">
        <span className="font-medium">What you asked for</span>
        <textarea rows={2} value={text.request} onChange={change("request")} className={field} />
      </label>
      <label className="block space-y-1.5">
        <span className="font-medium">Output of git diff</span>
        <textarea required rows={9} spellCheck={false} value={text.diff} onChange={change("diff")} className={cn(field, "font-mono")} />
      </label>
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="walkthrough-account" className="font-medium">
            What the agent says it did
          </label>
          <button
            type="button"
            onClick={() => void navigator.clipboard.writeText(accountInstructions).then(() => setCopied(true), () => setCopied(false))}
            className={cn(button, "text-muted-foreground hover:bg-muted hover:text-foreground")}
          >
            {copied ? "Copied" : "Copy the question to ask your agent"}
          </button>
        </div>
        <textarea
          id="walkthrough-account"
          rows={7}
          spellCheck={false}
          placeholder="Its answer to that question, a commit message, or the text of a pull request"
          value={text.account}
          onChange={change("account")}
          className={field}
        />
      </div>
      <button type="submit" disabled={!text.diff.trim()} className={cn(button, "bg-primary text-primary-foreground")}>
        Walk through it
      </button>
    </form>
  )
}

export default function ChangeWalkthroughDemo() {
  const [own, setOwn] = useState(false)
  return (
    <div className="mx-auto w-full max-w-5xl space-y-3 px-3 py-4 sm:px-6 sm:py-8">
      <div role="group" aria-label="What to show" className="flex w-fit rounded-lg bg-foreground/5 p-0.5">
        {[false, true].map((value) => (
          <button
            key={String(value)}
            type="button"
            aria-pressed={own === value}
            onClick={() => setOwn(value)}
            className={cn(button, "min-h-8 rounded-md text-muted-foreground", own === value && "bg-background text-foreground shadow-xs dark:bg-foreground/12")}
          >
            {value ? "Your own diff" : "Example"}
          </button>
        ))}
      </div>
      {own ? <Own /> : <Example />}
    </div>
  )
}
