"use client"

import * as React from "react"
import { Check, ChevronDown, CircleHelp, CircleStop, Copy, Eye, LoaderCircle, TriangleAlert, X } from "lucide-react"

import {
  effectText,
  formatDuration,
  incidentToText,
  isCauseChecked,
  isClaim,
  isEffectOpen,
  placeRuns,
  readIncident,
  stopText,
  timeFormat,
  toTime,
  unknownCause,
  unknownEffects,
  unknownStops,
  type EffectState,
  type Incident,
  type IncidentEffect,
  type IncidentEvent,
  type IncidentRun,
  type IncidentStop,
} from "@/registry/default/lib/incident"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

export type IncidentViewProps = Omit<React.ComponentProps<"article">, "title" | "children"> & {
  incident: Incident
  /** Small line above the title, such as "Incident 14". */
  meta?: string
  /**
   * Each action changes nothing by itself. Do it, store the result, then pass the new incident.
   * Return a promise to show progress. If it rejects, the person can try again.
   */
  onStop?: (stop: IncidentStop) => void | Promise<unknown>
  /** Looks again if something really stopped. Shown when that isn't confirmed. */
  onCheckStop?: (stop: IncidentStop) => void | Promise<unknown>
  /** A person decided what is true for this effect. Store their name as `checkedBy`, also when they fixed it. */
  onEffectChange?: (effect: IncidentEffect, state: EffectState) => void | Promise<unknown>
  /** Blocked until everything is stopped. Gets what is still open, so it isn't lost. */
  onClose?: (open: { effects: IncidentEffect[]; causeKnown: boolean }) => void | Promise<unknown>
  onOpenRun?: (run: IncidentRun) => void
  /** Such as "Europe/Berlin". Defaults to the time zone of the person looking. */
  timeZone?: string
  /** Where the time line ends while something runs. Only needed for tests and demos. */
  now?: Date
}

const button =
  "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 text-[0.8125rem] font-medium transition-[transform,background-color,opacity] active:scale-97 aria-disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none [&_svg]:size-3.5"
const outlined = "border bg-background shadow-xs hover:bg-muted"
const solid = "bg-primary text-primary-foreground shadow-xs hover:opacity-90"
const quiet = "text-muted-foreground hover:bg-muted hover:text-foreground"

const row = "grid grid-cols-[1rem_minmax(0,1fr)] gap-3 py-3"
const rowIcon = "flex h-5 items-center justify-center [&_svg]:size-4 [&_svg]:stroke-[1.75]"
const small = "text-[0.8125rem]/5 text-muted-foreground"

type SectionProps = { title: string; note?: React.ReactNode; order: number; children: React.ReactNode }

function Section({ title, note, order, children }: SectionProps) {
  const id = React.useId()
  return (
    <section
      aria-labelledby={id}
      className="animate-agent-in motion-reduce:animate-none"
      style={{ animationDelay: `${order * 90}ms` }}
    >
      <div className="flex items-baseline justify-between gap-3 border-b pb-2 text-[0.8125rem]">
        <h3 id={id} className="font-medium text-muted-foreground">
          {title}
        </h3>
        {note && <span className="shrink-0 text-attention">{note}</span>}
      </div>
      {children}
    </section>
  )
}

function Unknown({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex gap-3 py-3 text-foreground [&>svg]:text-attention">
      <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75]" />
      {children}
    </p>
  )
}

function Fold({ id, open, children }: { id: string; open: boolean; children: React.ReactNode }) {
  return (
    <div
      id={id}
      inert={!open}
      className={cn(
        "grid transition-[grid-template-rows] duration-400 ease-out motion-reduce:transition-none",
        open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
      )}
    >
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  )
}

/** Runs one action at a time and remembers which one, and whether it failed. */
function useAction() {
  const [busy, setBusy] = React.useState<string | null>(null)
  const [failed, setFailed] = React.useState(false)
  const run = async (name: string, action: () => void | Promise<unknown>) => {
    if (busy) return
    setBusy(name)
    setFailed(false)
    try {
      await action()
    } catch {
      setFailed(true)
    } finally {
      setBusy(null)
    }
  }
  return { busy, failed, run }
}

