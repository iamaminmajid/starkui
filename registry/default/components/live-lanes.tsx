"use client"

import * as React from "react"
import { Check, ChevronDown, Pause, Play, X } from "lucide-react"

import {
  checkState,
  isHandoffChecked,
  isUnchecked,
  readLanes,
  toDate,
  type DateValue,
  type Lane,
  type LaneHandoff,
  type LaneStep,
  type LaneView,
  type LaneWait,
} from "@/registry/default/lib/live-lanes"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

const focus = "focus-visible:outline-2 focus-visible:outline-ring"
const button = cn(
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-[0.8125rem] font-medium shadow-xs transition-[transform,background-color,opacity] active:scale-97 aria-disabled:opacity-50 motion-reduce:transition-none focus-visible:outline-offset-2",
  focus
)
const stripes = "bg-[repeating-linear-gradient(135deg,currentColor_0_1.5px,transparent_1.5px_6px)]"
// Mixed with the card instead of see-through, so a handover can pass behind it.
const doneFill = "bg-[color-mix(in_oklab,var(--foreground)_11%,var(--card))]"

/** Half the height of a bar. */
const HALF = 14
/** People who asked for less motion see the lanes move on in steps of this many milliseconds. */
const CALM_MS = 5000
/** Positions count from a round time close by, so the numbers stay small on a page that is open all day. */
const BLOCK_MS = 600_000

