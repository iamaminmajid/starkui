"use client"

import * as React from "react"
import { ArrowUpRight, Check, ChevronDown } from "lucide-react"
import type { Components } from "react-markdown"

import { SourceTag } from "@/registry/default/components/sources"
import { StreamingAnswer, type StreamingAnswerProps } from "@/registry/default/components/streaming-answer"
import {
  acceptSource,
  changedElsewhere,
  comparePassages,
  currentSince,
  duration,
  isAccepted,
  reviewSources,
  staleReasons,
  timeOf,
  undoAccept,
  validLook,
  type AcceptedSources,
  type DatedSource,
  type StaleReason,
} from "@/registry/default/lib/source-freshness"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

/** update: read the new version and correct the answer. replace: find a newer source. recheck: try to look again. */
export type StaleSourceAction = "update" | "replace" | "recheck"

type StaleSourcesContextValue = {
  sources: DatedSource[]
  accepted: AcceptedSources
  onAcceptedChange: (accepted: AcceptedSources) => void
  onResolve?: (source: DatedSource, action: StaleSourceAction) => Promise<string | void>
  checking: boolean
  locked: boolean
  now: Date
  timeZone?: string
  openId: string | null
  /** Undefined goes back to the first warning that is still open. */
  setOpenId: (id: string | null | undefined) => void
  baseId: string
}

const StaleSourcesContext = React.createContext<StaleSourcesContextValue | null>(null)

function useStaleSources() {
  const context = React.useContext(StaleSourcesContext)
  if (!context) throw new Error("Stale source components must be used inside <StaleSourcesProvider>.")
  return context
}

/** Still being looked at, so it is too early to warn. */
const isPending = (source: DatedSource, checking: boolean) => checking && !validLook(source)

export type StaleSourcesProviderProps = {
  sources: DatedSource[]
  /** What the person accepted so far. Start with an empty object. */
  accepted: AcceptedSources
  onAcceptedChange: (accepted: AcceptedSources) => void
  /**
   * Runs when the person wants a source fixed. Change `sources` and the answer before the promise resolves.
   * If it didn't help, return a sentence that says why. Leave it out to hide these buttons.
   */
  onResolve?: (source: DatedSource, action: StaleSourceAction) => Promise<string | void>
  /** True while your app looks at the sources again. Each one appears once its `latest` is there. */
  checking?: boolean
  /** Stops changes, for example once the answer was sent. The warnings stay readable. */
  locked?: boolean
  /** The time used for ages. Defaults to when the component first showed. */
  now?: Date
  timeZone?: string
  children: React.ReactNode
}

export function StaleSourcesProvider({
  sources,
  accepted,
  onAcceptedChange,
  onResolve,
  checking = false,
  locked = false,
  now,
  timeZone,
  children,
}: StaleSourcesProviderProps) {
  const baseId = React.useId()
  const [mountedAt] = React.useState(() => new Date())
  const [picked, setPicked] = React.useState<string | null>()
  const time = now ?? mountedAt
  const first = reviewSources(
    sources.filter((source) => !isPending(source, checking)),
    accepted,
    time
  ).open[0]
  const known = picked == null || sources.some((source) => source.id === picked && staleReasons(source, time).length > 0)
  // Nothing opens by itself while results still come in, or the open row would jump around.
  const openId = picked === undefined || !known ? (checking ? null : (first?.id ?? null)) : picked

  return (
    <StaleSourcesContext
      value={{ sources, accepted, onAcceptedChange, onResolve, checking, locked, now: time, timeZone, openId, setOpenId: setPicked, baseId }}
    >
      {children}
    </StaleSourcesContext>
  )
}

/** A date without a time stays that calendar day everywhere. With a time, it is shown in the person's time zone. */
function formatDate(date: string | Date | undefined, now: Date, timeZone?: string) {
  const time = timeOf(date)
  if (time === null) return null
  const dayOnly = typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)
  const zone = dayOnly ? "UTC" : timeZone
  const year = (value: number | Date) => new Intl.DateTimeFormat("en", { timeZone: zone, year: "numeric" }).format(value)
  const sameYear = year(time) === year(now)
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    day: "numeric",
    month: "short",
    ...(!sameYear ? { year: "numeric" } : !dayOnly ? { hour: "2-digit", minute: "2-digit" } : {}),
  }).format(time)
}

