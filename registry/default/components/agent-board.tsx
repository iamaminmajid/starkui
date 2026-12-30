"use client"

import * as React from "react"
import { ChevronDown, CircleDashed, Hourglass, LoaderCircle, TriangleAlert } from "lucide-react"

import {
  groupOrder,
  lastSignal,
  readBoard,
  toDate,
  type BoardAgent,
  type BoardEntry,
  type BoardGroup,
} from "@/registry/default/lib/agent-board"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

const STRIP_SECONDS = 300
/** The order waits this long after the pointer last moved, so nothing jumps away under a click. */
const HOLD_MS = 3000

const groupLabels: Record<BoardGroup, string> = {
  "needs-you": "Needs you",
  stuck: "Stuck",
  working: "Working",
  waiting: "Waiting for another agent",
}

function formatDuration(from: Date, to: Date) {
  const seconds = Math.max(0, Math.round((to.getTime() - from.getTime()) / 1000))
  return formatSeconds(seconds)
}

function formatSeconds(seconds: number) {
  if (seconds < 120) return `${Math.round(seconds)}s`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} min`
  const rest = minutes % 60
  return `${Math.floor(minutes / 60)} hr${rest ? ` ${rest} min` : ""}`
}

const formatTime = (date: Date, timeZone?: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit" }).format(date)

const listNames = (agents: BoardAgent[]) => new Intl.ListFormat("en").format(agents.map((agent) => `“${agent.task}”`))

const button =
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border bg-background px-3 text-[0.8125rem] font-medium shadow-xs transition-[transform,background-color,opacity] hover:bg-muted active:scale-97 aria-disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"

/** A clock that ticks every second, unless a fixed time is given. */
function useNow(fixed?: Date) {
  const [now, setNow] = React.useState(() => new Date())
  const ticking = fixed === undefined
  React.useEffect(() => {
    if (!ticking) return
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [ticking])
  return fixed ?? now
}

/** Keeps every row where it is while the pointer moves over the list. */
function useHeldOrder(live: BoardEntry[]) {
  const [held, setHeld] = React.useState<{ id: string; group: BoardGroup }[] | null>(null)
  const timer = React.useRef<ReturnType<typeof setTimeout>>(undefined)
  React.useEffect(() => () => clearTimeout(timer.current), [])

  const entries = new Map(live.map((entry) => [entry.agent.id, entry]))
  const placed = new Map(held?.map((place) => [place.id, place.group]))
  const rows = held
    ? [
        ...held.flatMap(({ id, group }) => (entries.has(id) ? [{ entry: entries.get(id)!, group }] : [])),
        ...live.filter((entry) => !placed.has(entry.agent.id)).map((entry) => ({ entry, group: entry.state.kind })),
      ]
    : live.map((entry) => ({ entry, group: entry.state.kind }))

  const release = () => {
    clearTimeout(timer.current)
    setHeld(null)
  }
  const hold = () => {
    clearTimeout(timer.current)
    timer.current = setTimeout(release, HOLD_MS)
    setHeld((current) => current ?? rows.map(({ entry, group }) => ({ id: entry.agent.id, group })))
  }

  return {
    rows,
    handlers: {
      onPointerMove: hold,
      onPointerDown: hold,
      // Lifting a finger also counts as leaving. Then the timer decides.
      onPointerLeave: (event: React.PointerEvent) => event.pointerType === "mouse" && release(),
    },
  }
}

/** Slides rows to their new place when the order changes. */
function useSlide(root: React.RefObject<HTMLElement | null>, order: string) {
  const before = React.useRef<{ order: string; tops: Map<string, number> }>({ order, tops: new Map() })
  React.useLayoutEffect(() => {
    const tops = new Map<string, number>()
    const moved = before.current.order !== order && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    root.current?.querySelectorAll<HTMLElement>("[data-agent]").forEach((row) => {
      const id = row.dataset.agent!
      const top = row.offsetTop
      const from = before.current.tops.get(id)
      tops.set(id, top)
      if (moved && from !== undefined && from !== top) {
        row.animate?.([{ transform: `translateY(${from - top}px)` }, { transform: "none" }], {
          duration: 450,
          easing: "cubic-bezier(0.2, 0.9, 0.25, 1)",
        })
      }
    })
    before.current = { order, tops }
  })
}

/** One mark for each sign of life in the last 5 minutes. The empty end is how long the agent has been quiet. */
function SignalStrip({ agent, until, quiet, className }: { agent: BoardAgent; until: Date; quiet: boolean; className?: string }) {
  const place = (time: number) => 100 - ((until.getTime() - time) / 1000 / STRIP_SECONDS) * 100
  const times = [...new Set((agent.signals ?? []).flatMap((signal) => toDate(signal)?.getTime() ?? []))]
  const marks = times.map((time) => ({ time, left: Math.min(100, place(time)) })).filter((mark) => mark.left >= 0)
  const last = marks.reduce((max, mark) => Math.max(max, mark.left), 0)
  return (
    <span aria-hidden data-slot="agent-board-signals" className={cn("relative block h-4", className)}>
      <span className="absolute inset-x-0 top-1/2 border-t border-border" />
      {quiet && <span className="absolute right-0 top-1/2 border-t border-dashed border-attention" style={{ left: `${last}%` }} />}
      {marks.map(({ time, left }) => (
        <span
          key={time}
          className="absolute top-1/2 h-2.5 w-[1.5px] -translate-x-full -translate-y-1/2 animate-agent-word rounded-full bg-muted-foreground motion-reduce:animate-none"
          style={{ left: `${left}%` }}
        />
      ))}
    </span>
  )
}

function whyStuck(entry: BoardEntry, heardUntil: Date) {
  if (entry.state.kind !== "stuck") return null
  const { reason } = entry.state
  switch (reason.type) {
    case "quiet":
      return reason.since
        ? `No sign of life for ${formatDuration(reason.since, heardUntil)}. This step should report at least every ${formatSeconds(reason.limit)}.`
        : "It has not reported anything since it started."
    case "repeating":
      return `It tried the same step ${reason.attempts} times.`
    case "gone":
      return "It waits for an agent that is not running."
    case "circle":
      return reason.others.length === 0
        ? "It waits for itself, so it can’t go on."
        : `It and ${listNames(reason.others)} wait for each other. None of them can go on.`
  }
}

type RowProps = Pick<AgentBoardProps, "onAnswer" | "onGiveTime" | "renderActions" | "renderDetails" | "timeZone"> & {
  entry: BoardEntry
  now: Date
  /** The last moment the board heard from the server. */
  heardUntil: Date
  live: boolean
  extraMinutes: number
}

function Row({ entry, now, heardUntil, live, extraMinutes, onAnswer, onGiveTime, renderActions, renderDetails, timeZone }: RowProps) {
  const { agent, state, holdsUp } = entry
  const id = React.useId()
  const [open, setOpen] = React.useState(false)
  const [saving, setSaving] = React.useState<"idle" | "saving" | "failed">("idle")
  const urgent = state.kind === "needs-you" || state.kind === "stuck"
  const givenUntil = state.kind === "working" ? state.givenUntil : null
  const moving = live && state.kind === "working" && !givenUntil
  const canGiveTime = state.kind === "stuck" && (state.reason.type === "quiet" || state.reason.type === "repeating")
  const details = renderDetails?.(agent)
  const actions = renderActions?.(agent)
  const signal = lastSignal(agent)
  const started = toDate(agent.startedAt)
  const sinceSignal = signal && (live && heardUntil.getTime() - signal.getTime() < 1000 ? "now" : `${formatDuration(signal, heardUntil)}${live ? " ago" : ""}`)

  const giveTime = async () => {
    setSaving("saving")
    try {
      await onGiveTime?.(agent, new Date(now.getTime() + extraMinutes * 60_000))
      setSaving("idle")
    } catch {
      setSaving("failed")
    }
  }

  const meta =
    state.kind === "needs-you"
      ? state.since
        ? `waiting for ${formatDuration(state.since, now)}`
        : "waiting, not known since when"
      : started
        ? `started ${formatDuration(started, now)} ago`
        : null

  return (
    <article
      data-slot="agent-board-row"
      data-agent={agent.id}
      data-state={state.kind}
      aria-labelledby={`${id}-task`}
      className={cn(
        "animate-agent-in border-t transition-[background-color,box-shadow] duration-200 motion-reduce:animate-none motion-reduce:transition-none",
        urgent ? "my-2 rounded-xl border bg-card shadow-xs" : "border-t-border"
      )}
    >
      <div
        className={cn(
          "grid grid-cols-[1rem_minmax(0,1fr)] gap-x-3 gap-y-2 px-3.5",
          urgent ? "py-3 @2xl:grid-cols-[1rem_minmax(0,1fr)_9rem_minmax(8.25rem,auto)]" : "grid-cols-[1rem_minmax(0,1fr)_1.75rem] py-2.5 @2xl:grid-cols-[1rem_minmax(0,1fr)_minmax(0,1fr)_9rem_5rem_auto_1.75rem]"
        )}
      >
        <span aria-hidden className="flex h-5 items-center justify-center [&_svg]:size-4 [&_svg]:stroke-[1.75]">
          {state.kind === "needs-you" ? (
            <span className="size-2 rounded-full bg-attention" />
          ) : state.kind === "stuck" ? (
            <TriangleAlert className="text-attention" />
          ) : state.kind === "waiting" ? (
            <Hourglass className="text-muted-foreground" />
          ) : moving ? (
            <LoaderCircle className="animate-spin text-muted-foreground" />
          ) : (
            <CircleDashed className="text-muted-foreground" />
          )}
        </span>

        <div className="min-w-0">
          <h4 id={`${id}-task`} className="font-medium wrap-anywhere">
            {agent.task}
            <span className="sr-only">, {groupLabels[state.kind]}</span>
          </h4>
          <p className="text-xs/5 text-muted-foreground">
            {agent.agent}
            {meta && ` · ${meta}`}
          </p>
          {urgent && (
            <div className="mt-1.5 max-w-prose space-y-1 text-[0.8125rem]/5 text-pretty">
              {state.kind === "needs-you" && <p>{agent.asks!.question}</p>}
              {state.kind === "stuck" && (
                <>
                  <p className={flagged}>{whyStuck(entry, heardUntil)}</p>
                  {agent.step && (
                    <p>
                      <span className="text-muted-foreground">Last step:</span> {agent.step}
                    </p>
                  )}
                  {agent.problem && (
                    <p>
                      <span className="text-muted-foreground">Last problem:</span> {agent.problem}
                    </p>
                  )}
                </>
              )}
              {holdsUp.length > 0 && (
                <p>
                  <span className="text-muted-foreground">Holds up</span> {listNames(holdsUp)}
                </p>
              )}
              {agent.unchecked && agent.unchecked.length > 0 && (
                <p className="text-foreground">
                  <span className="font-medium text-attention">Not checked:</span> {agent.unchecked.join("; ")}
                </p>
              )}
            </div>
          )}
        </div>

        {!urgent && (
          <div className="-mt-1.5 min-w-0 text-[0.8125rem]/5 @max-2xl:col-span-2 @max-2xl:col-start-2 @2xl:mt-0">
            {state.kind === "waiting" ? (
              <p className="text-muted-foreground">
                For “{state.on.task}”
                {state.root !== state.on && `, which waits for “${state.root.task}”`}
                {state.rootKind === "needs-you" && ". That one needs you."}
                {state.rootKind === "stuck" && ". That one is stuck."}
              </p>
            ) : givenUntil ? (
              <p className="text-muted-foreground">Given time until {formatTime(givenUntil, timeZone)}</p>
            ) : moving && agent.step ? (
              <p
                key={agent.step}
                className="w-fit animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none"
              >
                {agent.step}
              </p>
            ) : (
              <p className="text-muted-foreground">{agent.step ?? "Current step not known"}</p>
            )}
            {agent.unchecked && agent.unchecked.length > 0 && (
              <p className="text-foreground"><span className="font-medium text-attention">Not checked:</span> {agent.unchecked.join("; ")}</p>
            )}
          </div>
        )}

        {/* While it waits, being quiet is normal. The marks would only raise a false alarm. */}
        {state.kind === "waiting" || state.kind === "needs-you" ? (
          <span className="@max-2xl:hidden" />
        ) : (
          <SignalStrip
            agent={agent}
            until={heardUntil}
            quiet={state.kind === "stuck" && state.reason.type === "quiet"}
            className="mt-0.5 @max-2xl:hidden"
          />
        )}

        {!urgent && (
          <span className="text-right text-xs/5 text-muted-foreground tabular-nums @max-2xl:hidden">
            {state.kind === "working" && (signal ? <><span className="sr-only">Last sign of life </span>{sinceSignal}</> : "No sign yet")}
          </span>
        )}

        {/* One place for all buttons, so they keep keyboard focus when the row moves up or down. */}
        {(urgent || actions) && (
          <div
            className={cn(
              "flex items-start gap-2 @max-2xl:col-start-2 @2xl:justify-end",
              urgent ? "flex-wrap" : "@max-2xl:col-span-2 @2xl:col-start-6 @2xl:-my-1.5"
            )}
          >
            {state.kind === "needs-you" && onAnswer && (
              <button type="button" aria-describedby={`${id}-task`} onClick={() => onAnswer(agent)} className={button}>
                {agent.asks!.action ?? "Answer"}
              </button>
            )}
            {canGiveTime && onGiveTime && (
              <button
                type="button"
                aria-describedby={`${id}-task`}
                // Not `disabled`: that would drop keyboard focus while saving.
                aria-disabled={saving === "saving"}
                onClick={() => saving !== "saving" && void giveTime()}
                className={button}
              >
                {saving === "saving" && <LoaderCircle aria-hidden className="size-3.5 animate-spin" />}
                Give it {extraMinutes} min
              </button>
            )}
            {actions}
            {urgent && (
              <span role="status" className="text-xs/5 text-attention empty:hidden">
                {saving === "failed" && "Not saved. Try again."}
              </span>
            )}
          </div>
        )}

        {!urgent && details && (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={`${id}-details`}
            aria-label={`Details: ${agent.task}`}
            onClick={() => setOpen(!open)}
            className="relative -my-1 inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors after:absolute after:-inset-1.5 hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring @max-2xl:col-start-3 @max-2xl:row-start-1 @2xl:col-start-7"
          >
            <ChevronDown
              aria-hidden
              className={cn("size-4 transition-transform duration-250 motion-reduce:transition-none", open && "rotate-180")}
            />
          </button>
        )}
      </div>

      {!urgent && details && (
        <div
          id={`${id}-details`}
          inert={!open}
          className={cn(
            "grid transition-[grid-template-rows] duration-400 ease-out motion-reduce:transition-none",
            open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
          )}
        >
          <div className="min-h-0 overflow-hidden">
            <div className="pt-1 pr-3.5 pb-4 pl-10.5">{details}</div>
          </div>
        </div>
      )}
    </article>
  )
}

export type AgentBoardProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** Every agent that is running now. Take an agent out when it ends. */
  agents: BoardAgent[]
  /** When this list last came from your server, also if nothing changed. Without news the board says it is not live. */
  updatedAt: string | Date | null
  /** Seconds without an update before the board says it is not live. */
  staleAfter?: number
  /** Seconds an agent may be quiet, if it has no limit of its own. */
  quietLimit?: number
  /** Trying a step this many times counts as stuck. */
  attemptLimit?: number
  /** Adds a button to agents that wait for a person. Open the question or approval there. */
  onAnswer?: (agent: BoardAgent) => void
  /** Adds a button to stuck agents. Store the time and pass it back as `givenUntil`. */
  onGiveTime?: (agent: BoardAgent, until: Date) => void | Promise<unknown>
  /** How many minutes that button gives. */
  extraMinutes?: number
  /** More buttons for an agent, such as stop. */
  renderActions?: (agent: BoardAgent) => React.ReactNode
  /** What opens below an agent that is working or waiting, such as its steps. */
  renderDetails?: (agent: BoardAgent) => React.ReactNode
  /** Such as "Europe/Berlin". Defaults to the time zone of the person looking. */
  timeZone?: string
  /** Stops the clock at this time. Only needed for tests. */
  now?: Date
}

/** All running agents at once. The ones that need a person or don't get any further are at the top. */
export function AgentBoard({
  agents,
  updatedAt,
  staleAfter = 30,
  quietLimit,
  attemptLimit,
  onAnswer,
  onGiveTime,
  extraMinutes = 10,
  renderActions,
  renderDetails,
  timeZone,
  now: fixedNow,
  className,
  ...props
}: AgentBoardProps) {
  const baseId = React.useId()
  const list = React.useRef<HTMLDivElement>(null)
  const now = useNow(fixedNow)
  const updated = toDate(updatedAt)
  const live = updated !== null && (now.getTime() - updated.getTime()) / 1000 <= staleAfter
  const heardUntil = updated && updated < now ? updated : now

  const entries = readBoard(agents, updated, now, { quietLimit, attemptLimit })
  const { rows, handlers } = useHeldOrder(entries)
  useSlide(list, rows.map(({ entry, group }) => `${group}:${entry.agent.id}`).join())

  const count = (kind: BoardGroup) => entries.filter((entry) => entry.state.kind === kind).length
  const needYou = count("needs-you")
  const stuck = count("stuck")
  const firstWithMarks = (["stuck", "working"] as const).find((group) => rows.some((row) => row.group === group))

  return (
    <div data-slot="agent-board" className={cn("relative @container text-sm", className)} {...props}>
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-3.5">
        <p role="status" className="text-base/6 font-semibold tracking-tight">
          {agents.length === 0 ? "No agents running" : `${agents.length} ${agents.length === 1 ? "agent" : "agents"} running`}
          {needYou > 0 && <span className="text-attention">, {needYou === 1 ? "1 needs you" : `${needYou} need you`}</span>}
          {stuck > 0 && <span className="text-attention">, {stuck} stuck</span>}
        </p>
        <p className={cn("text-[0.8125rem]/5", live ? "text-muted-foreground" : flagged)}>
          {live ? (
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="size-1.5 rounded-full bg-success" /> Live
            </span>
          ) : updated ? (
            `Not live. Last update ${formatDuration(updated, now)} ago, so this may have changed.`
          ) : (
            "Not live. No update has arrived yet."
          )}
        </p>
        {/* The text above counts every second. A screen reader only needs to hear that the board stopped or came back. */}
        <span role="status" className="sr-only">
          {live ? "The board is live" : "The board is not live"}
        </span>
      </div>

      {agents.length === 0 && (
        <div className="border-y px-3.5 py-10 text-muted-foreground">
          {live ? "Agents show up here as soon as they start." : "There may be agents that this board does not know about."}
        </div>
      )}

      {/* One flat list, so a row that changes group keeps its focus and its open details. */}
      <div ref={list} className="relative" {...handlers}>
        {groupOrder.flatMap((group) => {
          const inGroup = rows.filter((row) => row.group === group)
          if (inGroup.length === 0) return []
          return [
            <div key={`group-${group}`} className="flex items-baseline justify-between gap-4 px-3.5 pt-5 pb-2 first:pt-0">
              <h3 id={`${baseId}-${group}`} className="text-[0.8125rem] font-medium text-muted-foreground">
                {groupLabels[group]}
                {!live && group === "working" && " at the last update"}
                <span className="ml-1.5 font-normal tabular-nums">{inGroup.length}</span>
              </h3>
              {group === firstWithMarks && (
                <span className="text-xs text-muted-foreground @max-2xl:hidden">Marks show activity in the last 5 min</span>
              )}
            </div>,
            ...inGroup.map(({ entry }) => (
              <Row
                key={entry.agent.id}
                entry={entry}
                now={now}
                heardUntil={heardUntil}
                live={live}
                extraMinutes={extraMinutes}
                onAnswer={onAnswer}
                onGiveTime={onGiveTime}
                renderActions={renderActions}
                renderDetails={renderDetails}
                timeZone={timeZone}
              />
            )),
          ]
        })}
      </div>
    </div>
  )
}