type ActionProps = {
  name: string
  about: string
  state: ReturnType<typeof useAction>
  className?: string
  onAct: () => void | Promise<unknown>
}

function Action({ name, about, state, className, onAct }: ActionProps) {
  return (
    <button
      type="button"
      // Not `disabled`: that would drop keyboard focus while it works.
      aria-disabled={state.busy !== null}
      aria-label={`${name}: ${about}`}
      onClick={() => void state.run(name, onAct)}
      className={cn(button, outlined, className)}
    >
      {state.busy === name && <LoaderCircle aria-hidden className="animate-spin" />}
      {name}
    </button>
  )
}

const stopIcons: Record<IncidentStop["state"], React.ReactNode> = {
  stopped: <CircleStop />,
  running: <LoaderCircle className="animate-spin motion-reduce:animate-none" />,
  unconfirmed: <CircleHelp />,
}

type StopProps = { stop: IncidentStop } & Pick<IncidentViewProps, "onStop" | "onCheckStop">

function Stop({ stop, onStop, onCheckStop }: StopProps) {
  const action = useAction()
  const over = stop.state === "stopped"
  return (
    <li data-state={stop.state} className={row}>
      <span aria-hidden className={cn(rowIcon, over ? "text-muted-foreground" : "text-attention")}>
        {stopIcons[stop.state]}
      </span>
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-60">
          <div className={cn(!over && "font-medium")}>{stop.label}</div>
          <div className={small}>
            <span className={cn(!over && "font-medium text-attention")}>{stopText[stop.state]}</span>
            {stop.detail && `. ${stop.detail}`}
          </div>
          <div role="status" className={cn("text-[0.8125rem]/5", flagged)}>
            {action.failed && (stop.state === "running" ? "That didn’t work, so it may still run. Try again." : "Could not check. Try again.")}
          </div>
        </div>
        {stop.state === "running" && onStop && (
          <Action name="Stop" about={stop.label} state={action} className={solid} onAct={() => onStop(stop)} />
        )}
        {stop.state === "unconfirmed" && onCheckStop && (
          <Action name="Check again" about={stop.label} state={action} onAct={() => onCheckStop(stop)} />
        )}
      </div>
    </li>
  )
}

function answersFor(effect: IncidentEffect): { name: string; state: EffectState; quiet?: boolean }[] {
  if (effect.state === "wrong") return [{ name: "Mark as fixed", state: "fixed" }]
  if (effect.state === "unknown")
    return [
      { name: "Affected", state: "wrong" },
      { name: "Not affected", state: "unaffected" },
    ]
  if (isClaim(effect))
    return [
      { name: "Not true", state: "wrong" },
      { name: "Confirm", state: effect.state },
    ]
  return [{ name: "Undo", state: effect.state === "fixed" ? "wrong" : "unknown", quiet: true }]
}

