"use client"

import * as React from "react"
import { ArrowRight, ArrowUp, Check, GripVertical, Pin, Square, X } from "lucide-react"

import { arrange, closestFree, fitSize, heightOf, inOrder, nextFree, overlaps, stack, type Item, type Place } from "@/registry/pro/self-building-dashboard/arrange"
import { filterInWords, valueBefore, type Dataset, type Filter } from "@/registry/pro/self-building-dashboard/data"
import { versionOf, type Dashboard, type Version } from "@/registry/pro/self-building-dashboard/dashboard"
import { spring, useEnter, useLeaving } from "@/registry/pro/self-building-dashboard/motion"
import { button, outlined, PiecePanel, solid } from "@/registry/pro/self-building-dashboard/piece-panel"
import { NoteText, PieceView } from "@/registry/pro/self-building-dashboard/piece-views"
import { sizes, standingOf, workOut, type Outcome, type Placed, type Standing } from "@/registry/pro/self-building-dashboard/pieces"
import { useBuilder, type Build } from "@/registry/pro/self-building-dashboard/use-builder"
import { cn } from "@/lib/utils"

const gap = 12
const rowHeight = 52
/** Narrower than this, pieces are stacked and can't be moved. */
const wide = 720
const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"

type Rect = { x: number; y: number; w: number; h: number }
type Drag = { id: string; kind: "move" | "resize"; place: Place; /** Where the pointer has it, in pixels. */ rect: Rect }

export type SelfBuildingDashboardProps = Omit<React.ComponentProps<"section">, "title" | "onChange" | "defaultValue"> & {
  title: string
  /** Your data. Every number is calculated from it here, and again when it changes. */
  datasets: Dataset[]
  /** Your agent. It says what to show, never what the numbers are. */
  build: Build
  /** A dashboard you stored earlier. */
  defaultValue?: Dashboard
  /** Called after every change, also while the agent builds. */
  onChange?: (dashboard: Dashboard) => void
  /** Asked as soon as an empty dashboard opens. */
  startWith?: string
  /** Questions to pick from. */
  asks?: string[]
  /** Who checks the numbers. Stored with every check. */
  person?: string
  locale?: string
  /** The time in milliseconds each piece gets, so a person can follow. Use 0 for as fast as it comes. */
  pace?: number
}

