"use client"

import * as React from "react"
import { ArrowRight, Check, ChevronDown, ChevronRight, LoaderCircle, X } from "lucide-react"

import {
  buildRecap,
  deadlineState,
  describeRange,
  describeSpan,
  gapsWhileAway,
  shortTime,
  toDate,
  uncheckedPoints,
  type RecapGap,
  type RecapItem,
} from "@/registry/default/lib/away-recap"
import { cn } from "@/lib/utils"

const things = (count: number) => `${count} ${count === 1 ? "thing needs" : "things need"} you`

const button =
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[0.8125rem] font-medium transition-[transform,background-color,opacity] active:scale-97 aria-disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"

/** The current time, updated every 15 seconds, unless a fixed time is given. */
function useNow(fixed?: Date) {
  const [now, setNow] = React.useState(() => new Date())
  const ticking = fixed === undefined
  React.useEffect(() => {
    if (!ticking) return
    const timer = setInterval(() => setNow(new Date()), 15_000)
    return () => clearInterval(timer)
  }, [ticking])
  return fixed ?? now
}

type Mark = { item: RecapItem; kind: "needs-you" | "failed" | "unchecked" | "done" }

type TimelineProps = {
  marks: Mark[]
  gaps: { from: Date; to: Date }[]
  since: Date
  until: Date
  activeId: string | null
  timeZone?: string
}

/** The time away as one line, with a mark for everything that happened. The list below says the same in words. */
function Timeline({ marks, gaps, since, until, activeId, timeZone }: TimelineProps) {
  const place = (date: Date) => Math.min(100, Math.max(0, ((date.getTime() - since.getTime()) / (until.getTime() - since.getTime())) * 100))
  return (
    <div aria-hidden data-slot="away-recap-timeline" className="mt-5">
      <div className="relative mx-1.5 h-7">
        <span className="absolute inset-x-0 top-1/2 border-t border-foreground/20" />
        {gaps.map((gap) => (
          <span
            key={gap.from.getTime()}
            data-gap
            className="absolute inset-y-1.5 min-w-1 rounded-sm border border-dashed border-attention/60 bg-attention-soft"
            style={{ left: `${place(gap.from)}%`, width: `${place(gap.to) - place(gap.from)}%` }}
          />
        ))}
        {marks.map(({ item, kind }) => {
          const date = toDate(item.at)
          // What already waited before the person left has no place on this line.
          if (!date || date < since) return null
          const left = place(date)
          return (
            <span
              key={item.id}
              data-mark={kind}
              // The marks appear in the order in which things happened.
              style={{ left: `${left}%`, animationDelay: `${Math.round(150 + left * 8)}ms` }}
              className={cn(
                "absolute top-1/2 grid -translate-1/2 animate-agent-word place-items-center transition-[opacity,scale] duration-200 motion-reduce:animate-none motion-reduce:transition-none",
                activeId !== null && (activeId === item.id ? "z-10 scale-150" : "opacity-30")
              )}
            >
              {kind === "needs-you" && <span className="size-2.5 rounded-full bg-attention ring-2 ring-background" />}
              {kind === "failed" && (
                <span className="grid size-3.5 place-items-center rounded-full bg-background">
                  <X className="size-3.5 stroke-[2.5]" />
                </span>
              )}
              {kind === "unchecked" && <span className="h-3.5 w-0.5 rounded-full bg-attention" />}
              {kind === "done" && <span className="h-3.5 w-0.5 rounded-full bg-muted-foreground" />}
            </span>
          )
        })}
      </div>
      <div className="mt-1 flex justify-between text-xs text-muted-foreground tabular-nums">
        <span>You left, {shortTime(since, until, timeZone)}</span>
        <span>Back, {shortTime(until, until, timeZone)}</span>
      </div>
    </div>
  )
}

type RowProps = {
  item: RecapItem
  now: Date
  since: Date | null
  timeZone?: string
  onOpen?: () => void
  onActive: (active: boolean) => void
}