function Effect({ effect, onEffectChange }: { effect: IncidentEffect } & Pick<IncidentViewProps, "onEffectChange">) {
  const id = React.useId()
  const action = useAction()
  const [open, setOpen] = React.useState(false)
  const unsettled = isEffectOpen(effect)
  const { items = [], count } = effect
  // A list longer than the count means that the count is wrong, so it isn't shown as a fact.
  const missing = count === undefined ? null : count - items.length

  return (
    <li data-state={effect.state} className={row}>
      <span aria-hidden className={rowIcon}>
        {!unsettled ? (
          <Check className="stroke-[2.5]! text-success" />
        ) : effect.state === "wrong" ? (
          <span className="size-2 rounded-full bg-attention" />
        ) : (
          <CircleHelp className="text-attention" />
        )}
      </span>
      <div className="min-w-0">
        <div className="flex items-start justify-between gap-4">
          <div className={cn("min-w-0", unsettled && "font-medium")}>{effect.label}</div>
          <div className={cn("shrink-0 tabular-nums", count === undefined ? "text-[0.8125rem]/5 text-attention" : "font-semibold")}>
            {count !== undefined ? count.toLocaleString("en") : effect.state !== "unaffected" && "Not counted"}
          </div>
        </div>
        {effect.detail && <div className={cn(small, "max-w-prose text-pretty")}>{effect.detail}</div>}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div role="status" className={cn("min-w-0 flex-1 basis-52 text-[0.8125rem]/5", unsettled ? "text-attention" : "text-muted-foreground")}>
            {action.failed ? "Not saved. Try again." : effectText(effect)}
          </div>
          {onEffectChange && (
            <div className="flex gap-2">
              {answersFor(effect).map((answer) => (
                <Action
                  key={answer.name}
                  name={answer.name}
                  about={effect.label}
                  state={action}
                  className={cn(answer.quiet && "border-transparent bg-transparent shadow-none", answer.quiet && quiet)}
                  onAct={() => onEffectChange(effect, answer.state)}
                />
              ))}
            </div>
          )}
        </div>
        {items.length > 0 && (
          <>
            <button
              type="button"
              aria-expanded={open}
              aria-controls={id}
              onClick={() => setOpen(!open)}
              className="mt-1 flex items-center gap-1 rounded-md text-[0.8125rem]/5 font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {open ? "Hide names" : "Show names"}
              <ChevronDown
                aria-hidden
                className={cn("size-3.5 transition-transform duration-250 motion-reduce:transition-none", open && "rotate-180")}
              />
            </button>
            <Fold id={id} open={open}>
              <div className="mt-2 rounded-lg bg-muted px-3 py-1 text-[0.8125rem]/5">
                <ul className="divide-y">
                  {items.map((item) => (
                    <li key={item.id} className="flex flex-wrap justify-between gap-x-4 py-1.5">
                      {item.label}
                      {item.detail && <span className="text-muted-foreground tabular-nums">{item.detail}</span>}
                    </li>
                  ))}
                </ul>
                {missing !== 0 && (
                  <p className={cn("border-t py-1.5", flagged)}>
                    {missing === null
                      ? "There may be more. Nobody counted them."
                      : missing > 0
                        ? `${missing.toLocaleString("en")} more ${missing === 1 ? "is" : "are"} not in this list.`
                        : "This list is longer than the count. One of them is wrong."}
                  </p>
                )}
              </div>
            </Fold>
          </>
        )}
      </div>
    </li>
  )
}

type LanesProps = {
  incident: Incident
  now: Date
  noticedAt: number | null
  time: ReturnType<typeof timeFormat>
  onOpenRun?: (run: IncidentRun) => void
}

function Lanes({ incident, now, noticedAt, time, onOpenRun }: LanesProps) {
  const { from, to, place, lanes } = placeRuns(incident, now)
  const anyWrong = lanes.some((lane) => lane.bar?.wrong != null)

  return (
    <div data-slot="incident-runs" className="border-b py-4">
      <ul className="relative space-y-3">
        {lanes.map(({ run, end, bar }) => (
          <li key={run.id}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 text-[0.8125rem]/5">
              <span className="min-w-0">
                {onOpenRun ? (
                  <button
                    type="button"
                    onClick={() => onOpenRun(run)}
                    className="rounded-sm text-left font-medium underline decoration-muted-foreground/50 underline-offset-3 hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    {run.title}
                  </button>
                ) : (
                  <span className="font-medium">{run.title}</span>
                )}{" "}
                <span className="text-muted-foreground">{run.agent}</span>
              </span>
              <span className="text-muted-foreground tabular-nums">
                {time(run.startedAt) ?? <span className="text-attention">Start not recorded</span>}
                {" to "}
                {end === "recorded" ? (
                  time(run.endedAt)
                ) : (
                  <span className="text-attention">{end === "running" ? "now, still running" : "unknown, no end recorded"}</span>
                )}
              </span>
            </div>
            <div aria-hidden className="relative mt-1.5 h-2 rounded-full bg-muted">
              {bar && (
                <div
                  className={cn(
                    "absolute inset-y-0 min-w-2 origin-left overflow-hidden rounded-full bg-muted-foreground/35 transition-transform duration-700 ease-out starting:scale-x-0 motion-reduce:transition-none",
                    end === "unknown" && "mask-r-from-40%"
                  )}
                  style={{ left: `min(${bar.left}%, 100% - 0.5rem)`, width: `${bar.right - bar.left}%` }}
                >
                  {bar.wrong !== null && (
                    <div
                      data-slot="incident-wrong"
                      className="absolute inset-y-0 right-0 min-w-1 bg-foreground"
                      style={{ left: bar.right > bar.left ? `min(${((bar.wrong - bar.left) / (bar.right - bar.left)) * 100}%, 100% - 0.25rem)` : 0 }}
                    >
                      {end === "running" && (
                        <div className="size-full animate-agent-shine bg-[linear-gradient(90deg,transparent_35%,var(--background)_50%,transparent_65%)] bg-[length:250%_100%] opacity-60 motion-reduce:hidden" />
                      )}
                    </div>
                  )}
                </div>
              )}
              {noticedAt !== null && (
                <span className="absolute -inset-y-1 w-0.5 -translate-x-1/2 bg-foreground ring-2 ring-background" style={{ left: `${place(noticedAt)}%` }} />
              )}
            </div>
          </li>
        ))}
      </ul>
      {from !== null && to !== null && to > from && (
        <div aria-hidden className="mt-2 flex flex-wrap justify-between gap-x-4 text-xs/5 text-muted-foreground tabular-nums">
          <span>{time(from)}</span>
          <span className="flex flex-wrap gap-x-4">
            {anyWrong && (
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-4 rounded-full bg-foreground" /> Doing harm
              </span>
            )}
            {noticedAt !== null && (
              <span className="flex items-center gap-1.5">
                <span className="h-3 w-0.5 bg-foreground" /> Noticed
              </span>
            )}
          </span>
          <span>{time(to)}</span>
        </div>
      )}
    </div>
  )
}