function useWidth(ref: React.RefObject<HTMLElement | null>, fallback: number) {
  const [width, setWidth] = React.useState(fallback)
  React.useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const read = () => element.clientWidth > 0 && setWidth(element.clientWidth)
    read()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(read)
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])
  return width
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export function SelfBuildingDashboard({ title, datasets, build, defaultValue, onChange, startWith, asks = [], person, locale = "en", pace = 620, className, ...props }: SelfBuildingDashboardProps) {
  const { dashboard, live, notice, ask, stop, edit, check, show, dismiss } = useBuilder({ datasets, build, defaultValue, onChange, pace })
  const version = versionOf(dashboard)
  const pieces = version?.pieces ?? none
  const building = live !== null

  const root = React.useRef<HTMLElement>(null)
  const board = React.useRef<HTMLDivElement>(null)
  const rootWidth = useWidth(root, 1200)
  const width = useWidth(board, 1200)
  const [only, setOnly] = React.useState<Filter | null>(null)
  const [open, setOpen] = React.useState<{ id: string; picked: string | null } | null>(null)
  const [drag, setDrag] = React.useState<Drag | null>(null)
  const [said, setSaid] = React.useState("")

  const started = React.useRef(false)
  React.useEffect(() => {
    if (started.current || !startWith || dashboard.versions.length > 0) return
    // A moment later, so a double mount in development doesn't ask twice.
    const timer = setTimeout(() => {
      started.current = true
      void ask(startWith)
    }, 60)
    return () => clearTimeout(timer)
  }, [])

  // ---- The numbers ----
  const outcomes = React.useMemo(() => new Map(pieces.map((piece) => [piece.id, workOut(piece, datasets, { only, locale })])), [pieces, datasets, only, locale])
  const standings = new Map([...outcomes].map(([id, outcome]) => [id, standingOf(outcome, dashboard.checks[id])]))

  // ---- The places ----
  const small = (id: string) => pieces.find((piece) => piece.id === id)?.view === "number"
  const items: Item[] = pieces.map((piece) => ({ id: piece.id, size: piece.size, pin: drag?.id === piece.id ? drag.place : piece.pin }))
  // The piece in the hand comes first, or it would be the one that has to move aside.
  if (drag) items.sort((a, b) => Number(b.id === drag.id) - Number(a.id === drag.id))
  const wideness = width >= wide
  const grid = arrange(items, !building)
  const places = wideness ? grid : stack(items.map((item) => tall(item, pieces.find((piece) => piece.id === item.id)!, width)), grid, small)
  const cellWidth = (width - gap * ((wideness ? 12 : 2) - 1)) / (wideness ? 12 : 2)
  const [unitX, unitY] = [cellWidth + gap, rowHeight + gap]
  const rectOf = (place: Place): Rect => ({ x: place.x * unitX, y: place.y * unitY, w: place.w * unitX - gap, h: place.h * unitY - gap })
  const order = inOrder(pieces, places)
  const pins = (without: string) => pieces.flatMap((piece) => (piece.pin && piece.id !== without ? [places.get(piece.id)!] : []))

  // Moving an element in the page interrupts its glide. So the reading order follows once everything is in place.
  const wanted = order.map((piece) => piece.id).join("\n")
  const [settled, setSettled] = React.useState(wanted)
  React.useEffect(() => {
    if (drag || building) return
    const timer = setTimeout(() => setSettled(wanted), 800)
    return () => clearTimeout(timer)
  }, [wanted, drag === null, building])
  const reading = settled.split("\n")
  const rank = (id: string) => (reading.includes(id) ? reading.indexOf(id) : Infinity)
  const drawn = [...pieces].sort((a, b) => rank(a.id) - rank(b.id) || 0)

  const shown = React.useMemo(() => pieces.map((piece) => ({ id: piece.id, title: piece.title, rect: rectOf(places.get(piece.id)!) })), [pieces, width, wanted])
  const leaving = useLeaving(shown)

  // ---- The agent's frame ----
  const corner = rectOf({ x: 0, y: 0, w: wideness ? 3 : 1, h: 3 })
  const lastFrame = React.useRef<Rect | null>(null)
  const target = live?.target ? places.get(live.target) : undefined
  const frame = target ? rectOf(target) : (leaving.find((piece) => piece.id === live?.target)?.rect ?? lastFrame.current ?? corner)
  React.useEffect(() => void (lastFrame.current = building && live.target ? frame : null))

  const height = Math.max(heightOf(places.values()) * unitY - gap, building || pieces.length === 0 ? unitY * 6 - gap : 0, building ? frame.y + frame.h : 0)

  // ---- Moving and resizing ----
  const cleanup = React.useRef<(() => void) | null>(null)
  React.useEffect(() => () => cleanup.current?.(), [])

  const grab = (event: React.PointerEvent, piece: Placed, kind: Drag["kind"]) => {
    if (event.button !== 0 || !wideness || cleanup.current) return
    const from = places.get(piece.id)!
    const start = rectOf(from)
    const origin = { x: event.pageX, y: event.pageY }
    const taken = pins(piece.id)
    let current: Drag | null = null
    const move = (next: PointerEvent) => {
      const [dx, dy] = [next.pageX - origin.x, next.pageY - origin.y]
      if (!current && Math.hypot(dx, dy) < 5) return
      const rect = kind === "move" ? { ...start, x: Math.min(width - start.w + 12, Math.max(-12, start.x + dx)), y: start.y + dy } : { ...start, w: Math.max(80, start.w + dx), h: Math.max(60, start.h + dy) }
      const place = kind === "move" ? closestFree({ ...from, x: rect.x / unitX, y: rect.y / unitY }, taken) : fitSize({ ...from, w: (rect.w + gap) / unitX, h: (rect.h + gap) / unitY }, sizes[piece.view].least, taken)
      current = { id: piece.id, kind, place, rect }
      setDrag(current)
    }
    const end = (drop: boolean) => {
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", up)
      window.removeEventListener("pointercancel", cancel)
      window.removeEventListener("keydown", key, true)
      document.documentElement.style.userSelect = ""
      cleanup.current = null
      setDrag(null)
      if (drop && current) place(piece, current.place)
    }
    const up = () => end(true)
    const cancel = () => end(false)
    const key = (pressed: KeyboardEvent) => {
      if (pressed.key !== "Escape") return
      pressed.stopPropagation()
      cancel()
    }
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", up)
    window.addEventListener("pointercancel", cancel)
    window.addEventListener("keydown", key, true)
    document.documentElement.style.userSelect = "none"
    cleanup.current = cancel
  }

  const place = (piece: Placed, to: Place) => {
    edit({ type: "pin", id: piece.id, place: to })
    setSaid(`${piece.title}: column ${to.x + 1}, row ${to.y + 1}, ${to.w} wide, ${to.h} high. Pinned.`)
  }
  const nudge = (event: React.KeyboardEvent, piece: Placed) => {
    const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key]
    if (!direction || !wideness) return
    event.preventDefault()
    const [dx, dy] = direction as [number, number]
    const from = places.get(piece.id)!
    const taken = pins(piece.id)
    if (!event.shiftKey) {
      const to = nextFree(from, dx, dy, taken)
      if (to) place(piece, to)
      return
    }
    const { least } = sizes[piece.view]
    const to = { ...from, w: from.w + dx, h: from.h + dy }
    if (to.w >= least.w && to.h >= least.h && to.x + to.w <= 12 && !taken.some((other) => overlaps(other, to))) place(piece, to)
  }
  const togglePin = (piece: Placed) => (piece.pin ? edit({ type: "unpin", id: piece.id }) : edit({ type: "pin", id: piece.id, place: grid.get(piece.id)! }))

  // ---- The panel ----
  const opened = open && pieces.find((piece) => piece.id === open.id)
  const beside = rootWidth >= 1080
  const close = () => {
    const id = open?.id
    setOpen(null)
    if (id) requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(`[data-source="${CSS.escape(id)}"]`)?.focus({ preventScroll: true }))
  }
  const openPiece = (id: string, picked: string | null) => setOpen((old) => (old?.id === id && old.picked === picked && picked !== null ? { id, picked: null } : { id, picked }))
  const unchecked = order.filter((piece) => standings.get(piece.id) === "unchecked")
  const nextUnchecked = () => {
    const at = unchecked.findIndex((piece) => piece.id === open?.id)
    const next = unchecked[(at + 1) % unchecked.length]
    if (!next) return
    setOpen({ id: next.id, picked: null })
    root.current?.querySelector(`[data-piece="${CSS.escape(next.id)}"]`)?.scrollIntoView?.({ block: "nearest", behavior: "smooth" })
  }

  const isFirst = dashboard.versions[0] === version
  const panel = opened && outcomes.get(opened.id) && (
    <PiecePanel
      piece={opened}
      outcome={outcomes.get(opened.id)!}
      standing={standings.get(opened.id)!}
      check={dashboard.checks[opened.id]}
      datasets={datasets}
      only={only}
      locale={locale}
      picked={open.picked}
      building={building}
      onPick={(picked) => setOpen({ id: opened.id, picked })}
      onChange={(piece) => {
        setOpen({ id: piece.id, picked: null })
        edit({ type: "change", piece, place: grid.get(piece.id)! })
      }}
      onCheck={(checked) => check(opened.id, checked ? outcomes.get(opened.id)!.seen : null, person)}
      onOnly={(filter) => {
        setOnly(filter)
        setOpen({ id: opened.id, picked: null })
      }}
      onPin={() => togglePin(opened)}
      onRemove={() => {
        edit({ type: "remove", id: opened.id })
        close()
      }}
      onWish={(use) => edit({ type: use ? "use-wish" : "drop-wish", id: opened.id })}
      onClose={close}
    />
  )

  return (
    <section ref={root} data-slot="self-building-dashboard" aria-label={title} className={cn("min-w-0 text-sm", className)} {...props}>
      <header className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <div className="mr-auto min-w-0 max-w-3xl">
          <h2 className="text-2xl/8 font-semibold tracking-tight text-balance">{title}</h2>
          <p className="mt-0.5 min-h-5 text-pretty text-muted-foreground">
            {building ? version?.ask : version?.answer ? <NoteText text={version.answer} locale={locale} /> : (version?.ask ?? "Ask a question, and the agent puts the answer together from your data.")}
          </p>
        </div>
        {pieces.length > 0 && !building && (
          <div className="flex flex-wrap items-center gap-2">
            {only && (
              <span className="flex h-9 items-center rounded-lg border bg-card pl-3 text-[0.8125rem]">
                Only where {filterInWords(datasets.find((dataset) => dataset.fields.some((field) => field.id === only.field))!, only)}
                <button type="button" aria-label="Remove the filter" onClick={() => setOnly(null)} className={cn("ml-1 grid size-9 place-items-center rounded-lg text-muted-foreground hover:text-foreground", focusRing)}>
                  <X aria-hidden className="size-4 stroke-[1.75]" />
                </button>
              </span>
            )}
            {unchecked.length > 0 ? (
              <button type="button" onClick={nextUnchecked} className={cn(button, "bg-primary text-primary-foreground hover:bg-primary/90")}>
                <span aria-hidden className="size-1.5 rounded-full bg-attention" />
                {plural(unchecked.length, "piece")} not checked <ArrowRight aria-hidden />
              </button>
            ) : (
              <span className="flex h-9 items-center gap-1.5 text-[0.8125rem] text-muted-foreground">
                <Check aria-hidden className="size-4 stroke-[1.75]" /> {[...standings.values()].includes("checked") ? "Nothing open" : "All calculated from your data"}
              </span>
            )}
          </div>
        )}
      </header>

      {!building && version && <Outcomes version={version} first={isFirst} onAgain={() => void ask(version.ask, only)} />}
      {notice && !building && (
        <div role="status" className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border bg-card py-2 pr-2 pl-4">
          <p className="mr-auto min-w-0">
            {notice.kind === "failed" && <span className="font-medium text-attention">The agent broke off. </span>}
            {notice.text}
          </p>
          {notice.kind === "failed" && (
            <button type="button" className={outlined} onClick={() => void ask(notice.ask, only)}>
              Try again
            </button>
          )}
          <button type="button" aria-label="Dismiss" onClick={dismiss} className={cn(button, "w-9 px-0 text-muted-foreground hover:bg-muted")}>
            <X aria-hidden />
          </button>
        </div>
      )}

      <div className="mt-8 flex items-start gap-4">
        <div ref={board} className="relative min-w-0 flex-1 transition-[height] duration-500 motion-reduce:transition-none" style={{ position: "relative", height }}>
          <Blueprint visible={building || drag !== null || pieces.length === 0} unitX={wideness ? unitX : unitX / 4} />

          {drag && <Outline rect={rectOf(drag.place)} />}

          {leaving.map((piece) => (
            <Ghost key={piece.id} title={piece.title} rect={piece.rect} />
          ))}

          {drawn.map((piece) => {
            const held = drag?.id === piece.id
            const rect = rectOf(places.get(piece.id)!)
            const outcome = outcomes.get(piece.id)!
            return (
              <Card
                key={piece.id}
                piece={piece}
                outcome={outcome}
                standing={standings.get(piece.id)!}
                before={piece.compare && piece.query && outcome.dataset ? valueBefore(outcome.dataset, piece.query, { only }) : undefined}
                rect={held ? drag.rect : rect}
                view={held && drag.kind === "resize" ? drag.rect : rect}
                held={held}
                lifted={building && piece.pin !== undefined}
                mark={isFirst || !version ? null : version.changes.added.includes(piece.id) ? "New" : version.changes.changed.includes(piece.id) ? "Changed" : null}
                filtered={only !== null && !outcome.unfiltered}
                picked={open?.id === piece.id ? open.picked : null}
                open={open?.id === piece.id}
                movable={wideness}
                locale={locale}
                onGrab={(event, kind) => grab(event, piece, kind)}
                onNudge={(event) => nudge(event, piece)}
                onPin={() => togglePin(piece)}
                onPick={(picked) => openPiece(piece.id, picked)}
                onWish={(use) => edit({ type: use ? "use-wish" : "drop-wish", id: piece.id })}
              />
            )
          })}

          {live && <AgentFrame rect={frame} text={live.say} boardWidth={width} />}
        </div>
        {beside && panel && <div className="sticky top-4 h-[calc(100dvh-9.5rem)] max-h-[52rem] w-92 shrink-0">{panel}</div>}
      </div>
      {!beside && panel && <div className="fixed inset-x-2 bottom-2 z-50 h-[min(80dvh,44rem)] sm:left-auto sm:w-96 animate-agent-rise motion-reduce:animate-none">{panel}</div>}

      <Dock
        live={live?.say ?? null}
        versions={dashboard.versions}
        current={dashboard.current}
        asks={asks.filter((text) => text !== version?.ask)}
        empty={pieces.length === 0}
        hidden={!beside && opened != null}
        onAsk={(text) => {
          setOpen(null)
          void ask(text, only)
        }}
        onStop={stop}
        onShow={(id) => {
          setOpen(null)
          show(id)
        }}
      />
      <div role="status" className="sr-only">
        {live?.say ?? said}
      </div>
    </section>
  )
}

