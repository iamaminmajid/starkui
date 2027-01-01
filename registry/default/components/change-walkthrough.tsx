"use client"

import * as React from "react"
import { ArrowRight, Check, ChevronRight, CircleDashed, Copy, Flag, Info, LoaderCircle, Pause, Play, TriangleAlert, X } from "lucide-react"

import { ChangeBlock, Counts, flagged, outlined, plural, small, undoLabel, undoWords, whereOf, type Decision } from "@/registry/default/components/change-walkthrough/change-block"
import { ChangeMap, type MapTone } from "@/registry/default/components/change-walkthrough/change-map"
import { parseDiff } from "@/registry/default/lib/change-walkthrough/diff"
import { CARD, layoutMap, placeCards, placeCode, type Box, type CardSpot } from "@/registry/default/lib/change-walkthrough/map-layout"
import { buildWalkthrough, gistOf, takeOut, type AgentAccount, type Change, type CheckResult, type ReadClaim, type ReadStep, type Walkthrough } from "@/registry/default/lib/change-walkthrough/walkthrough"
import { cn } from "@/lib/utils"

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

export type ChangeWalkthroughProps = Omit<React.ComponentProps<"section">, "children" | "results" | "title" | "about"> & {
  /** A few words for the whole change, such as "Double payments". */
  title?: string
  /** A note behind the small "i", next to the request. */
  about?: React.ReactNode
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
const surface = "rounded-2xl border bg-card text-card-foreground shadow-lift"
const focus = "focus-visible:outline-2 focus-visible:outline-ring"
const chip = cn(small, "h-8 rounded-full border bg-card px-3 tabular-nums shadow-xs hover:bg-muted")
const primary = cn(small, "h-9 bg-primary px-3.5 text-primary-foreground shadow-xs hover:bg-primary/90")
const shine =
  "w-fit animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none"
const calm = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true

/** Milliseconds for each step when the story plays by itself. */
const playPace = 2800
/** More cards than this at once would hide the picture they are about. */
const openingCards = 6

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

const shortWords: Record<ReadClaim["status"], string> = {
  shown: "In the diff",
  wrong: "Not true",
  passed: "Passed",
  failed: "Failed",
  outdated: "Old check",
  unverified: "Not checked",
}

type ClaimProps = {
  claim: ReadClaim
  review: WalkthroughReview
  onCheck: (claim: ReadClaim, checked: boolean) => void
  /** Opens the code that proves it or disproves it. */
  onSee?: () => void
  full: boolean
  onToggle?: () => void
}

function Claim({ claim, review, onCheck, onSee, full, onToggle }: ClaimProps) {
  const person = review.claims[claim.key]
  const done = settled(claim, review)
  const wrong = claim.status === "wrong" || claim.status === "failed"
  const byPerson = done && person && claim.status !== "shown" && claim.status !== "passed"
  const Icon = done ? Check : wrong ? X : CircleDashed
  const status = byPerson ? `Checked by ${person.by}` : shortWords[claim.status]
  const body = (
    <>
      <span className="block text-xs/4 text-muted-foreground">
        <span className="sr-only">The agent’s claim. </span>
        {status}
      </span>
      <span className="mt-1 flex gap-2">
        <Icon aria-hidden className={cn("mt-0.5 size-4 shrink-0 stroke-2", done ? "text-success" : "text-attention")} />
        <span className="min-w-0 text-[0.8125rem]/5 font-medium text-pretty wrap-anywhere">{claim.text}</span>
      </span>
    </>
  )
  return (
    <div data-claim={claim.status} data-settled={done || undefined}>
      {onToggle ? (
        <button type="button" aria-expanded={full} onClick={onToggle} className={cn("block w-full rounded-lg text-left", focus)}>
          {body}
        </button>
      ) : (
        body
      )}
      {full && <p className="mt-1.5 pl-6 text-xs/4.5 wrap-anywhere text-muted-foreground">{byPerson ? `Checked by ${person.by}. The diff can’t show it.` : claimWords(claim)}</p>}
      {((!wrong && (!done || person)) || (onSee && (wrong || full))) && (
        <div className="mt-2.5 flex flex-wrap gap-2">
          {!wrong && !done && (
            <button type="button" aria-label={`I checked this: ${claim.text}`} onClick={() => onCheck(claim, true)} className={cn(small, outlined)}>
              I checked this
            </button>
          )}
          {!wrong && done && person && (
            <button type="button" aria-label={`Undo check: ${claim.text}`} onClick={() => onCheck(claim, false)} className={cn(small, outlined)}>
              Undo
            </button>
          )}
          {onSee && (wrong || full) && (
            <button type="button" aria-label={`See the code: ${claim.text}`} onClick={onSee} className={cn(small, outlined)}>
              See the code
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/** What a change comes down to, as short as it can be said. */
function Gist({ change }: { change: Change }) {
  if (change.notices.length) return <span className="line-clamp-2 text-[0.8125rem]/5 font-medium wrap-anywhere">{change.notices[0]!.text}</span>
  const gist = gistOf(change)
  if (gist)
    return (
      <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 font-mono text-xs/5 font-medium">
        {gist.before && (
          <del className="wrap-anywhere text-muted-foreground decoration-1">
            <span className="sr-only">Before: </span>
            {gist.before}
          </del>
        )}
        {gist.before && gist.after && <ArrowRight aria-hidden className="size-3 shrink-0 text-muted-foreground" />}
        {gist.after && (
          <span className="wrap-anywhere">
            <span className="sr-only">After: </span>
            {gist.after}
          </span>
        )}
      </span>
    )
  const line = change.lines.find((entry) => entry.type === (change.added ? "add" : "del") && entry.text.trim())
  return line ? (
    <span className="block truncate font-mono text-xs/5 font-medium">{line.text.trim()}</span>
  ) : (
    <span className="line-clamp-2 text-[0.8125rem]/5 font-medium wrap-anywhere">{change.fileNote ?? "Changed"}</span>
  )
}

const askedShort: Record<ReadStep["asked"], string> = {
  yes: "You asked for this",
  "not-in-request": "Not in your request",
  own: "Nobody asked for this",
  unsaid: "Doesn’t say if you asked",
}
const askedWords: Record<ReadStep["asked"], string> = {
  yes: "You asked:",
  "not-in-request": "The agent says you asked for this, but these words aren’t in your request:",
  own: "You didn’t ask for this. The agent says so itself.",
  unsaid: "The agent doesn’t say whether you asked for this.",
}

/** The pages of the story: the opening, each step, what was left out, and the end. */
type Page = { id: string; title: string; type: "opening" | "step" | "never" | "end"; step?: ReadStep }

function Patch({ changes }: { changes: Change[] }) {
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
    <div className="mt-3 border-t pt-3">
      {patch && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => void copy()} className={cn(small, outlined)}>
              {copied === "yes" ? <Check aria-hidden /> : <Copy aria-hidden />}
              {copied === "yes" ? "Copied" : "Copy patch"}
            </button>
            <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className={cn(small, "text-muted-foreground hover:bg-muted hover:text-foreground")}>
              {open ? "Hide" : "Show"}
            </button>
          </div>
          <p role="status" className="mt-1.5 text-xs/4.5 text-muted-foreground">
            {copied === "failed" ? "Copying didn’t work. Select the text below." : copied === "yes" ? "Run git apply on it, then your tests." : ""}
          </p>
          <pre id={id} hidden={!open} tabIndex={0} className={cn("mt-2 max-h-48 overflow-auto rounded-lg border bg-background p-2.5 font-mono text-[0.6875rem]/4.5", focus)}>
            {patch}
          </pre>
        </>
      )}
      {byHand.length > 0 && <p className={cn("mt-2 text-xs/4.5 wrap-anywhere", flagged)}>By hand, not in the patch: {byHand.map((change) => change.file.path).join(", ")}</p>}
    </div>
  )
}

function useStage() {
  const ref = React.useRef<HTMLElement>(null)
  const [size, setSize] = React.useState({ width: 1280, height: 800 })
  React.useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = element
      if (width > 0 && height > 0) setSize((old) => (old.width === width && old.height === height ? old : { width, height }))
    }
    measure()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return [ref, size] as const
}

/** The real height of each card. Until it is known, a usual one is used. */
function useHeights() {
  const [heights, setHeights] = React.useState<Record<string, number>>({})
  const observers = React.useRef(new Map<string, ResizeObserver>())
  const refs = React.useRef(new Map<string, (element: HTMLElement | null) => void>())
  const measure = (key: string) => {
    const known = refs.current.get(key)
    if (known) return known
    const ref = (element: HTMLElement | null) => {
      observers.current.get(key)?.disconnect()
      observers.current.delete(key)
      if (!element) return
      const read = () => element.offsetHeight > 0 && setHeights((old) => (old[key] === element.offsetHeight ? old : { ...old, [key]: element.offsetHeight }))
      read()
      if (typeof ResizeObserver === "undefined") return
      const observer = new ResizeObserver(read)
      observer.observe(element)
      observers.current.set(key, observer)
    }
    refs.current.set(key, ref)
    return ref
  }
  return [heights, measure] as const
}

/** Cards that stay glide to their new place, and their lines go with them. */
function useGlide(spots: Map<string, CardSpot>) {
  const places = React.useRef(new Map<string, { x: number; y: number }>())
  const [, redraw] = React.useReducer((count: number) => count + 1, 0)
  const wanted = JSON.stringify([...spots].map(([key, { x, y }]) => [key, x, y]))
  React.useLayoutEffect(() => {
    const goals = JSON.parse(wanted) as [string, number, number][]
    const keys = new Set(goals.map(([key]) => key))
    for (const key of places.current.keys()) if (!keys.has(key)) places.current.delete(key)
    for (const [key, x, y] of goals) if (!places.current.has(key) || calm()) places.current.set(key, { x, y })
    let before = performance.now()
    let frame = requestAnimationFrame(function step(time) {
      const part = 1 - Math.exp(-Math.max(0, time - before) / 90)
      before = time
      let moving = false
      for (const [key, x, y] of goals) {
        const now = places.current.get(key)!
        if (now.x === x && now.y === y) continue
        const near = Math.hypot(x - now.x, y - now.y) < 0.5
        places.current.set(key, near ? { x, y } : { x: now.x + (x - now.x) * part, y: now.y + (y - now.y) * part })
        moving = true
      }
      if (!moving) return
      redraw()
      frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [wanted])
  return (key: string) => places.current.get(key) ?? spots.get(key)!
}

type Floating = { key: string; label: string; change?: string; dashed?: boolean; body: React.ReactNode }

/** An agent's big code change as one picture. Each step lights up its lines, and what the agent left out stays blue. */
export function ChangeWalkthrough({
  title = "Code change",
  about,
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
  onKeyDown,
  ...props
}: ChangeWalkthroughProps) {
  const [ownReview, setOwnReview] = React.useState(noReview)
  const review = givenReview ?? ownReview
  const [pageId, setPageId] = React.useState("opening")
  const [pointed, setPointed] = React.useState<string | null>(null)
  const [openKey, setOpenKey] = React.useState<string | null>(null)
  const [fullCard, setFullCard] = React.useState<string | null>(null)
  const [listing, setListing] = React.useState(false)
  const [playing, setPlaying] = React.useState(false)
  const [sending, setSending] = React.useState<"idle" | "sending" | "sent" | "failed">("idle")
  const [stage, { width, height }] = useStage()
  const [heights, measure] = useHeights()
  const heading = React.useRef<HTMLHeadingElement>(null)
  const code = React.useRef<HTMLDivElement>(null)
  const strip = React.useRef<HTMLUListElement>(null)

  const parsed = React.useMemo(() => parseDiff(diff), [diff])
  const story: Walkthrough = React.useMemo(() => buildWalkthrough({ diff: parsed, account, request, results }), [parsed, account, request, results])
  const { changes, steps, never, loosely } = story
  const byKey = (key: string | null | undefined) => (key ? changes.find((change) => change.key === key) : undefined)

  const pages: Page[] = [
    { id: "opening", title, type: "opening" },
    ...steps.map((step): Page => ({ id: `step:${step.id}`, title: step.title, type: "step", step })),
    ...(!writing && never.length ? [{ id: "never", title: "Never mentioned", type: "never" } as const] : []),
    ...(!writing && changes.length ? [{ id: "end", title: "Your review", type: "end" } as const] : []),
  ]
  const at = Math.max(0, pages.findIndex((page) => page.id === pageId))
  const page = pages[at]!
  const next = pages[at + 1]

  const allClaims = [...story.claims, ...steps.flatMap((step) => step.claims)]
  const openClaims = allClaims.filter((claim) => !settled(claim, review))
  const missing = steps.flatMap((step) => step.missing)
  const undecided = [...never, ...loosely].filter((change) => !review.changes[change.key])
  const removing = changes.filter((change) => review.changes[change.key] === "take-out")
  const keeping = changes.filter((change) => review.changes[change.key] === "keep")
  const files = new Set(changes.map((change) => change.file)).size
  const uncheckedCount = openClaims.length + missing.length
  const opened = byKey(openKey)

  const visit = (id: string) => {
    setPageId(id)
    setOpenKey(null)
    setFullCard(null)
    setListing(false)
    setPointed(null)
  }
  const go = (id: string) => {
    setPlaying(false)
    visit(id)
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }))
  }
  const openChange = (change: Change) => {
    if (writing) return
    setPlaying(false)
    setListing(false)
    setOpenKey(change.key)
    setPointed(null)
    requestAnimationFrame(() => code.current?.focus({ preventScroll: true }))
  }
  const closeChange = () => {
    const key = openKey
    setOpenKey(null)
    requestAnimationFrame(() => stage.current?.querySelector<HTMLElement>(`[id="change-${key}"]`)?.focus({ preventScroll: true }))
  }

  // Plays the steps and stops before the end, which is yours.
  const following = next && next.type !== "end" ? next.id : null
  React.useEffect(() => {
    if (!playing) return
    if (!following) return setPlaying(false)
    const timer = setTimeout(() => visit(following), playPace)
    return () => clearTimeout(timer)
  }, [playing, following])
  const play = () => {
    if (playing) return setPlaying(false)
    const first = following ?? "opening"
    visit(first)
    setPlaying(true)
  }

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
  const finish = async () => {
    setSending("sending")
    try {
      await onFinish?.({ diffId: story.diffId, keep: keeping, takeOut: removing, ...takeOut(removing), openClaims, undecided })
      setSending("sent")
    } catch {
      setSending("failed")
    }
  }

  const isHere = (change: Change) => {
    if (page.type === "opening") return true
    if (page.type === "step") return change.steps.includes(page.step!.id)
    if (page.type === "never") return change.told === "never"
    return review.changes[change.key] === "take-out" || (change.told !== "told" && !review.changes[change.key])
  }
  const toneOf = (change: Change): MapTone => {
    if (writing) return change.told === "never" ? "waiting" : "lit"
    // Blue means it still needs you. Once you decide, the blue goes away.
    const decision = review.changes[change.key]
    if (decision === "take-out" && page.type !== "end") return "waiting"
    const here = isHere(change)
    if (change.told !== "told" && !decision) return here ? "open" : "open-dim"
    return here && !(page.type === "never" && decision) ? "lit" : "dim"
  }
  const wordsFor = (change: Change) =>
    change.told === "never" ? (writing ? "Not explained yet" : "Never mentioned") : change.steps.map((id) => steps.find((step) => step.id === id)?.title).join(", ")

  // Cards float on both sides, on one side, or in a strip below, depending on the width.
  const layout = width >= 1080 ? "both" : width >= 720 ? "one" : "strip"
  const side = CARD.width + CARD.margin + CARD.distance
  const problems = story.problems.length > 0
  const top = (layout === "strip" ? 104 : 80) + (problems ? 40 : 0)
  const bottom = height - (layout === "strip" ? 226 : 92)
  const area: Box = {
    x: layout === "both" ? side : 20,
    y: top,
    width: Math.max(120, width - (layout === "both" ? side * 2 : layout === "one" ? side + 20 : 40)),
    height: Math.max(120, bottom - top),
  }
  const map = React.useMemo(() => layoutMap(changes, area), [changes, area.x, area.y, area.width, area.height])
  const boxOf = (key?: string) => map.changes[changes.findIndex((change) => change.key === key)]?.boxes[0]

  const claimCard = (claim: ReadClaim): Floating => {
    const spot = byKey(claim.at?.find((key) => byKey(key)?.told !== "told") ?? claim.at?.[0])
    const key = `claim/${claim.key}`
    return {
      key,
      label: claim.text,
      change: spot?.key,
      body: <Claim claim={claim} review={review} onCheck={checkClaim} onSee={spot && (() => openChange(spot))} full={fullCard === key} onToggle={() => setFullCard(fullCard === key ? null : key)} />,
    }
  }
  const changeCard = (change: Change): Floating => ({
    key: `change/${change.key}`,
    label: whereOf(change),
    change: change.key,
    body: (
      <>
        <button type="button" aria-label={`Open the code in ${whereOf(change)}`} onClick={() => openChange(change)} className={cn("block w-full rounded-lg text-left", focus)}>
          <span className="flex items-baseline gap-2 text-xs/4 text-muted-foreground">
            <span className="mr-auto min-w-0 truncate">{change.file.path.slice(change.file.path.lastIndexOf("/") + 1)}</span>
            <Counts change={change} />
          </span>
          <span className="mt-1 flex items-start gap-2">
            <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full bg-attention" />
            <span className="min-w-0">
              <Gist change={change} />
              {change.told === "loosely" && <span className="block text-xs/4.5 text-muted-foreground">Only the file is named</span>}
            </span>
          </span>
        </button>
        <button type="button" aria-label={undoLabel(change)} onClick={() => decide([change.key], "take-out")} className={cn(small, outlined, "mt-2")}>
          {undoWords(change)}
        </button>
      </>
    ),
  })
  const missingCard = (words: string): Floating => ({
    key: `missing/${words}`,
    label: `Not in the diff: ${words}`,
    dashed: true,
    body: (
      <>
        <span className="block text-xs/4 text-muted-foreground">Not in the diff</span>
        <span className="mt-1 flex gap-2">
          <X aria-hidden className="mt-0.5 size-4 shrink-0 stroke-2 text-attention" />
          <span className="min-w-0 text-[0.8125rem]/5 font-medium wrap-anywhere">
            <span className="sr-only">The agent says it changed </span>
            {words}
          </span>
        </span>
      </>
    ),
  })

  const floating: Floating[] = (() => {
    if (writing || page.type === "end") return []
    const waiting = (list: Change[]) => list.filter((change) => !review.changes[change.key]).map(changeCard)
    if (page.type === "never") return waiting(never)
    if (page.type === "opening") {
      const claims = story.claims.filter((claim) => !settled(claim, review)).map(claimCard)
      // One card for each place: a claim that isn't true already points at the change that proves it.
      const taken = new Set(claims.map((card) => card.change))
      return [...claims, ...waiting([...never, ...loosely].filter((change) => !taken.has(change.key)))].slice(0, Math.max(openingCards, claims.length))
    }
    const step = page.step!
    const lost: Floating[] =
      step.changes.length + step.missing.length === 0
        ? [{ key: "lost", label: "No place named", dashed: true, body: <p className={cn("text-[0.8125rem]/5 font-medium", flagged)}>The agent doesn’t say where it did this</p> }]
        : []
    // Claims without lines of their own point at the biggest change of the step.
    const biggest = [...step.changes].sort((a, b) => b.added + b.removed - a.added - a.removed)[0]
    return [...step.claims.map(claimCard).map((card) => ({ ...card, change: card.change ?? biggest?.key })), ...step.missing.map(missingCard), ...lost, ...waiting(step.changes.filter((change) => change.told === "loosely"))]
  })()

  const spots =
    layout === "strip"
      ? new Map<string, CardSpot>()
      : placeCards(
          floating.map((card) => ({ key: card.key, height: heights[card.key] ?? 104, box: boxOf(card.change) })),
          { left: map.left, right: map.right, top, bottom, sides: layout === "both" ? ["left", "right"] : ["right"] }
        )
  const placeOf = useGlide(spots)
  const shown = opened ? [] : floating.filter((card) => spots.has(card.key))
  const unplaced = layout === "strip" ? 0 : floating.length - spots.size

  // What you step through with the arrows on the open code.
  const inView = page.type === "opening" ? changes : changes.filter(isHere)
  const openAt = opened ? inView.indexOf(opened) : -1
  const codeWidth = Math.min(576, width - CARD.margin * 2)
  const openBox = opened && boxOf(opened.key)
  const codeSpot = openBox && placeCode(openBox, { width: codeWidth, height: heights.code ?? 320 }, { width, top, bottom })
  const showNext = () => {
    const from = undecided.findIndex((change) => change.key === openKey)
    const change = undecided[(from + 1) % undecided.length]
    if (change) openChange(change)
  }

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

  const pointedChange = opened ? undefined : byKey(pointed)
  const pointedBox = pointedChange && boxOf(pointedChange.key)
  const current = writing ? steps.at(-1) : undefined
  const neverOpen = never.filter((change) => !review.changes[change.key])

  const undoAll = !writing && page.type === "never" && neverOpen.length > 1 && (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation()
        decide(neverOpen.map((change) => change.key), "take-out")
      }}
      className={layout === "strip" ? chip : cn(small, outlined, "h-9")}
    >
      Undo all {neverOpen.length}
    </button>
  )

  return (
    <section
      ref={stage}
      aria-label="Change walkthrough"
      data-slot="change-walkthrough"
      data-writing={writing || undefined}
      data-page={page.type}
      className={cn("relative h-[46rem] min-h-[34rem] w-full overflow-hidden text-sm text-foreground", className)}
      onClick={() => {
        if (opened) setOpenKey(null)
        setListing(false)
      }}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        if (event.key !== "Escape" || event.defaultPrevented) return
        if (opened) closeChange()
        else if (listing) setListing(false)
        else if (page.type !== "opening") go("opening")
      }}
      {...props}
    >
      <ChangeMap changes={changes} map={map} toneOf={toneOf} pointed={pointed} onPoint={setPointed} onOpen={openChange} open={openKey} wordsFor={wordsFor} />

      <svg aria-hidden width="100%" height="100%" className="pointer-events-none absolute inset-0">
        {shown.map((card) => {
          const box = boxOf(card.change)
          if (!box) return null
          const { x, y } = placeOf(card.key)
          const onLeft = spots.get(card.key)!.side === "left"
          const [toX, toY] = [onLeft ? box.x - 5 : box.x + box.width + 5, box.y + box.height / 2]
          const on = pointed === card.change
          return (
            <g key={card.key} data-slot="walkthrough-line" className="animate-agent-in motion-reduce:animate-none">
              <path d={`M${onLeft ? x + CARD.width : x} ${y + 28}L${toX} ${toY}`} fill="none" className={cn("transition-[stroke] duration-200", on ? "stroke-foreground" : "stroke-foreground/35")} />
              <circle cx={toX} cy={toY} r={3} className="fill-foreground stroke-sidebar" strokeWidth={1.5} />
            </g>
          )
        })}
      </svg>

      {openBox && codeSpot && layout !== "strip" && (
        <svg key={openKey} aria-hidden width="100%" height="100%" className="pointer-events-none absolute inset-0 animate-agent-in motion-reduce:animate-none">
          {[codeSpot.x > openBox.x ? openBox.x + openBox.width + 5 : openBox.x - 5].map((x) => (
            <g key={x}>
              <path d={`M${codeSpot.x > openBox.x ? codeSpot.x : codeSpot.x + codeWidth} ${Math.max(codeSpot.y + 28, Math.min(codeSpot.y + (heights.code ?? 320) - 28, openBox.y + openBox.height / 2))}L${x} ${openBox.y + openBox.height / 2}`} fill="none" className="stroke-foreground" />
              <circle cx={x} cy={openBox.y + openBox.height / 2} r={3} className="fill-foreground stroke-sidebar" strokeWidth={1.5} />
            </g>
          ))}
        </svg>
      )}

      <ul aria-label="Notes" className="pointer-events-none absolute inset-0">
        {shown.map((card, index) => {
          const { x, y } = placeOf(card.key)
          return (
            <li key={card.key} aria-label={card.label} data-slot="walkthrough-card" className="pointer-events-auto absolute top-0 left-0" style={{ width: CARD.width, transform: `translate(${x}px, ${y}px)` }}>
              <div
                ref={measure(card.key)}
                onPointerEnter={() => setPointed(card.change ?? null)}
                onPointerLeave={() => setPointed(null)}
                style={{ animationDelay: `${index * 60}ms` }}
                className={cn(surface, "animate-agent-in p-3 motion-reduce:animate-none", card.dashed && "border-dashed border-foreground/25")}
              >
                {card.body}
              </div>
            </li>
          )
        })}
      </ul>

      {/* On a phone they are a strip to swipe through. */}
      {layout === "strip" && floating.length > 0 && !opened && (
        <ul
          key={page.id}
          ref={strip}
          aria-label="Notes"
          data-slot="walkthrough-strip"
          onScroll={({ currentTarget: { scrollLeft, scrollWidth, clientWidth } }) =>
            setPointed(scrollWidth > clientWidth ? (floating[Math.round((scrollLeft / (scrollWidth - clientWidth)) * (floating.length - 1))]?.change ?? null) : null)
          }
          className="absolute inset-x-0 bottom-17 flex snap-x snap-mandatory items-end gap-2.5 overflow-x-auto px-3 pt-2 pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {floating.map((card) => (
            <li key={card.key} aria-label={card.label} className={cn(surface, "w-[min(17rem,82%)] shrink-0 animate-agent-in snap-center p-3 motion-reduce:animate-none", card.dashed && "border-dashed border-foreground/25")}>
              {card.body}
            </li>
          ))}
        </ul>
      )}

      {pointedChange && pointedBox && layout !== "strip" && (
        <div
          aria-hidden
          data-slot="walkthrough-pointed"
          className="pointer-events-none absolute top-0 left-0 z-10 max-w-72 truncate rounded-md bg-primary px-2 py-1 text-xs/4 text-primary-foreground"
          style={{ transform: `translate(${Math.min(pointedBox.x, width - 300)}px, ${pointedBox.y - 32}px)` }}
        >
          {whereOf(pointedChange)}
        </div>
      )}

      {opened && codeSpot && (
        <div
          key={layout}
          className={cn("absolute z-20", layout === "strip" ? "inset-x-3 bottom-19" : "top-0 left-0")}
          style={layout === "strip" ? undefined : { width: codeWidth, transform: `translate(${codeSpot.x}px, ${codeSpot.y}px)` }}
        >
          <div
            ref={(element) => {
              code.current = element
              measure("code")(element)
            }}
            tabIndex={-1}
            onClick={(event) => event.stopPropagation()}
            style={{ maxHeight: layout === "strip" ? Math.max(240, height * 0.62) : bottom - top }}
            className={cn(surface, "flex animate-agent-in flex-col overflow-hidden outline-none motion-reduce:animate-none")}
          >
            <ChangeBlock
              key={opened.key}
              change={opened}
              decision={review.changes[opened.key]}
              onDecide={(decision) => decide([opened.key], decision)}
              onClose={closeChange}
              note={opened.told === "told" ? undefined : <span className={flagged}>{opened.told === "never" ? "Never mentioned" : "The agent names this file, but not this change"}</span>}
              position={openAt < 0 ? undefined : { at: openAt, count: inView.length, onStep: (by) => openChange(inView[(openAt + by + inView.length) % inView.length]!) }}
            />
          </div>
        </div>
      )}

      <header className="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-x-4 gap-y-2 p-3 sm:px-5 sm:pt-4 *:pointer-events-auto">
        <div className="min-w-0 px-1">
          <div className="flex min-w-0 items-center">
            <h3 ref={heading} tabIndex={-1} className={cn("min-w-0 truncate text-base/7 font-semibold outline-none", current && shine)}>
              {current?.title ?? page.title}
            </h3>
            {(page.type === "opening" || page.step) && !writing && (
              <details key={page.id} className="relative ml-1 shrink-0" onClick={(event) => event.stopPropagation()} onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && event.currentTarget.removeAttribute("open")}>
                <summary aria-label="More about this" className={cn("grid size-7 cursor-pointer list-none place-items-center rounded-full text-muted-foreground transition-colors hover:text-foreground [&::-webkit-details-marker]:hidden", focus)}>
                  <Info aria-hidden className="size-4 stroke-[1.75]" />
                </summary>
                <div className={cn(surface, "absolute top-8 -left-24 z-30 w-72 max-w-[80vw] space-y-2 p-3.5 text-[0.8125rem]/5 text-pretty wrap-anywhere sm:left-0")}>
                  {page.type === "opening" && request && <p className="font-medium">“{request}”</p>}
                  {page.type === "opening" && <p className="text-muted-foreground">{account.summary ? `The agent says: ${account.summary}` : "The agent gave no summary of its work."}</p>}
                  {page.step?.why && <p>{page.step.why}</p>}
                  {page.step && (
                    <p className="text-muted-foreground">
                      {askedWords[page.step.asked]} {page.step.askedWords && `“${page.step.askedWords}”`}
                    </p>
                  )}
                  {page.type === "opening" && about && <div className="border-t pt-2 text-xs/4.5 text-muted-foreground">{about}</div>}
                </div>
              </details>
            )}
          </div>
          <p className="text-xs/4.5 text-muted-foreground tabular-nums">
            {writing ? (
              "The agent is explaining its work"
            ) : page.step ? (
              <span className={cn(page.step.asked === "not-in-request" && flagged)}>{askedShort[page.step.asked]}</span>
            ) : page.type === "never" ? (
              neverOpen.length ? `${neverOpen.length} of ${plural(never.length, "change")} to decide` : "All decided"
            ) : (
              `${plural(story.added + story.removed, "line")}, ${plural(files, "file")}`
            )}
          </p>
        </div>
        {layout === "strip" && undoAll}
        {!writing && changes.length > 0 && (
          <div className="flex flex-wrap gap-2" onClick={(event) => event.stopPropagation()}>
            <button
              type="button"
              disabled={undecided.length === 0}
              onClick={showNext}
              aria-label={undecided.length === 0 ? "Every change is explained or decided" : `${undecided.length} unexplained ${undecided.length === 1 ? "change needs" : "changes need"} you, show the next`}
              className={cn(chip, "disabled:text-muted-foreground")}
            >
              {undecided.length > 0 && <span aria-hidden className="size-2 rounded-full bg-attention" />}
              {undecided.length === 0 ? "All decided" : `${undecided.length} ${undecided.length === 1 ? "needs" : "need"} you`}
              {undecided.length > 0 && <ChevronRight aria-hidden className="-mr-1 text-muted-foreground" />}
            </button>
            {allClaims.length + missing.length > 0 && (
              <button
                type="button"
                aria-expanded={listing}
                onClick={() => {
                  setOpenKey(null)
                  setListing(!listing)
                }}
                className={cn(chip, listing && "bg-muted")}
              >
                {uncheckedCount > 0 ? <CircleDashed aria-hidden className="text-attention [&]:stroke-2" /> : <Check aria-hidden className="text-success [&]:stroke-2" />}
                {uncheckedCount > 0 ? `${uncheckedCount} not checked` : "All checked"}
              </button>
            )}
          </div>
        )}
      </header>

      {listing && (
        <div
          data-slot="walkthrough-claims"
          onClick={(event) => event.stopPropagation()}
          className={cn(surface, "absolute top-26 right-3 z-20 max-h-[calc(100%-12rem)] w-80 max-w-[calc(100%-1.5rem)] animate-agent-in overflow-y-auto p-3.5 [scrollbar-width:thin] motion-reduce:animate-none sm:top-14 sm:right-5")}
        >
          <ul aria-label="What the agent says" className="space-y-3.5">
            {[...openClaims, ...allClaims.filter((claim) => settled(claim, review))].map((claim, index) => {
              const spot = byKey(claim.at?.[0])
              return (
                <li key={`${claim.key}-${index}`}>
                  <Claim claim={claim} review={review} onCheck={checkClaim} full onSee={spot && (() => openChange(spot))} />
                </li>
              )
            })}
            {missing.map((words) => (
              <li key={words}>{missingCard(words).body}</li>
            ))}
          </ul>
        </div>
      )}

      {problems && (
        <div role="alert" className="absolute inset-x-3 top-26 flex justify-center sm:top-15">
          <p className="flex max-w-xl items-start gap-2 rounded-2xl border bg-card px-3 py-1.5 text-xs/4.5 wrap-anywhere shadow-xs">
            <TriangleAlert aria-hidden className="mt-0.5 size-3.5 shrink-0 text-attention" />
            {story.problems.join(" ")}
          </p>
        </div>
      )}
      {changes.length === 0 && !problems && <p className="absolute inset-0 grid place-items-center text-muted-foreground">There is no change to walk through.</p>}
      {!writing && changes.length > 0 && steps.length === 0 && page.type === "opening" && layout !== "strip" && (
        <p className="pointer-events-none absolute inset-x-0 bottom-22 text-center text-xs/4.5">
          <span className={cn("rounded-full border bg-card px-3 py-1 shadow-xs", flagged)}>The agent didn’t explain any of this.</span>
        </p>
      )}

      {page.type === "end" && !opened && (
        <div
          data-slot="walkthrough-end"
          onClick={(event) => event.stopPropagation()}
          className={cn(surface, "absolute right-3 bottom-19 z-10 max-h-[calc(100%-12rem)] animate-agent-rise max-sm:left-3 sm:w-74 overflow-y-auto p-4 [scrollbar-width:none] motion-reduce:animate-none sm:right-5 sm:bottom-auto sm:top-16")}
        >
          <dl className="grid grid-cols-3 gap-2">
            {(
              [
                [removing.length, "undone", false],
                [keeping.length, "kept", false],
                [undecided.length + uncheckedCount, "open", undecided.length + uncheckedCount > 0],
              ] as const
            ).map(([count, word, needsYou]) => (
              <div key={word} className="flex flex-col-reverse">
                <dt className="flex items-center gap-1.5 text-xs/4.5 text-muted-foreground">
                  {needsYou && <span aria-hidden className="size-1.5 rounded-full bg-attention" />}
                  {word}
                </dt>
                <dd className="text-2xl/8 font-semibold tracking-tight tabular-nums">{count}</dd>
              </div>
            ))}
          </dl>
          {undecided.length > 0 && (
            <ul aria-label={`${plural(undecided.length, "unexplained change")} without a decision`} className="mt-3 max-h-40 space-y-0.5 overflow-y-auto border-t pt-2.5 [scrollbar-width:thin]">
              {undecided.map((change) => (
                <li key={change.key}>
                  <button
                    type="button"
                    onClick={() => openChange(change)}
                    onPointerEnter={() => setPointed(change.key)}
                    onPointerLeave={() => setPointed(null)}
                    className={cn("-mx-1.5 flex w-[calc(100%+0.75rem)] items-center gap-2 rounded-md px-1.5 py-1 text-left text-xs/4.5 transition-colors hover:bg-muted", focus)}
                  >
                    <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-attention" />
                    <span className="min-w-0 truncate">{whereOf(change)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {removing.length > 0 && <Patch changes={removing} />}
          {onFinish && (
            <div className="mt-3 border-t pt-3">
              <button
                type="button"
                // Not `disabled`: that would drop keyboard focus while sending.
                aria-disabled={sending === "sending" || sending === "sent"}
                onClick={() => sending !== "sending" && sending !== "sent" && void finish()}
                className={cn(primary, "w-full justify-center")}
              >
                {sending === "sending" && <LoaderCircle aria-hidden className="animate-spin" />}
                {sending === "sent" ? "Review sent" : "Finish review"}
              </button>
              <p role="status" className="mt-1.5 text-center text-xs/4.5 text-muted-foreground empty:hidden">
                {sending === "failed" ? "Not sent. Try again." : sending === "idle" && undecided.length + uncheckedCount > 0 && "Open ones are sent as open."}
              </p>
            </div>
          )}
        </div>
      )}

      {changes.length > 0 && (
        <nav aria-label="Steps" onClick={(event) => event.stopPropagation()} className={cn(surface, "absolute bottom-3 left-1/2 z-10 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-1 p-2 sm:bottom-4 sm:gap-2")}>
          <button type="button" disabled={writing} onClick={play} aria-label={playing ? "Pause" : "Play the story"} className={cn(small, "size-9 justify-center px-0 hover:bg-muted disabled:opacity-40 [&_svg]:size-4")}>
            {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
          </button>
          <ol className="flex min-w-0 items-center overflow-x-auto [scrollbar-width:none]">
            {pages.map((entry) => {
              const count = openIn(entry)
              const here = entry.id === page.id
              return (
                <li key={entry.id} className="shrink-0 animate-agent-in motion-reduce:animate-none">
                  <button
                    type="button"
                    disabled={writing}
                    title={entry.title}
                    aria-label={`${entry.title}${count ? `, ${count} open` : ""}`}
                    aria-current={here ? "step" : undefined}
                    onClick={() => go(entry.id)}
                    className={cn("group grid h-9 min-w-6 place-items-center rounded-lg px-1 sm:min-w-7", focus)}
                  >
                    {entry.type === "never" ? (
                      <span
                        className={cn(
                          "min-w-5 rounded-full px-1.5 text-center text-[0.6875rem]/5 font-medium tabular-nums transition-colors",
                          count ? "bg-attention text-attention-foreground" : "bg-foreground/10 text-muted-foreground",
                          here && "outline-2 outline-offset-2 outline-foreground"
                        )}
                      >
                        {count || never.length}
                      </span>
                    ) : entry.type === "end" ? (
                      <Flag aria-hidden className={cn("size-4 stroke-[1.75] transition-colors", here ? "fill-foreground text-foreground" : "text-muted-foreground group-hover:text-foreground")} />
                    ) : (
                      <span
                        className={cn(
                          "relative h-2 w-2 overflow-hidden rounded-full transition-[width,background-color] duration-300 motion-reduce:transition-none",
                          here ? "w-6 bg-foreground" : count ? "bg-attention" : "bg-foreground/25 group-hover:bg-foreground/50"
                        )}
                      />
                    )}
                  </button>
                </li>
              )
            })}
          </ol>
          {layout !== "strip" && undoAll}
          {!writing && next && (
            <button type="button" aria-label={`Next: ${next.title}`} onClick={() => go(next.id)} className={primary}>
              {page.type === "opening" ? "Start" : next.type === "end" ? "Review" : "Next"}
              <ArrowRight aria-hidden />
            </button>
          )}
        </nav>
      )}
      {unplaced > 0 && !opened && (
        <button type="button" onClick={showNext} className={cn(chip, "absolute right-5 bottom-5 text-muted-foreground")}>
          {unplaced} more
        </button>
      )}
    </section>
  )
}
