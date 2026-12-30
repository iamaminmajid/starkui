"use client"

import * as React from "react"
import { ArrowLeft, ArrowRight, Check, CircleDashed, Copy, LoaderCircle, TriangleAlert, X } from "lucide-react"

import { ChangeBlock, link, outlined, plural, small, type Decision } from "./change-block"
import { ChangeMap, type MapTone } from "./change-map"
import { parseDiff } from "./diff"
import { buildWalkthrough, takeOut, type AgentAccount, type Change, type CheckResult, type ReadClaim, type ReadStep, type Walkthrough } from "./walkthrough"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

/** What a person decided. The keys come from the code, so nothing carries over to a new version of it. */
export type WalkthroughReview = {
  changes: Record<string, Decision>
  /** Claims a person checked themselves. */
  claims: Record<string, { by: string }>
}

export type WalkthroughOutcome = {
  /** The version of the change that was reviewed. */
  diffId: string
  keep: Change[]
  takeOut: Change[]
  /** Takes out the changes above. Run it with `git apply`. */
  patch: string
  /** Should be taken out too, but the diff doesn't have enough in it to do that. */
  byHand: Change[]
  /** Nobody verified these, or something proved them wrong. */
  openClaims: ReadClaim[]
  /** Not explained by the agent, and no decision yet. */
  undecided: Change[]
}

export type ChangeWalkthroughProps = Omit<React.ComponentProps<"section">, "children" | "results"> & {
  /** The output of `git diff`. */
  diff: string
  /** What the agent says it did. Use `readAccount` to get this from its text. */
  account: AgentAccount
  /** What the person asked for, word for word. Take it from your own records, not from the agent. */
  request?: string
  /** Test runs and other checks that the agent didn't do itself. */
  results?: CheckResult[]
  /** True while the account is still coming in. Until it is complete, nothing counts as left out. */
  writing?: boolean
  review?: WalkthroughReview
  onReviewChange?: (review: WalkthroughReview) => void
  /** Who is reviewing, for claims they check themselves. */
  reviewer?: string
  /** Adds a button at the end. */
  onFinish?: (outcome: WalkthroughOutcome) => void | Promise<unknown>
}

const noReview: WalkthroughReview = { changes: {}, claims: {} }

const shine =
  "animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none"

const settled = (claim: ReadClaim, review: WalkthroughReview) =>
  claim.status === "shown" || claim.status === "passed" || (claim.status !== "wrong" && claim.status !== "failed" && !!review.claims[claim.key])

function claimWords(claim: ReadClaim): string {
  const detail = claim.detail
  switch (claim.status) {
    case "shown":
      return `The diff shows this. ${detail}`
    case "wrong":
      return `Not true. ${detail}`
    case "passed":
      return `Passed. ${detail}`
    case "failed":
      return `Failed. ${detail}`
    case "outdated":
      return `Not verified. ${detail}`
    case "unverified":
      return detail ? `Not verified. ${detail}` : "Nobody has verified this"
  }
}

type ClaimProps = { claim: ReadClaim; review: WalkthroughReview; onCheck: (claim: ReadClaim, checked: boolean) => void }

function Claim({ claim, review, onCheck }: ClaimProps) {
  const person = review.claims[claim.key]
  const done = settled(claim, review)
  const wrong = claim.status === "wrong" || claim.status === "failed"
  const Icon = done ? Check : wrong ? X : CircleDashed
  return (
    <li data-claim={claim.status} data-settled={done || undefined} className="flex gap-2.5">
      <Icon aria-hidden className={cn("mt-0.5 size-4 shrink-0 stroke-2", done ? "text-success" : "text-attention")} />
      <div className="min-w-0">
        <div className="font-medium wrap-anywhere">{claim.text}</div>
        <div className="flex flex-wrap gap-x-2 wrap-anywhere text-muted-foreground">
          <span className={cn(!done && "text-foreground")}>{done && person && claim.status !== "shown" && claim.status !== "passed" ? `Checked by ${person.by}` : claimWords(claim)}</span>
          {!wrong && (!done || person) && (
            <button
              type="button"
              aria-label={`${person ? "Undo check" : "I checked this"}: ${claim.text}`}
              onClick={() => onCheck(claim, !person)}
              className={link}
            >
              {person ? "Undo" : "I checked this"}
            </button>
          )}
        </div>
      </div>
    </li>
  )
}