function formatSeconds(seconds: number) {
  if (seconds < 120) return `${Math.max(0, Math.floor(seconds))}s`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} min`
  const rest = minutes % 60
  return `${Math.floor(minutes / 60)} hr${rest ? ` ${rest} min` : ""}`
}

const listNames = (lanes: Lane[]) => new Intl.ListFormat("en").format(lanes.map((lane) => lane.name))
const ms = (value: DateValue | undefined) => toDate(value)?.getTime() ?? NaN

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

function useCalm() {
  return React.useSyncExternalStore(
    (changed) => {
      const query = window.matchMedia?.("(prefers-reduced-motion: reduce)")
      query?.addEventListener?.("change", changed)
      return () => query?.removeEventListener?.("change", changed)
    },
    () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
    () => false
  )
}

type Geometry = { left: number; width: number; centers: Record<string, number> }

/** Finds where the lanes are, so lines can be drawn between them. */
function useGeometry(plot: React.RefObject<HTMLElement | null>, ids: string[]) {
  const [geometry, setGeometry] = React.useState<Geometry | null>(null)
  const measure = React.useCallback(() => {
    const box = plot.current?.getBoundingClientRect()
    if (!box?.width) return
    // Inside something that is scaled, the screen size is not the size to draw with.
    const scale = box.width / (plot.current!.offsetWidth || box.width)
    const next: Geometry = { left: 0, width: 0, centers: {} }
    plot.current!.querySelectorAll<HTMLElement>("[data-track]").forEach((track) => {
      const rect = track.getBoundingClientRect()
      next.left = Math.round((rect.left - box.left) / scale)
      next.width = Math.round(rect.width / scale)
      next.centers[track.dataset.track!] = Math.round((rect.top - box.top + rect.height / 2) / scale)
    })
    setGeometry((before) => (JSON.stringify(before) === JSON.stringify(next) ? before : next))
  }, [plot])
  // A lane can grow while another one shrinks, so the size of the whole is not enough to go by.
  React.useLayoutEffect(measure)
  React.useLayoutEffect(() => {
    if (!plot.current || typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(measure)
    observer.observe(plot.current)
    return () => observer.disconnect()
  }, [plot, measure])
  return geometry ?? { left: 0, width: 600, centers: Object.fromEntries(ids.map((id, index) => [id, 40 + index * 72])) }
}

/** The small square for something nobody checked. */
function Unchecked({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("grid size-4 shrink-0 place-items-center rounded-[5px] bg-attention text-[0.625rem] leading-none font-bold text-attention-foreground", className)}>
      ?
    </span>
  )
}

/** Text in a bar. It stays in view while the start of the bar has already moved out. */
function BarLabel({ x, width, className, children }: { x: number; width: number; className?: string; children: React.ReactNode }) {
  return (
    <span data-stick={x} data-room={Math.max(0, width - 64)} className={cn("block truncate px-2 text-xs/7 font-medium", className)} style={{ maxWidth: width }}>
      {children}
    </span>
  )
}

type BarProps = { x: (time: number) => number; now: number }

function StepBar({ step, view, x, now }: BarProps & { step: LaneStep; view: LaneView }) {
  const left = x(ms(step.startedAt))
  const state = checkState(step, view.lane)

  if (state === "running") {
    // Solid as far as it was heard, then only a thin line. A busy agent keeps the line short.
    const quiet = view.state.kind === "quiet"
    const heard = Math.max(left + 6, x(view.heard?.getTime() ?? 0))
    const signals = [...new Set((view.lane.signals ?? []).map(ms))].filter((time) => x(time) > left + 3 && x(time) <= heard)
    return (
      <>
        <span
          className={cn(
            "absolute top-1/2 -translate-y-1/2",
            quiet ? "border-t-2 border-dashed border-attention" : "h-1 bg-foreground/80"
          )}
          style={{ left: heard - 2, width: x(now + 120_000) - heard }}
        />
        <span
          data-slot="live-lanes-bar"
          data-state={quiet ? "quiet" : "working"}
          className={cn(
            "absolute inset-y-0 overflow-hidden rounded-md transition-[width,background-color] duration-500 ease-spring motion-reduce:transition-none",
            quiet ? "bg-[color-mix(in_oklab,var(--foreground)_38%,var(--card))] text-card" : "bg-[color-mix(in_oklab,var(--foreground)_88%,var(--card))] text-background"
          )}
          style={{ left, width: heard - left }}
        >
          {!quiet && (
            <span className="absolute inset-0 animate-agent-shine bg-[linear-gradient(90deg,transparent_35%,var(--background)_50%,transparent_65%)] bg-[length:250%_100%] opacity-20 motion-reduce:animate-none motion-reduce:opacity-0" />
          )}
          {signals.map((time) => (
            <span key={time} className="absolute bottom-0 h-1.5 w-[1.5px] bg-current opacity-60" style={{ left: x(time) - left - 2 }} />
          ))}
          {heard - left >= 56 && (
            <BarLabel x={left} width={heard - left} className="relative animate-agent-word motion-reduce:animate-none">
              {step.label}
            </BarLabel>
          )}
        </span>
      </>
    )
  }

  const width = Math.max(x(ms(step.endedAt)) - left - 2, 5)
  const open = isUnchecked(step, view.lane) || state === "problem"
  const marked = state !== "not-needed" && width >= 24
  const room = width - (marked ? 24 : 0)
  return (
    <span
      data-slot="live-lanes-bar"
      data-state={state}
      className={cn(
        "absolute inset-y-0 flex overflow-hidden rounded-md",
        state === "failed" ? "border-[1.5px] border-foreground bg-card" : doneFill,
        // Too short for the mark, so the end of the bar shows it.
        open && !marked && "border-r-3 border-attention"
      )}
      style={{ left, width }}
    >
      {room >= 52 && (
        <span className="min-w-0 flex-1 overflow-hidden">
          <BarLabel x={left} width={room}>
            {step.label}
          </BarLabel>
        </span>
      )}
      {marked && (
        <span className="ml-auto grid w-6 shrink-0 place-items-center text-muted-foreground [&_svg]:size-3.5 [&_svg]:stroke-[2.25]">
          {state === "failed" ? <X className="text-foreground" /> : state === "problem" ? <X className="text-attention" /> : open ? <Unchecked className="animate-agent-in motion-reduce:animate-none" /> : state === "checked" ? <Check className="text-foreground" /> : null}
        </span>
      )}
    </span>
  )
}

function WaitBar({ wait, x, now }: BarProps & { wait: LaneWait }) {
  const left = x(ms(wait.startedAt))
  const open = wait.endedAt === undefined
  const width = Math.max(x(open ? now + 120_000 : ms(wait.endedAt)) - left - 2, 3)
  const you = open && wait.on === "you"
  return (
    <span
      data-slot="live-lanes-bar"
      data-state={open ? "waiting" : "waited"}
      className={cn(
        "absolute inset-y-0 overflow-hidden rounded-md border border-dashed bg-card",
        you ? "border-attention bg-attention-soft text-attention" : open ? "border-foreground/50" : "border-foreground/25 text-muted-foreground"
      )}
      style={{ left, width }}
    >
      <span className={cn(stripes, "absolute inset-0", you ? "opacity-20" : "text-foreground opacity-10")} />
      {/* Behind an open wait, the bar goes on past the present. Only the part before it can hold text. */}
      {(open ? x(now) - left : width) >= 64 && (
        <BarLabel x={left} width={open ? 4000 : width} className="relative animate-agent-word motion-reduce:animate-none">
          {wait.reason}
        </BarLabel>
      )}
    </span>
  )
}

/** Where a lane meets the present. */
function Head({ view, live }: { view: LaneView; live: boolean }) {
  const { kind } = view.state
  const pulse = live && (kind === "working" || kind === "needs-you")
  return (
    <span aria-hidden data-slot="live-lanes-head" data-state={kind} className="absolute top-1/2 left-0 grid size-3 -translate-1/2 place-items-center">
      {pulse && (
        // One pulse for each sign of life. An agent that says nothing does not pulse.
        <span
          key={kind === "working" ? view.heard?.getTime() : kind}
          className={cn(
            "absolute inset-0 animate-ping rounded-full opacity-0 motion-reduce:hidden",
            kind === "working" ? "bg-foreground/50 [animation-iteration-count:1]" : "bg-attention/50 [animation-duration:2s]"
          )}
        />
      )}
      <span
        className={cn(
          "relative grid place-items-center rounded-full ring-3 ring-card",
          kind === "working" && "size-3 bg-foreground",
          kind === "needs-you" && "size-3 bg-attention",
          kind === "quiet" && "size-3 border-2 border-dotted border-attention bg-card",
          kind === "waiting" && "size-3 border-2 border-foreground/60 bg-card",
          kind === "idle" && "size-1.5 bg-muted-foreground",
          kind === "finished" && "size-3.5 bg-card text-muted-foreground"
        )}
      >
        {kind === "finished" && <Check className="size-3.5 stroke-[2.5]" />}
      </span>
    </span>
  )
}

/** What was handed over travels from one lane to the other. */
function Parcel({ path, checked, travels }: { path: string; checked: boolean; travels: boolean }) {
  const ref = React.useRef<HTMLSpanElement>(null)
  const [moves] = React.useState(travels)
  React.useEffect(() => {
    if (!moves) return
    const run = ref.current?.animate?.([{ offsetDistance: "0%" }, { offsetDistance: "100%" }], { duration: 900, easing: "cubic-bezier(0.5, 0, 0.2, 1)" })
    return () => run?.cancel()
  }, [moves])
  return (
    <span ref={ref} className="absolute top-0 left-0" style={{ offsetPath: `path("${path}")`, offsetDistance: "100%", offsetRotate: "0deg" }}>
      {checked ? <span className="block size-3 rounded-[4px] bg-foreground" /> : <Unchecked className="size-3.5 rounded-[4px]" />}
    </span>
  )
}

function whatIsWrong({ state }: LaneView) {
  if (state.kind !== "waiting" || !state.trouble) return null
  if (state.trouble === "circle") return "They wait for each other, so none of them can go on."
  if (state.trouble === "gone") return "It waits for an agent that is not running."
  return `${state.root!.name} ${state.trouble === "quiet" ? "has gone quiet" : "needs your answer first"}.`
}

type AnswerProps = {
  view: LaneView
  wait: LaneWait
  onAnswer: NonNullable<LiveLanesProps["onAnswer"]>
}

function Answer({ view, wait, onAnswer }: AnswerProps) {
  const [state, setState] = React.useState<"idle" | "sending" | "sent" | "failed">("idle")
  const busy = state === "sending" || state === "sent"
  const root = React.useRef<HTMLDivElement>(null)
  // The buttons go away once the agent goes on. Keyboard focus then moves to the name of the lane instead of getting lost.
  React.useLayoutEffect(() => {
    const element = root.current
    const name = element?.closest("li")?.querySelector<HTMLElement>("button[aria-expanded]")
    return () => {
      if (element?.contains(document.activeElement)) name?.focus()
    }
  }, [])
  const answer = async (yes: boolean) => {
    if (busy) return
    setState("sending")
    try {
      await onAnswer(view.lane, wait, yes)
      setState("sent")
    } catch {
      setState("failed")
    }
  }
  return (
    <div ref={root} className="mt-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" aria-disabled={busy} onClick={() => answer(true)} className={cn(button, "border-primary bg-primary text-primary-foreground hover:opacity-90")}>
          {wait.yes ?? "Yes"}
          <span className="sr-only">, {view.lane.name}</span>
        </button>
        <button type="button" aria-disabled={busy} onClick={() => answer(false)} className={cn(button, "bg-background hover:bg-muted")}>
          {wait.no ?? "No"}
          <span className="sr-only">, {view.lane.name}</span>
        </button>
      </div>
      <p role="status" className={cn("text-xs/5", state !== "idle" && "mt-1", state === "failed" ? flagged : "text-muted-foreground")}>
        {state === "sending" && "Sending your answer"}
        {state === "sent" && `Sent. ${view.lane.name} has not picked it up yet.`}
        {state === "failed" && "Your answer may not have arrived. Please try again."}
      </p>
    </div>
  )
}

/** What one agent does right now, in words. */
function Present({ view, now, heardUntil, live, onAnswer }: { view: LaneView; now: number; heardUntil: number; live: boolean; onAnswer: LiveLanesProps["onAnswer"] }) {
  const { state, holdsUp, lane } = view
  const since = "since" in state ? formatSeconds(((state.kind === "quiet" ? heardUntil : now) - state.since.getTime()) / 1000) : null
  const wrong = whatIsWrong(view)
  return (
    <div className="text-[0.8125rem]/5 text-pretty">
      {state.kind === "working" && (
        <p
          key={state.step.id}
          className={cn(
            "font-medium",
            live && "w-fit animate-agent-shine bg-[linear-gradient(90deg,var(--foreground)_35%,var(--muted-foreground)_50%,var(--foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none motion-reduce:bg-none motion-reduce:text-foreground"
          )}
        >
          {state.step.label}
        </p>
      )}
      {state.kind === "quiet" && (
        <p className="font-medium">
          <span className="text-attention">Nothing heard for {since}</span>
          <span className="sr-only">. Nobody knows if it still works.</span>
        </p>
      )}
      {state.kind === "needs-you" && <p className={cn("font-medium", flagged)}>{state.wait.reason}</p>}
      {state.kind === "waiting" && (
        <p className="font-medium">
          Waits for {typeof state.wait.on === "object" && "thing" in state.wait.on ? state.wait.on.thing : (state.on?.name ?? "an unknown agent")}
        </p>
      )}
      {state.kind === "idle" && <p className="text-muted-foreground">Nothing to do right now</p>}
      {state.kind === "finished" && <p className="text-muted-foreground">Finished</p>}

      <p className="text-xs/5 text-muted-foreground tabular-nums">
        {state.kind === "working" && `for ${since}`}
        {state.kind === "quiet" && `Last step: ${state.step.label}`}
        {state.kind === "needs-you" && `Waits for you, ${since}`}
        {state.kind === "waiting" && `${state.wait.reason}, ${since}`}
        {holdsUp.length > 0 && (
          <>
            {". "}
            <span className="text-foreground">Holds up {listNames(holdsUp)}</span>
          </>
        )}
      </p>
      {wrong && <p className={cn("text-xs/5", flagged)}>{wrong}</p>}
      {state.kind === "needs-you" && onAnswer && <Answer key={state.wait.id} view={view} wait={state.wait} onAnswer={onAnswer} />}
      {view.latest && (
        <p className="sr-only">
          Finished last: {view.latest.label}, {checkText(view.latest, lane)}.
        </p>
      )}
    </div>
  )
}

function checkText(step: LaneStep, lane: Lane) {
  const by = typeof step.check === "object" ? step.check.by : ""
  return {
    running: "still running",
    failed: `failed: ${step.failed}`,
    checked: `checked by ${by}`,
    problem: `${by} found a problem`,
    unchecked: "nobody checked it",
    "self-checked": "only checked by itself",
    "not-needed": "nothing to check",
  }[checkState(step, lane)]
}

type LogProps = Pick<LiveLanesProps, "onOpenStep"> & {
  id: string
  view: LaneView
  /** Everyone, to find names and checks. */
  lanes: Lane[]
  handoffs: LaneHandoff[]
  now: number
}

const LOG_LENGTH = 6
type LogRow = { key: string; at: number; title: string; note: string; alert: boolean; step: LaneStep | null }

/** Everything a lane did, in words. Also holds what already moved out of the picture. */
function Log({ id, view, lanes, handoffs, now, onOpenStep }: LogProps) {
  const { lane } = view
  const [all, setAll] = React.useState(false)
  const nameOf = (laneId: string) => lanes.find((item) => item.id === laneId)?.name ?? "an unknown agent"
  const nameOfChecker = (step: LaneStep): LaneStep => {
    const checker = typeof step.check === "object" && lanes.find((item) => item.id === (step.check as { by: string }).by)
    return checker && checker !== lane ? { ...step, check: { ...(step.check as { by: string }), by: checker.name } } : step
  }

  const rows: LogRow[] = [
    ...lane.spans.flatMap((span): LogRow[] => {
      const end = ms(span.endedAt)
      if (!Number.isFinite(end)) return []
      if (span.type === "wait") {
        const on = span.on === "you" ? "you" : "agent" in span.on ? nameOf(span.on.agent) : span.on.thing
        const took = formatSeconds((end - ms(span.startedAt)) / 1000)
        return [{ key: `span-${span.id}`, at: end, title: `Waited ${took} for ${on}`, note: span.reason, alert: false, step: null }]
      }
      const alert = isUnchecked(span, lane) || checkState(span, lane) === "problem"
      return [{ key: `span-${span.id}`, at: end, title: span.label, note: checkText(nameOfChecker(span), lane), alert, step: span }]
    }),
    ...handoffs.flatMap((handoff): LogRow[] => {
      if (handoff.from !== lane.id && handoff.to !== lane.id) return []
      const got = handoff.to === lane.id
      const checked = isHandoffChecked(handoff, lanes)
      return [{
        key: `handoff-${handoff.id}`,
        at: ms(handoff.at),
        title: got ? `Got ${handoff.label} from ${nameOf(handoff.from)}` : `Gave ${handoff.label} to ${nameOf(handoff.to)}`,
        note: checked ? "checked" : "not checked",
        alert: !checked,
        step: null,
      }]
    }),
  ].sort((a, b) => b.at - a.at)
  // What nobody checked is never cut off.
  const shown = all ? rows : rows.filter((row, index) => index < LOG_LENGTH || (row.alert && row.step))
  const left = rows.length - shown.length

  return (
    <div id={id} className="relative mb-3 animate-agent-in rounded-xl border bg-card px-3.5 py-2 text-[0.8125rem]/5 motion-reduce:animate-none">
      {rows.length === 0 && <p className="py-1 text-muted-foreground">{lane.name} has not finished anything yet.</p>}
      <ul aria-label={`What ${lane.name} did, newest first`}>
        {shown.map((row) => (
          <li key={row.key} className="flex items-baseline gap-3 py-1">
            <span className="w-14 shrink-0 text-xs/5 text-muted-foreground tabular-nums">{formatSeconds((now - row.at) / 1000)} ago</span>
            <span className="min-w-0 flex-1 wrap-anywhere">
              {row.title}
              <span className={cn("ml-2", row.alert ? "text-attention" : "text-muted-foreground")}>{row.note}</span>
            </span>
            {row.step && onOpenStep && (
              <button
                type="button"
                onClick={() => onOpenStep(lane, row.step!)}
                className={cn("shrink-0 rounded-sm font-medium underline decoration-muted-foreground/50 underline-offset-3 hover:decoration-foreground", focus)}
              >
                Look <span className="sr-only">at {row.title}</span>
              </button>
            )}
          </li>
        ))}
      </ul>
      {left > 0 && (
        <button type="button" onClick={() => setAll(true)} className={cn("my-1 rounded-sm text-muted-foreground hover:text-foreground", focus)}>
          Show {left} more
        </button>
      )}
    </div>
  )
}

export type LiveLanesProps = Omit<React.ComponentProps<"section">, "title" | "children"> & {
  title?: string
  /** One for each agent. They stay in this order. */
  lanes: Lane[]
  handoffs?: LaneHandoff[]
  /** Called with your yes or no. If it throws, the lane says that the answer may not have arrived. Without it, there are no buttons. */
  onAnswer?: (lane: Lane, wait: LaneWait, yes: boolean) => void | Promise<void>
  /** Adds a "Look" button to every finished step, so a person can check it. */
  onOpenStep?: (lane: Lane, step: LaneStep) => void
  /** When you last heard from the server. If that is too long ago, the lanes say so instead of blaming the agents. */
  updatedAt?: DateValue
  /** Seconds without news before the lanes say so. */
  newsLimit?: number
  /** Seconds a step may be quiet, for lanes without their own `quietLimit`. */
  quietLimit?: number
  /** How many seconds fit in the picture. Half of it on a phone. */
  seconds?: number
  /** A fixed time. Left out: the current time, and the lanes move. */
  now?: Date
}

/** One lane for each agent, moving in real time: what it does now, what it just finished, and who waits for whom. */
export function LiveLanes({
  title = "Working now",
  lanes,
  handoffs = [],
  onAnswer,
  onOpenStep,
  updatedAt,
  newsLimit = 30,
  quietLimit,
  seconds = 90,
  now: fixedNow,
  className,
  ...props
}: LiveLanesProps) {
  const baseId = React.useId()
  const plot = React.useRef<HTMLDivElement>(null)
  const clock = useNow(fixedNow)
  const calm = useCalm()
  const [openId, setOpenId] = React.useState<string | null>(null)
  const [pointedId, setPointedId] = React.useState<string | null>(null)
  const [paused, setPaused] = React.useState<{ at: number; lanes: Lane[]; handoffs: LaneHandoff[]; updatedAt?: DateValue } | null>(null)
  // Only handovers that happen while you look are shown as movement.
  const [before] = React.useState(() => new Set(handoffs.map((handoff) => handoff.id)))

  const now = clock.getTime()
  const views = readLanes(lanes, { now: clock, updatedAt, quietLimit })
  const heardUntil = Math.min(now, Number.isFinite(ms(updatedAt)) ? ms(updatedAt) : now)
  const live = (now - heardUntil) / 1000 <= newsLimit

  // The picture can be held still. The words next to it stay up to date.
  const pictureNow = paused?.at ?? now
  const picture = paused ? readLanes(paused.lanes, { now: new Date(paused.at), updatedAt: paused.updatedAt, quietLimit }) : views
  const pictureOf = new Map(picture.map((view) => [view.lane.id, view]))
  const pictureHandoffs = paused?.handoffs ?? handoffs

  const { left, width, centers } = useGeometry(plot, lanes.map((lane) => lane.id))
  const small = width < 360
  const span = small ? seconds / 2 : seconds
  const scale = width / span
  const epoch = Math.floor(pictureNow / BLOCK_MS) * BLOCK_MS
  const x = (time: number) => ((time - epoch) / 1000) * scale
  const isInPicture = (time: number) => time > pictureNow - (span + 8) * 1000

  const flowing = fixedNow === undefined && !paused
  const place = React.useCallback(() => {
    const exact = flowing ? Date.now() : pictureNow
    const time = flowing && calm ? Math.floor(exact / CALM_MS) * CALM_MS : exact
    const moved = ((time - epoch) / 1000) * scale
    plot.current?.querySelectorAll<HTMLElement>("[data-slide]").forEach((layer) => {
      layer.style.transform = `translate3d(${-moved}px, 0, 0)`
    })
    plot.current?.querySelectorAll<HTMLElement>("[data-stick]").forEach((label) => {
      const hidden = moved - width - Number(label.dataset.stick)
      label.style.transform = `translateX(${Math.max(0, Math.min(hidden, Number(label.dataset.room)))}px)`
    })
  }, [flowing, calm, pictureNow, epoch, scale, width])
  React.useLayoutEffect(place)
  React.useEffect(() => {
    // Without the frames, the layout effect above still moves everything once a second.
    if (!flowing || calm) return
    let frame = requestAnimationFrame(function next() {
      place()
      frame = requestAnimationFrame(next)
    })
    return () => cancelAnimationFrame(frame)
  }, [flowing, calm, place])

  const count = (kind: LaneView["state"]["kind"]) => views.filter((view) => view.state.kind === kind).length
  const unchecked = views.reduce((sum, view) => sum + view.unchecked.length, 0)
  const calmParts = [
    [count("working"), "working"],
    [count("waiting"), "waiting for others"],
    [count("idle"), "with nothing to do"],
    [count("finished"), "finished"],
  ].flatMap(([amount, text]) => (amount ? [`${amount} ${text}`] : []))
  const alertParts = [
    count("needs-you") && `${count("needs-you")} waiting for you`,
    count("quiet") && `${count("quiet")} gone quiet`,
    unchecked && `${unchecked} ${unchecked === 1 ? "step" : "steps"} not checked`,
  ].filter(Boolean)
  const spoken = [
    !live && "No news from the server. The lanes may be out of date.",
    ...views.map((view) =>
      view.state.kind === "needs-you"
        ? `${view.lane.name} needs you: ${view.state.wait.reason}`
        : view.state.kind === "quiet" && live
          ? `${view.lane.name} has gone quiet.`
          : null
    ),
  ].filter(Boolean)

  const chosen = views.find((view) => view.lane.id === (pointedId ?? openId))
  const waitsWith = chosen && chosen.state.kind === "waiting" ? [chosen.state.on?.id, chosen.state.root?.id] : []
  const related = chosen ? new Set([chosen.lane.id, ...chosen.holdsUp.map((lane) => lane.id), ...waitsWith]) : null
  const isFaded = (id: string) => related !== null && related.size > 1 && !related.has(id)

  const drawnHandoffs = pictureHandoffs
    .filter((handoff) => centers[handoff.from] !== undefined && centers[handoff.to] !== undefined && handoff.from !== handoff.to && isInPicture(ms(handoff.at)))
    .sort((a, b) => ms(a.at) - ms(b.at))
    .map((handoff) => {
      const [y1, y2] = [centers[handoff.from]!, centers[handoff.to]!]
      const down = y2 > y1 ? 1 : -1
      const [start, end] = [x(ms(handoff.at)) - 13, x(ms(handoff.at)) - 5]
      const [top, bottom] = [y1 + down * HALF, y2 - down * (HALF + 4)]
      const middle = bottom - down * Math.min(24, Math.abs(bottom - top) / 2)
      return {
        handoff,
        end,
        labelTop: down > 0 ? y2 - HALF - 18 : y2 + HALF,
        path: `M${start} ${top} L${start} ${middle} C${start} ${bottom - down * 6} ${end} ${middle} ${end} ${bottom}`,
        checked: isHandoffChecked(handoff, paused?.lanes ?? lanes),
      }
    })

  const row = "grid grid-cols-[minmax(0,1fr)_2.25rem] @3xl:grid-cols-[8rem_minmax(0,1fr)_3rem_15.5rem]"

  return (
    <section
      aria-label={title}
      data-slot="live-lanes"
      data-live={live}
      data-paused={paused !== null}
      className={cn("@container relative rounded-2xl border bg-card text-sm text-card-foreground shadow-xs", className)}
      {...props}
    >
      <header className="flex items-start gap-3 px-4.5 pt-3.5 pb-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-base/6 font-semibold tracking-tight">{title}</h3>
          <p className="text-[0.8125rem]/5 text-pretty text-muted-foreground tabular-nums">
            {calmParts.join(", ")}
            {alertParts.length > 0 && (
              <span className="text-attention">
                {calmParts.length > 0 && ", "}
                {alertParts.join(", ")}
              </span>
            )}
            {lanes.length === 0 && "No agent is running."}
          </p>
          {!live && (
            <p className={cn("text-[0.8125rem]/5 tabular-nums", flagged)}>No news for {formatSeconds((now - heardUntil) / 1000)}. The agents may be further than this shows.</p>
          )}
          {paused && <p className="text-[0.8125rem]/5 text-muted-foreground tabular-nums">The picture is paused, {formatSeconds((now - paused.at) / 1000)} behind. The agents go on.</p>}
        </div>
        {fixedNow === undefined && lanes.length > 0 && (
          <button
            type="button"
            onClick={() => setPaused(paused ? null : { at: Date.now(), lanes, handoffs, updatedAt })}
            className={cn("inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground [&_svg]:size-3.5", focus)}
          >
            {paused ? <Play aria-hidden /> : <Pause aria-hidden />}
            {paused ? "Follow live" : "Pause picture"}
          </button>
        )}
      </header>

      <div ref={plot} className="relative mx-4.5 pb-2">
        <div aria-hidden className="pointer-events-none absolute inset-y-0 overflow-hidden @3xl:mask-l-from-90%" style={{ left, width }}>
          {!small && [1 / 3, 2 / 3].map((part) => (
            <span key={part} className="absolute inset-y-0 border-l border-foreground/6" style={{ left: `${part * 100}%` }} />
          ))}
          <div data-slide className="absolute inset-y-0 left-full will-change-transform">
            <svg className="absolute top-0 left-0 size-px overflow-visible">
              {drawnHandoffs.map(({ handoff, path, checked }) => (
                <path
                  key={handoff.id}
                  d={path}
                  pathLength={24}
                  strokeDasharray={24}
                  className={cn("fill-none stroke-[1.5]", checked ? "stroke-foreground/45" : "stroke-attention/70", !before.has(handoff.id) && "animate-agent-check motion-reduce:animate-none")}
                />
              ))}
            </svg>
            {drawnHandoffs.map(({ handoff, path, checked, end, labelTop }, index) => {
              const next = drawnHandoffs.slice(index + 1).find((other) => Math.abs(other.labelTop - labelTop) < 14)
              const room = (next ? next.end - 20 : Infinity) - end - 14
              return (
                <React.Fragment key={handoff.id}>
                  <Parcel path={path} checked={checked} travels={!before.has(handoff.id) && !calm} />
                  {!small && room > 40 && (
                    <span className="absolute truncate bg-card pr-1 text-[0.6875rem]/4.5 text-muted-foreground" style={{ left: end + 11, top: labelTop, maxWidth: Math.min(room, 170) }}>
                      {handoff.label}
                    </span>
                  )}
                </React.Fragment>
              )
            })}
          </div>
        </div>

        <div aria-hidden className={cn(row, "text-[0.6875rem]/4 text-muted-foreground tabular-nums")}>
          <div className="relative h-6 @3xl:col-start-2">
            {[1 / 3, 2 / 3].map((part) => (
              <span key={part} className="absolute -translate-x-1/2 bg-card px-1" style={{ left: `${part * 100}%` }}>
                {formatSeconds(span * (1 - part))} ago
              </span>
            ))}
            <span className="absolute right-0 translate-x-1/2 bg-card px-1 font-medium text-foreground">{paused ? "Paused" : "Now"}</span>
          </div>
        </div>

        <span aria-hidden className={cn("absolute top-5 bottom-2 border-l", paused ? "border-dashed border-foreground/40" : "border-foreground/50")} style={{ left: left + width }} />

        <ul aria-label="Agents">
          {views.map((view) => {
            const { lane } = view
            const shown = pictureOf.get(lane.id)
            const opened = openId === lane.id
            return (
              <li key={lane.id} data-slot="live-lanes-lane" data-state={view.state.kind} className="relative">
                <div className={cn(row, "items-center py-2.5 @3xl:min-h-18 @3xl:py-2")}>
                  <div className="flex min-w-0 items-center gap-2 bg-card @max-3xl:col-span-2 @max-3xl:w-fit @max-3xl:pr-2 @3xl:self-stretch">
                    <button
                      type="button"
                      aria-expanded={opened}
                      aria-controls={opened ? `${baseId}-${lane.id}` : undefined}
                      onClick={() => setOpenId(opened ? null : lane.id)}
                      onPointerEnter={(event) => event.pointerType === "mouse" && setPointedId(lane.id)}
                      onPointerLeave={() => setPointedId(null)}
                      onFocus={() => setPointedId(lane.id)}
                      onBlur={() => setPointedId(null)}
                      className={cn("-ml-2 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-lg px-2 py-1.5 text-left font-medium transition-colors hover:bg-muted", focus)}
                    >
                      <span className="min-w-0 truncate">{lane.name}</span>
                      <ChevronDown aria-hidden className={cn("size-3.5 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none", opened && "rotate-180")} />
                      {view.unchecked.length > 0 && (
                        <span className="text-xs/4 font-normal text-attention tabular-nums @3xl:w-full">
                          <span className="sr-only">, </span>
                          {view.unchecked.length} not checked
                        </span>
                      )}
                    </button>
                  </div>

                  <div
                    aria-hidden
                    data-track={lane.id}
                    className={cn("relative h-7 overflow-hidden transition-opacity duration-300 motion-reduce:transition-none @max-3xl:row-start-3 @max-3xl:mt-3 @3xl:mask-l-from-90%", isFaded(lane.id) && "opacity-25")}
                  >
                    <span className="absolute inset-x-0 top-1/2 border-t border-foreground/12" />
                    <div data-slide className="absolute inset-y-0 left-full will-change-transform">
                      {shown?.lane.spans
                        .filter((item) => Number.isFinite(ms(item.startedAt)) && (item.endedAt === undefined || isInPicture(ms(item.endedAt))))
                        .map((item) =>
                          item.type === "wait" ? (
                            <WaitBar key={item.id} wait={item} x={x} now={pictureNow} />
                          ) : (
                            <StepBar key={item.id} step={item} view={shown} x={x} now={pictureNow} />
                          )
                        )}
                      {!live && !paused && (
                        <span className="absolute inset-y-0 bg-card/75" style={{ left: x(heardUntil), width: x(now + 120_000) - x(heardUntil) }}>
                          <span className={cn(stripes, "absolute inset-0 text-attention opacity-30")} />
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="relative h-7 @max-3xl:row-start-3 @max-3xl:mt-3">{shown && <Head view={shown} live={live && !paused} />}</div>

                  <div className="relative bg-card @max-3xl:col-span-2 @max-3xl:row-start-2 @max-3xl:w-fit @max-3xl:max-w-[calc(100%-2.75rem)] @max-3xl:pr-2">
                    <Present view={view} now={now} heardUntil={heardUntil} live={live} onAnswer={onAnswer} />
                  </div>
                </div>
                {opened && <Log id={`${baseId}-${lane.id}`} view={view} lanes={lanes} handoffs={handoffs} now={now} onOpenStep={onOpenStep} />}
              </li>
            )
          })}
        </ul>

        {/* Who waits for whom, right now. */}
        <svg aria-hidden className="pointer-events-none absolute top-0 size-px overflow-visible" style={{ left: left + width }}>
          {picture.map(({ lane, state }) => {
            if (state.kind !== "waiting" || !state.on || centers[state.on.id] === undefined) return null
            const [from, to] = [centers[lane.id]!, centers[state.on.id]!]
            const lanesApart = Math.abs(lanes.findIndex((item) => item.id === lane.id) - lanes.findIndex((item) => item.id === state.on!.id))
            const bend = (small ? 14 : 20) + Math.min(lanesApart, 3) * (small ? 6 : 9)
            return (
              <path
                key={lane.id}
                data-slot="live-lanes-link"
                d={`M9 ${from} C${bend} ${from} ${bend} ${to} 9 ${to}`}
                strokeDasharray="4 6"
                className={cn(
                  "fill-none stroke-[1.75] transition-opacity duration-300 motion-reduce:animate-none motion-reduce:transition-none",
                  live && !paused && "animate-agent-fork",
                  state.trouble ? "stroke-attention" : "stroke-foreground/60",
                  (isFaded(lane.id) || isFaded(state.on.id)) && "opacity-20"
                )}
              />
            )
          })}
        </svg>
      </div>

      <div role="status" className="sr-only">
        {spoken.join(" ")}
      </div>
    </section>
  )
}