/** The few words shown next to the source, in the answer and in the list. */
function shortReason(source: DatedSource, reason: StaleReason, now: Date) {
  const look = validLook(source)
  if (reason === "gone") return "No longer there"
  if (reason === "unknown") return "Changes not known"
  if (reason === "undated") return "No date"
  if (reason === "old") return `${duration(now.getTime() - currentSince(source)!)} old`
  const changed = look?.status === "changed" ? timeOf(look.changedAt) : null
  return changed === null ? "Changed since" : `Changed ${duration(now.getTime() - changed)} ago`
}

const fixes: Record<StaleReason, { action: StaleSourceAction; label: string; busy: string }> = {
  changed: { action: "update", label: "Update the answer", busy: "Reading the new version" },
  gone: { action: "replace", label: "Find another source", busy: "Looking for another source" },
  old: { action: "replace", label: "Find a newer source", busy: "Looking for a newer source" },
  undated: { action: "replace", label: "Find a dated source", busy: "Looking for a dated source" },
  unknown: { action: "recheck", label: "Look again", busy: "Looking again" },
}

/** A source tag that says so when the source is out of date. Use it where you would use SourceTag. */
export function DatedSourceTag({ sourceId }: { sourceId: string }) {
  const { sources, accepted, checking, now, setOpenId, baseId } = useStaleSources()
  const source = sources.find((item) => item.id === sourceId)
  const reason = source && !isPending(source, checking) ? staleReasons(source, now)[0] : undefined

  return (
    <>
      <SourceTag sourceId={sourceId} />
      {/* The answer keeps a tag on the line of its last word. This space lets the flag move to the next line on a phone. */}
      {source && reason && <span className="whitespace-normal"> </span>}
      {source && reason && (
        <button
          type="button"
          data-slot="stale-source-tag"
          aria-label={`${shortReason(source, reason, now)}: ${source.title}. Show why`}
          onClick={() => {
            setOpenId(source.id)
            const row = document.getElementById(`${baseId}-${source.id}-button`)
            row?.focus({ preventScroll: true })
            row?.scrollIntoView?.({
              block: "center",
              behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
            })
          }}
          className={cn(
            "inline-flex h-5.5 animate-agent-in items-center rounded-md px-2 align-[1.5px] text-xs leading-none font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:animate-none",
            isAccepted(accepted, source, now)
              ? "text-muted-foreground inset-ring inset-ring-border hover:text-foreground"
              : "bg-attention-soft text-attention hover:bg-attention hover:text-attention-foreground"
          )}
        >
          {shortReason(source, reason, now)}
        </button>
      )}
    </>
  )
}

// "source-tag" is not an HTML element, so the Markdown types don't know it.
const answerElements = { "source-tag": DatedSourceTag } as Components

/** The streaming answer, with a flag after every claim that relies on an old or changed source. */
export function DatedAnswer({ components, ...props }: StreamingAnswerProps) {
  const merged = React.useMemo(() => (components ? { ...answerElements, ...components } : answerElements), [components])
  return <StreamingAnswer components={merged} {...props} />
}

const button =
  "inline-flex h-8 shrink-0 items-center rounded-lg px-3 text-[0.8125rem] font-medium transition-[transform,background-color,color,opacity] active:scale-97 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
const shine =
  "animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none"

type Moment = { label: string; date: string | null; alert?: boolean }