const askedWords: Record<ReadStep["asked"], string> = {
  yes: "You asked:",
  "not-in-request": "The agent says you asked for this, but these words aren’t in your request:",
  own: "You didn’t ask for this. The agent says so itself.",
  unsaid: "The agent doesn’t say whether you asked for this.",
}

/** The pages of the story: the opening, each step, what was left out, and the end. */
type Page = { id: string; title: string; type: "opening" | "step" | "never" | "end"; step?: ReadStep }

function Quote({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("wrap-anywhere", className)}>“{children}”</span>
}

type PatchProps = { changes: Change[] }

function Patch({ changes }: PatchProps) {
  const { patch, byHand } = React.useMemo(() => takeOut(changes), [changes])
  const [copied, setCopied] = React.useState<"no" | "yes" | "failed">("no")
  const [open, setOpen] = React.useState(false)
  const id = React.useId()
  React.useEffect(() => setCopied("no"), [patch])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(patch)
      setCopied("yes")
    } catch {
      setCopied("failed")
      setOpen(true)
    }
  }

  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      {patch && (
        <>
          <div className="flex flex-wrap items-center gap-2 px-3.5 py-2.5">
            <div className="min-w-0 flex-1 basis-56">
              <div className="font-medium">A patch that undoes {plural(changes.length - byHand.length, "change")}</div>
              <div className="text-pretty text-muted-foreground">
                Save it as a file and run <code className="font-mono text-xs text-foreground">git apply</code> on it. Run your tests after that: other code may need what it removes.
              </div>
            </div>
            <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className={cn(small, "hover:bg-muted")}>
              {open ? "Hide patch" : "Show patch"}
            </button>
            <button type="button" onClick={() => void copy()} className={cn(small, outlined)}>
              {copied === "yes" ? <Check aria-hidden /> : <Copy aria-hidden />}
              {copied === "yes" ? "Copied" : "Copy patch"}
            </button>
            <span role="status" className="basis-full empty:hidden">
              {copied === "failed" && "Copying didn’t work. Select the text below instead."}
            </span>
          </div>
          <pre id={id} hidden={!open} tabIndex={0} className="max-h-72 overflow-auto border-t bg-background px-3.5 py-2.5 font-mono text-xs/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
            {patch}
          </pre>
        </>
      )}
      {byHand.length > 0 && (
        <p className={cn("px-3.5 py-2.5", flagged, patch && "border-t")}>
          Take out by hand, because the diff doesn’t show enough: {byHand.map((change) => change.file.path).join(", ")}
        </p>
      )}
    </div>
  )
}

