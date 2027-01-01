import { useEffect, useMemo, useState } from "react"

import { accountInstructions, readAccount } from "@/registry/pro/change-walkthrough/account"
import { ChangeWalkthrough } from "@/registry/pro/change-walkthrough/change-walkthrough"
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

const stage = "h-[calc(100dvh-3.5rem)]"
const text = "font-medium text-foreground underline decoration-muted-foreground/50 underline-offset-3 hover:decoration-current"

function Example({ onOwn }: { onOwn: () => void }) {
  const [told, setTold] = useState(() => (calm() ? example.steps.length : 0))
  const writing = told < example.steps.length

  useEffect(() => {
    if (!writing) return
    const timer = setTimeout(() => setTold(told + 1), told === 0 ? 900 : 950)
    return () => clearTimeout(timer)
  }, [told, writing])

  const account = useMemo(() => ({ ...example, claims: writing ? [] : example.claims, steps: example.steps.slice(0, told) }), [told, writing])

  return (
    <ChangeWalkthrough
      className={stage}
      title="Double payments"
      about={
        <>
          Made-up shop, request, agent and test run. The diff is real git output, and “Finish review” sends nothing.
          <span className="mt-1.5 flex gap-3">
            <button type="button" onClick={() => setTold(0)} className={text}>
              Replay
            </button>
            <button type="button" onClick={onOwn} className={text}>
              Your own diff
            </button>
          </span>
        </>
      }
      diff={diffText}
      account={account}
      request={request}
      results={results}
      writing={writing}
      onFinish={() => {}}
    />
  )
}

function Own({ onBack }: { onBack: () => void }) {
  const [text, setText] = useState({ request: "", diff: "", account: "" })
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const reading = useMemo(() => (open ? readAccount(text.account, parseDiff(text.diff)) : null), [open, text])
  const change = (name: keyof typeof text) => (event: React.ChangeEvent<HTMLTextAreaElement>) => setText({ ...text, [name]: event.target.value })

  if (reading)
    return (
      <div className="relative">
        <ChangeWalkthrough
          className={stage}
          title="Your diff"
          about={[reading.format === "prose" ? "Read from plain text, by looking for file names and code words." : "Read from the agent’s JSON.", ...reading.problems, "“Finish review” sends nothing."].join(" ")}
          diff={text.diff}
          account={reading.account}
          request={text.request || undefined}
          onFinish={() => {}}
        />
        {reading.problems.length > 0 && (
          <p role="alert" className="absolute inset-x-0 bottom-22 mx-auto w-fit max-w-[90%] rounded-2xl border bg-card px-3 py-1.5 text-xs/4.5 shadow-xs before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention">
            {reading.problems.join(" ")}
          </p>
        )}
        <button type="button" onClick={() => setOpen(false)} className={cn(button, corner)}>
          Change the text
        </button>
      </div>
    )

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        setOpen(true)
      }}
      className="mx-auto w-full max-w-2xl space-y-4 px-4 py-6 text-[0.8125rem] sm:py-10"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-muted-foreground">Stays in this browser</span>
        <button type="button" onClick={onBack} className={cn(button, "hover:bg-muted")}>
          Back to the example
        </button>
      </div>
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

/** Bottom left on wide screens. On a phone it is behind the "i". */
const corner = "absolute bottom-4 left-5 rounded-full border bg-card text-muted-foreground shadow-xs hover:text-foreground max-lg:top-14 max-lg:bottom-auto"

export default function ChangeWalkthroughDemo() {
  const [own, setOwn] = useState(false)
  if (own) return <Own onBack={() => setOwn(false)} />
  return (
    <div className="relative">
      <Example onOwn={() => setOwn(true)} />
      <button type="button" onClick={() => setOwn(true)} className={cn(button, corner, "max-lg:hidden")}>
        Your own diff
      </button>
    </div>
  )
}
