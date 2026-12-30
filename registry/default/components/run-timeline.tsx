"use client"

import * as React from "react"
import { Check, CircleStop, LoaderCircle, TriangleAlert, X } from "lucide-react"

import {
  alongside,
  arrangeRows,
  axisSpan,
  axisTicks,
  findHoldUp,
  isCostMissing,
  isSlow,
  readCosts,
  readTimeline,
  secondsOf,
  summarizeTime,
  workingAt,
  type DateValue,
  type PlacedStep,
  type Timeline,
  type TimelineStep,
} from "@/registry/default/lib/run-timeline"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

const stripes = "bg-[repeating-linear-gradient(135deg,currentColor_0_2px,transparent_2px_5px)]"
const focus = "focus-visible:outline-2 focus-visible:outline-ring"
// Bars grow in a straight line, and only change rows with a bounce.
const moving = "transition-[left,width,top,opacity] [transition-duration:200ms,200ms,400ms,200ms] [transition-timing-function:linear,linear,var(--ease-spring),ease] motion-reduce:transition-none"
const rowHeight = 42

/** 87 becomes "1 min 27s". */
function duration(seconds: number) {
  if (seconds > 0 && seconds < 1) return "<1s"
  const total = Math.round(seconds)
  const [h, min, s] = [Math.floor(total / 3600), Math.floor((total % 3600) / 60), total % 60]
  if (h > 0) return min > 0 ? `${h} hr ${min} min` : `${h} hr`
  if (min > 0) return s > 0 ? `${min} min ${s}s` : `${min} min`
  return `${s}s`
}

/** 87 becomes "1:27". */
function clock(seconds: number) {
  const total = Math.floor(seconds + 1e-6)
  const s = String(total % 60).padStart(2, "0")
  const min = Math.floor(total / 60)
  return min < 60 ? `${min}:${s}` : `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}:${s}`
}

function costFormat(currency: string) {
  const format = new Intl.NumberFormat("en", { style: "currency", currency })
  const smallest = 1 / 10 ** (format.resolvedOptions().maximumFractionDigits ?? 2)
  // Less than a cent is not free, so it doesn't show as $0.00.
  return (cost: number) => (cost > 0 && cost < smallest ? `<${format.format(smallest)}` : format.format(cost))
}

const quoted = (steps: TimelineStep[]) => new Intl.ListFormat("en").format(steps.map((step) => `“${step.label}”`))
const plural = (count: number, one: string) => `${count} ${one}${count === 1 ? "" : "s"}`

/** Something about the step was never reported. */
const isIncomplete = (item: PlacedStep, running: boolean) => item.end === "unknown" || isCostMissing(item.step, running)

/** The time next to a label. */
const shortTime = (item: PlacedStep) => (item.end === "unknown" ? "no end" : item.to - item.from < 1 ? "<1s" : clock(item.to - item.from))

/** Redraws while the run goes on. A time from outside wins, and then nothing ticks in here. */
function useNow(given: DateValue | undefined, running: boolean) {
  const [now, setNow] = React.useState(() => Date.now())
  const ticking = running && given === undefined
  React.useEffect(() => {
    if (!ticking) return
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), calm ? 1000 : 200)
    return () => clearInterval(timer)
  }, [ticking])
  return given ?? now
}

function useWidth(ref: React.RefObject<HTMLElement | null>) {
  const [width, setWidth] = React.useState(640)
  React.useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const measure = () => element.clientWidth > 0 && setWidth(element.clientWidth)
    measure()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])
  // Without this, everything would slide in from the guessed width.
  const [ready, setReady] = React.useState(false)
  React.useEffect(() => {
    const timer = setTimeout(() => {
      // Reading the size applies the measured width first, while nothing moves yet.
      ref.current?.getBoundingClientRect()
      setReady(true)
    }, 50)
    return () => clearTimeout(timer)
  }, [ref])
  return { width, ready }
}

type BarProps = {
  item: PlacedStep
  running: boolean
  /** Pixels. The label can start further left than the bar, so it doesn't run out of the axis. */
  left: number
  width: number
  top: number
  /** Pixels for one second. */
  scale: number
  faded: boolean
  selected: boolean
  detailId: string
  text: string
  onSelect: () => void
}

