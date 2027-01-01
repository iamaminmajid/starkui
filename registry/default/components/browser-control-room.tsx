"use client"

import * as React from "react"
import { Check, ChevronRight, Info, LayoutGrid, ListChecks, LoaderCircle, PencilLine, Undo2, X, ZoomIn, ZoomOut } from "lucide-react"

import {
  addAction,
  describeAction,
  formatCountdown,
  formatSpan,
  isLost,
  isUnchecked,
  makeBrief,
  openPoints,
  standingOf,
  waitingLine,
  type Brief,
  type PersonAction,
  type RoomBrowser,
  type Standing,
} from "@/registry/default/lib/browser-control-room/room"
import type { ScreenControls } from "@/registry/default/components/browser-control-room/screens"
import { hangStage, hangWall, type WallBox } from "@/registry/default/lib/browser-control-room/wall"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

export type BrowserControlRoomProps = Omit<React.ComponentProps<"section">, "about" | "children" | "title"> & {
  title?: string
  /** Opens from a small "i" beside the title. */
  about?: React.ReactNode
  browsers: RoomBrowser[]
  /** The person looking at the room. */
  me: { id: string; name: string }
  /** The live page of a browser, such as <RemoteScreen> or <LiveViewScreen>. It is laid out in the page's own pixels. */
  renderScreen: (browser: RoomBrowser, controls: ScreenControls) => React.ReactNode
  /** Stop the agent first, then change `holder`. If it rejects, its message is shown and nothing changes. */
  onTake: (id: string) => Promise<void | { settled: boolean }>
  /** The agent gets this brief, and has to read the page again before it goes on. */
  onHandBack: (id: string, brief: Brief) => void | Promise<unknown>
  /** Answers a question without a takeover. */
  onAnswer?: (id: string, optionId: string) => void | Promise<unknown>
  /** Ends the work in this browser for good. Leave it out to hide the button. */
  onEnd?: (id: string) => void | Promise<unknown>
  /** A person looked at a result and confirms it. */
  onCheck?: (id: string, claimId: string) => void
  /** After how many milliseconds a picture counts as old. */
  staleAfter?: number
}

const focus = "focus-visible:outline-2 focus-visible:outline-ring"
const small = cn(
  "inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 text-[0.8125rem] font-medium whitespace-nowrap transition-[transform,background-color,color,opacity] active:scale-97 disabled:pointer-events-none disabled:opacity-50 max-sm:h-10 motion-reduce:transition-none [&_svg]:size-3.5 [&_svg]:stroke-[1.75]",
  focus
)
const solid = cn(small, "bg-primary text-primary-foreground hover:opacity-90")
const outlined = cn(small, "border bg-background shadow-xs hover:bg-muted")
const icon = cn(small, "min-w-9 px-2 text-muted-foreground tabular-nums hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground max-sm:min-w-10 [&_svg]:size-4")
const chip = cn(small, "h-8 rounded-full border bg-card px-3 tabular-nums shadow-xs hover:bg-muted max-sm:h-9")
const surface = "rounded-2xl border bg-card text-card-foreground shadow-lift"