/** The order things happened in: last update, read by the agent, and what came after. */
function Moments({ source, reasons, open }: { source: DatedSource; reasons: StaleReason[]; open: boolean }) {
  const { now, timeZone } = useStaleSources()
  const look = validLook(source)
  const date = (value: string | Date | undefined) => formatDate(value, now, timeZone)
  const old = reasons.includes("old")

  const last: Moment =
    look?.status === "changed" && !changedElsewhere(source)
      ? { label: "Changed", date: date(look.changedAt), alert: true }
      : look?.status === "gone"
        ? { label: "Found missing", date: date(look.at), alert: true }
        : look?.status === "failed"
          ? { label: "Could not be opened", date: date(look.at), alert: true }
          : !look
            ? { label: "Looked at again", date: "Not yet", alert: true }
            : { label: "Looked at again", date: date(look.at) }
  const moments: Moment[] = [
    { label: "Last updated", date: date(source.updatedAt), alert: old || reasons.includes("undated") },
    { label: "Agent read it", date: date(source.readAt) },
    last,
  ]

  return (
    <ol className="grid grid-cols-3 text-xs/4.5">
      {moments.map((moment, index) => {
        // The stretch of time that is the problem: since the update for old sources, since the reading for all others.
        const alert = index === 0 ? old : last.alert
        return (
          <li key={moment.label} className="min-w-0">
            <div aria-hidden className="mb-1.5 flex h-2 items-center gap-1">
              <span
                className={cn(
                  "size-2 shrink-0 rounded-full border-[1.5px]",
                  moment.alert ? "border-attention bg-attention" : "border-muted-foreground"
                )}
              />
              {index < 2 && (
                <span
                  style={{ transitionDelay: `${150 + index * 250}ms` }}
                  className={cn(
                    "mr-1 h-0 flex-1 origin-left border-t-[1.5px] transition-transform duration-500 ease-out motion-reduce:transition-none",
                    alert ? "border-attention" : "border-border",
                    index === 1 && reasons.includes("unknown") && "border-dashed",
                    !open && "scale-x-0"
                  )}
                />
              )}
            </div>
            <div className="pr-2 text-muted-foreground">{moment.label}</div>
            <div className={cn("pr-2 font-medium", (moment.alert || !moment.date) && "text-attention")}>{moment.date ?? "Not known"}</div>
          </li>
        )
      })}
    </ol>
  )
}

function trustedFor(days: number) {
  const years = days / 365
  if (years >= 1 && Number.isInteger(years)) return years === 1 ? "a year" : `${years} years`
  return days === 1 ? "1 day" : `${days} days`
}

function explain(source: DatedSource, reason: StaleReason) {
  const look = validLook(source)
  switch (reason) {
    case "changed": {
      if (look?.status !== "changed") return null
      const who = look.changedBy ? `${look.changedBy} changed it after the agent read it.` : "It changed after the agent read it."
      return look.passage === undefined ? `${who} Nobody has read the new version yet.` : who
    }
    case "gone":
      return (look?.status === "gone" && look.note) || "It was there when the agent read it. Now it can’t be found."
    case "unknown":
      return look?.status === "failed" ? look.why : "Nobody has looked at it again since the agent read it."
    case "old":
      return `Sources like this are only trusted for ${trustedFor(source.goodForDays!)} after an update.`
    case "undated":
      return "It has no date, so nobody can tell if it is still right."
  }
}

const smallTitle = "mb-1 text-xs/5 text-muted-foreground"

function Passage({ source }: { source: DatedSource }) {
  const look = validLook(source)
  const next = look?.status === "changed" ? look.passage : undefined

  return (
    <div>
      <div className={smallTitle}>{next === undefined ? "What the agent read" : "What it says now"}</div>
      <blockquote className="rounded-lg bg-foreground/4 px-3 py-2.5 text-[0.8125rem]/5.5 text-pretty wrap-anywhere">
        {next === undefined
          ? source.passage
          : comparePassages(source.passage, next).map(({ type, text }, index) =>
              type === "same" ? (
                <React.Fragment key={index}>{text}</React.Fragment>
              ) : type === "removed" ? (
                <del key={index} className="mr-1 text-muted-foreground decoration-muted-foreground/60">
                  <span className="sr-only">Before: </span>
                  {text}
                </del>
              ) : (
                // The label stays outside the mark. Inside it, a line break after the label would leave an empty gray box.
                <React.Fragment key={index}>
                  <span className="sr-only">Now: </span>
                  <ins className="rounded-sm bg-foreground/10 box-decoration-clone px-0.5 py-0.5 font-medium no-underline">{text}</ins>
                </React.Fragment>
              )
            )}
      </blockquote>
    </div>
  )
}

