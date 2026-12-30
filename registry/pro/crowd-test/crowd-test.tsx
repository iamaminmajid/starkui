"use client"

import * as React from "react"
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Copy, Pause, Play, RotateCcw } from "lucide-react"

import {
  countCrowd,
  groupByKind,
  groupByReason,
  helpedShare,
  placeAt,
  readCrowd,
  reasonOf,
  type Crowd,
  type CrowdCustomer,
  type CrowdGroup,
  type CrowdPerson,
  type CrowdResult,
  type CrowdState,
  type CrowdStep,
} from "@/registry/pro/crowd-test/crowd"
import { drawFloor, drawPeople, paintScene, readPaints, type Paints, type People } from "@/registry/pro/crowd-test/crowd-paint"
import { CrowdWalk, drawnShare, fromScreen, mostWalkers, planFloor, toScreen, type Floor } from "@/registry/pro/crowd-test/crowd-walk"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

export type CrowdTestProps = Omit<React.ComponentProps<"section">, "title" | "children"> & {
  /** What was tested, such as "Order support, version 12". */
  title: string
  /** What a conversation goes through, in order. */
  steps: CrowdStep[]
  /** The results so far. Pass a longer list as more come in. */
  customers: CrowdCustomer[]
  /** More results are coming, so it waits at the end instead of stopping. */
  running?: boolean
  /** Open at the end, with everyone in their place, instead of playing from the start. */
  openAtEnd?: boolean
  /** The person read a conversation nobody checked. Store the result with who checked it. If it rejects, they can try again. */
  onJudge?: (id: string, result: Extract<CrowdResult, "helped" | "stuck">) => void | Promise<unknown>
  /** Runs these customers again. Give the new results a later `startedAt`, and they walk in once more. */
  onRerun?: (ids: string[]) => void | Promise<unknown>
}

type View =
  | { by: "reason"; name: string }
  | { by: "kind"; name: string }
  | { by: "step"; hall: number }
  | { by: "state"; state: CrowdState }
  | null

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
const button = cn(
  "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border bg-background px-3 text-[0.8125rem] font-medium shadow-xs transition-[transform,background-color,opacity] hover:bg-muted active:scale-97 disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none max-sm:h-11 [&_svg]:size-3.5 [&_svg]:stroke-[1.75]",
  focusRing
)
const iconButton = cn(
  "grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-35 max-sm:size-11 [&_svg]:size-4 [&_svg]:stroke-[1.75]",
  focusRing
)
const rowButton = cn("-mx-2.5 block w-[calc(100%+1.25rem)] rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-muted", focusRing)

const stateNames: Record<CrowdState, string> = {
  running: "Inside",
  helped: "Helped",
  stuck: "Stuck",
  "handed-over": "Handed over",
  unchecked: "Not checked",
}

const plural = (number: number, noun: string) => `${number.toLocaleString("en")} ${noun}${number === 1 ? "" : "s"}`
const clock = (seconds: number) => {
  const whole = Math.max(0, Math.floor(seconds))
  const minutes = `${Math.floor(whole / 60) % 60}`
  const rest = String(whole % 60).padStart(2, "0")
  return whole >= 3600 ? `${Math.floor(whole / 3600)}:${minutes.padStart(2, "0")}:${rest}` : `${minutes}:${rest}`
}
const isCalm = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true

/** A person seen from above, the same as in the station. */
function Figure({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className={cn("size-3.5 shrink-0 fill-current", className)}>
      <rect x="1" y="5.5" width="14" height="6.5" rx="3" opacity="0.5" />
      <circle cx="8" cy="8" r="4.2" />
    </svg>
  )
}

const figureColor: Record<CrowdState, string> = {
  running: "text-muted-foreground/60",
  helped: "text-muted-foreground/60",
  stuck: "text-foreground",
  "handed-over": "text-muted-foreground/60",
  unchecked: "text-attention",
}

type StageProps = {
  crowd: Crowd
  /** Seconds since the start of the run. The stage moves it on, others may set it. */
  time: React.RefObject<number>
  /** Changes when the time was set from outside. */
  jumps: number
  playing: boolean
  speed: number
  lit: ReadonlySet<string> | null
  marked: string | undefined
  onTime: (time: number) => void
  onPick: (id: string | undefined) => void
  label: string
  overlay: (floor: Floor) => React.ReactNode
}

