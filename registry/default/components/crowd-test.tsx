"use client"

import * as React from "react"
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Copy, FastForward, Info, Pause, Play, RotateCcw, Users, X } from "lucide-react"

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
} from "@/registry/default/lib/crowd-test/crowd"
import { drawFloor, drawPeople, paintScene, readPaints, slab, type Paints, type People } from "@/registry/default/lib/crowd-test/crowd-paint"
import { CrowdWalk, drawnShare, fromScreen, mostWalkers, pileEdge, planFloor, toScreen, type Floor } from "@/registry/default/lib/crowd-test/crowd-walk"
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
  /** A sentence or two about this test, behind a small "i". */
  about?: React.ReactNode
  /** Your own controls, next to the count of what is not checked. `crowdChip` has the look. */
  actions?: React.ReactNode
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
  /** The kinds of customers next to each other. */
  | { by: "who" }
  | null

const focusRing = "focus-visible:outline-2 focus-visible:outline-ring"
const small = cn(
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium whitespace-nowrap transition-[transform,background-color,color,opacity] active:scale-97 disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:stroke-[1.75]",
  focusRing
)
const button = cn(small, "border bg-background shadow-xs hover:bg-muted")
/** For your own controls in `actions`. */
export const crowdChip = cn(small, "cursor-pointer rounded-full border bg-card px-3 tabular-nums shadow-xs hover:bg-muted aria-expanded:bg-muted")
const iconButton = cn(small, "size-8 justify-center px-0 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30 max-sm:size-10 [&_svg]:size-4")
/** Every floating card. */
export const crowdCard = "rounded-2xl border bg-card text-card-foreground shadow-lift"

const stateNames: Record<CrowdState, string> = {
  running: "Inside",
  helped: "Helped",
  stuck: "Stuck",
  "handed-over": "Handed over",
  unchecked: "Not checked",
}

const count = (number: number) => number.toLocaleString("en")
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
  floor: Floor
  /** Where the station starts, from the top of the whole component. */
  top: number
  /** Seconds since the start of the run. The stage moves it on, others may set it. */
  time: React.RefObject<number>
  /** Changes when the time was set from outside. */
  jumps: number
  playing: boolean
  speed: number
  lit: ReadonlySet<string> | null
  marked: string | undefined
  /** What the open card belongs to, if it is not a person. */
  aim: { x: number; y: number } | null
  /** The open card, if it floats beside something. */
  panel: React.RefObject<HTMLDivElement | null>
  onTime: (time: number) => void
  onPick: (id: string | undefined) => void
  label: string
}