const none: Placed[] = []

/** A note needs more rows on a narrow screen. */
function tall(item: Item, { text }: Placed, width: number): Item {
  if (text === undefined) return item
  const lines = Math.ceil(text.length / Math.max(10, (width - 34) / 8.4))
  return { ...item, size: { ...item.size, h: Math.max(2, Math.ceil((lines * 28 + 86 + gap) / (rowHeight + gap))) } }
}

/** What the last build did, and what it couldn't do. */
function Outcomes({ version, first, onAgain }: { version: Version; first: boolean; onAgain: () => void }) {
  const { added, changed, removed, held } = version.changes
  const waiting = held.filter((id) => version.pieces.some((piece) => piece.id === id && piece.wish)).length
  const stayed = version.pieces.filter((piece) => piece.pin).length
  const counts = first ? [] : [added.length && `${added.length} new`, changed.length && `${changed.length} changed`, removed.length && `${removed.length} taken away`, stayed && `${stayed} pinned`].filter(Boolean)
  const broke = version.status === "failed" || version.status === "stopped"
  if (counts.length === 0 && !broke && waiting === 0 && version.leftOut.length === 0) return null
  return (
    <div className="mt-3 space-y-1.5">
      {(counts.length > 0 || waiting > 0) && (
        <p className="text-[0.8125rem] text-muted-foreground">
          {counts.join(", ")}
          {waiting > 0 && <span className="text-foreground">{counts.length > 0 && ". "}The agent wants to change {plural(waiting, "pinned piece")}.</span>}
        </p>
      )}
      {version.leftOut.map(({ title, problem }, index) => (
        <p key={index} className="text-[0.8125rem]">
          <span className="text-attention">Left out “{title}”.</span> {problem}
        </p>
      ))}
      {broke && (
        <div className="flex flex-wrap items-center gap-3">
          <p>
            <span className="font-medium text-attention">{version.status === "stopped" ? "You stopped the agent." : "The agent broke off."}</span> {version.error} This is what it had built so far.
          </p>
          <button type="button" className={outlined} onClick={onAgain}>
            Go on
          </button>
        </div>
      )}
    </div>
  )
}