const glide = "duration-600 ease-[cubic-bezier(0.22,0.9,0.28,1)] motion-reduce:transition-none"
const phone = 640
const bar = 36
/** The even wall, chosen by hand. */
const everyone = Symbol("everyone")

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`

function useSize(ref: React.RefObject<HTMLElement | null>) {
  const [size, setSize] = React.useState({ width: 0, height: 0 })
  React.useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const read = () => setSize((old) => (old.width === element.clientWidth && old.height === element.clientHeight ? old : { width: element.clientWidth, height: element.clientHeight }))
    read()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(read)
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])
  return size
}

function useNow() {
  const [now, setNow] = React.useState(() => Date.now())
  React.useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  return now
}

type Hand = "you" | "person" | "agent" | "nobody"
const handOf = (browser: RoomBrowser, standing: Standing): Hand =>
  standing === "yours" ? "you" : standing === "theirs" ? "person" : browser.holder.kind === "agent" && (standing === "working" || standing === "lost") ? "agent" : "nobody"

/** Whoever has the mouse is in control: filled for a person, hollow for an agent, dashed for nobody. */
function Mouse({ hand, className }: { hand: Hand; className?: string }) {
  return (
    <svg
      aria-hidden
      data-hand={hand}
      viewBox="0 0 16 16"
      className={cn("size-3.5 shrink-0 stroke-current stroke-[1.4]", hand === "you" || hand === "person" ? "fill-current" : "fill-none", hand === "nobody" && "opacity-60", className)}
      strokeDasharray={hand === "nobody" ? "2 1.8" : undefined}
      strokeLinejoin="round"
    >
      <path d="M3 1.8v11.4l3.1-2.8 1.9 4.2 2.1-.9-1.9-4.1h4.1z" />
    </svg>
  )
}

/** The agent's own pointer, drawn on the page. */
function AgentPointer({ browser, scale, named }: { browser: RoomBrowser; scale: number; named: boolean }) {
  const { x, y, pressed } = browser.pointer!
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute top-0 left-0 transition-transform duration-500 ease-[cubic-bezier(0.3,0,0.2,1)] motion-reduce:transition-none"
      style={{ transform: `translate(${x}px, ${y}px) scale(${1 / Math.max(scale, 0.25)})` }}
    >
      {pressed && <span className="absolute -top-4 -left-4 size-8 animate-ping rounded-full border-2 border-neutral-900 bg-neutral-900/15 [animation-iteration-count:1] motion-reduce:animate-none" />}
      <svg viewBox="0 0 16 16" className="absolute -top-0.5 -left-1 size-4.5 fill-white stroke-neutral-900 stroke-[1.4]" strokeLinejoin="round">
        <path d="M3 1.8v11.4l3.1-2.8 1.9 4.2 2.1-.9-1.9-4.1h4.1z" />
      </svg>
      {named && browser.agent && <span className="absolute top-3.5 left-3 rounded-md bg-neutral-900 px-1.5 py-0.5 text-[0.6875rem]/4 font-medium whitespace-nowrap text-white">{browser.agent}</span>}
    </div>
  )
}

/** The mark for something nobody verified. */
const DoubtMark = ({ className }: { className?: string }) => (
  <span role="img" aria-label="Not checked" className={cn("grid size-4 shrink-0 place-items-center rounded-full bg-attention text-[0.625rem] font-bold text-attention-foreground", className)}>?</span>
)
const Dot = ({ className }: { className?: string }) => <span aria-hidden className={cn("size-2 shrink-0 rounded-full bg-attention", className)} />

type Session = { actions: PersonAction[]; note: string; busy?: "take" | "back" | "end" | "answer"; problem?: string; late?: boolean; ending?: boolean }
const fresh: Session = { actions: [], note: "" }

type Size = "front" | "side" | "strip" | "wall"
type Card = "about" | "did" | "note" | "claims"

/** Live browsers of many agents. The one that needs you comes to the front, you take its mouse, and hand it back. */
export function BrowserControlRoom({
  title = "Browsers",
  about,
  browsers,
  me,
  renderScreen,
  onTake,
  onHandBack,
  onAnswer,
  onEnd,
  onCheck,
  staleAfter = 12_000,
  className,
  style,
  ...props
}: BrowserControlRoomProps) {
  const wall = React.useRef<HTMLDivElement>(null)
  const controls = React.useRef<HTMLDivElement>(null)
  const size = useSize(wall)
  const now = useNow()
  const measured = size.width > 0
  // The first hanging happens at once. Only changes after that glide.
  const [gliding, setGliding] = React.useState(false)
  React.useEffect(() => {
    if (!measured) return
    const timer = setTimeout(() => setGliding(true), 60)
    return () => clearTimeout(timer)
  }, [measured])
  /** Null lets the room decide: whoever waits comes to the front. */
  const [chosen, setChosen] = React.useState<string | typeof everyone | null>(null)
  const [card, setCard] = React.useState<Card | null>(null)
  const [closer, setCloser] = React.useState(false)
  const [sessions, setSessions] = React.useState<Record<string, Session>>({})
  const release = React.useRef<ReturnType<typeof setTimeout>>(undefined)
  React.useEffect(() => () => clearTimeout(release.current), [])

  const sessionOf = (id: string) => sessions[id] ?? fresh
  const change = React.useCallback((id: string, next: Partial<Session> | ((old: Session) => Partial<Session>)) => {
    setSessions((all) => {
      const old = all[id] ?? fresh
      return { ...all, [id]: { ...old, ...(typeof next === "function" ? next(old) : next) } }
    })
  }, [])

  const standings = new Map(browsers.map((browser) => [browser.id, standingOf(browser, me.id, now, staleAfter)]))
  const waiting = waitingLine(browsers)
  const mine = browsers.filter((browser) => standings.get(browser.id) === "yours")
  const agents = browsers.filter((browser) => handOf(browser, standings.get(browser.id)!) === "agent")
  const lost = browsers.filter((browser) => browser.holder.kind !== "person" && isLost(browser, now, staleAfter))
  const unchecked = browsers.filter((browser) => openPoints(browser) > 0)
  const uncheckedCount = unchecked.reduce((sum, browser) => sum + openPoints(browser), 0)

  // Whoever is in front stays there while it waits, also if someone more urgent joins the line.
  const inFront = React.useRef<string | null>(null)
  const front =
    chosen === everyone ? undefined : (browsers.find((browser) => browser.id === chosen) ?? waiting.find((browser) => browser.id === inFront.current) ?? waiting[0])
  React.useEffect(() => void (inFront.current = front?.id ?? null))
  const driving = front !== undefined && standings.get(front.id) === "yours"

  const onPhone = measured && size.width < phone
  const gap = front ? 10 : 16
  const ratio = Math.min(0.75, Math.max(0.5, ...browsers.map((browser) => browser.height / browser.width)))
  const frontRatio = front ? Math.min(1, front.height / front.width) : ratio
  const beside = front ? [...mine, ...waiting].filter((browser) => browser !== front).slice(0, 2).map(({ id }) => id) : []
  const others = browsers.filter((browser) => browser !== front && !beside.includes(browser.id)).map(({ id }) => id)
  const shape = JSON.stringify([front?.id ?? null, beside, others])
  const { boxes, height, sides, controlsAt } = React.useMemo(() => {
    const options = { width: size.width, height: onPhone ? undefined : size.height, gap, ratio }
    return front ? hangStage(front.id, beside, others, { ...options, frontRatio, bar, controls: onPhone ? 72 : 76 }) : { ...hangWall(others, options), sides: [], controlsAt: 0 }
    // `shape` stands for everything about the browsers that matters here.
  }, [shape, size.width, size.height, onPhone, ratio, frontRatio, gap])

  const open = (id: string | null, show: Card | null = null) => {
    clearTimeout(release.current)
    setChosen(id ?? everyone)
    setCard(show)
    setCloser(false)
    if (id && onPhone) wall.current?.scrollIntoView?.({ block: "start" })
  }
  /** Leaves a moment to see the agent go on, and then makes room for the next one. */
  const letGo = (id: string) => {
    clearTimeout(release.current)
    setCard(null)
    setCloser(false)
    release.current = setTimeout(() => setChosen((now) => (now === id ? null : now)), 2600)
  }
  const attempt = async (id: string, busy: Session["busy"], work: () => unknown, after?: (result: unknown) => void) => {
    change(id, { busy, problem: undefined })
    try {
      const result = await work()
      change(id, { busy: undefined })
      after?.(result)
    } catch (error) {
      change(id, { busy: undefined, problem: error instanceof Error && error.message ? error.message : "That didn’t work. Try again." })
    }
  }
  const take = (id: string) => {
    open(id)
    void attempt(id, "take", () => onTake(id), (result) =>
      change(id, { actions: [], note: "", ending: false, late: (result as { settled?: boolean } | undefined)?.settled === false })
    )
  }
  const handBack = (browser: RoomBrowser) => {
    const { actions, note } = sessionOf(browser.id)
    const since = browser.holder.kind === "person" ? browser.holder.since : undefined
    void attempt(browser.id, "back", () => onHandBack(browser.id, makeBrief(actions, note, since ? (Date.now() - since) / 1000 : 0)), () => {
      change(browser.id, { actions: [], note: "", late: false, ending: false })
      letGo(browser.id)
    })
  }

  const after = <T extends RoomBrowser>(list: T[]) => list[(list.findIndex((browser) => browser === front) + 1) % Math.max(1, list.length)]
  const next = after(waiting)
  const edgeOf = (box?: WallBox) => (!box || box.x < 70 ? "start" : box.x + box.width > size.width - 70 ? "end" : "middle")
  const nextUnchecked = after(unchecked)
  const more = waiting.filter((browser) => browser !== front).length

  return (
    <section
      data-slot="browser-control-room"
      aria-label={title}
      className={cn("flex h-184 flex-col text-sm text-foreground", className)}
      style={onPhone ? { ...style, height: "auto" } : style}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.defaultPrevented) return
        if (card) setCard(null)
        else if (front && !driving) open(null)
      }}
      {...props}
    >
      <header className="relative z-40 flex flex-wrap items-start justify-between gap-x-4 gap-y-2 pb-3.5">
        <div className="min-w-0">
          <div className="flex items-center">
            <h2 className="truncate text-base/7 font-semibold">{title}</h2>
            {about && (
              <details className="ml-1 shrink-0 sm:relative" onKeyDown={(event) => event.key === "Escape" && (event.preventDefault(), event.currentTarget.removeAttribute("open"))}>
                <summary aria-label="About this" className={cn("grid size-7 cursor-pointer list-none place-items-center rounded-full text-muted-foreground transition-colors hover:text-foreground [&::-webkit-details-marker]:hidden", focus)}>
                  <Info aria-hidden className="size-4 stroke-[1.75]" />
                </summary>
                <div className={cn(surface, "absolute top-8 left-0 z-50 w-80 max-w-full p-3.5 text-left sm:max-w-none text-xs/4.5 text-muted-foreground")}>{about}</div>
              </details>
            )}
          </div>
          <p className="flex items-center gap-3 text-xs/4.5 text-muted-foreground tabular-nums">
            <span role="img" aria-label={`${plural(agents.length, "agent")} at work`} title="Agents at work" className="inline-flex items-center gap-1">
              <Mouse hand="agent" className="size-3" />
              {agents.length}
            </span>
            {mine.length > 0 && (
              <span role="img" aria-label={`${mine.length} with you`} title="With you" className="inline-flex items-center gap-1 text-foreground">
                <Mouse hand="you" className="size-3" />
                {mine.length}
              </span>
            )}
            {lost.length > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <Dot className="size-1.5" />
                {lost.length} without picture
              </span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={waiting.length === 0}
            onClick={() => next && open(next.id)}
            aria-label={waiting.length === 0 ? "Nobody needs you" : `${waiting.length} ${waiting.length === 1 ? "needs" : "need"} you, show the next`}
            className={cn(chip, "disabled:text-muted-foreground disabled:opacity-100")}
          >
            {waiting.length > 0 && <Dot />}
            {waiting.length === 0 ? "Nobody needs you" : `${waiting.length} ${waiting.length === 1 ? "needs" : "need"} you`}
            {(more > 0 || (waiting.length > 0 && !front)) && <ChevronRight aria-hidden className="-mr-1 text-muted-foreground" />}
          </button>
          {nextUnchecked && (
            <button type="button" className={chip} onClick={() => open(nextUnchecked.id, "claims")}>
              <DoubtMark /> {uncheckedCount}
              <span className="max-sm:sr-only">not checked</span>
            </button>
          )}
          <button type="button" aria-label="Show all the same size" title="All" aria-pressed={!front} onClick={() => (front ? open(null) : setChosen(null))} className={cn(chip, "px-2 text-muted-foreground aria-pressed:bg-muted aria-pressed:text-foreground")}>
            <LayoutGrid aria-hidden />
          </button>
        </div>
      </header>
      <p role="status" className="sr-only">
        {waiting.map((browser) => `${browser.job}: ${browser.ask?.title ?? "needs you"}`).join(". ")}
      </p>

      {/* The boxes never decide how big this is, or measuring it would go round in circles. */}
      <div ref={wall} data-slot="browser-wall" className="relative min-h-0 flex-1 scroll-mt-4" style={onPhone ? { height, flex: "none" } : undefined}>
        <div className={cn(!onPhone && "absolute -inset-1 p-1", !onPhone && height > size.height + 1 && "overflow-x-hidden overflow-y-auto")}>
          <div className={cn("relative", !gliding && "[&_*]:transition-none!")} style={{ height }}>
            {browsers.map((browser) => (
              <Tile
                key={browser.id}
                browser={browser}
                box={boxes.get(browser.id)}
                size={browser === front ? "front" : sides.includes(browser.id) ? "side" : front ? "strip" : "wall"}
                standing={standings.get(browser.id)!}
                now={now}
                staleAfter={staleAfter}
                hushed={driving && browser !== front}
                busy={sessionOf(browser.id).busy}
                closer={closer}
                coveredOn={sides.indexOf(browser.id) === 0 ? "left" : "right"}
                edge={edgeOf(boxes.get(browser.id))}
                renderScreen={renderScreen}
                onOpen={() => open(browser.id)}
                onClose={() => open(null)}
                onChange={(update) => change(browser.id, update)}
                onLeave={() => controls.current?.focus()}
              />
            ))}
            {front && (
              <Controls
                key={front.id}
                ref={controls}
                top={controlsAt}
                browser={front}
                standing={standings.get(front.id)!}
                now={now}
                session={sessionOf(front.id)}
                card={card}
                zoom={(boxes.get(front.id)?.width ?? front.width) / front.width < 0.5 ? closer : undefined}
                onZoom={() => setCloser(!closer)}
                onCard={setCard}
                onChange={(update) => change(front.id, update)}
                onTake={() => take(front.id)}
                onHandBack={() => handBack(front)}
                onAnswer={onAnswer && ((option) => void attempt(front.id, "answer", () => onAnswer(front.id, option), () => letGo(front.id)))}
                onEnd={onEnd && (() => void attempt(front.id, "end", () => onEnd(front.id), () => (change(front.id, fresh), letGo(front.id))))}
                onCheck={onCheck && ((claim) => onCheck(front.id, claim))}
              />
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

/** In a few words, how it stands with a browser. */
function lineOf(browser: RoomBrowser, standing: Standing, now: number) {
  switch (standing) {
    case "yours":
      return "With you"
    case "theirs":
      return browser.holder.kind === "person" ? `With ${browser.holder.name}` : ""
    case "lost":
      return browser.seenAt === undefined ? "No picture yet" : `No picture for ${formatSpan((now - browser.seenAt) / 1000)}`
    case "asking":
      return browser.ask?.title ?? `${browser.agent ?? "The agent"} needs you`
    case "working":
      return browser.doing ?? "Working"
    case "idle":
      return "No agent"
    case "unchecked":
      return browser.claims?.length ? `Done, ${openPoints(browser)} not checked` : "Done, but it didn’t say what it did"
    case "done":
      return "Done and checked"
    case "stopped":
      return "Ended"
  }
}

/** One mark per state. Most of the time there is none, because a working agent shows by itself. */
function Mark({ standing }: { standing: Standing }) {
  if (standing === "asking" || standing === "lost") return <Dot className="size-2.5" />
  if (standing === "unchecked") return <DoubtMark />
  if (standing === "yours" || standing === "theirs") return <Mouse hand="you" />
  if (standing === "done") return <Check aria-hidden className="size-3.5 stroke-[2.5] text-success" />
  return null
}

type TileProps = {
  browser: RoomBrowser
  box?: WallBox
  size: Size
  standing: Standing
  now: number
  staleAfter: number
  /** You are working in another browser, so this one steps back. */
  hushed: boolean
  busy: Session["busy"]
  closer: boolean
  /** Which edge of a browser at the side lies under the front one. */
  coveredOn: "left" | "right"
  /** Where it hangs, so that its name never sticks out. */
  edge: "start" | "middle" | "end"
  renderScreen: BrowserControlRoomProps["renderScreen"]
  onOpen: () => void
  onClose: () => void
  onChange: (update: Partial<Session> | ((old: Session) => Partial<Session>)) => void
  onLeave: () => void
}

function Tile({ browser, box, size, standing, now, staleAfter, hushed, busy, closer, coveredOn, edge, renderScreen, onOpen, onClose, onChange, onLeave }: TileProps) {
  const titleId = React.useId()
  const agent = browser.agent ?? "The agent"
  const front = size === "front"
  const large = front || size === "side"
  const yours = standing === "yours"
  const lost = isLost(browser, now, staleAfter)
  const hand = handOf(browser, standing)
  const line = lineOf(browser, standing, now)

  const width = box?.width ?? 0
  const screenHeight = Math.max(0, (box?.height ?? 0) - (large ? bar : size === "wall" ? 26 : 0))
  const fit = width > 0 ? Math.min(width / browser.width, screenHeight / browser.height) : 0.2
  // On a phone, a whole page is too small to hit anything.
  const zoomed = front && fit < 0.5 && closer
  const scale = zoomed ? 0.7 : fit
  const view = React.useRef<HTMLDivElement>(null)
  // Most pages have what matters in the middle.
  React.useLayoutEffect(() => {
    const element = view.current
    if (element) element.scrollLeft = zoomed ? (element.scrollWidth - element.clientWidth) / 2 : 0
    if (element && !zoomed) element.scrollTop = 0
  }, [zoomed])

  const report = (action: PersonAction) => onChange((old) => ({ actions: addAction(old.actions, action) }))

  const until = browser.ask?.until === undefined ? null : (browser.ask.until - now) / 1000
  const time =
    standing === "asking" && browser.ask
      ? until === null
        ? formatSpan((now - browser.ask.since) / 1000)
        : until > 0
          ? formatCountdown(until)
          : "Time ran out"
      : browser.holder.kind === "person" && browser.holder.since
        ? formatSpan((now - browser.holder.since) / 1000)
        : ""

  return (
    <article
      aria-labelledby={titleId}
      data-slot="browser-tile"
      data-size={size}
      data-standing={standing}
      className={cn(
        "group absolute top-0 left-0 flex flex-col transition-[transform,width,height,opacity]",
        glide,
        front ? "z-20" : size === "side" ? "z-10" : "z-0 hover:z-30 focus-within:z-30",
        hushed && "opacity-55 hover:opacity-100 focus-within:opacity-100",
        !box && "invisible"
      )}
      style={{ width, height: box?.height ?? 0, transform: `translate(${box?.x ?? 0}px, ${box?.y ?? 0}px)` }}
    >
      <div
        className={cn(
          "flex min-h-0 flex-col overflow-hidden bg-card text-card-foreground ring-1 ring-border transition-[border-radius,box-shadow] duration-500 motion-reduce:transition-none",
          front ? "rounded-xl shadow-[0_2px_4px_var(--lift-near),0_28px_64px_-20px_var(--lift-far)]" : large ? "rounded-xl shadow-lift" : "rounded-lg",
          front && yours && "ring-2 ring-primary",
          (front || size === "wall") && standing === "asking" && "ring-2 ring-attention"
        )}
      >
        {large && (
          <div
            data-slot="browser-hand"
            className={cn("flex shrink-0 items-center gap-2 px-3 text-[0.8125rem] transition-colors duration-300 motion-reduce:transition-none", yours ? "bg-primary text-primary-foreground" : "border-b bg-card")}
            style={{ height: bar, [coveredOn === "left" ? "paddingLeft" : "paddingRight"]: size === "side" ? 40 : undefined }}
          >
            {standing === "asking" ? <Dot /> : standing === "unchecked" ? <DoubtMark /> : <Mouse hand={hand} />}
            <h3 id={titleId} className="min-w-0 truncate font-medium">
              {(standing === "asking" || yours) && browser.ask ? browser.ask.title : browser.job}
            </h3>
            <span className="ml-auto shrink-0 tabular-nums opacity-65">{busy === "take" ? `${agent} is letting go` : time}</span>
            {front && !yours && (
              <button type="button" aria-label="Back to all" onClick={onClose} className={cn("-mr-1.5 grid size-7 shrink-0 cursor-pointer place-items-center rounded-md text-muted-foreground hover:bg-muted max-sm:size-8", focus)}>
                <X aria-hidden className="size-4 stroke-[1.75]" />
              </button>
            )}
          </div>
        )}

        <div ref={view} className={cn("relative shrink-0 bg-muted transition-[height]", zoomed ? "overflow-auto overscroll-contain" : "overflow-hidden", glide)} style={{ height: screenHeight }}>
          {zoomed && <div aria-hidden style={{ width: browser.width * scale, height: browser.height * scale }} />}
          <div
            className={cn("absolute top-0 left-0 origin-top-left transition-transform", glide)}
            style={{ width: browser.width, height: browser.height, transform: `translateX(${Math.max(0, (width - browser.width * scale) / 2)}px) scale(${scale})` }}
          >
            {renderScreen(browser, { driving: yours && front, large: front, zoomed, report, leave: onLeave })}
            {browser.pointer && hand !== "you" && hand !== "person" && !lost && <AgentPointer browser={browser} scale={scale} named={large} />}
          </div>
          {lost && (
            <div data-slot="browser-lost" className="absolute inset-0 grid place-items-center bg-card/80 p-3 text-center">
              <div aria-hidden className="absolute inset-0 bg-[repeating-linear-gradient(135deg,var(--foreground)_0_1.5px,transparent_1.5px_8px)] opacity-12" />
              {front && (
                <p className={cn(surface, "relative rounded-full px-4 py-1.5 text-[0.8125rem]")}>
                  <span className={flagged}>{lineOf(browser, "lost", now)}</span>
                  {hand === "agent" && <span className="text-muted-foreground">, {agent} may still click</span>}
                </p>
              )}
            </div>
          )}
          {!front && <button type="button" aria-label={`Look closer: ${browser.job}`} onClick={onOpen} className={cn("absolute inset-0 cursor-pointer rounded-lg focus-visible:-outline-offset-2", focus)} />}
        </div>
      </div>

      {size === "wall" && (
        <div className="flex h-6.5 min-w-0 items-end gap-1.5 text-xs/4">
          <h3 id={titleId} title={line} className="min-w-0 truncate font-medium">
            {browser.job}
          </h3>
          <span className="sr-only">{line}</span>
          <span className="ml-auto flex h-4 shrink-0 items-center">
            <Mark standing={standing} />
          </span>
        </div>
      )}
      {size === "strip" && (
        <>
          {/* The mark sits on the corner, and the name comes when you point at it. */}
          <span className="absolute -top-1.5 -right-1.5 grid min-h-4 min-w-4 place-items-center rounded-full bg-card p-[3px] ring-1 ring-border empty:hidden">
            <Mark standing={standing} />
          </span>
          <div className={cn("pointer-events-none absolute bottom-full mb-1.5 hidden w-max max-w-56 animate-agent-in rounded-lg border bg-card px-2.5 py-1.5 text-xs/4 shadow-lift group-focus-within:block group-hover:block motion-reduce:animate-none", { start: "left-0", middle: "left-1/2 -translate-x-1/2", end: "right-0" }[edge])}>
            <h3 id={titleId} className="truncate font-medium">
              {browser.job}
            </h3>
            <p className="truncate text-muted-foreground">{line}</p>
          </div>
        </>
      )}
    </article>
  )
}

type ControlsProps = {
  ref: React.RefObject<HTMLDivElement | null>
  top: number
  browser: RoomBrowser
  standing: Standing
  now: number
  session: Session
  card: Card | null
  /** Undefined where the page is large enough. */
  zoom?: boolean
  onZoom: () => void
  onCard: (card: Card | null) => void
  onChange: (update: Partial<Session>) => void
  onTake: () => void
  onHandBack: () => void
  onAnswer?: (option: string) => void
  onEnd?: () => void
  onCheck?: (claim: string) => void
}

/** The floating bar below the browser in front. It holds the one thing to do now, and the rest opens from it. */
function Controls({ ref, top, browser, standing, now, session, card, zoom, onZoom, onCard, onChange, onTake, onHandBack, onAnswer, onEnd, onCheck }: ControlsProps) {
  const { actions, note, busy, problem, late, ending } = session
  const agent = browser.agent ?? "The agent"
  const hasAgent = browser.agent !== undefined
  const yours = standing === "yours"
  const asking = standing === "asking"
  const over = standing === "done" || standing === "unchecked" || standing === "stopped"
  const options = asking && onAnswer ? browser.ask?.options : undefined
  const blind = actions.some((action) => action.kind === "unseen")
  const done = actions.filter((action) => action.kind !== "unseen")
  const claims = browser.claims ?? []
  const points = openPoints(browser)
  const toggle = (next: Card) => ({ "aria-expanded": card === next, onClick: () => onCard(card === next ? null : next) })

  return (
    <div
      ref={ref}
      role="group"
      aria-label={`Controls: ${browser.job}`}
      tabIndex={-1}
      data-slot="browser-controls"
      className={cn("absolute top-0 left-1/2 z-30 flex w-max max-w-full flex-col items-center outline-none transition-transform", glide)}
      style={{ transform: `translate(-50%, ${top + 10}px)` }}
      onBlur={(event) => {
        // A click on the page itself also ends up here, because the focus moves into it.
        if (card && !event.currentTarget.contains(event.relatedTarget)) onCard(null)
      }}
    >
      {(problem || late || card) && (
        <div className="absolute bottom-full mb-2.5 flex flex-col items-center gap-2">
          {problem && (
            <p role="alert" className={cn("w-max max-w-80 rounded-full border bg-card px-3 py-1 text-center text-xs/4.5 shadow-xs", flagged)}>
              {problem}
            </p>
          )}
          {late && yours && <p className={cn("w-max max-w-80 rounded-full border bg-card px-3 py-1 text-center text-xs/4.5 shadow-xs", flagged)}>{agent}’s last click may still land</p>}
          {card && (
            <Sheet key={card} label={{ about: "About this browser", did: "What you did", note: `Note for ${agent}`, claims: "Results" }[card]}>
              {card === "about" && (
                <>
                  <p className="text-[0.8125rem]/5 font-medium">{browser.job}</p>
                  {browser.address && <p className="text-xs/4.5 wrap-anywhere text-muted-foreground">{browser.address}</p>}
                  {browser.ask?.why && <p className="mt-2 text-xs/4.5 text-pretty">{browser.ask.why}</p>}
                  {browser.ask && <p className="mt-2 text-xs/4.5 text-muted-foreground">{agent} has waited {formatSpan((now - browser.ask.since) / 1000)}</p>}
                </>
              )}
              {card === "did" && (
                <>
                  <ol aria-label="What you did" className="space-y-0.5 text-xs/4.5">
                    {blind && <li className={flagged}>Not recorded here. Leave a note.</li>}
                    {done.map((action, index) => (
                      <li key={index} className="truncate">
                        {describeAction(action)}
                      </li>
                    ))}
                    {done.length === 0 && !blind && <li className="text-muted-foreground">Nothing yet</li>}
                  </ol>
                  <p className="mt-2 border-t pt-2 text-xs/4.5 text-muted-foreground">{agent} sees this list, never what you typed.</p>
                </>
              )}
              {card === "note" && (
                <textarea
                  aria-label={`Note for ${agent}`}
                  placeholder={`Note for ${agent}`}
                  value={note}
                  rows={3}
                  onChange={(event) => onChange({ note: event.target.value })}
                  className="block w-full resize-none bg-transparent text-base/5 outline-none placeholder:text-muted-foreground md:text-[0.8125rem]/5"
                />
              )}
              {card === "claims" && <Claims browser={browser} onCheck={onCheck} />}
            </Sheet>
          )}
        </div>
      )}

      <div className={cn(surface, "flex max-w-full flex-wrap items-center justify-center gap-1 p-1.5")}>
        <button type="button" aria-label="About this browser" className={icon} {...toggle("about")}>
          <Info aria-hidden />
        </button>
        {zoom !== undefined && (
          <button type="button" aria-label="Zoom in" aria-pressed={zoom} onClick={onZoom} className={icon}>
            {zoom ? <ZoomOut aria-hidden /> : <ZoomIn aria-hidden />}
          </button>
        )}
        {!yours && !asking && standing !== "lost" && claims.length === 0 && points === 0 && (
          <span className="flex max-w-56 min-w-0 items-center gap-1.5 px-1.5 text-[0.8125rem] text-muted-foreground max-sm:max-w-36">
            <span className="truncate">{lineOf(browser, standing, now)}</span>
          </span>
        )}
        {(claims.length > 0 || points > 0) && !yours && (
          <button type="button" className={cn(icon, "text-foreground")} {...toggle("claims")}>
            {points > 0 ? <DoubtMark /> : <Check aria-hidden className="stroke-[2.5] text-success" />}
            {points > 0 ? `${points} not checked` : `${claims.length} checked`}
          </button>
        )}
        {yours && (
          <>
            <button type="button" aria-label={`What you did: ${blind ? "not recorded" : done.length}`} className={icon} {...toggle("did")}>
              <ListChecks aria-hidden />
              {blind ? <Dot /> : done.length > 0 && done.length}
            </button>
            {hasAgent && (
              <button type="button" aria-label={note.trim() ? "Change the note" : "Add a note"} className={cn(icon, note.trim() && "text-foreground")} {...toggle("note")}>
                <PencilLine aria-hidden />
                {note.trim() && <span aria-hidden className="size-1.5 rounded-full bg-foreground" />}
              </button>
            )}
            {onEnd && hasAgent && (
              <button type="button" className={cn(icon, "px-2.5")} disabled={busy !== undefined} onBlur={() => ending && onChange({ ending: false })} onClick={() => (ending ? onEnd() : onChange({ ending: true }))}>
                {ending ? "Really end it?" : "End"}
              </button>
            )}
            <button type="button" title="Shift + Esc brings your keyboard here" className={solid} disabled={busy !== undefined} onClick={onHandBack}>
              {busy === "back" ? <LoaderCircle aria-hidden className="animate-spin motion-reduce:animate-none" /> : <Undo2 aria-hidden />}
              {hasAgent ? "Hand back" : "Let go"}
            </button>
          </>
        )}
        {options?.map((option) => (
          <button key={option.id} type="button" className={outlined} disabled={busy !== undefined} onClick={() => onAnswer!(option.id)}>
            {option.label}
          </button>
        ))}
        {!yours && !over && standing !== "theirs" && (
          <button type="button" className={asking && !options?.length ? solid : outlined} disabled={busy !== undefined} onClick={onTake}>
            {busy === "take" ? <LoaderCircle aria-hidden className="animate-spin motion-reduce:animate-none" /> : <Mouse hand="you" />}
            Take over
          </button>
        )}
      </div>
    </div>
  )
}

/** A small card that rises from the bar. It takes the focus, so a click anywhere else closes it. */
function Sheet({ label, children }: { label: string; children: React.ReactNode }) {
  const sheet = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    ;(sheet.current?.querySelector("textarea") ?? sheet.current)?.focus({ preventScroll: true })
  }, [])
  return (
    <div ref={sheet} role="group" aria-label={label} tabIndex={-1} data-slot="browser-card" className={cn(surface, "max-h-64 w-72 max-w-[calc(100vw-2.5rem)] animate-agent-in overflow-y-auto p-3.5 outline-none [scrollbar-width:thin] motion-reduce:animate-none")}>
      {children}
    </div>
  )
}

function Claims({ browser, onCheck }: { browser: RoomBrowser; onCheck?: (claim: string) => void }) {
  if (!browser.claims?.length) return <p className={cn("text-xs/4.5", flagged)}>It didn’t say what it did.</p>
  // What nobody has checked comes first, then the newest.
  const claims = [...browser.claims].reverse().sort((a, b) => Number(isUnchecked(b)) - Number(isUnchecked(a)))
  return (
    <ul aria-label="What the agent says it did" className="space-y-2.5 text-xs/4.5">
      {claims.map((claim) => (
        <li key={claim.id} className="flex items-start gap-2">
          {isUnchecked(claim) ? <DoubtMark className="mt-px" /> : <Check aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[2.5] text-success" />}
          <span className="min-w-0 flex-1">
            {claim.text}
            {!isUnchecked(claim) && <span className="block text-muted-foreground">{claim.checkedBy}</span>}
          </span>
          {isUnchecked(claim) && onCheck && (
            <button type="button" aria-label={`I checked it: ${claim.text}`} className={cn(outlined, "-my-1 h-7 px-2 text-xs max-sm:h-9")} onClick={() => onCheck(claim.id)}>
              I checked
            </button>
          )}
        </li>
      ))}
    </ul>
  )
}