function Stage({ crowd, floor, top, time, jumps, playing, speed, lit, marked, aim, panel, onTime, onPick, label }: StageProps) {
  const canvas = React.useRef<HTMLCanvasElement>(null)
  const tag = React.useRef<HTMLDivElement>(null)
  const line = React.useRef<SVGGElement>(null)
  const walk = React.useRef<CrowdWalk | null>(null)
  const [hovered, setHovered] = React.useState<string>()

  React.useLayoutEffect(() => {
    if (walk.current) walk.current.floor = floor
    else walk.current = new CrowdWalk(floor)
    walk.current.jump(time.current)
  }, [floor, time])
  React.useLayoutEffect(() => walk.current?.load(crowd), [crowd])
  React.useLayoutEffect(() => walk.current?.jump(time.current), [jumps, time])

  const latest = React.useRef({ crowd, floor, top, playing, speed, lit, marked, aim, onTime, hovered })
  const changed = React.useRef(true)
  React.useLayoutEffect(() => {
    latest.current = { crowd, floor, top, playing, speed, lit, marked, aim, onTime, hovered }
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
      const { crowd, floor, top, playing, speed, lit, marked, aim, hovered, onTime } = latest.current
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
        element.height = Math.ceil((size.y + (floor.upright ? 0 : slab)) * ratio)
        changed.current = true
      }
      const nextDim = lit ? Math.min(1, dim + seconds * (calm ? 99 : 5)) : 0
      const moving = playing || people.walkers.some((walker) => walker.shown > 0 && (!walker.settled || walker.shown < 1))
      if (!moving && !changed.current && nextDim === dim) return
      dim = nextDim
      changed.current = false
      if (drawn.ground && drawn.people)
        paintScene(context, { walk: people, ground: drawn.ground, people: drawn.people, paints: drawn.paints, ratio, lit, dim, marked, sway: playing && !calm ? now / 1000 : 0 })

      const named = people.find(hovered)
      if (tag.current) {
        const show = named !== undefined && named.shown > 0.2 && hovered !== marked
        tag.current.style.opacity = show ? "1" : "0"
        if (show) {
          const { x, y } = toScreen(floor, named)
          const half = tag.current.offsetWidth / 2
          const over = top + y - 16 - tag.current.offsetHeight
          tag.current.style.transform = `translate(${Math.round(Math.max(8, Math.min(element.clientWidth - half * 2 - 8, x - half)))}px, ${Math.round(over)}px)`
        }
      }
      if (line.current) {
        const one = people.find(marked)
        const card = panel.current
        const to = marked ? (one && one.shown > 0.2 ? toScreen(floor, one) : null) : aim
        line.current.style.opacity = card && to && !floor.upright ? "1" : "0"
        if (card && to) {
          const [left, right] = [card.offsetLeft, card.offsetLeft + card.offsetWidth]
          const x = to.x < left ? left : to.x > right ? right : to.x
          const y = Math.max(card.offsetTop + 20, Math.min(card.offsetTop + card.offsetHeight - 20, top + to.y))
          // It stops at the ring around a person.
          const away = Math.hypot(x - to.x, y - top - to.y) || 1
          const gap = marked ? Math.min(away, Math.max(9, floor.size * 0.95)) / away : 0
          const [stroke, dot] = line.current.children as unknown as [SVGLineElement, SVGCircleElement]
          const ends = { x1: x, y1: y, x2: to.x + (x - to.x) * gap, y2: top + to.y + (y - top - to.y) * gap }
          for (const [name, value] of Object.entries(ends)) stroke.setAttribute(name, String(value))
          dot.setAttribute("cx", String(ends.x2))
          dot.setAttribute("cy", String(ends.y2))
          dot.style.opacity = marked ? "0" : "1"
        }
      }
    })
    return () => {
      cancelAnimationFrame(request)
      watcher?.disconnect()
    }
  }, [time, panel])

  const pointAt = (event: React.PointerEvent | React.MouseEvent, reach: number) => {
    const box = canvas.current!.getBoundingClientRect()
    const point = fromScreen(floor, { x: event.clientX - box.left, y: event.clientY - box.top })
    return walk.current?.nearest(point, reach, (walker) => !lit || lit.has(walker.id))?.id
  }
  const named = crowd.people.find((person) => person.customer.id === hovered)
  const size = toScreen(floor, { a: floor.length, b: floor.breadth })

  return (
    <>
      <canvas
        ref={canvas}
        data-slot="crowd-stage"
        role="img"
        aria-label={label}
        className={cn("absolute left-0 touch-pan-y", hovered && "cursor-pointer")}
        style={{ top, width: size.x, height: size.y + (floor.upright ? 0 : slab) }}
        onPointerMove={(event) => event.pointerType !== "touch" && setHovered(pointAt(event, 14))}
        onPointerLeave={() => setHovered(undefined)}
        onClick={(event) => onPick(pointAt(event, 22))}
      />
      <svg aria-hidden className="pointer-events-none absolute inset-0 z-10 size-full">
        <g ref={line} opacity={1} style={{ opacity: 0 }}>
          <line className="stroke-foreground/50" />
          <circle r={2.5} className="fill-foreground" />
        </g>
      </svg>
      <div
        ref={tag}
        aria-hidden
        data-slot="crowd-tag"
        className="pointer-events-none absolute top-0 left-0 z-10 rounded-lg border bg-card px-2 py-1 text-xs/4 font-medium whitespace-nowrap opacity-0 shadow-xs"
      >
        {named?.customer.name}
      </div>
    </>
  )
}