function Bar({ item, running, left, width, top, scale, faded, selected, detailId, text, onSelect }: BarProps) {
  const { step, end } = item
  const failed = step.status === "failed"
  const person = step.kind === "person"
  const length = Math.max((item.to - item.from) * scale, 4)
  const start = item.from * scale - left
  const usual = isSlow(item) ? step.usualSeconds! * scale : null
  const missing = isIncomplete(item, running)

  return (
    <li className={cn("absolute", moving, faded && "opacity-25")} style={{ left, width, top }}>
      <button
        type="button"
        aria-label={text}
        aria-expanded={selected}
        aria-controls={selected ? detailId : undefined}
        data-slot="run-timeline-step"
        data-status={step.status}
        data-end={end}
        onClick={onSelect}
        className={cn("group block w-full animate-agent-in rounded-md pt-1 pb-2 text-left motion-reduce:animate-none", focus)}
      >
        <span className="flex items-center gap-1 text-xs/4 whitespace-nowrap">
          {failed && <X aria-hidden className="size-3 shrink-0 stroke-[2.5]" />}
          <span className={cn("truncate font-medium", selected && "underline decoration-muted-foreground/60 underline-offset-3")}>{step.label}</span>
          <span className={cn("shrink-0 tabular-nums", end === "unknown" ? "text-attention" : "text-muted-foreground")}>{shortTime(item)}</span>
          {missing && end !== "unknown" && <span className="shrink-0 text-attention">no cost</span>}
        </span>
        <span aria-hidden className="relative mt-1 block h-2.5">
          <span
            className={cn(
              "absolute inset-y-0 overflow-hidden rounded-[3px] transition-[left,width] duration-200 ease-linear motion-reduce:transition-none",
              end === "unknown"
                ? cn(stripes, "text-attention/70 mask-r-from-40% mask-r-to-100%")
                : person
                  ? cn("border border-dashed", end === "running" ? "border-attention bg-attention-soft" : "border-foreground/40")
                  : failed
                    ? "border-[1.5px] border-foreground"
                    : end === "running"
                      ? "animate-agent-shine bg-foreground/15 bg-[linear-gradient(90deg,transparent_35%,var(--muted-foreground)_50%,transparent_65%)] bg-[length:250%_100%] motion-reduce:animate-none"
                      : "bg-foreground/20",
              !selected && end !== "unknown" && "group-hover:brightness-90 dark:group-hover:brightness-125"
            )}
            style={{ left: start, width: length }}
          >
            {/* The part that took longer than usual. */}
            {usual !== null && <span className="absolute inset-y-0 right-0 bg-foreground/75" style={{ left: usual }} />}
            {item.retries.map((time) => (
              <span key={time} className="absolute inset-y-0 w-[3px] bg-card" style={{ left: (time - item.from) * scale }} />
            ))}
          </span>
          {end === "unknown" && <span className="absolute inset-y-0 w-0.5 rounded-full bg-attention" style={{ left: start }} />}
          {selected && <span className="absolute -inset-y-[3px] rounded-[5px] ring-[1.5px] ring-foreground" style={{ left: start - 3, width: length + 6 }} />}
        </span>
      </button>
    </li>
  )
}

function Fact({ label, unknown, children }: { label: string; unknown?: boolean; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 py-0.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn("tabular-nums", unknown && "text-attention")}>{children}</dd>
    </div>
  )
}

type DetailProps = {
  id: string
  item: PlacedStep
  timeline: Timeline
  heldUp: boolean
  show: (cost: number) => string
  timeZone?: string
  onClose: () => void
}