// ---- What lies under the pieces ----

function Blueprint({ visible, unitX }: { visible: boolean; unitX: number }) {
  const unitY = rowHeight + gap
  return (
    <div
      aria-hidden
      className={cn("absolute transition-opacity duration-500 motion-reduce:transition-none", visible ? "opacity-100" : "opacity-0")}
      style={{
        position: "absolute",
        inset: `${-gap}px`,
        backgroundImage: "radial-gradient(circle, color-mix(in oklab, var(--foreground) 30%, transparent) 1.25px, transparent 1.75px)",
        backgroundSize: `${unitX}px ${unitY}px`,
        backgroundPosition: `${gap / 2 - unitX / 2}px ${gap / 2 - unitY / 2}px`,
      }}
    />
  )
}

const boxStyle = (rect: Rect): React.CSSProperties => ({ position: "absolute", left: 0, top: 0, width: rect.w, height: rect.h, transform: `translate(${rect.x}px, ${rect.y}px)` })
const glide = "transition-[transform,width,height,box-shadow] duration-[620ms] ease-spring motion-reduce:transition-none"

const Outline = ({ rect }: { rect: Rect }) => <div aria-hidden className={cn("rounded-2xl border-2 border-dashed border-foreground/35 bg-foreground/4", glide, "duration-200")} style={boxStyle(rect)} />