function Row({ item, now, since, timeZone, onOpen, onActive }: RowProps) {
  const at = toDate(item.at)
  const due = deadlineState(item, now)
  const deadline = toDate(item.deadline)
  const unchecked = uncheckedPoints(item)
  const waits = item.outcome === "needs-you" || item.outcome === "unconfirmed"
  const Tag = onOpen ? "button" : "div"

  const when =
    due === "passed"
      ? `Deadline passed ${shortTime(deadline!, now, timeZone)}`
      : due === "unclear"
        ? "Deadline not clear"
        : due === "ahead"
          ? `Due in ${describeSpan(now, deadline!)}`
          : at
            ? shortTime(at, now, timeZone)
            : "Time not known"

  return (
    <li data-slot="away-recap-item" data-outcome={item.outcome}>
      <Tag
        {...(onOpen && { type: "button" as const, onClick: onOpen })}
        onPointerEnter={() => onActive(true)}
        onPointerLeave={() => onActive(false)}
        onFocus={() => onActive(true)}
        onBlur={() => onActive(false)}
        className={cn(
          "group grid w-full grid-cols-[1rem_minmax(0,1fr)_1rem] gap-x-3 rounded-lg px-2 py-2.5 text-left",
          onOpen && "transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
        )}
      >
        <span aria-hidden className="flex h-5 items-center justify-center">
          {waits && <span className="size-2 rounded-full bg-attention" />}
          {item.outcome === "failed" && <X className="size-4 stroke-2" />}
          {item.outcome === "done" && <Check className="size-4 stroke-2 text-success" />}
        </span>
        <span className="flex min-w-0 flex-col gap-x-4 @lg:flex-row">
          <span className="min-w-0 flex-1">
            <span className="block font-medium">{item.title}</span>
            {item.result && <span className="block text-[0.8125rem]/5 text-pretty text-muted-foreground">{item.result}</span>}
            {item.outcome === "unconfirmed" && (
              <span className="block text-[0.8125rem]/5 text-foreground"><span className="font-medium text-attention">Not confirmed.</span> Nobody knows if this worked.</span>
            )}
            {unchecked.map((text) => (
              <span key={text} className="block text-[0.8125rem]/5 text-pretty text-foreground">
                <span className="font-medium text-attention">Not checked:</span> {text}
              </span>
            ))}
          </span>
          <span className="shrink-0 text-xs/5 text-muted-foreground tabular-nums @lg:text-right">
            <span className={cn((due === "passed" || due === "unclear") && "font-medium text-attention", due === "ahead" && "text-foreground")}>
              {when}
            </span>
            {item.agent && (
              <span className="@lg:block">
                <span className="@lg:hidden"> · </span>
                {item.agent}
              </span>
            )}
            {waits && since && at && at < since && <span className="block">Waiting since before you left</span>}
          </span>
        </span>
        <span aria-hidden className="flex h-5 items-center text-muted-foreground">
          {onOpen && <ChevronRight className="size-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />}
        </span>
      </Tag>
    </li>
  )
}

function Section({ label, link, onLink, children }: { label: string; link: string; onLink?: () => void; children: React.ReactNode }) {
  const id = React.useId()
  return (
    <section aria-labelledby={id}>
      <div className="mb-1 flex min-h-8 items-center justify-between gap-3 border-b pl-2">
        <h3 id={id} className="text-[0.8125rem] font-medium text-muted-foreground">
          {label}
        </h3>
        {onLink && (
          <button type="button" onClick={onLink} className={cn(button, "h-7 px-2 text-muted-foreground hover:bg-muted hover:text-foreground")}>
            {link} <ArrowRight aria-hidden className="size-3.5" />
          </button>
        )}
      </div>
      {children}
    </section>
  )
}

/** Shows the first few and keeps the rest behind a button, so the recap stays short. */
function Folded({ items, limit, label, row }: { items: RecapItem[]; limit: number; label: (hidden: number) => string; row: (item: RecapItem) => React.ReactNode }) {
  const id = React.useId()
  const [open, setOpen] = React.useState(false)
  const hidden = items.slice(limit)
  return (
    <>
      {limit > 0 && <ul>{items.slice(0, limit).map(row)}</ul>}
      {hidden.length > 0 && (
        <>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={open ? id : undefined}
            onClick={() => setOpen(!open)}
            className="grid w-full grid-cols-[1rem_minmax(0,1fr)] items-center gap-x-3 rounded-lg px-2 py-2 text-left text-[0.8125rem]/5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <ChevronDown aria-hidden className={cn("size-4 transition-transform motion-reduce:transition-none", open && "rotate-180")} />
            {label(hidden.length)}
          </button>
          {open && (
            <ul id={id} className="animate-agent-in motion-reduce:animate-none">
              {hidden.map(row)}
            </ul>
          )}
        </>
      )}
    </>
  )
}

export type AwayRecapProps = Omit<React.ComponentProps<"div">, "children"> & {
  items: RecapItem[]
  /** When the person was last here. Pass null if you don't know. The recap then says so. */
  since: string | Date | null
  /** When you loaded `items`. Anything newer is not in this recap. */
  until: string | Date
  /** Times in which nothing was recorded. Without them, the recap can't say that it may be incomplete. */
  gaps?: RecapGap[]
  /** How many agents are still working. */
  working?: number
  onOpenItem?: (item: RecapItem) => void
  /** Leads to everything that waits for the person, such as the approval inbox. */
  onOpenNeedsYou?: () => void
  /** Leads to every past run, such as the run history. */
  onOpenHistory?: () => void
  /** Leads to what is running now, such as the agent board. */
  onOpenWorking?: () => void
  /**
   * The person has read it. Store `until` as the new `since`, not the current time,
   * or anything that happened while they were reading is never shown.
   */
  onCaughtUp?: (until: Date) => void | Promise<unknown>
  /** How many to show in each group before the rest is folded. */
  limit?: number
  /** Such as "Europe/Berlin". Defaults to the time zone of the person looking. */
  timeZone?: string
  /** Only needed for tests and demos. */
  now?: Date
}

/** What happened while the person was away: what needs them, what failed, what got done and what nobody checked. */
export function AwayRecap({
  items,
  since,
  until,
  gaps = [],
  working = 0,
  onOpenItem,
  onOpenNeedsYou,
  onOpenHistory,
  onOpenWorking,
  onCaughtUp,
  limit = 4,
  timeZone,
  now: fixedNow,
  className,
  ...props
}: AwayRecapProps) {
  const root = React.useRef<HTMLDivElement>(null)
  const now = useNow(fixedNow)
  const [activeId, setActiveId] = React.useState<string | null>(null)
  const [saving, setSaving] = React.useState<"idle" | "saving" | "failed">("idle")
  // The recap that was read. A newer one opens again by itself.
  const [readUntil, setReadUntil] = React.useState<number | null>(null)

  const left = toDate(since)
  const back = toDate(until) ?? now
  const recap = buildRecap(items, left, now)
  const missing = gapsWhileAway(gaps, left, back)
  const doneCount = recap.done.length + recap.doneUnchecked.length
  const nothing = recap.needsYou.length + recap.failed.length + doneCount === 0
  const read = readUntil === back.getTime()

  const headline =
    recap.needsYou.length > 0
      ? `${things(recap.needsYou.length)}.`
      : missing.length > 0
        ? "Nothing that was recorded needs you."
        : "Nothing needs you."

  const caughtUp = async () => {
    setSaving("saving")
    try {
      await onCaughtUp?.(back)
      setSaving("idle")
      setReadUntil(back.getTime())
      // The button is about to leave the page. Without this, keyboard users start over at the top.
      if (root.current?.contains(document.activeElement)) root.current.focus({ preventScroll: true })
    } catch {
      setSaving("failed")
    }
  }

  const row = (item: RecapItem) => (
    <Row
      key={item.id}
      item={item}
      now={now}
      since={left}
      timeZone={timeZone}
      onOpen={onOpenItem && (() => onOpenItem(item))}
      onActive={(active) => setActiveId((current) => (active ? item.id : current === item.id ? null : current))}
    />
  )

  const marks: Mark[] = [
    ...recap.done.map((item) => ({ item, kind: "done" as const })),
    ...recap.doneUnchecked.map((item) => ({ item, kind: "unchecked" as const })),
    ...recap.failed.map((item) => ({ item, kind: "failed" as const })),
    ...recap.needsYou.map((item) => ({ item, kind: "needs-you" as const })),
  ]
  const marked = marks.some(({ item }) => item.id === activeId && left && (toDate(item.at) ?? 0) >= left)

  return (
    <div ref={root} tabIndex={-1} data-slot="away-recap" className={cn("@container text-sm outline-none", className)} {...props}>
      {read ? (
        <div role="status" className="flex animate-agent-in flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border px-4 py-3 motion-reduce:animate-none">
          <p className="min-w-0 flex-1">
            <span className="font-medium">Caught up to {shortTime(back, now, timeZone)}.</span>{" "}
            {recap.needsYou.length > 0 && <span className="text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden">{recap.needsYou.length} {recap.needsYou.length === 1 ? "thing still needs" : "things still need"} you.</span>}
          </p>
          {recap.needsYou.length > 0 && onOpenNeedsYou && (
            <button type="button" onClick={onOpenNeedsYou} className={cn(button, "border bg-background shadow-xs hover:bg-muted")}>
              Open what waits
            </button>
          )}
          <button type="button" onClick={() => setReadUntil(null)} className={cn(button, "-ml-2 text-muted-foreground hover:bg-muted hover:text-foreground")}>
            Show again
          </button>
        </div>
      ) : (
        <>
          <header className="px-2">
            <p className="text-[0.8125rem]/5 text-muted-foreground">
              {left
                ? `You were away for ${describeSpan(left, back)}`
                : "It is not known when you were last here, so this may include things you have seen."}
            </p>
            <h2 className="mt-0.5 text-xl/7 font-semibold text-balance">{headline}</h2>
            <p className="mt-1 text-muted-foreground">
              {nothing ? (
                "No run ended while you were away."
              ) : (
                <>
                  {recap.failed.length > 0 ? `${recap.failed.length} failed` : "None failed"}, {doneCount} done
                  {recap.doneUnchecked.length > 0 && (
                    <>
                      , <span className="text-attention">{recap.doneUnchecked.length} of them not fully checked</span>
                    </>
                  )}
                  .
                </>
              )}
            </p>
            {left && left < back && (
              <Timeline marks={marks} gaps={missing} since={left} until={back} activeId={marked ? activeId : null} timeZone={timeZone} />
            )}
          </header>

          {missing.length > 0 && (
            <ul className="mt-4 space-y-1 rounded-lg bg-attention-soft px-3 py-2.5 text-[0.8125rem]/5 text-foreground">
              {missing.map((gap) => (
                <li key={gap.from.getTime()}>
                  <span className="font-medium text-attention">
                    {gap.open
                      ? `Nothing has been recorded since ${shortTime(gap.from, now, timeZone)}.`
                      : `Nothing was recorded from ${describeRange(gap.from, gap.to, now, timeZone)}.`}
                  </span>{" "}
                  {gap.reason} This recap may be incomplete.
                </li>
              ))}
            </ul>
          )}

          <div className="mt-7 space-y-6">
            {recap.needsYou.length > 0 && (
              <Section label="Needs you" link="Open all" onLink={onOpenNeedsYou}>
                <Folded items={recap.needsYou} limit={limit} label={(count) => `${count} more ${count === 1 ? "needs" : "need"} you`} row={row} />
              </Section>
            )}
            {recap.failed.length > 0 && (
              <Section label="Failed" link="Run history" onLink={onOpenHistory}>
                <Folded items={recap.failed} limit={limit} label={(count) => `${count} more failed`} row={row} />
              </Section>
            )}
            {doneCount > 0 && (
              <Section label="Done" link="Run history" onLink={recap.failed.length > 0 ? undefined : onOpenHistory}>
                <Folded items={recap.doneUnchecked} limit={limit} label={(count) => `${count} more not fully checked`} row={row} />
                <Folded
                  items={recap.done}
                  limit={0}
                  label={(count) => `${count}${recap.doneUnchecked.length > 0 ? " more" : ""} done, with nothing left to check`}
                  row={row}
                />
              </Section>
            )}
          </div>

          {(working > 0 || onCaughtUp) && (
            <footer className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3 border-t px-2 pt-4">
              <div className="flex min-w-0 flex-1 basis-56 items-center gap-3 text-[0.8125rem]/5 text-muted-foreground">
                {working > 0 && (
                  <>
                    <LoaderCircle aria-hidden className="size-4 shrink-0 animate-spin motion-reduce:animate-none" />
                    <span>
                      {working} {working === 1 ? "agent is" : "agents are"} still working.{" "}
                      {onOpenWorking && (
                        <button
                          type="button"
                          onClick={onOpenWorking}
                          className="font-medium text-foreground underline decoration-muted-foreground/50 underline-offset-3 hover:decoration-current focus-visible:outline-2 focus-visible:outline-ring"
                        >
                          Watch
                        </button>
                      )}
                    </span>
                  </>
                )}
              </div>
              {onCaughtUp && (
                <>
                  <span role="status" className="text-[0.8125rem] text-attention empty:hidden">
                    {saving === "failed" && "Not saved. Try again."}
                  </span>
                  <button
                    type="button"
                    // Not `disabled`: that would drop keyboard focus while saving.
                    aria-disabled={saving === "saving"}
                    onClick={() => saving !== "saving" && void caughtUp()}
                    className={cn(button, "border bg-background shadow-xs hover:bg-muted")}
                  >
                    {saving === "saving" && <LoaderCircle aria-hidden className="size-3.5 animate-spin" />}
                    I’m caught up
                  </button>
                </>
              )}
            </footer>
          )}
        </>
      )}
    </div>
  )
}
