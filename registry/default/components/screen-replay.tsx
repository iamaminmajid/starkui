"use client"

import * as React from "react"
import { Check, ChevronFirst, ChevronLast, Lock, Pause, Play, RotateCcw, VideoOff, ZoomIn, ZoomOut } from "lucide-react"

import {
  advance,
  describeStep,
  endOfStep,
  focusAt,
  formatClock,
  formatLength,
  frameAt,
  gapAt,
  gapId,
  pointerAt,
  pointOf,
  pointsToCheck,
  readReplay,
  resultOf,
  stepAt,
  stretchesOf,
  typedAt,
  typedState,
  type ReplayFrame,
  type ReplayGap,
  type ReplayStep,
  type TypedText,
} from "@/registry/default/lib/screen-replay"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

export type ScreenReplayFrame = ReplayFrame & {
  /** The screen itself, such as an <img>. It is stretched to the size of the screen. */
  content: React.ReactNode
}

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
const control = cn(
  "inline-flex h-9 min-w-9 shrink-0 items-center justify-center rounded-lg px-2 text-[0.8125rem] font-medium text-muted-foreground transition-[transform,background-color,color] hover:bg-muted hover:text-foreground active:scale-97 disabled:pointer-events-none disabled:opacity-40 motion-reduce:transition-none [&_svg]:size-4 [&_svg]:stroke-[1.75]",
  focus
)
const stripes = "bg-[repeating-linear-gradient(135deg,currentColor_0_2px,transparent_2px_5px)]"

const unchecked = "Not checked:"
const speeds = [1, 2, 4]
/** Below this size, text on the recorded screen can't be read any more. */
const readable = 0.55
const clickSeconds = 0.6
const markSeconds = 1.2

const isCalm = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false

function useWidth(ref: React.RefObject<HTMLElement | null>) {
  const [width, setWidth] = React.useState(0)
  React.useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const update = () => setWidth(element.clientWidth)
    update()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(update)
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])
  return width
}

/** Text in a field, drawn over the screen in the screen's own pixels. */
function Typed({ box, state, text, typing }: TypedText) {
  const line = box.height < 60
  return (
    <span
      data-slot="screen-replay-typed"
      data-state={state}
      className={cn(
        "absolute flex overflow-hidden rounded-[4px] px-2.5 text-[15px]/5",
        line ? "items-center whitespace-pre" : "py-2 break-words whitespace-pre-wrap",
        state === "shown" ? "bg-white text-neutral-900" : "bg-neutral-200 text-neutral-600"
      )}
      // Leaves the border of the field visible.
      style={{ left: box.x + 2, top: box.y + 2, width: box.width - 4, height: box.height - 4 }}
    >
      {state === "shown" ? (
        // The end of a long line is where the typing happens.
        <span className={cn(line && typing && "ml-auto min-w-full")}>
          {text}
          {typing && <span className="ml-px inline-block h-4.5 w-0.5 translate-y-1 bg-neutral-900" />}
        </span>
      ) : (
        <span className="flex items-center gap-1.5 text-[13px]">
          {state === "hidden" && <Lock className="size-3.5 shrink-0" />}
          {state === "hidden" ? "Hidden" : "Not recorded"}
        </span>
      )}
    </span>
  )
}

export type ScreenReplayProps = Omit<React.ComponentProps<"section">, "children" | "title"> & {
  /** What the agent was doing, such as "Order 40 large lids". */
  title: string
  /** Size of the recorded screen in pixels. Every box and point uses the same pixels. */
  width: number
  height: number
  steps: ReplayStep[]
  /** What the screen looked like, from which second on. */
  frames: ScreenReplayFrame[]
  /** Times without a recording. */
  gaps?: ReplayGap[]
  /** Length in seconds. Defaults to shortly after the last thing that was recorded. */
  duration?: number
  /** The id of a step to open at, such as when someone comes from a run history. */
  openAt?: string
  /** Starts by itself, except for people who asked for less motion. */
  autoPlay?: boolean
  /** Ids of the moments a person has checked. */
  checked?: string[]
  /** Leave it out to only show what needs checking. */
  onCheckedChange?: (checked: string[]) => void
}