function Ghost({ title, rect }: { title: string; rect: Rect }) {
  const ref = useEnter<HTMLDivElement>([{ opacity: 1 }, { opacity: 0, scale: "0.9" }], { duration: 380, easing: "ease-in", fill: "forwards" })
  return (
    <div ref={ref} aria-hidden className="pointer-events-none rounded-2xl border bg-card px-4 pt-3 font-medium text-muted-foreground" style={boxStyle(rect)}>
      {title}
    </div>
  )
}

/** Shows which piece the agent is working on. It goes ahead, and the piece then appears inside it. */
function AgentFrame({ rect, text, boardWidth }: { rect: Rect; text: string; boardWidth: number }) {
  const right = rect.x > boardWidth / 2
  return (
    <div aria-hidden data-slot="agent-frame" className={cn("pointer-events-none z-30 rounded-[1.25rem] border-2 border-foreground", glide, "duration-[420ms]")} style={boxStyle({ x: rect.x - 5, y: rect.y - 5, w: rect.w + 10, h: rect.h + 10 })}>
      <span className={cn("absolute bottom-full mb-1.5 max-w-80 truncate rounded-lg bg-foreground px-2.5 py-1 text-xs font-medium whitespace-nowrap text-background", right ? "right-0" : "left-0")}>{text}</span>
    </div>
  )
}