function Detail({ id, item, timeline, heldUp, show, timeZone, onClose }: DetailProps) {
  const { step, end } = item
  const root = React.useRef<HTMLElement>(null)
  const others = alongside(timeline, item)
  const maybe = timeline.placed.filter((other) => other !== item && other.end === "unknown" && other.from < item.to && item.from < other.to).map((other) => other.step)
  const before = step.after?.map((stepId) => timeline.placed.find((other) => other.step.id === stepId)?.step).filter((other) => other !== undefined) ?? []
  const costMissing = isCostMissing(step, timeline.running)
  const seconds = secondsOf(item)
  const time = new Intl.DateTimeFormat("en-GB", { timeStyle: "medium", timeZone }).format(timeline.zero + item.from * 1000)

  // On a phone, the details can open below the screen.
  React.useEffect(() => {
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    root.current?.scrollIntoView?.({ block: "nearest", behavior: still ? "auto" : "smooth" })
  }, [])

  return (
    <section ref={root} id={id} aria-label={step.label} className="scroll-mb-4 animate-agent-in border-t px-4.5 pt-3.5 pb-4 text-[0.8125rem]/5 motion-reduce:animate-none">
      <div className="mb-2 flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h4 className="text-sm font-semibold">{step.label}</h4>
          {step.detail && (
            <p className="text-pretty text-muted-foreground">
              {step.status === "failed" && <span className="font-medium text-foreground">Failed. </span>}
              {step.detail}
            </p>
          )}
        </div>
        <button
          type="button"
          aria-label="Close details"
          onClick={onClose}
          className={cn("-mt-1 -mr-1.5 flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground", focus)}
        >
          <X aria-hidden className="size-4 stroke-[1.75]" />
        </button>
      </div>
      <dl>
        <Fact label="Started">
          {clock(item.from)} into the run, at {time}
        </Fact>
        {end === "unknown" ? (
          <Fact label="Ended" unknown>
            Not reported. {item.to > item.from ? `Some time between ${clock(item.from)} and ${clock(item.to)}, if it ended at all.` : "Nobody knows if it ended."}
          </Fact>
        ) : (
          <Fact label={end === "running" ? "So far" : "Took"}>
            {duration(seconds!)}
            {step.usualSeconds !== undefined && <span className="text-muted-foreground">, usually about {duration(step.usualSeconds)}</span>}
          </Fact>
        )}
        {item.retries.length > 0 && <Fact label="Tries">{item.retries.length + 1}</Fact>}
        {before.length > 0 && <Fact label="Waited for">{quoted(before)}</Fact>}
        {end !== "unknown" && (
          <Fact label="Same time">
            {others.length > 0 ? quoted(others.map((other) => other.step)) : maybe.length > 0 ? "Nothing else for certain" : "Nothing else ran"}
            {maybe.length > 0 && <span className="text-foreground">. Maybe also {quoted(maybe)}, which never reported an end.</span>}
          </Fact>
        )}
        {step.kind !== "person" && (
          <Fact label="Cost" unknown={costMissing}>
            {step.cost !== undefined && !costMissing
              ? `${show(step.cost)}${end === "running" ? " so far" : ""}`
              : costMissing
                ? "Not reported, so it is missing from the total"
                : "Not known yet"}
          </Fact>
        )}
      </dl>
      {heldUp && <p className="mt-2 text-muted-foreground">The run had to wait for this step. If it is faster, the run can be faster.</p>}
    </section>
  )
}

export type RunTimelineState = "running" | "done" | "failed" | "stopped"
type View = "held" | "slow" | "failed" | "missing"

export type RunTimelineProps = Omit<React.ComponentProps<"section">, "children" | "title"> & {
  /** Every step that has started. Steps that have not started yet don't belong here. */
  steps: TimelineStep[]
  state: RunTimelineState
  startedAt?: DateValue
  /** When the run was over. Without it, a finished run took "at least" as long as its steps show. */
  endedAt?: DateValue
  /** The time on your server, if the browser's clock can't be trusted. You then have to update it yourself. */
  now?: DateValue
  currency?: string
  /** Such as "Europe/Berlin". Defaults to the time zone of the person looking. */
  timeZone?: string
}