/** Plays back what an agent clicked and typed, on the screen where it happened. */
export function ScreenReplay({
  title,
  width,
  height,
  steps,
  frames,
  gaps,
  duration: givenDuration,
  openAt,
  autoPlay = false,
  checked = [],
  onCheckedChange,
  className,
  ...props
}: ScreenReplayProps) {
  const headingId = React.useId()
  const stage = React.useRef<HTMLDivElement>(null)
  const stageWidth = useWidth(stage)

  const replay = React.useMemo(() => readReplay({ steps, frames, gaps, duration: givenDuration }), [steps, frames, gaps, givenDuration])
  const stretches = React.useMemo(() => stretchesOf(replay), [replay])
  const points = React.useMemo(() => pointsToCheck(replay), [replay])
  const { duration } = replay

  const startOf = (id: string | undefined) => replay.steps.find((step) => step.id === id)?.at ?? 0
  const [storedTime, setTime] = React.useState(() => startOf(openAt))
  const [playing, setPlaying] = React.useState(false)
  const [held, setHeld] = React.useState(false)
  const [speed, setSpeed] = React.useState(1)
  const [zoomPicked, setZoomPicked] = React.useState<boolean | null>(null)
  const [pointed, setPointed] = React.useState<number | null>(null)

  const time = Math.min(storedTime, duration)
  const ended = time >= duration
  const running = playing && !held && !ended

  const [openedAt, setOpenedAt] = React.useState(openAt)
  if (openedAt !== openAt) {
    setOpenedAt(openAt)
    if (openAt !== undefined) {
      setTime(startOf(openAt))
      setPlaying(false)
    }
  }

  React.useEffect(() => {
    if (autoPlay && !isCalm()) setPlaying(true)
  }, [autoPlay])

  React.useEffect(() => {
    // Dragging back from the end shouldn't start it again.
    if (ended) setPlaying(false)
  }, [ended])

  React.useEffect(() => {
    if (!running) return
    let last = performance.now()
    let request = requestAnimationFrame(function tick(now) {
      // After a hiccup it goes on from where it was, instead of jumping ahead.
      const passed = Math.min(Math.max(0, now - last) / 1000, 0.25)
      last = now
      // Waits while it is hidden, such as behind another tab of your app.
      if (stage.current?.checkVisibility?.() !== false) setTime((before) => advance(stretches, before, passed, speed))
      request = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(request)
  }, [running, speed, stretches])

  const gap = gapAt(replay, time)
  const frame = frameAt(replay, time)
  const step = stepAt(replay, time)
  const skipped = running ? stretches.find((item) => item.kind === "waiting" && time >= item.from && time < item.to) : undefined

  // The camera: the whole screen, or closer and moving along with the pointer.
  const fit = stageWidth > 0 ? stageWidth / width : 1
  const zoomed = zoomPicked ?? fit < readable
  const scale = zoomed ? Math.max(fit * 1.6, 0.8) : fit
  const view = { width: fit * width, height: fit * height }
  const aim = focusAt(replay, time) ?? { x: width / 2, y: 0 }
  const shift = (size: number, full: number, at: number) => Math.min(0, Math.max(size - full * scale, size / 2 - at * scale))
  const pointer = pointerAt(replay, time)

  const since = step ? time - step.at : Infinity
  const click = step?.kind === "click" && since < clickSeconds ? pointOf(step) : undefined
  // Once a new screen is there, the place belongs to the old one.
  const marked = step && frame && frame.at <= step.at && time <= endOfStep(step) + markSeconds ? step.target : undefined
  const pressed = step?.kind === "key" && since < markSeconds ? step.keys : undefined

  const open = points.filter((point) => !checked.includes(point.id))
  const current = points.find((point) => point.id === (gap ? gapId(gap) : step?.id))
  // Inside a gap, steps are only what the agent's log says.
  const claimed = gap ? replay.steps.filter((item) => item.at >= gap.from && item.at <= Math.min(gap.to, duration) && gapAt(replay, item.at) === gap) : []
  const missing = replay.gaps.reduce((sum, item) => sum + item.to - item.from, 0)

  const go = (to: number) => setTime(Math.min(duration, Math.max(0, to)))
  const stops = [...new Set([0, ...replay.steps.map((item) => item.at), ...replay.gaps.map((item) => item.from)])].sort((a, b) => a - b)
  // While it plays, going back has to get past the step that just started.
  const earlier = stops.findLast((at) => at < time - (running ? 0.6 : 0.001))
  const later = stops.find((at) => at > time + 0.001)
  const toggle = () => {
    if (ended) go(0)
    setPlaying(ended || !playing)
  }

  const nameAt = (at: number) => {
    const missingThere = gapAt(replay, at)
    const there = stepAt(replay, at)
    return missingThere ? "No recording" : there ? describeStep(there) : "Start"
  }
  const percent = (at: number) => `${(at / duration) * 100}%`

  const note = gap
    ? null
    : step?.kind === "type" && typedState(step) === "hidden"
      ? "What was typed is hidden."
      : step && resultOf(step, replay) === "unrecorded"
        ? "The recording stops before a result shows."
        : null

  return (
    <section
      aria-labelledby={headingId}
      data-slot="screen-replay"
      data-playing={running || undefined}
      className={cn("@container relative rounded-2xl border bg-card text-sm text-card-foreground shadow-xs", className)}
      {...props}
    >
      <header className="flex flex-wrap items-baseline gap-x-4 px-4.5 pt-3.5 pb-3 tabular-nums">
        <h3 id={headingId} className="min-w-0 flex-1 basis-56 text-base/6 font-semibold tracking-tight">
          {title}
        </h3>
        <p className="text-[0.8125rem]/5 text-muted-foreground">
          {replay.steps.length} {replay.steps.length === 1 ? "action" : "actions"} in {formatLength(duration)}
          {missing > 0 && <span className="text-attention">, {formatLength(missing)} not recorded</span>}
        </p>
      </header>

      <div className="border-y bg-muted">
        <div className="flex h-8 items-center gap-3 px-4.5 text-xs text-muted-foreground">
          <span className="min-w-0 flex-1 truncate">{gap ? "Address not recorded" : (frame?.address ?? "Address not recorded")}</span>
          <span className="shrink-0">Recording</span>
        </div>
        <div
          ref={stage}
          data-slot="screen-replay-stage"
          className="relative overflow-hidden border-t bg-white"
          style={{ aspectRatio: `${width} / ${height}` }}
        >
          <div
            aria-hidden
            inert
            className={cn("absolute top-0 left-0 origin-top-left motion-reduce:transition-none", zoomed && "transition-transform duration-500 ease-out", gap && "invisible")}
            style={{ width, height, transform: `translate(${shift(view.width, width, aim.x)}px, ${shift(view.height, height, aim.y)}px) scale(${scale})` }}
          >
            {!gap && (
              <>
                <div className="absolute inset-0 *:block *:size-full">{frame?.content}</div>
                {typedAt(replay, time).map((field) => (
                  <Typed key={field.id} {...field} />
                ))}
              </>
            )}
            {marked && (
              <span
                className="absolute rounded-[6px] outline-2 outline-neutral-900"
                style={{ left: marked.x - 3, top: marked.y - 3, width: marked.width + 6, height: marked.height + 6, boxShadow: "0 0 0 5px rgb(255 255 255 / 0.85)" }}
              />
            )}
            {click && (
              <span
                data-slot="screen-replay-click"
                className="absolute size-14 rounded-full border-2 border-neutral-900 bg-neutral-900/15 ring-2 ring-white"
                style={{
                  left: click.x - 28,
                  top: click.y - 28,
                  opacity: 1 - since / clickSeconds,
                  transform: `scale(${(0.45 + (since / clickSeconds) * 0.75) / Math.min(1, scale)})`,
                }}
              />
            )}
            {pointer && (
              <svg
                viewBox="0 0 24 24"
                className="absolute size-6 origin-top-left fill-neutral-900 stroke-white stroke-[1.5] drop-shadow-sm"
                // Stays the same size, however small the screen is shown.
                style={{ left: pointer.x, top: pointer.y, transform: `scale(${1 / Math.min(1, scale)}) translate(-3px, -2px)` }}
              >
                <path d="M4 2.5v16.2l4.3-3.9 2.7 6.2 3-1.3-2.7-6.1h5.9z" strokeLinejoin="round" />
              </svg>
            )}
          </div>

          {gap && (
            <div data-slot="screen-replay-gap" className="absolute inset-0 flex items-center justify-center bg-card p-4 text-card-foreground">
              <div aria-hidden className={cn(stripes, "absolute inset-0 text-attention/12")} />
              <div className="relative flex max-w-90 flex-col items-center rounded-xl bg-card px-5 py-3.5 text-center text-[0.8125rem]/5 text-pretty">
                <VideoOff aria-hidden className="mb-1.5 size-4.5 stroke-[1.75] text-attention @max-md:hidden" />
                <p className="font-medium text-attention">No recording for {formatLength(gap.to - gap.from)}</p>
                <p className="text-muted-foreground">{gap.reason ?? "Nobody recorded why."}</p>
              </div>
            </div>
          )}
          {(pressed || skipped) && !gap && (
            <span
              aria-hidden
              className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-lg bg-neutral-900/90 px-3 py-1.5 text-[0.8125rem]/5 font-medium whitespace-nowrap text-white tabular-nums"
            >
              {pressed ?? `Skipping ${formatLength(skipped!.to - skipped!.from)} of waiting`}
            </span>
          )}
        </div>
      </div>

      {/* The controls come first, so they stay in place while the text below them changes. */}
      <div className="px-4.5 pt-1.5">
        <div
          className="relative h-9"
          onPointerMove={(event) => {
            const box = event.currentTarget.getBoundingClientRect()
            if (event.pointerType === "touch" || !box.width) return
            setPointed(Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)) * duration)
          }}
          onPointerLeave={() => setPointed(null)}
        >
          <input
            type="range"
            aria-label="Position in the recording"
            aria-valuetext={`${formatClock(time)} of ${formatClock(duration)}, ${nameAt(time)}`}
            min={0}
            max={duration}
            step="any"
            value={time}
            onChange={(event) => go(Number(event.target.value))}
            onPointerDown={() => setHeld(true)}
            onPointerUp={() => setHeld(false)}
            onPointerCancel={() => setHeld(false)}
            onBlur={() => setHeld(false)}
            onKeyDown={(event) => {
              const to: Record<string, number | undefined> = {
                ArrowLeft: time - 1,
                ArrowDown: time - 1,
                ArrowRight: time + 1,
                ArrowUp: time + 1,
                PageDown: earlier ?? 0,
                PageUp: later ?? duration,
              }
              if (event.key === " ") toggle()
              else if (to[event.key] !== undefined) go(to[event.key]!)
              else return
              event.preventDefault()
            }}
            // Wider by half a handle on both sides, so the handle's middle matches the line that is drawn below.
            className="peer absolute inset-y-0 -left-2 z-10 w-[calc(100%+1rem)] cursor-pointer touch-pan-y appearance-none opacity-0 [&::-moz-range-thumb]:size-4 [&::-moz-range-thumb]:border-0 [&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none"
          />
          <div aria-hidden className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-foreground/10">
            <div className="absolute inset-y-0 left-0 bg-foreground/35" style={{ width: percent(time) }} />
            {replay.steps.map((item) => (
              <span
                key={item.id}
                className="absolute inset-y-0 min-w-0.5 bg-foreground/60"
                style={{ left: percent(item.at), width: percent(endOfStep(item) - item.at) }}
              />
            ))}
            {replay.gaps.map((item) => (
              <span key={item.from} className="absolute inset-y-0 bg-card" style={{ left: percent(item.from), width: percent(item.to - item.from) }}>
                <span className={cn(stripes, "absolute inset-0 text-attention")} />
              </span>
            ))}
          </div>
          {points.map((point) => (
            <span
              key={point.id}
              aria-hidden
              className={cn(
                "absolute top-1 size-2 -translate-x-1/2 rounded-full transition-colors",
                checked.includes(point.id) ? "bg-muted-foreground/50" : "bg-attention"
              )}
              style={{ left: percent(point.at) }}
            />
          ))}
          <span
            aria-hidden
            className="absolute top-1/2 h-5 w-1.5 -translate-1/2 rounded-full bg-foreground ring-2 ring-card peer-focus-visible:outline-2 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-ring"
            style={{ left: percent(time) }}
          />
          {pointed !== null && !held && (
            <span
              aria-hidden
              className="pointer-events-none absolute bottom-full z-20 max-w-64 truncate rounded-lg bg-primary px-2.5 py-1 text-xs/5 text-primary-foreground tabular-nums"
              // Slides along with the pointer, so it never sticks out on either side.
              style={{ left: percent(pointed), transform: `translateX(-${percent(pointed)})` }}
            >
              {formatClock(pointed)} {nameAt(pointed)}
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1 px-3 pb-3">
        <button
          type="button"
          aria-label={running || (playing && held) ? "Pause" : ended ? "Play again" : "Play"}
          onClick={toggle}
          className={cn(control, "mr-1 ml-1.5 bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground hover:opacity-90 [&_svg]:fill-current")}
        >
          {playing && !ended ? <Pause /> : ended ? <RotateCcw className="fill-none!" /> : <Play />}
        </button>
        <button type="button" aria-label="Previous action" disabled={earlier === undefined} onClick={() => go(earlier ?? 0)} className={control}>
          <ChevronFirst />
        </button>
        <button type="button" aria-label={later === undefined ? "Go to the end" : "Next action"} disabled={ended} onClick={() => go(later ?? duration)} className={control}>
          <ChevronLast />
        </button>
        <span className="ml-1.5 text-[0.8125rem] whitespace-nowrap text-muted-foreground tabular-nums">
          <span className="font-medium text-foreground">{formatClock(time)}</span> / {formatClock(duration)}
        </span>
        <button
          type="button"
          aria-label={`Speed: ${speed} times`}
          onClick={() => setSpeed(speeds[(speeds.indexOf(speed) + 1) % speeds.length]!)}
          className={cn(control, "ml-auto tabular-nums")}
        >
          {speed}×
        </button>
        <button type="button" aria-label="Zoom in and follow the pointer" aria-pressed={zoomed} onClick={() => setZoomPicked(!zoomed)} className={control}>
          {zoomed ? <ZoomOut /> : <ZoomIn />}
        </button>
      </div>

      <div className="flex min-h-17 flex-wrap items-start gap-x-4 gap-y-2 border-t px-4.5 py-3.5 text-[0.8125rem]/5">
        <div className="min-w-0 flex-1 basis-60 text-pretty">
          {gap ? (
            <>
              <p className="text-sm/5 font-medium">{claimed.length > 0 ? "Only in the agent’s log" : "Nothing is known about this time"}</p>
              <p className={flagged}>
                {claimed.length > 0
                  ? `${claimed.map(describeStep).join(". ")}. The recording can’t confirm it.`
                  : "The agent’s log has no actions here either."}
              </p>
            </>
          ) : (
            <>
              <p className="text-sm/5 font-medium break-words">{step ? describeStep(step) : "Before the first action"}</p>
              {note && <p className="text-muted-foreground">{note}</p>}
              {current?.reasons
                .filter((reason) => reason !== note)
                .map((reason) => (
                  <p key={reason} className={checked.includes(current.id) ? "text-muted-foreground" : flagged}>
                    {reason.startsWith(unchecked) ? (
                      <>
                        <span className="font-medium">{unchecked}</span>
                        {reason.slice(unchecked.length)}
                      </>
                    ) : (
                      reason
                    )}
                  </p>
                ))}
            </>
          )}
        </div>
        {current && onCheckedChange && (
          <button
            type="button"
            aria-pressed={checked.includes(current.id)}
            onClick={() => onCheckedChange(checked.includes(current.id) ? checked.filter((id) => id !== current.id) : [...checked, current.id])}
            className={cn(
              "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-3 font-medium transition-[transform,background-color] hover:bg-muted active:scale-97 motion-reduce:transition-none",
              focus,
              checked.includes(current.id) ? "border-transparent text-muted-foreground" : "bg-background shadow-xs"
            )}
          >
            {checked.includes(current.id) && <Check aria-hidden className="size-3.5 text-success" />}
            {checked.includes(current.id) ? "Checked" : "Mark as checked"}
          </button>
        )}
      </div>

      {points.length > 0 && (
        <div role="group" aria-label="Moments to check" className="border-t px-4.5 py-3.5">
          <p className={cn("text-[0.8125rem]/5 font-medium tabular-nums", open.length > 0 ? "text-attention" : "text-muted-foreground")}>
            {open.length === 0 ? "You checked every marked moment" : `${open.length} ${open.length === 1 ? "moment" : "moments"} to check`}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {points.map((point) => {
              const done = checked.includes(point.id)
              return (
                <button
                  key={point.id}
                  type="button"
                  aria-current={current === point || undefined}
                  onClick={() => go(point.at)}
                  className={cn(
                    "inline-flex min-h-8 max-w-full items-center gap-2 rounded-lg border px-2.5 py-1 text-left text-[0.8125rem]/5 transition-colors hover:bg-muted motion-reduce:transition-none",
                    focus,
                    current === point && "border-foreground/50 bg-muted",
                    done && "text-muted-foreground"
                  )}
                >
                  {done ? <Check aria-hidden className="size-3.5 shrink-0 text-success" /> : <span aria-hidden className="size-2 shrink-0 rounded-full bg-attention" />}
                  <span className="min-w-0 truncate">{point.label}</span>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{formatClock(point.at)}</span>
                  {done && <span className="sr-only">, checked</span>}
                </button>
              )
            })}
          </div>
        </div>
      )}
      <div role="status" className="sr-only">
        {!running && !held && `${formatClock(time)}. ${nameAt(time)}. ${gap ? "" : (current?.reasons.join(" ") ?? "")}`}
      </div>
    </section>
  )
}