// ---- A piece ----

type CardProps = {
  piece: Placed
  outcome: Outcome
  standing: Standing
  before?: number | null
  rect: Rect
  /** The size the content is drawn for. */
  view: Rect
  held: boolean
  lifted: boolean
  mark: string | null
  filtered: boolean
  picked: string | null
  open: boolean
  movable: boolean
  locale: string
  onGrab: (event: React.PointerEvent, kind: Drag["kind"]) => void
  onNudge: (event: React.KeyboardEvent) => void
  onPin: () => void
  onPick: (key: string | null) => void
  onWish: (use: boolean) => void
}

const small = cn("grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground transition-[color,background-color,opacity] hover:bg-foreground/6 hover:text-foreground pointer-coarse:size-9 [&_svg]:size-3.5 [&_svg]:stroke-2", focusRing)

function Card({ piece, outcome, standing, before, rect, view, held, lifted, mark, filtered, picked, open, movable, locale, onGrab, onNudge, onPin, onPick, onWish }: CardProps) {
  const id = React.useId()
  const enter = useEnter<HTMLElement>([{ opacity: 0, scale: "0.94" }, { opacity: 1, scale: "1" }], { duration: 480, easing: spring })
  const pinned = piece.pin !== undefined
  const quiet = "opacity-0 group-hover/card:opacity-100 group-focus-within/card:opacity-100 pointer-coarse:opacity-100"
  const { dataset, result } = outcome
  // Draws the marks again when it shows something else, but not when only the size or the data changed.
  const drawn = JSON.stringify([piece.view, piece.query?.by, piece.query?.across, piece.query?.measure, piece.query?.data])

  return (
    <article
      ref={enter}
      data-piece={piece.id}
      data-pinned={pinned || undefined}
      aria-labelledby={id}
      className={cn(
        "group/card flex flex-col overflow-hidden rounded-2xl border bg-card",
        held ? "z-20 cursor-grabbing shadow-lift" : glide,
        lifted && "z-10 border-foreground/50 shadow-lift",
        pinned && !lifted && "border-foreground/30",
        open && "border-foreground/70"
      )}
      style={boxStyle(rect)}
    >
      <div
        onPointerDown={(event) => event.pointerType === "mouse" && !(event.target as Element).closest("button") && onGrab(event, "move")}
        className={cn("flex h-11 shrink-0 items-center gap-1 pr-2 pl-4", movable && (held ? "cursor-grabbing" : "cursor-grab"))}
      >
        <h3 id={id} title={piece.title} className="min-w-0 truncate text-[0.8125rem] font-medium">
          {piece.title}
        </h3>
        {mark && view.w > 250 && <span className="ml-1 shrink-0 text-xs text-muted-foreground">{mark}</span>}
        <span className="ml-auto flex">
          {movable && (
            <button
              type="button"
              aria-label={`Move ${piece.title}. Arrow keys move it, with Shift they change its size.`}
              title="Move"
              onPointerDown={(event) => onGrab(event, "move")}
              onKeyDown={onNudge}
              className={cn(small, quiet, "touch-none cursor-grab")}
            >
              <GripVertical aria-hidden />
            </button>
          )}
          <button type="button" aria-pressed={pinned} aria-label={`Pin ${piece.title}`} title={pinned ? "Unpin, so the agent can change it" : "Pin, so the agent leaves it alone"} onClick={onPin} className={cn(small, pinned ? "text-foreground" : quiet)}>
            <Pin aria-hidden className={cn("transition-transform duration-300 ease-spring motion-reduce:transition-none", pinned ? "fill-current" : "rotate-45")} />
          </button>
        </span>
      </div>

      <div className="min-h-0 flex-1 px-4">
        <PieceView key={drawn} piece={piece} outcome={outcome} before={before} unchecked={standing === "unchecked"} width={view.w - 34} height={view.h - 44 - 40 - 2} locale={locale} picked={picked} onPick={onPick} />
      </div>

      {piece.wish ? (
        <div className="mt-1 flex h-9 shrink-0 items-center gap-1 border-t border-attention/40 pr-1.5 pl-4 text-xs">
          <button type="button" data-source={piece.id} onClick={() => onPick(null)} className={cn("mr-auto min-w-0 truncate rounded-sm text-left text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden hover:underline", focusRing)}>
            {"remove" in piece.wish ? "Agent would remove it" : `Agent suggests ${piece.wish.piece.title === piece.title ? "a change" : `“${piece.wish.piece.title}”`}`}
          </button>
          {view.w > 270 && (
            <>
              <button type="button" onClick={() => onWish(true)} className={cn("h-6.5 shrink-0 rounded-md px-2 font-medium hover:bg-foreground/6", focusRing)}>
                {"remove" in piece.wish ? "Remove" : "Use it"}
              </button>
              <button type="button" onClick={() => onWish(false)} className={cn("h-6.5 shrink-0 rounded-md px-2 font-medium hover:bg-foreground/6", focusRing)}>
                Keep mine
              </button>
            </>
          )}
        </div>
      ) : (
        <button
          type="button"
          data-source={piece.id}
          aria-label={`Where “${piece.title}” comes from`}
          title={standing === "unchecked" ? outcome.doubts[0]?.text : undefined}
          onClick={() => onPick(null)}
          className={cn("mt-1 mr-9 mb-1.5 ml-2 flex h-7 shrink-0 items-center gap-1.5 self-start truncate rounded-md px-2 text-left text-xs text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground", standing === "unchecked" && "text-foreground before:size-1.5 before:shrink-0 before:rounded-full before:bg-attention", focusRing)}
          style={{ maxWidth: "calc(100% - 2.75rem)" }}
        >
          {standing === "checked" && <Check aria-hidden className="size-3.5 shrink-0" />}
          <span className="truncate">
            {standing === "unchecked" ? shortDoubt(outcome) : standing === "checked" ? "Checked" : result && dataset ? `From ${result.rows.length.toLocaleString(locale)} ${result.rows.length === 1 ? dataset.one : dataset.many}` : "Calculated"}
            {!filtered && outcome.unfiltered && ", not filtered"}
          </span>
        </button>
      )}

      {movable && !piece.wish && (
        <span aria-hidden onPointerDown={(event) => onGrab(event, "resize")} className={cn("absolute right-0 bottom-0 grid size-7 cursor-nwse-resize touch-none place-items-end p-2 text-muted-foreground transition-opacity", quiet)}>
          <svg viewBox="0 0 8 8" className="size-2">
            <path d="M7 1v6H1" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" />
          </svg>
        </span>
      )}
    </article>
  )
}