/** One run on a time axis: what ran at the same time, what was slow, what failed, what it cost, and what was never reported. */
export function RunTimeline({ steps, state, startedAt, endedAt, now: givenNow, currency = "USD", timeZone, className, ...props }: RunTimelineProps) {
  const baseId = React.useId()
  const root = React.useRef<HTMLElement>(null)
  const plot = React.useRef<HTMLDivElement>(null)
  const running = state === "running"
  const now = useNow(givenNow, running)
  const { width, ready } = useWidth(plot)
  const [selectedId, setSelectedId] = React.useState<string | null>(null)
  const [picked, setPicked] = React.useState<View | null>(null)
  const [pointer, setPointer] = React.useState<number | null>(null)
  const show = React.useMemo(() => costFormat(currency), [currency])

  const timeline = readTimeline(steps, { running, startedAt, endedAt, now })
  const { placed, unplaced, seconds } = timeline
  const span = axisSpan(seconds, running)
  const scale = width / span
  const costs = readCosts(timeline)
  const time = summarizeTime(timeline)
  const holdUp = findHoldUp(timeline)
  const selected = placed.find((item) => item.step.id === selectedId)
  const highest = Math.max(costs.total, 1e-9)

  const views: Record<View, { label: string; ids: string[]; alert?: boolean }> = {
    held: { label: "Held it up", ids: holdUp?.ids ?? [] },
    slow: { label: "Slow", ids: placed.filter(isSlow).map((item) => item.step.id) },
    failed: { label: "Failed", ids: steps.filter((step) => step.status === "failed").map((step) => step.id) },
    missing: {
      label: "Not reported",
      ids: [...placed.filter((item) => isIncomplete(item, running)).map((item) => item.step.id), ...unplaced.map((step) => step.id)],
      alert: true,
    },
  }
  const shownViews = (Object.keys(views) as View[]).filter((key) => views[key].ids.length > 0)
  const view = picked && shownViews.includes(picked) ? picked : null

  // Rows only stay put while the run goes on. Once it is over, everything is packed again.
  const rowsBefore = React.useRef(new Map<string, number>())
  const lanes = [...new Set(placed.map((item) => item.step.lane))].map((name) => {
    const items = placed.filter((item) => item.step.lane === name)
    const arranged = arrangeRows(
      items.map((item) => ({
        id: item.step.id,
        from: item.from * scale,
        to: item.to * scale,
        // Wide enough for the text at 12px, with room for the time and the notes behind it.
        labelWidth: Math.min(
          width,
          item.step.label.length * 6.7 + 40 + (item.step.status === "failed" ? 16 : 0) + (item.end !== "unknown" && isIncomplete(item, running) ? 50 : 0)
        ),
      })),
      width,
      running ? rowsBefore.current : undefined
    )
    return { name, items, ...arranged }
  })
  React.useLayoutEffect(() => {
    rowsBefore.current = new Map(lanes.flatMap((lane) => [...lane.places].map(([id, place]) => [id, place.row] as const)))
  })

  const describe = (item: PlacedStep) =>
    [
      item.step.label,
      item.step.status === "failed" && "failed",
      `started at ${clock(item.from)}`,
      item.end === "unknown" ? "end not reported" : `${item.end === "running" ? "running for" : "took"} ${duration(item.to - item.from)}`,
      isSlow(item) && "slower than usual",
      isCostMissing(item.step, running) && "cost not reported",
    ]
      .filter(Boolean)
      .join(", ")

  const atLeast = timeline.endKnown ? "" : "at least "
  const title = {
    running: `Running for ${duration(Math.floor(seconds))}`,
    done: `Finished in ${atLeast}${duration(seconds)}`,
    failed: `Failed after ${atLeast}${duration(seconds)}`,
    stopped: `Stopped after ${atLeast}${duration(seconds)}`,
  }[state]
  const icon = {
    running: <LoaderCircle className="animate-spin motion-reduce:animate-none" />,
    done: <Check />,
    failed: <TriangleAlert />,
    stopped: <CircleStop />,
  }[state]

  const pointed = pointer !== null && pointer <= seconds ? pointer : null
  const costAt = (second: number) => costs.points.findLast((point) => point.at <= second)?.total ?? 0
  const percent = (part: number, whole: number) => (part / whole) * 100
  const line = [...costs.points.map(({ at, total }) => `H${percent(at, span)} V${100 - percent(total, highest)}`), "H100"].join(" ")

  const close = () => {
    setSelectedId(null)
    root.current?.focus()
  }

  return (
    <section
      ref={root}
      aria-label="Run timeline"
      tabIndex={-1}
      data-slot="run-timeline"
      data-state={state}
      className={cn("@container relative rounded-2xl border bg-card text-sm text-card-foreground shadow-xs outline-none", !ready && "**:transition-none!", className)}
      {...props}
    >
      <header className="flex flex-wrap items-start gap-x-4 gap-y-1 px-4.5 pt-3.5">
        <div className="flex min-w-0 flex-1 basis-56 items-start gap-3">
          <span aria-hidden className="flex h-6 items-center text-muted-foreground [&_svg]:size-4">
            {icon}
          </span>
          <div className="min-w-0">
            <h3 className="text-base/6 font-semibold tracking-tight tabular-nums">{title}</h3>
            <p className="text-[0.8125rem]/5 text-pretty text-muted-foreground tabular-nums">
              {time.most > 1
                ? time.complete
                  ? `${duration(Math.floor(time.work))} of work, with up to ${time.most} steps at once.`
                  : `At least ${duration(Math.floor(time.work))} of work, with ${time.most} or more steps at once.`
                : placed.length > 0
                  ? "One step at a time."
                  : running
                    ? "No step has started yet."
                    : "No step was reported."}
            </p>
          </div>
        </div>
        {steps.length > 0 && (
          <div className="text-right tabular-nums @max-md:pl-7 @max-md:text-left">
            <div className="text-base/6 font-semibold tracking-tight">
              {costs.reported ? (
                <>
                  {costs.missing.length > 0 && "At least "}
                  {show(costs.total)}
                </>
              ) : (
                <span className={costs.missing.length > 0 ? "text-attention" : "text-muted-foreground"}>
                  {costs.missing.length > 0 ? "Cost not reported" : "No cost yet"}
                </span>
              )}
            </div>
            {costs.reported && costs.missing.length > 0 && (
              <div className="text-[0.8125rem]/5 text-attention">{plural(costs.missing.length, "cost")} missing</div>
            )}
          </div>
        )}
      </header>

      {shownViews.length > 0 && (
        <div role="group" aria-label="Highlight steps" className="mt-3 flex flex-wrap gap-1.5 px-4.5">
          {shownViews.map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={view === key}
              onClick={() => setPicked(view === key ? null : key)}
              className={cn(
                "inline-flex h-7 animate-agent-in items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors motion-reduce:animate-none",
                focus,
                view === key
                  ? "border-primary bg-primary text-primary-foreground"
                  : views[key].alert
                    ? "border-transparent bg-attention-soft text-attention hover:border-attention/40"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              {views[key].label}
              <span className="tabular-nums opacity-70">{views[key].ids.length}</span>
            </button>
          ))}
        </div>
      )}
      {view === "held" && (
        <p className="mt-2 px-4.5 text-[0.8125rem]/5 text-pretty text-muted-foreground">
          The run had to wait for these. Making any other step faster would not have helped.
          {holdUp!.unsure.length > 0 && (
            <span className={flagged}> Not certain, because nobody knows when {quoted(holdUp!.unsure)} ended.</span>
          )}
        </p>
      )}

      <div
        className="relative mt-4 overflow-x-clip px-4.5 pb-4"
        onPointerMove={(event) => {
          const box = plot.current?.getBoundingClientRect()
          if (event.pointerType === "touch" || !box?.width) return
          const x = event.clientX - box.left
          setPointer(x >= 0 && x <= box.width ? (x / box.width) * span : null)
        }}
        onPointerLeave={() => setPointer(null)}
      >
        <div ref={plot} className="relative">
          <div aria-hidden className="relative h-6 text-[0.6875rem]/4 text-muted-foreground tabular-nums">
            {axisTicks(span, width).map((tick) => (
              <span
                key={tick}
                className={cn("absolute top-0 starting:opacity-0", moving, tick > 0 && "-translate-x-1/2", tick * scale > width - 16 && "-translate-x-full", pointed !== null && "opacity-0")}
                style={{ left: `${(tick / span) * 100}%` }}
              >
                {clock(tick)}
              </span>
            ))}
          </div>
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-5 bottom-0">
            {axisTicks(span, width).map((tick) => (
              <span key={tick} className={cn("absolute inset-y-0 border-l border-foreground/6 starting:opacity-0", moving)} style={{ left: `${(tick / span) * 100}%` }} />
            ))}
            {running && (
              <span className={cn("absolute inset-y-0 border-l border-foreground/50", moving)} style={{ left: `${(seconds / span) * 100}%` }}>
                <span className="absolute -top-0.5 -left-[3.5px] size-1.5 rounded-full bg-foreground" />
              </span>
            )}
          </div>

          {lanes.map((lane) => (
            <div key={lane.name ?? ""} className="relative border-t py-1.5 first-of-type:border-t-0">
              {lane.name && <div className="pt-1 pb-0.5 text-[0.6875rem]/4 text-muted-foreground">{lane.name}</div>}
              <ul
                aria-label={lane.name ?? "Steps"}
                className="relative transition-[height] duration-400 ease-spring motion-reduce:transition-none"
                style={{ height: lane.rows * rowHeight }}
              >
                {lane.items.map((item) => {
                  const { id } = item.step
                  const place = lane.places.get(id)!
                  return (
                    <Bar
                      key={id}
                      item={item}
                      running={running}
                      left={place.left}
                      width={place.right - place.left}
                      top={place.row * rowHeight}
                      scale={scale}
                      faded={view !== null && !views[view].ids.includes(id)}
                      selected={selectedId === id}
                      detailId={`${baseId}-detail`}
                      text={describe(item)}
                      onSelect={() => setSelectedId(selectedId === id ? null : id)}
                    />
                  )
                })}
              </ul>
            </div>
          ))}

          {costs.reported && (
            <div aria-hidden className="relative border-t pt-2.5">
              <div className="text-[0.6875rem]/4 text-muted-foreground">Cost so far</div>
              <div className="relative mt-1.5 h-10">
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="absolute inset-0 size-full overflow-visible transition-[clip-path] duration-200 ease-linear motion-reduce:transition-none"
                  // Ends at the present, and moves together with the line that shows it.
                  style={{ clipPath: `inset(-2px ${100 - percent(seconds, span)}% -2px 0)` }}
                >
                  <path d={`M0 100 ${line} V100 Z`} className="fill-foreground/6" />
                  <path d={`M0 100 ${line}`} vectorEffect="non-scaling-stroke" className="fill-none stroke-foreground/70 stroke-[1.5]" />
                </svg>
                {costs.missing.map(({ step, at }) => (
                  <span
                    key={step.id}
                    className={cn("absolute size-2 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-attention bg-card", moving)}
                    style={{ left: `${(at / span) * 100}%`, bottom: `${(costAt(at) / highest) * 100}%` }}
                  />
                ))}
              </div>
            </div>
          )}

          {pointed !== null && (
            <div aria-hidden className="pointer-events-none absolute inset-y-0" style={{ left: `${(pointed / span) * 100}%` }}>
              <span className="absolute inset-y-0 top-5 border-l border-foreground" />
              <span
                className="absolute top-0 text-[0.6875rem]/4 font-medium whitespace-nowrap tabular-nums"
                style={{ transform: `translateX(-${(pointed / span) * 100}%)` }}
              >
                {clock(pointed)}
                <span className="font-normal text-muted-foreground">
                  {", "}
                  {workingAt(timeline, pointed)}
                  {placed.some((item) => item.end === "unknown" && item.from <= pointed && pointed < item.to) && " or more"} at once
                  {costs.reported && `, ${costs.missing.some((item) => item.at <= pointed) ? "at least " : ""}${show(costAt(pointed))} by then`}
                </span>
              </span>
            </div>
          )}
        </div>

        {(views.slow.ids.length > 0 || placed.some((item) => item.end === "unknown" || item.retries.length > 0) || costs.missing.length > 0) && (
          <ul aria-hidden className="mt-3 flex flex-wrap gap-x-4 gap-y-0.5 text-xs/5 text-muted-foreground">
            {views.slow.ids.length > 0 && (
              <li className="flex items-center gap-1.5">
                <span className="h-2 w-3.5 rounded-xs bg-foreground/75" />
                Longer than usual
              </li>
            )}
            {placed.some((item) => item.retries.length > 0) && (
              <li className="flex items-center gap-1.5">
                <span className="flex gap-[3px] *:h-2 *:w-1.5 *:bg-foreground/20">
                  <span className="rounded-l-xs" />
                  <span className="rounded-r-xs" />
                </span>
                Tried again
              </li>
            )}
            {placed.some((item) => item.end === "unknown") && (
              <li className="flex items-center gap-1.5">
                <span className={cn(stripes, "h-2 w-3.5 rounded-xs text-attention/70")} />
                Never said when it ended
              </li>
            )}
            {costs.reported && costs.missing.length > 0 && (
              <li className="flex items-center gap-1.5">
                <span className="size-2 rounded-full border-2 border-attention" />
                Cost missing from here on
              </li>
            )}
          </ul>
        )}
      </div>

      {unplaced.length > 0 && (
        <p className={cn("border-t px-4.5 py-3 text-[0.8125rem]/5 text-pretty", flagged)}>
          Not on the timeline, because nobody reported when {unplaced.length === 1 ? "it" : "they"} started: {quoted(unplaced)}.
        </p>
      )}

      {selected && (
        <Detail
          key={selected.step.id}
          id={`${baseId}-detail`}
          item={selected}
          timeline={timeline}
          heldUp={holdUp?.ids.includes(selected.step.id) ?? false}
          show={show}
          timeZone={timeZone}
          onClose={close}
        />
      )}
      <div role="status" className="sr-only">
        {!running && `${title}. ${views.failed.ids.length} failed, ${views.missing.ids.length} not fully reported.`}
      </div>
    </section>
  )
}