function useSize<T extends HTMLElement>(otherwise: { width: number; height: number }) {
  const ref = React.useRef<T>(null)
  const [size, setSize] = React.useState(otherwise)
  React.useLayoutEffect(() => {
    const element = ref.current!
    const measure = () =>
      setSize((old) => {
        const { offsetWidth: width, offsetHeight: height } = element
        return width === 0 || (width === old.width && height === old.height) ? old : { width, height }
      })
    measure()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return [ref, size] as const
}

const bins = 90

/** When people got stuck. */
function Moments({ crowd, now }: { crowd: Crowd; now: number }) {
  const heights = React.useMemo(() => {
    const counts = new Array<number>(bins).fill(0)
    for (const person of crowd.people) if (person.state === "stuck") counts[Math.min(bins - 1, Math.floor((person.end / (crowd.length || 1)) * bins))]!++
    const top = Math.max(1, ...counts)
    return counts.map((number) => number / top)
  }, [crowd])
  return (
    <svg aria-hidden viewBox={`0 0 ${bins} 1`} preserveAspectRatio="none" className="absolute inset-0 size-full">
      {heights.map((height, index) => (
        <g key={index} className={(index / bins) * crowd.length < now ? "fill-foreground/70" : "fill-foreground/20"}>
          <rect x={index + 0.12} width={0.76} y={0.96} height={0.04} />
          <rect x={index + 0.12} width={0.76} y={0.96 - height * 0.96} height={height * 0.96} />
        </g>
      ))}
    </svg>
  )
}

/** A cause or a kind of customer. The bar behind the words is its share. */
function Share({ group, detail, onOpen, onPeek }: { group: CrowdGroup; detail: string; onOpen: () => void; onPeek?: (on: boolean) => void }) {
  return (
    <li>
      <button
        type="button"
        title={group.name}
        onClick={onOpen}
        onPointerEnter={(event) => event.pointerType !== "touch" && onPeek?.(true)}
        onPointerLeave={() => onPeek?.(false)}
        className={cn("relative flex h-6.5 w-full items-center gap-2 overflow-hidden rounded-md bg-foreground/4 px-2 text-left text-xs transition-colors hover:bg-foreground/8 max-sm:h-8", focusRing)}
      >
        <span aria-hidden className="absolute inset-y-0 left-0 bg-foreground/10 transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${(group.people.length / Math.max(1, group.of)) * 100}%` }} />
        <span className="relative mr-auto min-w-0 truncate">{group.name}</span>
        <span className="relative shrink-0 font-medium tabular-nums">{detail}</span>
      </button>
    </li>
  )
}

const listed = 60
const BAR = 60
const PANEL = 320

/** Simulated customers walk through your agent like a crowd through a station. Where it fails, they pile up. */
export function CrowdTest({ title, steps: given, customers, about, actions, running = false, openAtEnd = false, onJudge, onRerun, className, onKeyDown, ...props }: CrowdTestProps) {
  const headingId = React.useId()
  const [frame, { width, height }] = useSize<HTMLElement>({ width: 1280, height: 780 })
  const [header, { height: headerHeight }] = useSize<HTMLElement>({ width: 1280, height: 110 })
  const panel = React.useRef<HTMLDivElement>(null)
  const heading = React.useRef<HTMLHeadingElement>(null)
  const name = React.useRef<HTMLHeadingElement>(null)
  const opener = React.useRef<Element | null>(null)
  const crowd = React.useMemo(() => readCrowd(given, customers), [given, customers])
  const { steps, length } = crowd

  const time = React.useRef(0)
  const [now, setNow] = React.useState(0)
  const [jumps, setJumps] = React.useState(0)
  const [playing, setPlaying] = React.useState(false)
  const [speed, setSpeed] = React.useState(1)
  const [view, setView] = React.useState<View>(null)
  /** What the pointer is on, shown in the station before it is opened. */
  const [peek, setPeek] = React.useState<View>(null)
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
  const kinds = React.useMemo(() => groupByKind(done), [done])

  const membersOf = (which: View) => {
    if (!which || which.by === "who") return null
    if (which.by === "reason") return done.filter((person) => person.state === "stuck" && reasonOf(person.customer) === which.name)
    if (which.by === "kind") return done.filter((person) => person.state === "stuck" && person.customer.kind === which.name)
    if (which.by === "step") return done.filter((person) => person.state === "stuck" && person.hall === which.hall)
    if (which.state === "running") return crowd.people.filter((person) => placeAt(person, now).type === "in")
    return done.filter((person) => person.state === which.state)
  }
  const group = membersOf(view)
  const shining = group ?? (openId ? null : membersOf(peek))
  const lit = shining && new Set(shining.map((person) => person.customer.id))
  const person = crowd.people.find(({ customer }) => customer.id === openId)
  const unchecked = done.filter(({ state }) => state === "unchecked")

  const viewName =
    !view ? "" : view.by === "step" ? `Stuck at ${steps[view.hall]?.name}` : view.by === "state" ? stateNames[view.state] : view.by === "who" ? "Who gets stuck" : view.name

  const moveTo = (next: { view?: View; person?: string }) => {
    if (!view && !openId) opener.current = document.activeElement
    if ("view" in next) setView(next.view ?? null)
    setOpenId(next.person)
    setPeek(null)
    setFailed(undefined)
    setCopied(false)
  }
  const close = () => moveTo({ view: null })
  // What was opened takes the focus, so it is read out. When it closes, the focus goes back to where it was.
  const place = `${JSON.stringify(view)} ${openId ?? ""}`
  const lastPlace = React.useRef(place)
  React.useEffect(() => {
    if (lastPlace.current === place) return
    lastPlace.current = place
    const back = opener.current?.isConnected && opener.current !== document.body ? (opener.current as HTMLElement) : name.current
    ;(heading.current ?? back)?.focus({ preventScroll: true })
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
      close,
      "They could not be run again. Try again."
    )
  const copy = (people: CrowdPerson[]) =>
    void attempt(
      () => navigator.clipboard.writeText(JSON.stringify({ steps, customers: people.map(({ customer }) => customer) }, null, 2)),
      () => setCopied(true),
      "The browser did not allow copying."
    )

  const nextUnchecked = () => {
    const at = unchecked.findIndex(({ customer }) => customer.id === openId)
    const next = unchecked[(at + 1) % unchecked.length]
    if (next) moveTo({ view: { by: "state", state: "unchecked" }, person: next.customer.id })
  }

  // Where everything goes. The station gets what the floating parts leave free.
  const upright = width < 600
  const hallWidth = width / (steps.length + 1)
  const beside = !upright && hallWidth >= 150
  const top = headerHeight + (upright ? 6 : 34)
  const gap = upright ? 12 : 16
  const room = height - top - BAR - gap * 2
  const stationHeight = Math.max(220, room - (beside ? 146 : 142))
  const biggestPile = React.useMemo(() => {
    const all = countCrowd(crowd)
    // Rounded up, so people don't change their size with every new result.
    return Math.ceil((Math.max(20, all.unchecked, ...all.stuckAt) * drawnShare(crowd)) / 20) * 20
  }, [crowd])
  const floor = React.useMemo(
    () => planFloor({ width: Math.max(280, width), height: stationHeight, upright, steps: steps.length, biggestPile }),
    [width, stationHeight, upright, steps.length, biggestPile]
  )
  const wayOut = steps.length
  const drawn = drawnShare(crowd)
  const edgeOf = (hall: number) => toScreen(floor, pileEdge(floor, hall, (hall === wayOut ? counts.unchecked : counts.stuckAt[hall]!) * drawn))

  const mostly = (people: CrowdPerson[]) => {
    const halls = steps.map((_, hall) => people.filter((one) => one.hall === hall).length)
    return people.length > 0 ? halls.indexOf(Math.max(...halls)) : null
  }
  const spot = person && placeAt(person, now)
  const openHall =
    spot ? ("hall" in spot && spot.type !== "handed-over" ? spot.hall : spot.type === "unchecked" ? wayOut : null)
    : !view ? null
    : view.by === "step" ? view.hall
    : view.by === "reason" ? mostly(group!)
    : view.by === "state" && view.state === "unchecked" ? wayOut
    : null
  const panelHeight = Math.min(room, person ? 480 : 400)
  const panelAt = () => {
    // Under the chips on the right, or under the counts on the left.
    const chips = view?.by === "who" || view?.by === "kind"
    if (openHall === null) return { left: chips ? width - PANEL - 20 : 20, top: chips && headerHeight < 130 ? 56 : headerHeight + 6 }
    const { from, to } = floor.halls[openHall]!
    const right = to + 22
    const people = (openHall === wayOut ? counts.unchecked : counts.stuckAt[openHall]!) * drawn
    const pile = Math.min(to - from, Math.sqrt((2 * 0.87 * people) / Math.PI) * floor.size)
    const middle = top + floor.pool.from + (floor.pool.to - floor.pool.from) * 0.52
    return {
      left: right + PANEL <= width - 12 ? right : Math.max(12, (spot?.type === "in" ? from : to - pile) - 30 - PANEL),
      top: Math.max(headerHeight + 6, Math.min(middle - panelHeight / 2, height - BAR - gap * 2 - panelHeight)),
    }
  }

  const piles = floor.halls.flatMap((_, hall) => {
    const number = hall === wayOut ? counts.unchecked : counts.stuckAt[hall]!
    return number > 0 ? [{ hall, number }] : []
  })
  const tight = beside && hallWidth < 205
  const pileCard = ({ hall, number }: { hall: number; number: number }) => {
    const out = hall === wayOut
    const target: View = out ? { by: "state", state: "unchecked" } : { by: "step", hall }
    const here = out ? [] : groupByReason(done.filter((one) => one.hall === hall))
    return (
      <>
        <div className="flex h-8 items-center gap-2">
          <button
            type="button"
            aria-label={out ? `${number} not checked` : `${steps[hall]!.name}: ${number} stuck`}
            onClick={() => moveTo({ view: target })}
            onPointerEnter={(event) => event.pointerType !== "touch" && setPeek(target)}
            onPointerLeave={() => setPeek(null)}
            className={cn("mr-auto flex min-w-0 items-center gap-2 rounded-md text-left", focusRing)}
          >
            {out && <span aria-hidden className="size-2 shrink-0 rounded-full bg-attention" />}
            <span className="text-2xl/7 font-semibold tracking-tight tabular-nums">{count(number)}</span>
            <span className={cn("min-w-0 truncate font-medium", tight ? "text-xs" : "text-[0.8125rem]")}>{out ? "not checked" : beside ? "stuck" : `at ${steps[hall]!.name}`}</span>
          </button>
          {out ? (
            !tight && <button type="button" className={button} onClick={nextUnchecked}>Read</button>
          ) : (
            onRerun && (
              <button type="button" aria-label={`Run these ${number} again`} className={cn(button, tight && "px-2")} disabled={busy} onClick={() => rerun(done.filter((one) => one.state === "stuck" && one.hall === hall))}>
                {tight ? <RotateCcw aria-hidden /> : "Run again"}
              </button>
            )
          )}
        </div>
        {here.length === 1 && (
          <button
            type="button"
            title={here[0]!.name}
            onClick={() => moveTo({ view: { by: "reason", name: here[0]!.name } })}
            onPointerEnter={(event) => event.pointerType !== "touch" && setPeek({ by: "reason", name: here[0]!.name })}
            onPointerLeave={() => setPeek(null)}
            className={cn("mt-1 line-clamp-2 block w-full rounded-md py-1 text-left text-xs/4.5 text-muted-foreground transition-colors hover:text-foreground", focusRing)}
          >
            {here[0]!.name}
          </button>
        )}
        {here.length > 1 && (
          <ul className="mt-2 space-y-1">
            {here.slice(0, 2).map((item) => (
              <Share key={item.name} group={item} detail={count(item.people.length)} onOpen={() => moveTo({ view: { by: "reason", name: item.name } })} onPeek={(on) => setPeek(on ? { by: "reason", name: item.name } : null)} />
            ))}
          </ul>
        )}
      </>
    )
  }

  const part = (number: number) => `${counts.finished ? (number / counts.finished) * 100 : 0}%`
  const reasonsHere = view?.by === "step" && group ? groupByReason(group) : []

  return (
    <section
      ref={frame}
      data-slot="crowd-test"
      aria-labelledby={headingId}
      className={cn("relative h-[46rem] min-h-[34rem] w-full overflow-hidden text-sm text-foreground", className)}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        if (event.key !== "Escape" || event.defaultPrevented || (!openId && !view)) return
        event.preventDefault()
        if (openId && view) moveTo({})
        else close()
      }}
      {...props}
    >
      <Stage
        crowd={crowd}
        floor={floor}
        top={top}
        time={time}
        jumps={jumps}
        playing={playing}
        speed={speed}
        lit={lit}
        marked={openId}
        aim={openHall === null || person ? null : edgeOf(openHall)}
        panel={panel}
        onTime={onTime}
        onPick={(id) => (id ? moveTo({ person: id }) : openId || view ? close() : undefined)}
        label={`A station seen from above. ${steps.map((step, index) => `${step.name}: ${counts.stuckAt[index]} stuck`).join(". ")}. Everyone in it is also in the lists.`}
      />

      {/* The names of the halls. On a phone they stand in the halls, with the count. */}
      <ul className="pointer-events-none absolute inset-x-0" style={{ top }}>
        {[...steps, null].map((step, hall) => {
          const { from, to } = floor.halls[hall]!
          const number = step ? counts.stuckAt[hall]! : counts.unchecked
          const at = upright ? { top: from + 5, left: floor.lane.to + 8 } : { top: -26, left: from + 1, width: to - from - 6 }
          return (
            <li key={step?.id ?? "way out"} className="absolute flex items-center gap-1.5 text-xs/5 font-medium" style={at}>
              <span className="truncate">{step?.name ?? "Way out"}</span>
              {upright && number > 0 && <span className="font-semibold tabular-nums">{!step && <span aria-hidden className="mr-1 mb-px inline-block size-1.5 rounded-full bg-attention" />}{count(number)}</span>}
            </li>
          )
        })}
      </ul>

      {beside ? (
        <>
          <svg aria-hidden className="pointer-events-none absolute inset-0 size-full">
            {piles.map(({ hall }) => {
              const { x, y } = edgeOf(hall)
              return (
                <g key={hall}>
                  <line x1={x} x2={x} y1={top + y} y2={top + stationHeight + 26} className="stroke-foreground/40" />
                  <circle cx={x} cy={top + y} r={2.5} className="fill-foreground" />
                </g>
              )
            })}
          </svg>
          <ul aria-label="Piles" className="pointer-events-none absolute inset-0">
            {piles.map((pile) => {
              const { from, to } = floor.halls[pile.hall]!
              const cardWidth = Math.min(236, to - from - 10)
              return (
                <li key={pile.hall} data-slot="crowd-pile" className={cn(crowdCard, "pointer-events-auto absolute animate-agent-in p-2.5 motion-reduce:animate-none")} style={{ left: Math.max(from + 2, to - cardWidth - 4), top: top + stationHeight + 24, width: cardWidth }}>
                  {pileCard(pile)}
                </li>
              )
            })}
          </ul>
        </>
      ) : (
        !(upright && (view || person)) && (
          <ul aria-label="Piles" className="absolute inset-x-0 bottom-19 flex snap-x snap-mandatory items-start gap-2.5 overflow-x-auto px-3 pt-2 pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {piles.map((pile) => (
              <li key={pile.hall} data-slot="crowd-pile" className={cn(crowdCard, "w-[min(17rem,82%)] shrink-0 animate-agent-in snap-center p-2.5 shadow-xs motion-reduce:animate-none")}>
                {pileCard(pile)}
              </li>
            ))}
          </ul>
        )
      )}

      <header ref={header} className="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-x-4 gap-y-2 p-3 pb-1 sm:px-5 sm:pt-4 *:pointer-events-auto">
        <div className="min-w-0">
          <div className="flex h-6 items-center gap-1">
            <h2 id={headingId} ref={name} tabIndex={-1} className="truncate text-sm font-medium text-muted-foreground outline-none">
              {title}
            </h2>
            <details className="relative shrink-0" onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && event.currentTarget.removeAttribute("open")}>
              <summary aria-label="About this test" className={cn("grid size-7 cursor-pointer list-none place-items-center rounded-full text-muted-foreground transition-colors hover:text-foreground [&::-webkit-details-marker]:hidden", focusRing)}>
                <Info aria-hidden className="size-4 stroke-[1.75]" />
              </summary>
              <div className={cn(crowdCard, "absolute top-8 left-0 z-30 w-64 max-w-[70vw] space-y-2 p-3 text-xs/4.5 text-muted-foreground")}>
                <p>The result is a range as long as some results are not checked. The agent says it helped them, but nothing confirms it.</p>
                {about && <div>{about}</div>}
              </div>
            </details>
          </div>
          <p data-slot="crowd-share" className="text-3xl/9 font-semibold tracking-tight whitespace-nowrap tabular-nums sm:text-4xl/11">
            {share ? `${share.low === share.high ? share.low : `${share.low} to ${share.high}`}%` : "–"} <span className="text-lg font-medium tracking-normal text-muted-foreground">helped</span>
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span aria-hidden className="flex h-1.5 w-40 overflow-hidden rounded-full bg-foreground/12 max-sm:hidden">
              <span className="bg-foreground" style={{ width: part(counts.helped) }} />
              <span className="bg-attention" style={{ width: part(counts.unchecked) }} />
            </span>
            <ul className="-mx-1.5 flex">
              {(["helped", "stuck", "handed-over"] as const).map((state) => {
                const active = view?.by === "state" && view.state === state
                return (
                  <li key={state}>
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => (active ? close() : moveTo({ view: { by: "state", state } }))}
                      className={cn("flex h-6 items-center gap-1 rounded-md px-1.5 text-xs text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground aria-pressed:bg-foreground/8 aria-pressed:text-foreground max-sm:h-8", focusRing)}
                    >
                      <span className="font-semibold text-foreground tabular-nums">{count(counts[state])}</span> {stateNames[state].toLowerCase()}
                    </button>
                  </li>
                )
              })}
            </ul>
            {drawn < 1 && <span className="text-xs text-muted-foreground tabular-nums">About {count(mostWalkers)} of {count(crowd.people.length)} drawn</span>}
          </div>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          <button type="button" disabled={unchecked.length === 0} onClick={nextUnchecked} aria-label={unchecked.length === 0 ? "0 not checked" : `${unchecked.length} not checked, show the next`} className={cn(crowdChip, "disabled:text-muted-foreground disabled:opacity-100")}>
            {unchecked.length > 0 && <span aria-hidden className="size-2 rounded-full bg-attention" />}
            {count(unchecked.length)} not checked
            {unchecked.length > 0 && <ChevronRight aria-hidden className="-mr-1 text-muted-foreground" />}
          </button>
          {crowd.people.some(({ customer }) => customer.kind) && (
            <button type="button" aria-label="Who gets stuck" aria-expanded={view?.by === "who"} onClick={() => (view?.by === "who" ? close() : moveTo({ view: { by: "who" } }))} className={crowdChip}>
              <Users aria-hidden /> Who
            </button>
          )}
          {/* One card at a time. */}
          <div className="contents" onClick={() => (view || openId) && close()}>{actions}</div>
        </div>
      </header>

      {customers.length === 0 && (
        <p className="absolute inset-x-0 text-center text-[0.8125rem] text-muted-foreground" style={{ top: top + (upright ? stationHeight / 2 : floor.pool.from + 40) }}>No customers yet</p>
      )}

      {(person || view) && (
        <div
          key={person ? "person" : "list"}
          ref={panel}
          data-slot="crowd-panel"
          className={cn(crowdCard, "absolute z-20 flex flex-col overflow-hidden motion-reduce:animate-none", upright ? "inset-x-3 bottom-21 animate-agent-rise" : "animate-agent-in", upright && (person ? "h-[54%]" : "max-h-[54%]"))}
          style={upright ? undefined : { ...panelAt(), width: PANEL, [person ? "height" : "maxHeight"]: panelHeight }}
        >
          {person ? (
            <Conversation
              key={person.customer.id}
              person={person}
              steps={steps}
              now={now}
              heading={heading}
              back={view ? viewName : undefined}
              onBack={() => moveTo({})}
              onClose={close}
              place={position === -1 ? undefined : `${position + 1}/${siblings.length}`}
              onEarlier={position > 0 ? () => moveTo({ person: siblings[position - 1]!.customer.id }) : undefined}
              onLater={position !== -1 && position < siblings.length - 1 ? () => moveTo({ person: siblings[position + 1]!.customer.id }) : undefined}
              onJudge={onJudge && judge}
              busy={busy}
              failed={failed}
            />
          ) : (
            <>
              <div className="flex items-start gap-1 p-2 pl-3.5">
                {view?.by === "kind" && (
                  <button type="button" aria-label="Back to all kinds" className={cn(iconButton, "-ml-2")} onClick={() => moveTo({ view: { by: "who" } })}>
                    <ArrowLeft aria-hidden />
                  </button>
                )}
                <h3 ref={heading} tabIndex={-1} className="mr-auto min-w-0 py-1.5 text-sm/5 font-semibold text-pretty outline-none">
                  {view?.by === "state" && view.state === "unchecked" && <span aria-hidden className="mr-2 mb-px inline-block size-2 rounded-full bg-attention" />}
                  {viewName}
                  {group && <span className="ml-2 font-normal text-muted-foreground tabular-nums">{count(group.length)}{view?.by === "kind" && `/${kinds.find((kind) => kind.name === view.name)?.of ?? 0}`}</span>}
                </h3>
                <button type="button" aria-label="Close" className={iconButton} onClick={close}>
                  <X aria-hidden />
                </button>
              </div>
              {view?.by === "who" ? (
                <ul className="min-h-0 space-y-1 overflow-y-auto px-3 pb-3">
                  {kinds.map((item) => (
                    <Share key={item.name} group={item} detail={`${item.people.length}/${item.of}`} onOpen={() => moveTo({ view: { by: "kind", name: item.name } })} />
                  ))}
                  {kinds.length === 0 && <li className="px-0.5 text-xs text-muted-foreground">No results yet</li>}
                </ul>
              ) : (
                <>
                  <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-2 [scrollbar-width:thin]">
                    {reasonsHere.length > 1 && (
                      <ul aria-label="Causes" className="mb-2 space-y-1">
                        {reasonsHere.map((item) => (
                          <Share key={item.name} group={item} detail={count(item.people.length)} onOpen={() => moveTo({ view: { by: "reason", name: item.name } })} />
                        ))}
                      </ul>
                    )}
                    <ul aria-label="Customers">
                      {group?.slice(0, listed).map(({ customer }) => (
                        <li key={customer.id}>
                          <button type="button" onClick={() => moveTo({ person: customer.id })} className={cn("flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-xs transition-colors hover:bg-muted max-sm:h-10", focusRing)}>
                            <span className="shrink-0 font-medium">{customer.name}</span>
                            <span className="min-w-0 truncate text-muted-foreground">{customer.goal ?? customer.kind}</span>
                          </button>
                        </li>
                      ))}
                      {group && group.length > listed && <li className="px-2 py-1.5 text-xs text-muted-foreground">{count(group.length - listed)} more, all of them in Copy</li>}
                      {group?.length === 0 && <li className="px-2 py-1.5 text-xs text-muted-foreground">Nobody yet</li>}
                    </ul>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 border-t p-2.5">
                    {onRerun && view?.by !== "state" && (
                      <button type="button" className={button} disabled={busy || !group?.length} onClick={() => rerun(group!)}>
                        <RotateCcw aria-hidden /> Run {group?.length === 1 ? "this one" : `these ${group?.length}`} again
                      </button>
                    )}
                    <button type="button" className={cn(small, "text-muted-foreground hover:bg-muted hover:text-foreground")} disabled={busy || !group?.length} onClick={() => copy(group!)}>
                      {copied ? <Check aria-hidden /> : <Copy aria-hidden />} {copied ? "Copied" : "Copy"}
                    </button>
                    <p role="status" className={cn("w-full text-xs empty:hidden", flagged)}>{failed}</p>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      )}
      {failed && !person && !view && (
        <p role="status" className={cn("absolute left-1/2 z-20 -translate-x-1/2 rounded-full border bg-card px-3 py-1 text-xs/4.5 whitespace-nowrap shadow-xs", flagged)} style={{ bottom: BAR + gap + 8 }}>{failed}</p>
      )}

      <div data-slot="crowd-bar" className={cn(crowdCard, "absolute bottom-3 left-1/2 flex w-[min(44rem,calc(100%-1.5rem))] -translate-x-1/2 items-center gap-2.5 p-2 sm:bottom-4 sm:gap-3")} style={{ height: BAR }}>
        <button type="button" className={cn(small, "size-9 justify-center px-0 hover:bg-muted [&_svg]:size-4")} aria-label={playing ? "Pause" : ended ? "Play again" : "Play"} disabled={length === 0} onClick={toggle}>
          {playing ? <Pause aria-hidden /> : ended ? <RotateCcw aria-hidden /> : <Play aria-hidden />}
        </button>
        <span className="w-11 shrink-0 tabular-nums">
          <span className="block text-[0.9375rem]/5 font-semibold">{clock(now)}</span>
          <span className="block text-[0.6875rem]/3.5 whitespace-nowrap text-muted-foreground">of {clock(length)}</span>
        </span>
        <div className="relative h-8 min-w-0 flex-1">
          <Moments crowd={crowd} now={now} />
          <span aria-hidden className="pointer-events-none absolute -top-1 -bottom-1 w-0.5 -translate-x-1/2 rounded-full bg-foreground" style={{ left: `${(now / (length || 1)) * 100}%` }} />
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
            className="peer absolute inset-0 m-0 size-full cursor-ew-resize touch-none opacity-0"
          />
          <span aria-hidden className="pointer-events-none absolute -inset-1 rounded-md peer-focus-visible:outline-2 peer-focus-visible:outline-ring" />
        </div>
        <button type="button" className={cn(small, "h-9 text-muted-foreground tabular-nums hover:bg-muted hover:text-foreground")} aria-label={`Speed: ${speed} times`} onClick={() => setSpeed(speed === 4 ? 1 : speed * 2)}>
          <FastForward aria-hidden /> {speed}×
        </button>
      </div>
    </section>
  )
}

type ConversationProps = {
  person: CrowdPerson
  steps: CrowdStep[]
  now: number
  heading: React.RefObject<HTMLHeadingElement | null>
  /** The list they were opened from. */
  back: string | undefined
  onBack: () => void
  onClose: () => void
  place: string | undefined
  onEarlier: (() => void) | undefined
  onLater: (() => void) | undefined
  onJudge: ((result: "helped" | "stuck") => void) | undefined
  busy: boolean
  failed: string | undefined
}

function Conversation({ person, steps, now, heading, back, onBack, onClose, place, onEarlier, onLater, onJudge, busy, failed }: ConversationProps) {
  const { customer, state } = person
  const box = React.useRef<HTMLDivElement>(null)
  const at = placeAt(person, now)
  const inside = at.type === "in" && state !== "running"
  // While they are inside, you read along.
  const said = at.type === "outside" ? 0 : inside ? Math.ceil(((now - person.start) / (person.end - person.start || 1)) * customer.turns.length) : customer.turns.length
  const turns = customer.turns.slice(0, said)
  // It opens where it ended, because that is where it went wrong.
  React.useLayoutEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight
  }, [said])
  const nameOf = (id: string | undefined) => steps.find((step) => step.id === id)?.name ?? id

  const ending =
    at.type === "outside"
      ? { title: "Not here yet", text: undefined }
      : at.type === "in"
        ? { title: steps[at.hall]?.name, text: undefined }
        : state === "stuck"
          ? { title: `Stuck at ${steps[person.hall]?.name}`, text: reasonOf(customer) }
          : state === "handed-over"
            ? { title: "Handed over", text: customer.reason ?? "No reason given" }
            : state === "helped"
              ? { title: "Helped", text: undefined }
              : { title: "Not checked", text: customer.uncheckedReason ?? "Only the agent says it helped." }

  return (
    <>
      <div className="border-b p-2 pb-2.5 pl-3.5">
        <div className="flex items-center gap-0.5">
        {back && (
          <button type="button" aria-label={`Back to ${back}`} title={back} onClick={onBack} className={cn(iconButton, "-ml-2")}>
            <ArrowLeft aria-hidden />
          </button>
        )}
        <h3 ref={heading} tabIndex={-1} className="mr-auto min-w-0 truncate text-sm/5 font-semibold outline-none">
          {customer.name}
        </h3>
        <button type="button" aria-label="Previous customer" className={cn(iconButton, "w-6 max-sm:w-8")} disabled={!onEarlier} onClick={onEarlier}>
          <ChevronLeft aria-hidden />
        </button>
        <span className="shrink-0 self-center text-[0.6875rem] text-muted-foreground tabular-nums">{place}</span>
        <button type="button" aria-label="Next customer" className={cn(iconButton, "w-6 max-sm:w-8")} disabled={!onLater} onClick={onLater}>
          <ChevronRight aria-hidden />
        </button>
        <button type="button" aria-label="Close" className={iconButton} onClick={onClose}>
          <X aria-hidden />
        </button>
      </div>
      <p title={[customer.goal, customer.kind].filter(Boolean).join(". ")} className="truncate pr-1.5 text-xs/4 text-muted-foreground">{customer.goal ?? customer.kind}</p>
      </div>

      <div ref={box} tabIndex={0} aria-label="Conversation" role="region" className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain px-3.5 pb-3 [scrollbar-width:thin]", focusRing, "focus-visible:-outline-offset-2")}>
        {turns.map((turn, index) => (
          <React.Fragment key={index}>
            {turn.step !== undefined && turn.step !== turns[index - 1]?.step && (
              <p data-slot="crowd-step" className="flex items-center gap-2.5 pt-4 pb-1 text-xs font-medium text-muted-foreground after:h-px after:flex-1 after:bg-border">
                {nameOf(turn.step)}
              </p>
            )}
            <div data-slot="crowd-turn" data-problem={turn.problem !== undefined || undefined} className="py-1.5 text-[0.8125rem]/4.5">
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
        {customer.turns.length === 0 && <p className="pt-4 text-[0.8125rem] text-muted-foreground">No conversation in this result</p>}
      </div>

      <div data-slot="crowd-ending" className="border-t px-3.5 py-3 text-xs/4.5">
        <div className="flex items-center gap-2">
          <Figure className={figureColor[at.type === "in" || at.type === "outside" ? "running" : state]} />
          <p className="mr-auto min-w-0 truncate text-[0.8125rem] font-medium">{ending.title}</p>
          {at.type !== "in" && at.type !== "outside" && state !== "unchecked" && (
            <span title={customer.checkedBy ? "Who or what checked this result" : "This is what your test reported"} className="flex min-w-0 items-center gap-1 text-muted-foreground">
              {customer.checkedBy ? <><Check aria-hidden className="size-3.5 shrink-0 stroke-[1.75]" /><span className="sr-only">Checked by </span><span className="truncate">{customer.checkedBy}</span></> : "Not confirmed"}
            </span>
          )}
        </div>
        {ending.text && <p className="mt-1 text-pretty text-muted-foreground">{ending.text}</p>}
        {at.type === "unchecked" && onJudge && (
          <div role="group" aria-label="You read it. Were they helped?" className="mt-2.5 flex gap-2">
            <button type="button" className={cn(button, "flex-1 justify-center")} disabled={busy} onClick={() => onJudge("helped")}>
              Helped
            </button>
            <button type="button" className={cn(button, "flex-1 justify-center")} disabled={busy} onClick={() => onJudge("stuck")}>
              Not helped
            </button>
          </div>
        )}
        <p role="status" className={cn("mt-2 empty:hidden", flagged)}>
          {failed}
        </p>
      </div>
    </>
  )
}