function shortDoubt({ doubts }: Outcome) {
  const first = doubts[0]
  if (!first) return "Not checked"
  if (first.kind === "said") return "Agent’s own number, not checked"
  if (first.kind === "unsure") return `Assumed: ${first.text}`
  if (first.kind === "loose") return "Has numbers the agent wrote"
  return first.text
}

// ---- Asking, and going back ----

type DockProps = {
  live: string | null
  versions: Version[]
  current: string | null
  asks: string[]
  empty: boolean
  hidden: boolean
  onAsk: (text: string) => void
  onStop: () => void
  onShow: (id: string) => void
}

function Dock({ live, versions, current, asks, empty, hidden, onAsk, onStop, onShow }: DockProps) {
  const [text, setText] = React.useState("")
  const strip = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    if (strip.current) strip.current.scrollLeft = strip.current.scrollWidth
  }, [versions.length])
  const send = () => {
    if (!text.trim() || live !== null) return
    onAsk(text.trim())
    setText("")
  }
  return (
    <div className={cn("sticky bottom-3 z-40 mx-auto mt-8 w-full max-w-3xl rounded-2xl border bg-card p-2 shadow-lift transition-colors has-[input:focus]:border-foreground/40", hidden && "invisible")}>
      {live === null && !text && asks.length > 0 && (
        <div role="group" aria-label="Questions to pick from" className="mb-1 flex gap-1 overflow-x-auto [scrollbar-width:none]">
          {asks.map((ask) => (
            <button key={ask} type="button" onClick={() => onAsk(ask)} className={cn("h-8 shrink-0 rounded-lg px-2.5 text-[0.8125rem] whitespace-nowrap text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:-outline-offset-2", focusRing)}>
              {ask}
            </button>
          ))}
        </div>
      )}
      <div className="flex items-center gap-2">
        {versions.length > 0 && (
          <div ref={strip} role="group" aria-label="Versions" className="flex max-w-[40%] shrink-0 gap-1 overflow-x-auto [scrollbar-width:none]">
            {versions.map((version, index) => (
              <button
                key={version.id}
                type="button"
                aria-pressed={version.id === current}
                aria-label={`Version ${index + 1}: ${version.ask}`}
                title={version.ask}
                disabled={live !== null}
                onClick={() => onShow(version.id)}
                className={cn("grid h-11 w-12 shrink-0 place-items-center rounded-lg border border-transparent text-foreground/40 transition-colors hover:bg-muted aria-pressed:border-foreground/40 aria-pressed:text-foreground/70 focus-visible:-outline-offset-2", focusRing)}
              >
                <Miniature version={version} />
              </button>
            ))}
          </div>
        )}
        {live !== null ? (
          <>
            <p className="min-w-0 flex-1 animate-agent-shine truncate bg-[linear-gradient(100deg,var(--muted-foreground)_40%,var(--foreground)_50%,var(--muted-foreground)_60%)] bg-[length:250%_100%] bg-clip-text px-2 text-transparent motion-reduce:animate-none motion-reduce:text-foreground">{live}</p>
            <button type="button" className={outlined} onClick={onStop}>
              <Square aria-hidden /> Stop
            </button>
          </>
        ) : (
          <>
            <input
              aria-label="What should the dashboard show?"
              value={text}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => event.key === "Enter" && !event.nativeEvent.isComposing && send()}
              placeholder={empty ? "What do you want to know?" : "Ask for something else"}
              className={cn("h-11 min-w-0 flex-1 rounded-lg bg-transparent px-2 text-sm outline-none placeholder:text-muted-foreground max-md:text-base")}
            />
            <button type="button" aria-label="Build" disabled={!text.trim()} onClick={send} className={cn(solid, "size-10 rounded-xl px-0")}>
              <ArrowUp aria-hidden />
            </button>
          </>
        )}
      </div>
    </div>
  )
}

/** A version as a tiny picture. Pinned pieces are the dark ones. */
function Miniature({ version }: { version: Version }) {
  const places = arrange(version.pieces)
  const height = Math.max(1, heightOf(places.values()))
  const scale = Math.min(36 / 12, 34 / height)
  return (
    <svg aria-hidden width={36} height={34} viewBox="0 0 36 34">
      {version.pieces.map((piece) => {
        const place = places.get(piece.id)!
        return <rect key={piece.id} x={place.x * 3 + 0.5} y={place.y * scale + 0.5} width={Math.max(1, place.w * 3 - 1)} height={Math.max(1, place.h * scale - 1)} rx={1} className={piece.pin ? "fill-foreground" : "fill-current"} />
      })}
    </svg>
  )
}
