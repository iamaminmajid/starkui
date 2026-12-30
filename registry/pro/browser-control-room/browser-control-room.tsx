"use client"

import * as React from "react"
import { ArrowRight, Check, LoaderCircle, TriangleAlert, Undo2, X, ZoomIn, ZoomOut } from "lucide-react"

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
} from "@/registry/pro/browser-control-room/room"
import type { ScreenControls } from "@/registry/pro/browser-control-room/screens"
import { hangWall, type WallBox, type WallSize } from "@/registry/pro/browser-control-room/wall"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

export type BrowserControlRoomProps = Omit<React.ComponentProps<"section">, "children" | "title"> & {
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

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
const button = cn(
  "inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 text-[0.8125rem] font-medium whitespace-nowrap transition-[transform,background-color,opacity] active:scale-97 disabled:pointer-events-none disabled:opacity-50 max-sm:h-10 motion-reduce:transition-none [&_svg]:size-3.5 [&_svg]:stroke-2",
  focus
)
const solid = cn(button, "bg-primary text-primary-foreground hover:opacity-90")
const quiet = cn(button, "border bg-background hover:bg-muted")
const plain = cn(button, "px-2 text-muted-foreground hover:bg-muted hover:text-foreground")

const glide = "duration-600 ease-[cubic-bezier(0.22,0.9,0.28,1)] motion-reduce:transition-none"
const gap = 12
const phone = 640
const bar = 34
const scrollbar = 14
const words = { small: 42, raised: bar + 118, main: bar + 168 }
const phoneWords = { small: 42, raised: bar + 142, main: bar + 336 }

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

type Session = { actions: PersonAction[]; note: string; busy?: "take" | "back" | "end" | "answer"; problem?: string; late?: boolean; ending?: boolean }
const fresh: Session = { actions: [], note: "" }

/** A wall of live browsers. The one that needs you grows, you take its mouse, and hand it back. */
export function BrowserControlRoom({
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
  const [chosen, setChosen] = React.useState<string | null>(null)
  const [sessions, setSessions] = React.useState<Record<string, Session>>({})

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
  const main = browsers.find((browser) => browser.id === chosen)
  const driving = main && standings.get(main.id) === "yours"

  const sizeOf = (browser: RoomBrowser): WallSize => {
    if (browser === main) return "main"
    const standing = standings.get(browser.id)
    return standing === "asking" || standing === "yours" ? "raised" : "small"
  }
  const onPhone = size.width > 0 && size.width < phone
  const shape = browsers.map((browser) => `${browser.id}:${sizeOf(browser)}`).join()
  const ratio = Math.min(0.75, Math.max(0.5, ...browsers.map((browser) => browser.height / browser.width)))
  // If they can't all grow, the ones that can wait longest stay small.
  const line = waiting.map((browser) => browser.id).join()
  const { hung, sizes } = React.useMemo(() => {
    const options = { height: onPhone ? undefined : size.height, gap, ratio, words: onPhone ? phoneWords : words }
    const wanted = new Map(browsers.map((browser) => [browser.id, sizeOf(browser)]))
    const hang = (sizes: Map<string, WallSize>, width: number) => ({ sizes, hung: hangWall([...sizes].map(([id, size]) => ({ id, size })), { ...options, width }) })
    const first = hang(wanted, size.width)
    if (first.hung.fits) return first
    const patient = waiting.map(({ id }) => id).filter((id) => wanted.get(id) === "raised").reverse()
    const sizes = new Map(wanted)
    for (const id of main ? patient : patient.slice(0, -1)) {
      sizes.set(id, "small")
      const next = hang(sizes, size.width)
      if (next.hung.fits) return next
    }
    return hang(wanted, size.width - scrollbar)
    // `shape` and `line` stand for everything about the browsers that matters here.
  }, [shape, line, size.width, size.height, onPhone, ratio])

  // What needs someone is said once, also to people who can't see the wall grow.
  const next = waiting.find((browser) => browser !== main)
  const nextUnchecked = unchecked[(unchecked.findIndex((browser) => browser === main) + 1) % Math.max(1, unchecked.length)]

  const open = (id: string | null) => {
    setChosen(id)
    if (id && onPhone) wall.current?.scrollIntoView?.({ block: "start" })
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
    void attempt(browser.id, "back", () => onHandBack(browser.id, makeBrief(actions, note, since ? (Date.now() - since) / 1000 : 0)), () =>
      change(browser.id, { actions: [], note: "", late: false, ending: false })
    )
  }

  return (
    <section
      data-slot="browser-control-room"
      aria-label="Browsers"
      className={cn("flex h-184 flex-col text-sm", className)}
      style={onPhone ? { ...style, height: "auto" } : style}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented && main && !driving) open(null)
      }}
      {...props}
    >
      <header className="flex flex-wrap items-end gap-x-6 gap-y-3 pb-4">
        <div className="mr-auto min-w-0">
          <h2 className="text-2xl/8 font-semibold tracking-tight text-balance">
            {browsers.length === 0
              ? "No browsers yet"
              : waiting.length > 0
                ? `${waiting.length === 1 ? (mine.length ? "One more needs" : "One browser needs") : `${waiting.length} ${mine.length ? "more" : "browsers"} need`} you`
                : mine.length > 0
                  ? "Nobody else needs you"
                  : "Nobody needs you right now"}
          </h2>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-0.5 text-[0.8125rem]/5 text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Mouse hand="agent" />
              {plural(agents.length, "agent")} at work
            </span>
            {mine.length > 0 && (
              <span className="inline-flex items-center gap-1.5 text-foreground">
                <Mouse hand="you" />
                {mine.length} with you
              </span>
            )}
            {lost.length > 0 && <span className="text-attention">{lost.length} without a current picture</span>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {nextUnchecked && (
            <button type="button" className={quiet} onClick={() => open(nextUnchecked.id)}>
              <span aria-hidden className="size-1.5 rounded-full bg-attention" />
              {uncheckedCount} not checked
            </button>
          )}
          {next && (
            <button type="button" className={cn(driving ? quiet : solid, "max-w-72")} onClick={() => open(next.id)}>
              <span className="truncate">{main ? `Next: ${next.job}` : "Show the first one"}</span>
              <ArrowRight aria-hidden />
            </button>
          )}
        </div>
      </header>
      <p role="status" className="sr-only">
        {waiting.map((browser) => `${browser.job}: ${browser.ask?.title ?? "needs you"}`).join(". ")}
      </p>

      {/* The boxes never decide how big this is, or measuring it would go round in circles. */}
      <div ref={wall} data-slot="browser-wall" className="relative min-h-0 flex-1 scroll-mt-4" style={onPhone ? { height: hung.height, flex: "none" } : undefined}>
        <div className={cn(!onPhone && "absolute -inset-1 overflow-x-hidden p-1", !onPhone && (hung.fits ? "overflow-y-hidden" : "overflow-y-auto"))}>
          <div className={cn("relative", !gliding && "[&_*]:transition-none!")} style={{ height: hung.height }}>
            {browsers.map((browser) => {
              const box = hung.boxes.get(browser.id)
              return (
                <Tile
                  key={browser.id}
                  browser={browser}
                  box={box}
                  size={sizes.get(browser.id) ?? "small"}
                  standing={standings.get(browser.id)!}
                  now={now}
                  staleAfter={staleAfter}
                  session={sessionOf(browser.id)}
                  hushed={Boolean(driving) && browser !== main}
                  onPhone={onPhone}
                  renderScreen={renderScreen}
                  onOpen={() => open(browser.id)}
                  onClose={() => open(null)}
                  onChange={(update) => change(browser.id, update)}
                  onTake={() => take(browser.id)}
                  onHandBack={() => handBack(browser)}
                  onAnswer={onAnswer && ((option) => void attempt(browser.id, "answer", () => onAnswer(browser.id, option)))}
                  onEnd={onEnd && (() => void attempt(browser.id, "end", () => onEnd(browser.id), () => change(browser.id, fresh)))}
                  onCheck={onCheck && ((claim) => onCheck(browser.id, claim))}
                />
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}

type TileProps = {
  browser: RoomBrowser
  box?: WallBox
  size: WallSize
  standing: Standing
  now: number
  staleAfter: number
  session: Session
  /** You are working in another browser, so this one steps back. */
  hushed: boolean
  onPhone: boolean
  renderScreen: BrowserControlRoomProps["renderScreen"]
  onOpen: () => void
  onClose: () => void
  onChange: (update: Partial<Session> | ((old: Session) => Partial<Session>)) => void
  onTake: () => void
  onHandBack: () => void
  onAnswer?: (option: string) => void
  onEnd?: () => void
  onCheck?: (claim: string) => void
}

function Tile({ browser, box, size, standing, now, staleAfter, session, hushed, onPhone, renderScreen, onOpen, onClose, onChange, onTake, onHandBack, onAnswer, onEnd, onCheck }: TileProps) {
  const tile = React.useRef<HTMLElement>(null)
  const titleId = React.useId()
  const agent = browser.agent ?? "The agent"
  const yours = standing === "yours"
  const main = size === "main"
  const lost = isLost(browser, now, staleAfter)
  const away = browser.seenAt === undefined ? null : (now - browser.seenAt) / 1000
  const hand = handOf(browser, standing)

  const report = React.useCallback((action: PersonAction) => onChange((old) => ({ actions: addAction(old.actions, action) })), [onChange])

  const width = box?.width ?? 0
  const screenHeight = Math.min(width * (browser.height / browser.width), Math.max(0, (box?.height ?? 0) - (size === "small" ? 42 : bar)))
  const fit = width > 0 ? Math.min(width / browser.width, screenHeight / browser.height) : 0.2
  // On a phone, a whole page is too small to hit anything.
  const [closer, setCloser] = React.useState(false)
  const canZoom = main && fit < 0.5
  const zoomed = canZoom && closer
  const scale = zoomed ? 0.7 : fit
  const view = React.useRef<HTMLDivElement>(null)
  // Most pages have what matters in the middle.
  React.useLayoutEffect(() => {
    const element = view.current
    if (element) element.scrollLeft = zoomed ? (element.scrollWidth - element.clientWidth) / 2 : 0
    if (element && !zoomed) element.scrollTop = 0
  }, [zoomed])


  const waited = browser.ask ? (now - browser.ask.since) / 1000 : 0
  const left = browser.ask?.until === undefined ? null : (browser.ask.until - now) / 1000
  const held = browser.holder.kind === "person" && browser.holder.since ? (now - browser.holder.since) / 1000 : 0

  const line = {
    yours: "You are in control",
    theirs: browser.holder.kind === "person" ? `${browser.holder.name} is in control` : "",
    lost: away === null ? "No picture yet" : `No picture for ${formatSpan(away)}`,
    asking: browser.ask?.title ?? `${agent} needs you`,
    working: browser.doing ?? "Working",
    idle: "No agent here",
    unchecked: browser.claims?.length ? `Done, ${openPoints(browser)} not checked` : "Done, but didn’t say what it did",
    done: "Done and checked",
    stopped: "Ended",
  }[standing]
  const needsYou = standing === "lost" || standing === "asking" || standing === "unchecked"

  return (
    <article
      ref={tile}
      tabIndex={-1}
      aria-labelledby={titleId}
      data-slot="browser-tile"
      data-size={size}
      data-standing={standing}
      className={cn(
        "absolute top-0 left-0 flex flex-col outline-none transition-[transform,width,height,opacity]",
        glide,
        main ? "z-20" : size === "raised" ? "z-10" : "z-0",
        hushed && size === "small" && !needsYou && "opacity-55 hover:opacity-100 focus-within:opacity-100",
        !box && "invisible"
      )}
      style={{ width, height: box?.height ?? 0, transform: `translate(${box?.x ?? 0}px, ${box?.y ?? 0}px)` }}
    >
      <div
        className={cn(
          "flex min-h-0 flex-col overflow-hidden bg-card text-card-foreground transition-[border-radius,box-shadow] duration-500 motion-reduce:transition-none",
          size === "small" ? "rounded-lg ring-1 ring-border" : "flex-1 rounded-xl shadow-lift ring-1",
          size !== "small" && (yours ? "ring-2 ring-primary" : standing === "asking" ? "ring-2 ring-attention" : "ring-border"),
          size === "small" && (standing === "lost" || standing === "asking") && "ring-attention"
        )}
      >
        {size !== "small" && (
          <div
            data-slot="browser-hand"
            className={cn(
              "flex shrink-0 items-center gap-2 px-3 text-[0.8125rem] transition-colors duration-300 motion-reduce:transition-none",
              yours ? "bg-primary text-primary-foreground" : standing === "asking" ? "bg-attention-soft text-attention" : "border-b bg-muted text-muted-foreground"
            )}
            style={{ height: bar }}
          >
            <Mouse hand={hand} className={cn(yours && "animate-agent-rise motion-reduce:animate-none")} />
            <span className="shrink-0 font-medium">
              {yours
                ? "You have the mouse"
                : session.busy === "take"
                  ? `${agent} is letting go`
                  : standing === "asking"
                    ? `Waiting ${formatSpan(waited)}`
                    : standing === "theirs" && browser.holder.kind === "person"
                      ? `${browser.holder.name} has the mouse`
                      : hand === "agent"
                        ? `${agent} has the mouse`
                        : "Nobody has the mouse"}
            </span>
            {main && <span className="min-w-0 truncate opacity-70">{browser.address}</span>}
            <span className="ml-auto shrink-0">
              {yours ? (held > 0 ? formatSpan(held) : "") : left !== null && standing === "asking" ? (left > 0 ? `${formatCountdown(left)} left` : "Time ran out") : ""}
            </span>
            {canZoom && (
              <button
                type="button"
                aria-label="Zoom in"
                aria-pressed={zoomed}
                onClick={() => setCloser(!closer)}
                className={cn("-mr-1.5 grid size-8 shrink-0 cursor-pointer place-items-center rounded-md hover:bg-current/10", focus)}
              >
                {zoomed ? <ZoomOut aria-hidden className="size-4 stroke-[1.75]" /> : <ZoomIn aria-hidden className="size-4 stroke-[1.75]" />}
              </button>
            )}
            {main && !yours && (
              <button type="button" aria-label="Make it small again" onClick={onClose} className={cn("-mr-1.5 grid size-7 shrink-0 cursor-pointer place-items-center rounded-md hover:bg-foreground/8 max-sm:size-8", focus)}>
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
            {renderScreen(browser, { driving: yours && main, large: main, zoomed, report, leave: () => tile.current?.focus() })}
            {browser.pointer && hand !== "you" && hand !== "person" && !lost && <AgentPointer browser={browser} scale={scale} named={size !== "small"} />}
          </div>
          {lost && (
            <div data-slot="browser-lost" className="absolute inset-0 grid place-items-center bg-card/80 p-3 text-center text-attention">
              <div aria-hidden className="absolute inset-0 bg-[repeating-linear-gradient(135deg,currentColor_0_2px,transparent_2px_7px)] opacity-15" />
              {main && (
                <p className="relative max-w-80 rounded-xl bg-card px-5 py-3 text-pretty">
                  <span className="font-medium">{line}</span>
                  <br />
                  <span className="text-muted-foreground">{away !== null && "What you see behind this is old. "}
                    {hand === "agent" ? `${agent} may still be clicking.` : ""}</span>
                </p>
              )}
            </div>
          )}
          {!(yours && main) && !main && (
            <button type="button" aria-label={`Look closer: ${browser.job}`} onClick={onOpen} className={cn("absolute inset-0 cursor-zoom-in rounded-lg focus-visible:-outline-offset-2", focus)} />
          )}
        </div>

        {size !== "small" && (
          <div className="min-h-0 flex-1 overflow-y-auto px-3.5 py-3 [scrollbar-width:thin]">
            {yours && main ? (
              <Driving {...{ browser, agent, session, onPhone, onChange, onHandBack, onEnd }} />
            ) : (
              <div className={cn("flex min-h-full flex-col gap-3", main && !onPhone && "flex-row gap-6")}>
                <div className="min-w-0 flex-1">
                  {standing === "asking" ? (
                    <>
                      <h3 id={titleId} className={cn("font-semibold tracking-tight text-balance", main ? "text-base/6" : "text-sm/5")}>
                        {line}
                      </h3>
                      {browser.ask?.why && <p className={cn("mt-0.5 text-[0.8125rem]/5 text-pretty text-muted-foreground", !main && "line-clamp-2")}>{browser.ask.why}</p>}
                      {main && <p className="mt-1 text-[0.8125rem]/5 text-muted-foreground">{browser.job}</p>}
                    </>
                  ) : (
                    <>
                      <h3 id={titleId} className={cn("font-semibold tracking-tight", main ? "text-base/6" : "text-sm/5")}>
                        {browser.job}
                      </h3>
                      <p className={cn("mt-0.5 text-[0.8125rem]/5", needsYou ? flagged : "text-muted-foreground")}>{yours ? `${agent} is waiting for you to come back` : line}</p>
                    </>
                  )}
                  {session.problem && (
                    <p role="alert" className={cn("mt-1.5 text-[0.8125rem]/5", flagged)}>
                      {session.problem}
                    </p>
                  )}
                  {main && <Claims browser={browser} onCheck={onCheck} />}
                </div>
                <div className={cn("flex flex-wrap items-center gap-2", main && !onPhone ? "max-w-60 shrink-0 flex-col items-stretch" : "mt-auto")}>
                  {yours ? (
                    <button type="button" className={solid} onClick={onOpen}>
                      Go back to it
                    </button>
                  ) : (
                    <>
                      {standing === "asking" &&
                        onAnswer &&
                        browser.ask?.options?.map((option) => (
                          <button key={option.id} type="button" className={quiet} disabled={session.busy !== undefined} onClick={() => onAnswer(option.id)}>
                            {option.label}
                          </button>
                        ))}
                      {standing !== "theirs" && standing !== "stopped" && standing !== "done" && standing !== "unchecked" && (
                        <button type="button" className={standing === "asking" && !browser.ask?.options ? solid : quiet} disabled={session.busy !== undefined} onClick={onTake}>
                          {session.busy === "take" ? <LoaderCircle aria-hidden className="animate-spin motion-reduce:animate-none" /> : <Mouse hand="you" />}
                          Take over
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {size === "small" && (
        <div className="flex h-10.5 min-w-0 items-start gap-1.5 px-0.5 pt-1.5">
          <Mouse hand={hand} className={cn("mt-px", needsYou ? "text-attention" : "text-muted-foreground")} />
          <div className="min-w-0 text-xs/4">
            <h3 id={titleId} className="truncate font-medium">
              {browser.job}
            </h3>
            <p key={standing} title={line} className={cn("truncate", needsYou ? "text-attention" : "text-muted-foreground")}>
              {line}
            </p>
          </div>
        </div>
      )}
    </article>
  )
}

function Claims({ browser, onCheck }: { browser: RoomBrowser; onCheck?: (claim: string) => void }) {
  if (!browser.claims?.length) return null
  // What nobody has checked comes first, then the newest.
  const claims = [...browser.claims].reverse().sort((a, b) => Number(isUnchecked(b)) - Number(isUnchecked(a)))
  return (
    <ul aria-label="What the agent says it did" className="mt-2.5 divide-y border-t">
      {claims.map((claim) => (
        <li key={claim.id} className="flex min-h-8 flex-wrap items-center gap-x-3 py-1 text-[0.8125rem]/5">
          <span className="min-w-0 flex-1 basis-40">{claim.text}</span>
          {isUnchecked(claim) ? (
            <span className="flex items-center gap-1 text-attention">
              Not checked
              {onCheck && (
                <button type="button" aria-label={`I checked it: ${claim.text}`} className={cn(plain, "h-7 max-sm:h-10")} onClick={() => onCheck(claim.id)}>
                  I checked it
                </button>
              )}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <Check aria-hidden className="size-3.5 stroke-[2.5] text-success" />
              {claim.checkedBy}
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}

type DrivingProps = Pick<TileProps, "browser" | "session" | "onPhone" | "onChange" | "onHandBack" | "onEnd"> & { agent: string }

/** Below the browser you are driving: what you did so far, and what the agent gets when you hand it back. */
function Driving({ browser, agent, session, onPhone, onChange, onHandBack, onEnd }: DrivingProps) {
  const list = React.useRef<HTMLOListElement>(null)
  const { actions, note, busy, problem, late, ending } = session
  const hasAgent = browser.agent !== undefined
  const blind = actions.some((action) => action.kind === "unseen")
  const done = actions.filter((action) => action.kind !== "unseen")

  React.useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight
  }, [actions])

  return (
    <div className={cn("flex min-h-full gap-x-6 gap-y-4", onPhone && "flex-col")}>
      <div className="flex min-w-0 flex-1 flex-col">
        <h3 className="font-semibold tracking-tight text-balance">{browser.ask?.title ?? browser.job}</h3>
        {browser.ask?.why && <p className="text-[0.8125rem]/5 text-pretty text-muted-foreground">{browser.ask.why}</p>}
        {late && (
          <p className="mt-1.5 flex gap-1.5 text-[0.8125rem]/5 text-foreground [&>svg]:text-attention">
            <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75]" />
            {agent} didn’t stop in time. Its last click may still land.
          </p>
        )}
        <ol ref={list} aria-label="What you did" className="mt-2 max-h-20 overflow-y-auto border-l pl-3 text-[0.8125rem]/5 [scrollbar-width:thin]">
          {blind && <li className={flagged}>This view can’t record what you do. Say it in the note.</li>}
          {done.length === 0 && !blind && <li className="text-muted-foreground">Nothing done yet. What you do on the page is listed here, but never what you type.</li>}
          {done.map((action, index) => (
            <li key={index} className="animate-agent-in truncate motion-reduce:animate-none">
              {describeAction(action)}
            </li>
          ))}
        </ol>
      </div>
      <div className={cn("flex flex-col gap-2", onPhone ? "mt-auto" : "w-72 shrink-0")}>
        {hasAgent && (
          <textarea
            aria-label={`Note for ${agent}`}
            placeholder={`Anything ${agent} should know?`}
            value={note}
            rows={onPhone ? 2 : 3}
            onChange={(event) => onChange({ note: event.target.value })}
            className="block min-h-0 w-full flex-1 resize-none rounded-lg border border-input bg-background px-3 py-2 text-base/5 placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring md:text-[0.8125rem]/5"
          />
        )}
        {problem && (
          <p role="alert" className={cn("text-[0.8125rem]/5", flagged)}>
            {problem}
          </p>
        )}
        <div className="flex gap-2">
          <button type="button" className={cn(solid, "flex-1")} disabled={busy !== undefined} onClick={onHandBack}>
            {busy === "back" ? <LoaderCircle aria-hidden className="animate-spin motion-reduce:animate-none" /> : <Undo2 aria-hidden />}
            {hasAgent ? `Hand back to ${agent}` : "Let go"}
          </button>
          {onEnd && hasAgent && (
            <button type="button" className={plain} disabled={busy !== undefined} onBlur={() => onChange({ ending: false })} onClick={() => (ending ? onEnd() : onChange({ ending: true }))}>
              {ending ? "Really end it?" : "End"}
            </button>
          )}
        </div>
        <p className="text-xs/4 text-muted-foreground max-sm:hidden">Shift + Esc takes your keyboard out of the page.</p>
      </div>
    </div>
  )
}