const eventIcons = { wrong: <X />, noticed: <Eye />, stopped: <CircleStop /> }
const eventText = { wrong: "Went wrong", noticed: "Noticed", stopped: "Stopped" }

function Event({ event, run, time }: { event: IncidentEvent; run?: IncidentRun; time: string | null }) {
  return (
    <li
      data-slot="incident-event"
      className="relative grid animate-agent-in grid-cols-[1rem_minmax(0,1fr)] gap-3 py-2 not-last:after:absolute not-last:after:top-8 not-last:after:-bottom-1 not-last:after:left-[7.5px] not-last:after:border-l not-last:after:border-border motion-reduce:animate-none"
    >
      <span aria-hidden className={rowIcon}>
        {event.kind ? eventIcons[event.kind] : <span className="size-1.5 rounded-full bg-muted-foreground/50" />}
      </span>
      <div className="min-w-0">
        <div className="flex items-start justify-between gap-4">
          <div className={cn("min-w-0", event.kind && "font-medium")}>
            {event.kind && <span className="sr-only">{eventText[event.kind]}: </span>}
            {event.label}
          </div>
          <span className={cn("shrink-0 text-xs/5 tabular-nums", time ? "text-muted-foreground" : "text-attention")}>
            {time ?? "Time not known"}
          </span>
        </div>
        {(event.detail || run || event.checked === false) && (
          <div className={small}>
            {event.checked === false && (
              <span className="mr-1.5 inline-flex h-5 items-center rounded-md bg-attention-soft px-1.5 text-xs font-medium text-attention">
                Not checked
              </span>
            )}
            {[event.detail, run?.title].filter(Boolean).join(" · ")}
          </div>
        )}
      </div>
    </li>
  )
}

function Moment({ label, note, unknown, children }: { label: string; note?: React.ReactNode; unknown?: boolean; children: React.ReactNode }) {
  return (
    <div className="min-w-0 px-4 py-3 max-sm:grid max-sm:grid-cols-[6rem_minmax(0,1fr)] max-sm:gap-x-3 max-sm:py-2.5">
      <dt className={small}>{label}</dt>
      <dd>
        <span className={cn("font-semibold tabular-nums", unknown && "text-attention")}>{children}</span>
        {note && <span className={cn(small, "block")}>{note}</span>}
      </dd>
    </div>
  )
}