/** Turns an agent's big code change into a story, laid over the real diff. What the agent left out is part of it. */
export function ChangeWalkthrough({
  diff,
  account,
  request,
  results,
  writing = false,
  review: givenReview,
  onReviewChange,
  reviewer = "you",
  onFinish,
  className,
  ...props
}: ChangeWalkthroughProps) {
  const [ownReview, setOwnReview] = React.useState(noReview)
  const review = givenReview ?? ownReview
  const [pageId, setPageId] = React.useState("opening")
  const [pointed, setPointed] = React.useState<string | null>(null)
  const [sending, setSending] = React.useState<"idle" | "sending" | "sent" | "failed">("idle")
  const jump = React.useRef<string | null>(null)
  const heading = React.useRef<HTMLHeadingElement>(null)
  const id = React.useId()

  const parsed = React.useMemo(() => parseDiff(diff), [diff])
  const story: Walkthrough = React.useMemo(() => buildWalkthrough({ diff: parsed, account, request, results }), [parsed, account, request, results])
  const { changes, steps, never, loosely } = story

  const pages: Page[] = [
    { id: "opening", title: "What happened", type: "opening" },
    ...steps.map((step): Page => ({ id: `step:${step.id}`, title: step.title, type: "step", step })),
    ...(!writing && never.length ? [{ id: "never", title: "What it never told you", type: "never" } as const] : []),
    ...(!writing && changes.length ? [{ id: "end", title: "What you decide", type: "end" } as const] : []),
  ]
  const at = Math.max(0, pages.findIndex((page) => page.id === pageId))
  const page = pages[at]!
  const next = pages[at + 1]

  const allClaims = [...story.claims, ...steps.flatMap((step) => step.claims)]
  const openClaims = allClaims.filter((claim) => !settled(claim, review))
  const undecided = [...never, ...loosely].filter((change) => !review.changes[change.key])
  const removing = changes.filter((change) => review.changes[change.key] === "take-out")
  const files = new Set(changes.map((change) => change.file)).size

  const go = (target: string, changeKey?: string) => {
    jump.current = changeKey ?? "heading"
    setPageId(target)
    // Already on that page: no new render will come, so move now.
    if (target === page.id) land()
  }
  const land = () => {
    const wanted = jump.current
    jump.current = null
    if (!wanted) return
    const element = wanted === "heading" ? heading.current : document.getElementById(`change-${wanted}`)
    element?.focus({ preventScroll: true })
    const { top = 0, bottom = 0 } = element?.getBoundingClientRect() ?? {}
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    if (wanted !== "heading" || top < 160 || bottom > window.innerHeight * 0.75) element?.scrollIntoView?.({ block: "start", behavior: calm ? "auto" : "smooth" })
  }
  React.useEffect(land, [pageId])

  const update = (patch: Partial<WalkthroughReview>) => {
    const value = { ...review, ...patch }
    setOwnReview(value)
    onReviewChange?.(value)
    setSending("idle")
  }
  const decide = (keys: string[], decision?: Decision) => {
    const all = { ...review.changes }
    for (const key of keys) {
      if (decision) all[key] = decision
      else delete all[key]
    }
    update({ changes: all })
  }
  const checkClaim = (claim: ReadClaim, checked: boolean) => {
    const all = { ...review.claims }
    if (checked) all[claim.key] = { by: reviewer }
    else delete all[claim.key]
    update({ claims: all })
  }

  const openChange = (change: Change) => {
    if (writing && !change.steps.length) return
    go(page.step && change.steps.includes(page.step.id) ? page.id : change.steps[0] ? `step:${change.steps[0]}` : "never", change.key)
  }

  const toneOf = (change: Change): MapTone => {
    if (writing && change.told === "never") return "waiting"
    // Blue means it still needs you. Once you decide, the blue goes away.
    const decision = review.changes[change.key]
    const open = change.told !== "told" && !writing && !decision
    if (decision === "take-out" && page.type !== "end") return "waiting"
    const here =
      page.type === "opening" || (page.type === "end" ? decision === "take-out" || open : page.type === "never" ? change.told === "never" : change.steps.includes(page.step!.id))
    return open ? (here ? "open" : "open-dim") : here ? "lit" : "dim"
  }

  const finish = async () => {
    setSending("sending")
    try {
      await onFinish?.({
        diffId: story.diffId,
        keep: changes.filter((change) => review.changes[change.key] === "keep"),
        takeOut: removing,
        ...takeOut(removing),
        openClaims,
        undecided,
      })
      setSending("sent")
    } catch {
      setSending("failed")
    }
  }

  const blocks = (list: Change[]) => (
    <div className="space-y-3">
      {list.map((change) => (
        <ChangeBlock
          key={change.key}
          change={change}
          pointed={pointed === change.key}
          onPoint={setPointed}
          decision={review.changes[change.key]}
          onDecide={(decision) => decide([change.key], decision)}
        />
      ))}
    </div>
  )

  const claimList = (claims: ReadClaim[], label: string) =>
    claims.length > 0 && (
      <div>
        <h4 className="mb-2 text-muted-foreground">{label}</h4>
        <ul className="space-y-2.5">
          {claims.map((claim, index) => (
            <Claim key={`${claim.key}-${index}`} claim={claim} review={review} onCheck={checkClaim} />
          ))}
        </ul>
      </div>
    )

  const openIn = (entry: Page) => {
    if (writing) return 0
    if (entry.type === "never") return never.filter((change) => !review.changes[change.key]).length
    if (entry.type !== "step") return 0
    const step = entry.step!
    return (
      step.claims.filter((claim) => !settled(claim, review)).length +
      step.missing.length +
      (step.changes.length + step.missing.length === 0 ? 1 : 0) +
      step.changes.filter((change) => change.told === "loosely" && !review.changes[change.key]).length
    )
  }

  const pointedChange = pointed ? changes.find((change) => change.key === pointed) : undefined
  const pointedLine = pointedChange?.lines.find((line) => line.type !== "same")
  const neverOpen = never.filter((change) => !review.changes[change.key])

  return (
    <section
      aria-label="Change walkthrough"
      data-slot="change-walkthrough"
      data-writing={writing || undefined}
      className={cn("@container relative rounded-2xl border bg-card text-[0.8125rem]/5 text-card-foreground shadow-xs", className)}
      {...props}
    >
      {/* Stays in view on wide screens, so you always see which part of the whole you are reading. */}
      <div className="top-0 z-10 rounded-t-2xl border-b bg-sidebar px-4.5 pt-4 pb-2.5 @2xl:sticky @2xl:px-6">
        {changes.length > 0 && (
          <ChangeMap changes={changes} toneOf={toneOf} pointed={pointed} onPoint={setPointed} onOpen={openChange} />
        )}
        <div className="mt-2.5 flex min-h-5 flex-wrap gap-x-3 text-muted-foreground" aria-hidden={pointedChange ? true : undefined}>
          {pointedChange ? (
            <>
              <span className="truncate text-foreground">
                {pointedChange.file.path}
                {pointedLine && `, line ${pointedLine.new ?? pointedLine.old}`}
              </span>
              <span className={cn(pointedChange.told !== "told" && !writing && "text-attention")}>
                {pointedChange.told === "never"
                  ? writing
                    ? "Not explained yet"
                    : "Never mentioned"
                  : pointedChange.steps.map((stepId) => steps.find((step) => step.id === stepId)?.title).join(", ")}
              </span>
            </>
          ) : (
            <>
              <span>
                {plural(story.added + story.removed, "changed line")} in {plural(files, "file")}
              </span>
              {writing ? <span className={shine}>The agent is explaining its work</span> : never.length > 0 && (
                <span className={cn(neverOpen.length > 0 && "text-attention")}>
                  {plural(never.length, "change")} it never mentioned{neverOpen.length === 0 && ", all decided"}
                </span>
              )}
            </>
          )}
        </div>
      </div>

      {story.problems.length > 0 && (
        <div role="alert" className="flex gap-2.5 border-b px-4.5 py-3 text-foreground [&>svg]:text-attention @2xl:px-6">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75]" />
          <ul className="min-w-0 wrap-anywhere">
            {story.problems.map((problem, index) => (
              <li key={index}>{problem}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid @3xl:grid-cols-[15.5rem_minmax(0,1fr)]">
        <nav aria-label="Steps" className="border-b p-2.5 @3xl:border-r @3xl:border-b-0 @3xl:p-3">
          <ol className="@3xl:sticky @3xl:top-52">
            {pages.map((entry) => {
              const count = openIn(entry)
              return (
                <li key={entry.id} className="animate-agent-in motion-reduce:animate-none">
                  <button
                    type="button"
                    aria-current={entry.id === page.id ? "step" : undefined}
                    onClick={() => go(entry.id)}
                    className={cn(
                      "flex min-h-9 w-full items-baseline gap-2 rounded-lg px-2.5 py-2 text-left font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none",
                      entry.id === page.id && "bg-foreground/6 text-foreground"
                    )}
                  >
                    <span className="min-w-0 flex-1 text-pretty wrap-anywhere">{entry.title}</span>
                    {count > 0 && (
                      <span className="text-attention">
                        {count}
                        <span className="sr-only"> open</span>
                      </span>
                    )}
                  </button>
                </li>
              )
            })}
          </ol>
        </nav>

        <div key={page.id} role="region" aria-labelledby={`${id}-title`} className="min-w-0 animate-agent-in space-y-5 px-4.5 py-5 motion-reduce:animate-none @2xl:px-6 @2xl:py-6">
          <div className="max-w-[62ch] space-y-2">
            <h3 ref={heading} id={`${id}-title`} tabIndex={-1} className="scroll-mt-4 @2xl:scroll-mt-52 text-xl/7 font-semibold tracking-tight text-balance wrap-anywhere outline-none">
              {page.type === "opening" && request ? <Quote>{request}</Quote> : page.title}
            </h3>
            {page.type === "opening" && (
              <p className="text-[0.9375rem]/6 text-pretty">
                {account.summary ? <>The agent says: {account.summary}</> : !writing && "The agent gave no summary of its work."}
              </p>
            )}
            {page.step?.why && <p className="text-[0.9375rem]/6 text-pretty wrap-anywhere">{page.step.why}</p>}
            {page.step && (
              <p className={cn("text-pretty text-muted-foreground", page.step.asked === "not-in-request" && flagged)}>
                {askedWords[page.step.asked]} {page.step.askedWords && <Quote>{page.step.askedWords}</Quote>}
              </p>
            )}
            {page.type === "never" && (
              <p className="text-[0.9375rem]/6 text-pretty">
                These changes are in the code, but not in the agent’s account. Some may be harmless leftovers. Decide for each one whether it stays.
              </p>
            )}
          </div>

          {page.type === "opening" && (
            <>
              {changes.length === 0 && story.problems.length === 0 && <p className="text-muted-foreground">There is no change to walk through.</p>}
              {!writing && changes.length > 0 && steps.length === 0 && <p className={flagged}>The agent didn’t explain any of this.</p>}
              {claimList(story.claims, "It says about the whole change")}
              {!writing && changes.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {never.length > 0 && (
                    <button type="button" onClick={() => go("never")} className={cn(small, "min-h-9 bg-primary px-3.5 text-primary-foreground shadow-xs")}>
                      See what it never told you
                    </button>
                  )}
                  {steps[0] && (
                    <button
                      type="button"
                      onClick={() => go(`step:${steps[0]!.id}`)}
                      className={cn(small, "min-h-9 px-3.5", never.length ? outlined : "bg-primary text-primary-foreground shadow-xs")}
                    >
                      Start with the first step
                    </button>
                  )}
                </div>
              )}
            </>
          )}

          {page.step && (
            <>
              {claimList(page.step.claims, "It says")}
              {page.step.missing.length > 0 && !writing && (
                <ul className="space-y-1">
                  {page.step.missing.map((missing) => (
                    <li key={missing} className="flex gap-2.5 wrap-anywhere">
                      <X aria-hidden className="mt-0.5 size-4 shrink-0 stroke-2 text-attention" />
                      <span className="min-w-0">The agent says it changed {missing}. The diff has no such change.</span>
                    </li>
                  ))}
                </ul>
              )}
              {page.step.changes.length + page.step.missing.length === 0 && !writing && (
                <p className={flagged}>The agent doesn’t say where it did this, so no change in the diff could be matched to it.</p>
              )}
              {blocks(page.step.changes)}
            </>
          )}

          {page.type === "never" && (
            <>
              {neverOpen.length > 1 && (
                <button type="button" onClick={() => decide(neverOpen.map((change) => change.key), "take-out")} className={cn(small, outlined)}>
                  Undo all {neverOpen.length}
                </button>
              )}
              {blocks(never)}
            </>
          )}

          {page.type === "end" && (
            <div className="space-y-5">
              {undecided.length > 0 && (
                <div>
                  <h4 className="mb-1.5 text-attention">{plural(undecided.length, "unexplained change")} without a decision</h4>
                  <ul className="space-y-1">
                    {undecided.map((change) => (
                      <li key={change.key}>
                        <button type="button" onClick={() => openChange(change)} className={cn(link, "text-left wrap-anywhere")}>
                          {change.file.path}
                        </button>
                        {change.notices[0] && <span className="text-muted-foreground"> {change.notices.map((notice) => notice.text).join(". ")}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {claimList(openClaims, `${plural(openClaims.length, "claim")} not settled`)}
              {removing.length > 0 && <Patch changes={removing} />}
              {undecided.length === 0 && openClaims.length === 0 && (
                <p className="text-pretty">
                  Every unexplained change has a decision, and every claim was checked by someone or something other than the agent. That doesn’t prove the code is right.
                </p>
              )}
              {onFinish && (
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    // Not `disabled`: that would drop keyboard focus while sending.
                    aria-disabled={sending === "sending" || sending === "sent"}
                    onClick={() => sending !== "sending" && sending !== "sent" && void finish()}
                    className={cn(small, "min-h-9 bg-primary px-3.5 text-primary-foreground shadow-xs")}
                  >
                    {sending === "sending" && <LoaderCircle aria-hidden className="animate-spin" />}
                    {sending === "sent" ? "Review sent" : "Finish review"}
                  </button>
                  <span role="status" className="text-muted-foreground">
                    {sending === "failed"
                      ? "Not sent. Try again."
                      : sending === "idle" && undecided.length + openClaims.length > 0 && "What is open above is sent along as open."}
                  </span>
                </div>
              )}
            </div>
          )}

          {page.type !== "opening" && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button type="button" onClick={() => go(pages[at - 1]!.id)} className={cn(small, "-ml-2.5 text-muted-foreground hover:bg-muted hover:text-foreground")}>
                <ArrowLeft aria-hidden />
                Back
              </button>
              {next && (
                <button type="button" onClick={() => go(next.id)} className={cn(small, outlined, "min-w-0 shrink text-left")}>
                  <span className="min-w-0">Next: {next.title}</span>
                  <ArrowRight aria-hidden />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