function Stage({ crowd, time, jumps, playing, speed, lit, marked, onTime, onPick, label, overlay }: StageProps) {
  const frame = React.useRef<HTMLDivElement>(null)
  const canvas = React.useRef<HTMLCanvasElement>(null)
  const tag = React.useRef<HTMLDivElement>(null)
  const walk = React.useRef<CrowdWalk | null>(null)
  const [width, setWidth] = React.useState(0)
  const [hovered, setHovered] = React.useState<string>()

  React.useLayoutEffect(() => {
    const element = frame.current!
    const measure = () => setWidth(element.clientWidth)
    measure()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const steps = crowd.steps.length
  const upright = width < 600
  const height = upright ? Math.max(420, (steps + 1) * 118) : 440
  const biggestPile = React.useMemo(() => {
    const counts = countCrowd(crowd)
    // Rounded up, so people don't change their size with every new result.
    return Math.ceil((Math.max(20, counts.unchecked, ...counts.stuckAt) * drawnShare(crowd)) / 20) * 20
  }, [crowd])
  const floor = React.useMemo(
    () => planFloor({ width: Math.max(280, width), height, upright, steps, biggestPile }),
    [width, height, upright, steps, biggestPile]
  )

  React.useLayoutEffect(() => {
    if (walk.current) walk.current.floor = floor
    else walk.current = new CrowdWalk(floor)
    walk.current.jump(time.current)
  }, [floor, time])
  React.useLayoutEffect(() => walk.current?.load(crowd), [crowd])
  React.useLayoutEffect(() => walk.current?.jump(time.current), [jumps, time])

  const latest = React.useRef({ crowd, floor, playing, speed, lit, marked, onTime, hovered })
  const changed = React.useRef(true)
  React.useLayoutEffect(() => {
    latest.current = { crowd, floor, playing, speed, lit, marked, onTime, hovered }
    changed.current = true
  })

  React.useEffect(() => {
    const element = canvas.current!
    let visible = true
    let watcher: IntersectionObserver | undefined
    if (typeof IntersectionObserver !== "undefined") {
      watcher = new IntersectionObserver((entries) => (visible = entries.at(-1)!.isIntersecting))
      watcher.observe(element)
    }
    const calm = isCalm()
    const context = typeof CanvasRenderingContext2D === "undefined" ? null : element.getContext("2d")
    let drawn: { floor: Floor; look: string; ratio: number; paints: Paints; ground: HTMLCanvasElement | null; people: People | null } | undefined
    let last = performance.now()
    let told = 0
    let looked = 0
    let dim = 0
    let look = ""
    let request = requestAnimationFrame(function tick(now) {
      request = requestAnimationFrame(tick)
      // After a pause of the browser it goes on from where it was, instead of jumping ahead.
      const seconds = Math.min(0.05, Math.max(0, now - last) / 1000)
      last = now
      if (!visible) return
      const { crowd, floor, playing, speed, lit, marked, hovered, onTime } = latest.current
      const people = walk.current!

      if (playing) {
        // Slow enough to see people walk, fast enough to see the whole run in about a minute.
        const pace = Math.max(crowd.usualStop / 3, crowd.length / 60)
        time.current = Math.min(crowd.length, time.current + seconds * pace * speed)
        if (now - told > 200 || time.current >= crowd.length) {
          told = now
          onTime(time.current)
        }
      }
      if (calm) {
        if (playing || changed.current) people.jump(time.current)
      } else {
        // Smaller steps, so nobody walks through a wall when it plays fast.
        const parts = Math.ceil(speed)
        for (let part = 0; part < parts; part++) people.step(seconds / parts, time.current, speed)
      }
      if (!context) return

      if (now - looked > 400) {
        looked = now
        const style = getComputedStyle(element)
        look = ["--foreground", "--card", "--muted-foreground", "--attention"].map((name) => style.getPropertyValue(name)).join()
      }
      const ratio = Math.min(3, window.devicePixelRatio || 1)
      if (!drawn || drawn.floor !== floor || drawn.look !== look || drawn.ratio !== ratio) {
        const paints = readPaints(element)
        drawn = { floor, look, ratio, paints, ground: drawFloor(floor, paints, ratio), people: drawPeople(floor.size, paints, ratio) }
        const size = toScreen(floor, { a: floor.length, b: floor.breadth })
        element.width = Math.ceil(size.x * ratio)
        element.height = Math.ceil(size.y * ratio)
        changed.current = true
      }
      const nextDim = lit ? Math.min(1, dim + seconds * (calm ? 99 : 5)) : 0
      const moving = playing || people.walkers.some((walker) => walker.shown > 0 && (!walker.settled || walker.shown < 1))
      if (!moving && !changed.current && nextDim === dim) return
      dim = nextDim
      changed.current = false
      if (drawn.ground && drawn.people)
        paintScene(context, { walk: people, ground: drawn.ground, people: drawn.people, paints: drawn.paints, ratio, lit, dim, marked, sway: playing && !calm ? now / 1000 : 0 })

      const named = people.find(hovered ?? marked)
      if (tag.current) {
        const show = named !== undefined && named.shown > 0.2
        tag.current.style.opacity = show ? "1" : "0"
        if (show) {
          const { x, y } = toScreen(floor, named)
          const half = tag.current.offsetWidth / 2 + 4
          const right = element.clientWidth - half
          const top = y < 44 ? y + 16 : y - 16 - tag.current.offsetHeight
          tag.current.style.transform = `translate(${Math.round(Math.max(half, Math.min(right, x)) - half + 4)}px, ${Math.round(top)}px)`
        }
      }
    })
    return () => {
      cancelAnimationFrame(request)
      watcher?.disconnect()
    }
  }, [time])

  const pointAt = (event: React.PointerEvent | React.MouseEvent, reach: number) => {
    const box = canvas.current!.getBoundingClientRect()
    const point = fromScreen(floor, { x: event.clientX - box.left, y: event.clientY - box.top })
    return walk.current?.nearest(point, reach, (walker) => !lit || lit.has(walker.id))?.id
  }
  const named = crowd.people.find((person) => person.customer.id === (hovered ?? marked))

  return (
    <div ref={frame} data-slot="crowd-stage" className={cn("relative w-full", !upright && "pt-16")}>
      <div className="relative overflow-hidden" style={{ height }}>
        <canvas
          ref={canvas}
          role="img"
          aria-label={label}
          className={cn("absolute inset-0 size-full touch-pan-y", hovered && "cursor-pointer")}
          onPointerMove={(event) => event.pointerType !== "touch" && setHovered(pointAt(event, 14))}
          onPointerLeave={() => setHovered(undefined)}
          onClick={(event) => onPick(pointAt(event, 22))}
        />
        <div
          ref={tag}
          aria-hidden
          data-slot="crowd-tag"
          className="pointer-events-none absolute top-0 left-0 z-10 max-w-60 rounded-lg bg-primary px-2.5 py-1 text-xs/4.5 whitespace-nowrap text-primary-foreground opacity-0 shadow-lift"
        >
          {named && (
            <>
              <span className="font-medium">{named.customer.name}</span>
              {named.customer.goal && <span className="block truncate opacity-70">{named.customer.goal}</span>}
            </>
          )}
        </div>
      </div>
      {width > 0 && overlay(floor)}
    </div>
  )
}

/** When people got stuck, drawn behind the slider. */
const Moments = React.memo(function Moments({ crowd }: { crowd: Crowd }) {
  const bins = 90
  const counts = new Array<number>(bins).fill(0)
  for (const person of crowd.people) if (person.state === "stuck") counts[Math.min(bins - 1, Math.floor((person.end / (crowd.length || 1)) * bins))]!++
  const top = Math.max(1, ...counts)
  return (
    <svg aria-hidden viewBox={`0 0 ${bins} 20`} preserveAspectRatio="none" className="absolute inset-x-0 bottom-1/2 h-3.5 w-full fill-foreground/25">
      {counts.map((count, index) => count > 0 && <rect key={index} x={index + 0.15} width={0.7} y={20 - (count / top) * 20} height={(count / top) * 20} />)}
    </svg>
  )
})

function Share({ group, detail, onOpen }: { group: CrowdGroup; detail: string; onOpen: () => void }) {
  return (
    <li>
      <button type="button" onClick={onOpen} className={rowButton}>
        <span className="flex items-baseline justify-between gap-3 text-[0.8125rem]/5">
          <span className="min-w-0 font-medium text-pretty">{group.name}</span>
          <span className="shrink-0 text-muted-foreground tabular-nums">{detail}</span>
        </span>
        <span aria-hidden className="mt-1.5 block h-1 overflow-hidden rounded-full bg-foreground/8">
          <span className="block h-full rounded-full bg-foreground/75 transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${(group.people.length / Math.max(1, group.of)) * 100}%` }} />
        </span>
      </button>
    </li>
  )
}

const listed = 60

/** Simulated customers walk through your agent like a crowd through a station. Where it fails, they pile up. */
export function CrowdTest({ title, steps: given, customers, running = false, openAtEnd = false, onJudge, onRerun, className, onKeyDown, ...props }: CrowdTestProps) {
  const headingId = React.useId()
  const panel = React.useRef<HTMLDivElement>(null)
  const heading = React.useRef<HTMLHeadingElement>(null)
  const crowd = React.useMemo(() => readCrowd(given, customers), [given, customers])
  const { steps, length } = crowd

  const time = React.useRef(0)
  const [now, setNow] = React.useState(0)
  const [jumps, setJumps] = React.useState(0)
  const [playing, setPlaying] = React.useState(false)
  const [speed, setSpeed] = React.useState(1)
  const [tab, setTab] = React.useState<"reason" | "kind">("reason")
  const [view, setView] = React.useState<View>(null)
  const [openId, setOpenId] = React.useState<string>()
  const [busy, setBusy] = React.useState(false)
  const [failed, setFailed] = React.useState<string>()
  const [copied, setCopied] = React.useState(false)

  const go = (to: number) => {
    time.current = to
    setNow(to)
    setJumps((count) => count + 1)
  }

  // Starts once there is something to see, and goes on when more results come in at the end.
  const seen = React.useRef(0)
  React.useEffect(() => {
    const before = seen.current
    seen.current = length
    if (length === before) return
    if (before === 0 && (openAtEnd || isCalm())) go(length)
    else if (length < time.current) go(length)
    else if (time.current >= before) setPlaying(true)
  }, [length, openAtEnd])

  const ended = now >= length
  const onTime = (to: number) => {
    setNow(to)
    if (to >= length && !running) setPlaying(false)
  }
  const toggle = () => {
    if (ended && !playing) go(0)
    setPlaying(!playing)
  }

  const counts = React.useMemo(() => countCrowd(crowd, now), [crowd, now])
  const share = helpedShare(counts)
  /** Only what has happened by now. */
  const done = React.useMemo(() => crowd.people.filter((person) => person.state !== "running" && person.end <= now), [crowd, now])
  const reasons = React.useMemo(() => groupByReason(done), [done])
  const kinds = React.useMemo(() => groupByKind(done), [done])

  const group = React.useMemo(() => {
    if (!view) return null
    if (view.by === "reason") return done.filter((person) => person.state === "stuck" && reasonOf(person.customer) === view.name)
    if (view.by === "kind") return done.filter((person) => person.state === "stuck" && person.customer.kind === view.name)
    if (view.by === "step") return done.filter((person) => person.state === "stuck" && person.hall === view.hall)
    if (view.state === "running") return crowd.people.filter((person) => placeAt(person, now).type === "in")
    return done.filter((person) => person.state === view.state)
  }, [view, done, crowd, now])
  const lit = React.useMemo(() => group && new Set(group.map((person) => person.customer.id)), [group])
  const person = crowd.people.find(({ customer }) => customer.id === openId)

  const viewName = !view ? "" : view.by === "step" ? `Stuck at ${steps[view.hall]?.name}` : view.by === "state" ? stateNames[view.state] : view.name

  const moveTo = (next: { view?: View; person?: string }) => {
    if ("view" in next) setView(next.view ?? null)
    setOpenId(next.person)
    setFailed(undefined)
    setCopied(false)
  }
  // What was opened takes the focus, so it is read out and the keyboard goes on from there.
  const place = `${JSON.stringify(view)} ${openId ?? ""}`
  const lastPlace = React.useRef(place)
  React.useEffect(() => {
    if (lastPlace.current === place) return
    lastPlace.current = place
    heading.current?.focus({ preventScroll: true })
    const box = panel.current?.getBoundingClientRect()
    // Only on a narrow screen, where the panel is below the station.
    if (box && box.top > window.innerHeight * 0.7) panel.current?.scrollIntoView?.({ block: "center", behavior: isCalm() ? "auto" : "smooth" })
  }, [place])

  const attempt = async (action: () => void | Promise<unknown>, after: () => void, problem: string) => {
    setBusy(true)
    setFailed(undefined)
    try {
      await action()
      after()
    } catch {
      setFailed(problem)
    } finally {
      setBusy(false)
    }
  }

  const siblings = group ?? (person ? done.filter((other) => other.state === person.state) : [])
  const position = siblings.findIndex(({ customer }) => customer.id === openId)

  const judge = (result: "helped" | "stuck") => {
    const next = (view ? siblings : done).filter((other) => other.state === "unchecked" && other.customer.id !== openId)
    const after = next.find((other) => siblings.indexOf(other) > position) ?? next[0]
    void attempt(
      () => onJudge!(openId!, result),
      () => moveTo(after ? { person: after.customer.id } : { view: null }),
      "This was not saved. Try again."
    )
  }
  const rerun = (people: CrowdPerson[]) =>
    void attempt(
      () => onRerun!(people.map(({ customer }) => customer.id)),
      () => moveTo({ view: null }),
      "They could not be run again. Try again."
    )
  const copy = (people: CrowdPerson[]) =>
    void attempt(
      () => navigator.clipboard.writeText(JSON.stringify({ steps, customers: people.map(({ customer }) => customer) }, null, 2)),
      () => setCopied(true),
      "The browser did not allow copying."
    )

  const legend = (["helped", "stuck", "handed-over", "unchecked"] as const).map((state) => ({ state, count: counts[state] }))

  return (
    <section
      data-slot="crowd-test"
      aria-labelledby={headingId}
      className={cn("@container text-foreground", className)}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        if (event.key !== "Escape" || event.defaultPrevented || (!openId && !view)) return
        event.preventDefault()
        moveTo(openId && view ? {} : { view: null })
      }}
      {...props}
    >
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 pb-5">
        <div>
          <h2 id={headingId} className="text-sm font-medium text-muted-foreground">
            {title}
          </h2>
          <p data-slot="crowd-share" className="mt-1 text-3xl font-semibold tracking-tight tabular-nums @3xl:text-4xl">
            {share ? `${share.low === share.high ? share.low : `${share.low} to ${share.high}`}% helped` : "Nobody finished yet"}
          </p>
          <p className="mt-1.5 text-[0.8125rem]/5 text-pretty text-muted-foreground">
            {plural(counts.finished, "simulated customer")} finished{counts.running > 0 && `, ${counts.running.toLocaleString("en")} inside`}.
            {counts.unchecked > 0 && " It is a range because some results were not checked."}
          </p>
        </div>
        <ul className="-mx-2 flex flex-wrap gap-x-1 @max-lg:grid @max-lg:w-full @max-lg:grid-cols-2">
          {legend.map(({ state, count }) => (
            <li key={state}>
              <button
                type="button"
                aria-pressed={view?.by === "state" && view.state === state}
                onClick={() => moveTo({ view: view?.by === "state" && view.state === state ? null : { by: "state", state } })}
                className={cn("flex items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-foreground/5 aria-pressed:bg-foreground/8 max-sm:min-h-11", focusRing)}
              >
                <Figure className={figureColor[state]} />
                <span className={cn("text-[0.8125rem]", state === "unchecked" && count > 0 ? "font-medium text-attention" : "text-muted-foreground")}>{stateNames[state]}</span>
                <span className={cn("text-[0.8125rem] font-semibold tabular-nums", state === "unchecked" && count > 0 && "text-attention")}>{count.toLocaleString("en")}</span>
              </button>
            </li>
          ))}
        </ul>
      </header>

      <div className="grid gap-4 @4xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="min-w-0 overflow-hidden rounded-2xl border bg-card shadow-lift">
          <Stage
            crowd={crowd}
            time={time}
            jumps={jumps}
            playing={playing}
            speed={speed}
            lit={lit}
            marked={openId}
            onTime={onTime}
            onPick={(id) => (id ? moveTo({ person: id }) : openId || view ? moveTo({ view: null }) : undefined)}
            label={`A station seen from above. ${steps.map((step, index) => `${step.name}: ${counts.stuckAt[index]} stuck`).join(". ")}. Everyone in it is also in the lists.`}
            overlay={(floor) => (
              <ul className={cn("pointer-events-none absolute inset-0", !floor.upright && "h-16 border-b")}>
                {[...steps, null].map((step, index) => {
                  const { from, to } = floor.halls[index]!
                  const at = floor.upright ? { top: from + 5, left: floor.lane.to + 5 } : { left: from, width: to - from }
                  const stuck = step ? counts.stuckAt[index]! : counts.unchecked
                  const target: View = step ? { by: "step", hall: index } : { by: "state", state: "unchecked" }
                  const active = JSON.stringify(view) === JSON.stringify(target)
                  return (
                    <li key={step?.id ?? "way out"} className="absolute" style={at}>
                      <button
                        type="button"
                        disabled={stuck === 0}
                        aria-pressed={active}
                        onClick={() => moveTo({ view: active ? null : target })}
                        className={cn(
                          "pointer-events-auto block max-w-full rounded-lg px-2 text-left text-[0.8125rem]/5 transition-colors enabled:hover:bg-foreground/5 aria-pressed:bg-foreground/8",
                          floor.upright ? "bg-card/60 py-1" : to - from < 118 ? "mt-2 px-1.5 py-1 text-xs/5" : "mt-2 ml-1 py-1",
                          focusRing
                        )}
                      >
                        <span className="block truncate font-medium">{step?.name ?? "Way out"}</span>
                        <span className={cn("block truncate tabular-nums", stuck === 0 ? "text-muted-foreground" : step ? "font-semibold" : "font-semibold text-attention")}>
                          {step ? (stuck === 0 ? "Nobody stuck" : `${stuck} stuck`) : stuck === 0 ? "All checked" : `${stuck} not checked`}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          />
          <div className="flex items-center gap-2 border-t px-2.5 py-2">
            <button type="button" className={iconButton} aria-label={playing ? "Pause" : ended ? "Play again" : "Play"} disabled={length === 0} onClick={toggle}>
              {playing ? <Pause aria-hidden /> : ended ? <RotateCcw aria-hidden /> : <Play aria-hidden />}
            </button>
            <div className="relative mr-1.5 h-9 min-w-0 flex-1">
              <Moments crowd={crowd} />
              <span aria-hidden className="absolute inset-x-0 top-1/2 h-0.5 rounded-full bg-foreground/12">
                <span className="absolute inset-y-0 left-0 rounded-full bg-foreground" style={{ width: `${(now / (length || 1)) * 100}%` }} />
                <span className="absolute top-1/2 size-3 -translate-1/2 rounded-full border-2 border-card bg-foreground" style={{ left: `${(now / (length || 1)) * 100}%` }} />
              </span>
              <input
                type="range"
                aria-label="Time in the run"
                aria-valuetext={`${clock(now)} of ${clock(length)}`}
                min={0}
                max={length || 1}
                step="any"
                value={now}
                disabled={length === 0}
                onChange={(event) => go(Number(event.target.value))}
                className="peer absolute inset-0 size-full cursor-pointer opacity-0"
              />
              <span aria-hidden className="pointer-events-none absolute inset-x-0 inset-y-1 rounded-md peer-focus-visible:outline-2 peer-focus-visible:outline-ring" />
            </div>
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
              {clock(now)}
              <span className="max-sm:hidden"> of {clock(length)}</span>
            </span>
            <button type="button" className={cn(iconButton, "text-xs font-medium tabular-nums")} aria-label={`Speed: ${speed} times`} onClick={() => setSpeed(speed === 4 ? 1 : speed * 2)}>
              {speed}×
            </button>
          </div>
        </div>

        <div className="relative min-w-0 @4xl:min-h-0">
          <div
            ref={panel}
            data-slot="crowd-panel"
            className="flex flex-col overflow-hidden rounded-2xl border bg-card shadow-lift @max-4xl:max-h-[80svh] @max-4xl:min-h-80 @4xl:absolute @4xl:inset-0"
          >
            {person ? (
              <Conversation
                key={person.customer.id}
                person={person}
                steps={steps}
                now={now}
                heading={heading}
                back={view ? viewName : "Overview"}
                onBack={() => moveTo(view ? {} : { view: null })}
                place={position === -1 ? undefined : `${position + 1} of ${siblings.length}`}
                onEarlier={position > 0 ? () => moveTo({ person: siblings[position - 1]!.customer.id }) : undefined}
                onLater={position !== -1 && position < siblings.length - 1 ? () => moveTo({ person: siblings[position + 1]!.customer.id }) : undefined}
                onJudge={onJudge && judge}
                busy={busy}
                failed={failed}
              />
            ) : view && group ? (
              <>
                <div className="flex items-start gap-1 px-3 pt-3">
                  <button type="button" aria-label="Back to the overview" className={iconButton} onClick={() => moveTo({ view: null })}>
                    <ArrowLeft aria-hidden />
                  </button>
                  <div className="min-w-0 py-2">
                    <h3 ref={heading} tabIndex={-1} className="text-sm/5 font-semibold text-pretty outline-none">
                      {viewName}
                    </h3>
                    <p className="text-[0.8125rem]/5 text-muted-foreground tabular-nums">
                      {plural(group.length, "customer")}
                      {view.by === "kind" && ` stuck, of ${kinds.find(({ name }) => name === view.name)?.of ?? 0}`}
                    </p>
                  </div>
                </div>
                <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-2">
                  {group.slice(0, listed).map(({ customer }) => (
                    <li key={customer.id}>
                      <button type="button" onClick={() => moveTo({ person: customer.id })} className={cn(rowButton, "text-[0.8125rem]/5")}>
                        <span className="block truncate font-medium">{customer.name}</span>
                        <span className="block truncate text-muted-foreground">{customer.goal ?? customer.kind ?? "No goal given"}</span>
                      </button>
                    </li>
                  ))}
                  {group.length > listed && <li className="py-2 text-[0.8125rem] text-muted-foreground">And {(group.length - listed).toLocaleString("en")} more. Copy them to see all.</li>}
                  {group.length === 0 && <li className="py-2 text-[0.8125rem] text-muted-foreground">Nobody at this moment of the run.</li>}
                </ul>
                <div className="flex flex-wrap items-center gap-2 border-t p-3">
                  {onRerun && view.by !== "state" && (
                    <button type="button" className={button} disabled={busy || group.length === 0} onClick={() => rerun(group)}>
                      <RotateCcw aria-hidden />
                      Run {group.length === 1 ? "this one" : `these ${group.length}`} again
                    </button>
                  )}
                  <button type="button" className={button} disabled={busy || group.length === 0} onClick={() => copy(group)}>
                    {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
                    {copied ? "Copied" : "Copy"}
                  </button>
                  <p role="status" className={cn("w-full text-[0.8125rem] empty:hidden", flagged)}>
                    {failed}
                  </p>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-2">
                  <h3 ref={heading} tabIndex={-1} className="text-sm font-semibold outline-none">
                    Where it goes wrong
                  </h3>
                  <div role="group" aria-label="Group by" className="flex rounded-lg bg-foreground/6 p-0.5">
                    {(["reason", "kind"] as const).map((key) => (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={tab === key}
                        onClick={() => setTab(key)}
                        className={cn("h-7 rounded-md px-2.5 text-xs font-medium text-muted-foreground transition-colors aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-xs max-sm:h-10", focusRing)}
                      >
                        {key === "reason" ? "Why" : "Who"}
                      </button>
                    ))}
                  </div>
                </div>
                <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-3">
                  {(tab === "reason" ? reasons : kinds).map((item) => (
                    <Share
                      key={item.name}
                      group={item}
                      detail={tab === "reason" ? String(item.people.length) : `${item.people.length} of ${item.of}`}
                      onOpen={() => moveTo({ view: { by: tab, name: item.name } })}
                    />
                  ))}
                  {(tab === "reason" ? reasons : kinds).length === 0 && (
                    <li className="py-2 text-[0.8125rem]/5 text-pretty text-muted-foreground">
                      {customers.length === 0 ? "No customers yet. They walk in as soon as there are results." : tab === "reason" ? "Nobody has got stuck so far." : "No results by kind of customer so far."}
                    </li>
                  )}
                </ul>
                {drawnShare(crowd) < 1 && (
                  <p className="border-t px-5 py-3 text-[0.8125rem]/5 text-pretty text-muted-foreground">
                    The station shows about {mostWalkers.toLocaleString("en")} of {crowd.people.length.toLocaleString("en")} customers. The numbers count all of them.
                  </p>
                )}
                {counts.unchecked > 0 && (
                  <button
                    type="button"
                    onClick={() => moveTo({ view: { by: "state", state: "unchecked" } })}
                    className={cn("m-3 flex items-start gap-2.5 rounded-xl bg-attention-soft px-3 py-2.5 text-left text-[0.8125rem]/5", focusRing)}
                  >
                    <Figure className="mt-0.75 text-attention" />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-attention">{plural(counts.unchecked, "result")} not checked</span>
                      <span className="block text-pretty text-muted-foreground">The agent says it helped them. Nothing confirms it.</span>
                    </span>
                    <ChevronRight aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75] text-attention" />
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

type ConversationProps = {
  person: CrowdPerson
  steps: CrowdStep[]
  now: number
  heading: React.RefObject<HTMLHeadingElement | null>
  back: string
  onBack: () => void
  place: string | undefined
  onEarlier: (() => void) | undefined
  onLater: (() => void) | undefined
  onJudge: ((result: "helped" | "stuck") => void) | undefined
  busy: boolean
  failed: string | undefined
}

function Conversation({ person, steps, now, heading, back, onBack, place, onEarlier, onLater, onJudge, busy, failed }: ConversationProps) {
  const { customer, state } = person
  const box = React.useRef<HTMLDivElement>(null)
  const at = placeAt(person, now)
  const inside = at.type === "in" && state !== "running"
  // While they are inside, you read along.
  const said = at.type === "outside" ? 0 : inside ? Math.ceil(((now - person.start) / (person.end - person.start || 1)) * customer.turns.length) : customer.turns.length
  const turns = customer.turns.slice(0, said)
  const wasInside = React.useRef(inside)
  React.useEffect(() => {
    if (!wasInside.current || !box.current) return
    box.current.scrollTop = box.current.scrollHeight
    wasInside.current = inside
  }, [said, inside])
  const nameOf = (id: string | undefined) => steps.find((step) => step.id === id)?.name ?? id

  const ending =
    at.type === "outside"
      ? { title: "Has not come in yet", text: undefined }
      : at.type === "in"
        ? { title: `Now at: ${steps[at.hall]?.name}`, text: undefined }
        : state === "stuck"
          ? { title: `Stuck at: ${steps[person.hall]?.name}`, text: reasonOf(customer) }
          : state === "handed-over"
            ? { title: "Handed to a person", text: customer.reason ?? "No reason given" }
            : state === "helped"
              ? { title: "Helped", text: undefined }
              : { title: "Not checked", text: customer.uncheckedReason ?? "The agent says it helped. Nothing confirms it." }

  return (
    <>
      <div className="flex items-center gap-1 px-3 pt-3">
        <button type="button" onClick={onBack} className={cn("flex h-9 min-w-0 items-center gap-1.5 rounded-lg px-2 text-[0.8125rem] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground max-sm:h-11", focusRing)}>
          <ArrowLeft aria-hidden className="size-4 shrink-0 stroke-[1.75]" />
          <span className="truncate">{back}</span>
        </button>
        <span className="ml-auto shrink-0 pl-2 text-xs text-muted-foreground tabular-nums">{place}</span>
        <button type="button" aria-label="Previous customer" className={iconButton} disabled={!onEarlier} onClick={onEarlier}>
          <ChevronLeft aria-hidden />
        </button>
        <button type="button" aria-label="Next customer" className={cn(iconButton, "-ml-1")} disabled={!onLater} onClick={onLater}>
          <ChevronRight aria-hidden />
        </button>
      </div>
      <div className="border-b px-5 pt-2 pb-3.5">
        <h3 ref={heading} tabIndex={-1} className="text-base font-semibold outline-none">
          {customer.name}
        </h3>
        <p className="text-[0.8125rem]/5 text-pretty text-muted-foreground">{[customer.goal, customer.kind].filter(Boolean).join(". ")}</p>
      </div>

      <div ref={box} tabIndex={0} aria-label="Conversation" role="region" className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4", focusRing, "focus-visible:-outline-offset-2")}>
        {turns.map((turn, index) => (
          <React.Fragment key={index}>
            {turn.step !== undefined && turn.step !== turns[index - 1]?.step && (
              <p data-slot="crowd-step" className="flex items-center gap-2.5 pt-4 pb-1 text-xs font-medium text-muted-foreground after:h-px after:flex-1 after:bg-border">
                {nameOf(turn.step)}
              </p>
            )}
            <div data-slot="crowd-turn" data-problem={turn.problem !== undefined || undefined} className="py-1.5 text-[0.8125rem]/5">
              {turn.speaker === "log" ? (
                <p className="text-muted-foreground">{turn.text}</p>
              ) : (
                <p className="text-pretty wrap-anywhere">
                  <span className={cn("font-medium", turn.speaker === "customer" && "text-muted-foreground")}>{turn.speaker === "agent" ? "Agent" : customer.name.split(" ")[0]}</span>
                  <span className="block">{turn.text}</span>
                </p>
              )}
              {turn.problem && <p className="mt-1.5 rounded-lg bg-foreground/6 px-2.5 py-1.5 font-medium text-pretty">{turn.problem}</p>}
            </div>
          </React.Fragment>
        ))}
        {customer.turns.length === 0 && <p className="pt-4 text-[0.8125rem] text-muted-foreground">This result came without its conversation.</p>}
      </div>

      <div data-slot="crowd-ending" className={cn("border-t px-5 py-3.5 text-[0.8125rem]/5", at.type === "unchecked" && "bg-attention-soft")}>
        <p className={cn("flex items-center gap-2 font-medium", at.type === "unchecked" && "text-attention")}>
          <Figure className={figureColor[at.type === "in" || at.type === "outside" ? "running" : state]} />
          {ending.title}
        </p>
        {ending.text && <p className="mt-0.5 text-pretty">{ending.text}</p>}
        {at.type !== "in" && at.type !== "outside" && state !== "unchecked" && (
          <p className="mt-0.5 text-pretty text-muted-foreground">{customer.checkedBy ? `Checked by: ${customer.checkedBy}` : "This is what your test reported. Nobody else checked it."}</p>
        )}
        {at.type === "unchecked" && onJudge && (
          <div className="mt-3">
            <p className="font-medium">You read it. Were they helped?</p>
            <div className="mt-2 flex gap-2">
              <button type="button" className={button} disabled={busy} onClick={() => onJudge("helped")}>
                Helped
              </button>
              <button type="button" className={button} disabled={busy} onClick={() => onJudge("stuck")}>
                Not helped
              </button>
            </div>
          </div>
        )}
        <p role="status" className={cn("mt-2 empty:hidden", flagged)}>
          {failed}
        </p>
      </div>
    </>
  )
}