/** One serious problem, possibly across several runs: what still goes on, what it affected, what happened and why. */
export function IncidentView({
  incident,
  meta,
  onStop,
  onCheckStop,
  onEffectChange,
  onClose,
  onOpenRun,
  timeZone,
  now,
  className,
  ...props
}: IncidentViewProps) {
  const titleId = React.useId()
  const bar = React.useRef<HTMLDivElement>(null)
  const closing = useAction()
  const [allSteps, setAllSteps] = React.useState(false)
  const [copied, setCopied] = React.useState<"yes" | "no" | null>(null)
  const [clock, setClock] = React.useState(() => new Date())

  const { stops, effects, runs, cause, closed } = incident
  const facts = readIncident(incident)
  const { events, state, openEffects, openCount } = facts
  const wrongAt = toTime(facts.wrong?.at)
  const noticedAt = toTime(facts.noticed?.at)
  const stoppedAt = toTime(facts.stopped?.at)
  const ticking = !now && runs.some((run) => run.running)
  const today = now ?? clock
  const time = timeFormat(
    [
      ...events.map((event) => toTime(event.at)),
      ...runs.flatMap((run) => [toTime(run.startedAt), toTime(run.endedAt)]),
      ...(runs.some((run) => run.running) ? [today.getTime()] : []),
    ],
    timeZone
  )
  const causeChecked = isCauseChecked(incident)
  // Without any marked moment there is nothing to fold down to.
  const key = events.filter((event) => event.kind || event.checked === false)
  const foldable = key.length > 0 && key.length < events.length
  const shown = foldable && !allSteps ? key : events
  const stopsLeft = facts.running.length + facts.unconfirmed.length

  React.useEffect(() => {
    if (!ticking) return
    const timer = setInterval(() => setClock(new Date()), 30_000)
    return () => clearInterval(timer)
  }, [ticking])

  React.useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(null), 2500)
    return () => clearTimeout(timer)
  }, [copied])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(incidentToText(incident, timeZone))
      setCopied("yes")
    } catch {
      setCopied("no")
    }
  }

  const close = async () => {
    // The button disappears once the incident is closed. Keep focus here.
    bar.current?.focus()
    await onClose?.({ effects: openEffects, causeKnown: causeChecked })
  }

  const barTitle = closed
    ? `Closed by ${closed.by}`
    : { stopped: "Everything is stopped", running: "Still going on", unconfirmed: "Not sure if it stopped" }[state]
  const left = openCount > 0 && `${openCount} ${openCount === 1 ? "thing" : "things"} still open`
  const barText = closing.failed
    ? "Not closed. Try again."
    : !closed && state !== "stopped"
      ? "You can close this once everything is stopped."
      : left || "Every effect is settled and the cause is known."

  return (
    <article data-slot="incident-view" data-state={closed ? "closed" : state} aria-labelledby={titleId} className={cn("text-sm", className)} {...props}>
      <header className="mb-6 animate-agent-in motion-reduce:animate-none">
        <div className="mb-1 flex min-h-8 items-center justify-between gap-3">
          <div className="text-xs text-muted-foreground">{meta}</div>
          <button type="button" className={cn(button, quiet, "-mr-2 px-2")} onClick={copy}>
            {copied === "yes" ? <Check aria-hidden /> : <Copy aria-hidden />}
            <span role="status">{copied === "yes" ? "Copied" : copied === "no" ? "Couldn’t copy" : "Copy"}</span>
          </button>
        </div>
        <h2 id={titleId} className="text-xl/7 font-semibold tracking-tight text-balance">
          {incident.title}
        </h2>
        {incident.summary && <p className="mt-1 text-pretty text-muted-foreground">{incident.summary}</p>}
        <dl className="mt-5 rounded-xl border bg-card text-card-foreground shadow-xs max-sm:divide-y sm:grid sm:grid-cols-3 sm:divide-x">
          <Moment label="Went wrong" unknown={wrongAt === null}>
            {wrongAt === null ? "Not known" : time(wrongAt)}
          </Moment>
          <Moment
            label="Noticed"
            unknown={noticedAt === null}
            note={wrongAt !== null && noticedAt !== null && noticedAt >= wrongAt && `after ${formatDuration(noticedAt - wrongAt)}`}
          >
            {noticedAt === null ? "Not known" : time(noticedAt)}
          </Moment>
          <Moment
            label="Stopped"
            unknown={state !== "stopped" || stoppedAt === null}
            note={wrongAt !== null && stoppedAt !== null && stoppedAt >= wrongAt && `${formatDuration(stoppedAt - wrongAt)} in total`}
          >
            {state === "running" ? "Not yet" : state === "unconfirmed" ? "Not confirmed" : stoppedAt === null ? "Time not known" : time(stoppedAt)}
          </Moment>
        </dl>
      </header>

      <div className="space-y-7">
        <Section title="What was stopped" order={1} note={stopsLeft > 0 && `${stopsLeft} need${stopsLeft === 1 ? "s" : ""} you`}>
          {!stops?.length ? (
            <Unknown>{unknownStops}</Unknown>
          ) : (
            <ul className="divide-y">
              {stops.map((stop) => (
                <Stop key={stop.id} stop={stop} onStop={onStop} onCheckStop={onCheckStop} />
              ))}
            </ul>
          )}
        </Section>

        <Section title="What it affected" order={2} note={openEffects.length > 0 && `${openEffects.length} open`}>
          {effects === undefined ? (
            <Unknown>{unknownEffects}</Unknown>
          ) : effects.length === 0 ? (
            <p className="py-3 text-muted-foreground">Nothing was affected.</p>
          ) : (
            <ul className="divide-y">
              {effects.map((effect) => (
                <Effect key={effect.id} effect={effect} onEffectChange={onEffectChange} />
              ))}
            </ul>
          )}
        </Section>

        <Section title="What happened" order={3}>
          {runs.length > 0 && <Lanes incident={incident} now={today} noticedAt={noticedAt} time={time} onOpenRun={onOpenRun} />}
          {events.length === 0 ? (
            <Unknown>No steps were recorded.</Unknown>
          ) : (
            <ol className="pt-2">
              {shown.map((event) => (
                <Event key={event.id} event={event} run={runs.find((run) => run.id === event.runId)} time={time(event.at)} />
              ))}
            </ol>
          )}
          {foldable && (
            <button type="button" aria-expanded={allSteps} onClick={() => setAllSteps(!allSteps)} className={cn(button, quiet, "mt-1 ml-4")}>
              {allSteps ? "Show only what matters" : `Show all ${events.length} steps`}
            </button>
          )}
        </Section>

        <Section title="Why it happened" order={4} note={cause && !causeChecked && "Not checked"}>
          {!cause ? (
            <Unknown>{unknownCause}</Unknown>
          ) : (
            <div className="py-3">
              <p className="max-w-prose text-pretty">{cause.text}</p>
              {cause.source ? (
                <div className={cn(small, "mt-2 rounded-lg bg-muted px-3 py-2")}>
                  <span className="font-medium text-foreground">{[cause.source.title, cause.source.meta].filter(Boolean).join(", ")}</span>
                  {cause.source.excerpt && <span className="block">{cause.source.excerpt}</span>}
                </div>
              ) : (
                <p className={cn(small, "mt-1")}>Nothing backs this up yet.</p>
              )}
            </div>
          )}
        </Section>
      </div>

      {/* The fade keeps text from showing below the bar while it sticks to the bottom. */}
      <div className="sticky bottom-0 z-10 mt-3 bg-linear-to-t from-background from-50% pt-4 pb-3 md:-mx-3 md:pb-5">
        <div
          ref={bar}
          role="group"
          aria-label="Incident"
          tabIndex={-1}
          className="flex animate-agent-rise flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border bg-card p-3.5 pl-4.5 text-card-foreground shadow-lift outline-none motion-reduce:animate-none"
        >
          <div role="status" className="mr-auto min-w-0">
            <div className="text-base/6 font-semibold tracking-tight">{barTitle}</div>
            <div
              className={cn(
                "text-[0.8125rem]/5 text-balance",
                closing.failed || (left && (closed || state === "stopped")) ? "text-attention" : "text-muted-foreground"
              )}
            >
              {barText}
            </div>
          </div>
          {onClose && !closed && (
            <button
              type="button"
              disabled={state !== "stopped"}
              aria-disabled={closing.busy !== null}
              onClick={() => void closing.run("close", close)}
              className={cn(button, solid, "h-9 px-3.5 text-sm disabled:pointer-events-none disabled:opacity-50 max-sm:w-full")}
            >
              {closing.busy && <LoaderCircle aria-hidden className="animate-spin" />}
              {state === "stopped" && openCount > 0 ? "Close anyway" : "Close incident"}
            </button>
          )}
        </div>
      </div>
    </article>
  )
}