function Uses({ source }: { source: DatedSource }) {
  if (source.usedFor.length === 0)
    return <p className={cn("text-[0.8125rem]/5", flagged)}>Nobody recorded which parts of the answer rely on this.</p>

  return (
    <div>
      <div className={smallTitle}>What the answer says because of it</div>
      <ul className="space-y-2 text-[0.8125rem]/5.5">
        {source.usedFor.map((use, index) => (
          <li key={index} className="text-pretty wrap-anywhere">
            {use.text}
            {use.wouldSay && (
              <span className="block">
                <span className="text-muted-foreground">Would now be: </span>
                <span className="font-medium">{use.wouldSay}</span>
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

type RowProps = {
  source: DatedSource
  /** Called when the pressed button is about to go away, so focus has to move on. */
  onHandled: () => void
}

function Row({ source, onHandled }: RowProps) {
  const { accepted, onAcceptedChange, onResolve, locked, now, openId, setOpenId, baseId } = useStaleSources()
  const [busy, setBusy] = React.useState(false)
  const [message, setMessage] = React.useState<string>()
  const reasons = staleReasons(source, now)
  const fix = fixes[reasons[0]!]
  const kept = isAccepted(accepted, source, now)
  const open = openId === source.id
  const id = `${baseId}-${source.id}`

  const resolve = async () => {
    setBusy(true)
    setMessage(undefined)
    try {
      setMessage((await onResolve!(source, fix.action)) || undefined)
    } catch {
      setMessage("This was not confirmed. The answer may still rely on what the agent read before.")
    }
    setBusy(false)
    onHandled()
  }

  return (
    <li data-slot="stale-source" data-state={kept ? "accepted" : "open"} className="animate-agent-in border-t motion-reduce:animate-none">
      <h3>
        <button
          id={`${id}-button`}
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpenId(open ? null : source.id)}
          className="flex w-full items-center gap-3 px-5 py-3 text-left font-medium transition-colors hover:bg-foreground/3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          <span className="min-w-0 flex-1 wrap-anywhere">{source.title}</span>
          {busy ? (
            <span className={cn("shrink-0 text-xs", shine)}>{fix.busy}</span>
          ) : (
            <span className={cn("shrink-0 text-xs", kept ? "font-normal text-muted-foreground" : "text-attention")}>
              {kept ? "You said it’s still right" : shortReason(source, reasons[0]!, now)}
            </span>
          )}
          <ChevronDown
            aria-hidden
            className={cn(
              "size-4 shrink-0 stroke-[1.75] text-muted-foreground transition-transform duration-300 motion-reduce:transition-none",
              open && "rotate-180"
            )}
          />
        </button>
      </h3>
      <div
        id={id}
        inert={!open}
        className={cn(
          "grid transition-[grid-template-rows] duration-400 ease-out motion-reduce:transition-none",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="space-y-4 px-5 pt-1 pb-4.5">
            <Moments source={source} reasons={reasons} open={open} />
            <div className="max-w-[65ch] space-y-0.5 text-pretty">
              {reasons.map((reason) => (
                <p key={reason}>{explain(source, reason)}</p>
              ))}
              {source.href && (
                <a
                  href={source.href}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-0.5 rounded-sm font-medium underline decoration-muted-foreground/40 underline-offset-3 transition-colors hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  Open the source <ArrowUpRight aria-hidden className="size-3.5 stroke-[1.75] text-muted-foreground" />
                  <span className="sr-only">(opens in a new tab)</span>
                </a>
              )}
            </div>
            <Passage source={source} />
            <Uses source={source} />
            {message && (
              <p role="alert" className={cn("text-[0.8125rem]/5 text-pretty", flagged)}>
                {message}
              </p>
            )}
            {!locked && (
              <div className="flex flex-wrap items-center gap-2">
                {kept ? (
                  <button
                    type="button"
                    aria-label={`Undo: ${source.title}`}
                    onClick={() => {
                      setOpenId(source.id)
                      onAcceptedChange(undoAccept(accepted, source.id))
                      onHandled()
                    }}
                    className={cn(button, "border bg-background shadow-xs hover:bg-muted dark:bg-foreground/5 dark:hover:bg-foreground/10")}
                  >
                    Undo
                  </button>
                ) : (
                  <>
                    {onResolve && (
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`${fix.label}: ${source.title}`}
                        onClick={() => void resolve()}
                        className={cn(button, "bg-primary text-primary-foreground hover:opacity-90")}
                      >
                        {fix.label}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={`The answer is still right: ${source.title}`}
                      onClick={() => {
                        setOpenId(undefined)
                        onAcceptedChange(acceptSource(accepted, source, now))
                        onHandled()
                      }}
                      className={cn(button, "border bg-background shadow-xs hover:bg-muted dark:bg-foreground/5 dark:hover:bg-foreground/10")}
                    >
                      The answer is still right
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </li>
  )
}

function FineSources({ sources, alone }: { sources: DatedSource[]; alone: boolean }) {
  const { now, timeZone } = useStaleSources()
  const [open, setOpen] = React.useState(false)
  const id = React.useId()
  const some = `${sources.length} ${alone ? "" : "other "}source${sources.length === 1 ? "" : "s"}`

  return (
    <div className="border-t text-[0.8125rem]/5 text-muted-foreground">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-3 px-5 py-2.5 text-left transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        <span className="flex-1">
          {some} still {sources.length === 1 ? "says" : "say"} what the agent read
        </span>
        <ChevronDown
          aria-hidden
          className={cn("size-4 stroke-[1.75] transition-transform duration-300 motion-reduce:transition-none", open && "rotate-180")}
        />
      </button>
      <ul id={id} hidden={!open} className="space-y-2.5 px-5 pb-4">
        {sources.map((source) => {
          const updated = formatDate(source.updatedAt, now, timeZone)
          const look = validLook(source)
          return (
            <li key={source.id}>
              <span className="block font-medium text-foreground">{source.title}</span>
              {updated ? `Last updated ${updated}.` : "Last update not known."} Read {formatDate(source.readAt, now, timeZone)}, looked at again{" "}
              {formatDate(look?.at, now, timeZone)}.{changedElsewhere(source) && " Other parts of it changed, but not the words used here."}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export type StaleSourcesProps = Omit<React.ComponentProps<"section">, "children">

/** Warns when an answer relies on something old, or on something that changed after the agent read it. */
export function StaleSources({ className, ...props }: StaleSourcesProps) {
  const { sources, accepted, checking, now, openId, baseId } = useStaleSources()
  const id = React.useId()
  const heading = React.useRef<HTMLHeadingElement>(null)
  const [handled, setHandled] = React.useState(0)

  const looked = sources.filter((source) => !isPending(source, checking))
  const review = reviewSources(looked, accepted, now)
  const rows = looked.filter((source) => !review.fine.includes(source))
  const open = review.open.length
  const oldestLook = Math.min(...sources.map((source) => timeOf(validLook(source)?.at) ?? Infinity))

  // The pressed button is gone or hidden now. Go to the next open source, or to the result if there is none.
  React.useEffect(() => {
    if (!handled) return
    const focused = document.activeElement
    if (focused && focused !== document.body && !focused.closest("[inert]") && !focused.closest("[data-slot=stale-source]")) return
    const next = openId === null ? null : document.getElementById(`${baseId}-${openId}-button`)
    ;(next ?? heading.current)?.focus({ preventScroll: true })
  }, [handled]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section
      aria-labelledby={id}
      data-slot="stale-sources"
      data-status={checking ? "checking" : open > 0 || sources.length === 0 ? "open" : "done"}
      className={cn(
        "relative animate-agent-in overflow-clip rounded-2xl border bg-card text-sm text-card-foreground shadow-xs motion-reduce:animate-none",
        className
      )}
      {...props}
    >
      <header className="px-5 pt-4 pb-3.5">
        <h2 ref={heading} id={id} tabIndex={-1} className="font-semibold tracking-tight text-pretty outline-none">
          {checking ? (
            <span className={shine}>Checking if the sources changed</span>
          ) : sources.length === 0 ? (
            "This answer has no sources"
          ) : open > 0 ? (
            "Parts of this answer may be out of date"
          ) : (
            <span className="flex items-center gap-1.5">
              <Check aria-hidden className="size-4 stroke-[2.25] text-success" />
              {rows.length > 0 ? "You checked every warning" : "The sources still say the same"}
            </span>
          )}
        </h2>
        <p role="status" className="mt-0.5 text-[0.8125rem]/5 text-muted-foreground">
          {checking ? (
            `${looked.length} of ${sources.length} looked at`
          ) : sources.length === 0 ? (
            <span className={flagged}>Nobody can tell how old this is.</span>
          ) : (
            <>
              {open > 0 && (
                <span className="font-medium text-attention">
                  {open} of {sources.length} sources {open === 1 ? "needs" : "need"} you.{" "}
                </span>
              )}
              {Number.isFinite(oldestLook) && `Looked for changes ${duration(now.getTime() - oldestLook)} ago.`}
            </>
          )}
        </p>
      </header>
      {rows.length > 0 && (
        <ul>
          {rows.map((source) => (
            <Row key={source.id} source={source} onHandled={() => setHandled((count) => count + 1)} />
          ))}
        </ul>
      )}
      {review.fine.length > 0 && <FineSources sources={review.fine} alone={rows.length === 0} />}
    </section>
  )
}
