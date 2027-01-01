"use client"

import * as React from "react"
import { ArrowUp, Check, ChevronRight, GripVertical, Info, Pin, Square, X } from "lucide-react"

import { arrange, closestFree, fitSize, heightOf, inOrder, nextFree, overlaps, sizeForLead, stack, type Item, type Place } from "@/registry/default/lib/self-building-dashboard/arrange"
import { valueBefore, type Dataset, type Filter } from "@/registry/default/lib/self-building-dashboard/data"
import { versionOf, type Dashboard, type Version } from "@/registry/default/lib/self-building-dashboard/dashboard"
import { spring, useEnter, useLeaving } from "@/registry/default/lib/self-building-dashboard/motion"
import { button, outlined, PieceCard, solid } from "@/registry/default/components/self-building-dashboard/piece-panel"
import { NotChecked, NoteText, PieceView } from "@/registry/default/components/self-building-dashboard/piece-views"
import { leadOf, sizes, standingOf, wideLead, workOut, type Outcome, type Placed, type Standing } from "@/registry/default/lib/self-building-dashboard/pieces"
import { useBuilder, type Build, type Notice } from "@/registry/default/lib/self-building-dashboard/use-builder"
import { cn } from "@/lib/utils"

const gap = 12
/** The rows a screen should hold: the leading chart, and one line of small pieces under it. */
const rowsOnScreen = 11
/** Narrower than this, pieces are stacked and can't be moved. */
const wide = 860
const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"

const surface = "rounded-2xl border bg-card text-card-foreground shadow-lift"
const pill = cn("inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border bg-card px-3 text-[0.8125rem] font-medium shadow-xs transition-colors hover:bg-muted", focusRing)

type Rect = { x: number; y: number; w: number; h: number }
type Drag = { id: string; kind: "move" | "resize"; place: Place; /** Where the pointer has it, in pixels. */ rect: Rect }

export type SelfBuildingDashboardProps = Omit<React.ComponentProps<"section">, "title" | "about" | "onChange" | "defaultValue"> & {
  title: string
  /** Shown behind the small "i". */
  about?: React.ReactNode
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

function useSize(ref: React.RefObject<HTMLElement | null>, fallback: { width: number; height: number }) {
  const [size, setSize] = React.useState(fallback)
  React.useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const read = () => element.clientWidth > 0 && setSize((old) => (old.width === element.clientWidth && old.height === element.clientHeight ? old : { width: element.clientWidth, height: element.clientHeight }))
    read()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(read)
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])
  return size
}


export function SelfBuildingDashboard({ title, about, datasets, build, defaultValue, onChange, startWith, asks = [], person, locale = "en", pace = 620, className, ...props }: SelfBuildingDashboardProps) {
  const { dashboard, live, notice, ask, stop, edit, check, show, dismiss } = useBuilder({ datasets, build, defaultValue, onChange, pace })
  const version = versionOf(dashboard)
  const pieces = version?.pieces ?? none
  const building = live !== null

  const root = React.useRef<HTMLElement>(null)
  const board = React.useRef<HTMLDivElement>(null)
  const region = React.useRef<HTMLDivElement>(null)
  const { height: room } = useSize(region, { width: 1200, height: 700 })
  const { width } = useSize(board, { width: 1200, height: 0 })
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
  const wideness = width >= wide
  const items: Item[] = pieces.map((piece) => ({ id: piece.id, size: piece.size, pin: drag?.id === piece.id ? drag.place : piece.pin }))
  // The piece in the hand comes first, or it would be the one that has to move aside.
  if (drag) items.sort((a, b) => Number(b.id === drag.id) - Number(a.id === drag.id))
  const leadId = leadOf(pieces)
  const lead = items.find((item) => item.id === leadId)
  if (lead && !lead.pin) {
    lead.size = sizeForLead(items.flatMap((item) => item.pin ?? []))
    // It leads, so it is placed first. The order of the others stays.
    items.sort((a, b) => Number(b === lead) - Number(a === lead))
  }
  // Follows the height of the screen and never the number of pieces, or a pinned piece would move with every new one.
  const rowHeight = wideness ? Math.round(Math.min(64, Math.max(44, (room - edge * 2 + gap) / rowsOnScreen - gap))) : 52
  const grid = arrange(items, !building)
  const places = wideness ? grid : stack(items.map((item) => tall(item, pieces.find((piece) => piece.id === item.id)!, width, rowHeight)), grid, small)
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
    const scrolled = () => region.current?.scrollTop ?? 0
    const origin = { x: event.pageX, y: event.pageY + scrolled() }
    const taken = pins(piece.id)
    let current: Drag | null = null
    const move = (next: PointerEvent) => {
      const [dx, dy] = [next.pageX - origin.x, next.pageY + scrolled() - origin.y]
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
      // The title is also a button. Letting go of it after a move is not a click.
      if (current) {
        const swallow = (click: Event) => click.stopPropagation()
        window.addEventListener("click", swallow, { capture: true, once: true })
        setTimeout(() => window.removeEventListener("click", swallow, true), 0)
      }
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

  // ---- The floating card ----
  const opened = open && pieces.find((piece) => piece.id === open.id)
  const close = (back = true) => {
    const id = open?.id
    setOpen(null)
    if (id && back) requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(`[data-source="${CSS.escape(id)}"]`)?.focus({ preventScroll: true }))
  }
  const openPiece = (id: string, picked: string | null) => setOpen((old) => (old?.id === id && old.picked === picked ? null : { id, picked }))
  const waiting = order.filter((piece) => piece.wish)
  const unchecked = order.filter((piece) => standings.get(piece.id) === "unchecked")
  const [walking, setWalking] = React.useState<"waiting" | "unchecked">("unchecked")
  const round = walking === "waiting" ? waiting : unchecked
  const next = (list: Placed[], kind: typeof walking) => {
    const piece = list[(list.findIndex(({ id }) => id === open?.id) + 1) % list.length]
    if (!piece) return
    setWalking(kind)
    root.current?.querySelector(`[data-piece="${CSS.escape(piece.id)}"]`)?.scrollIntoView?.({ block: "nearest" })
    setOpen({ id: piece.id, picked: kind === "unchecked" ? "?" : null })
  }

  React.useEffect(() => {
    if (!open) return
    const press = (event: PointerEvent) => {
      if (!(event.target as Element | null)?.closest?.("[data-floating], [data-key], [data-source], [data-walk]")) setOpen(null)
    }
    document.addEventListener("pointerdown", press)
    return () => document.removeEventListener("pointerdown", press)
  }, [open !== null])

  const { changes, leftOut } = version ?? { changes: null, leftOut: [] }
  const counts = version && version !== dashboard.versions[0] && changes ? [changes.added.length && `${changes.added.length} new`, changes.changed.length && `${changes.changed.length} changed`, changes.removed.length && `${changes.removed.length} removed`].filter(Boolean) : []
  const broke = version?.status === "failed" || version?.status === "stopped"

  return (
    <section ref={root} data-slot="self-building-dashboard" aria-label={title} className={cn("relative flex h-dvh min-h-0 min-w-0 flex-col overflow-hidden text-sm", className)} {...props}>
      <header className="relative z-40 flex shrink-0 flex-wrap items-start gap-x-6 gap-y-2 px-4 pt-3.5 pb-1 sm:px-6">
        <div className="mr-auto min-w-0">
          <div className="flex items-center gap-1.5">
            <h2 className="truncate text-base/7 font-semibold tracking-tight">{title}</h2>
            <details className="relative" onKeyDown={(event) => event.key === "Escape" && event.currentTarget.removeAttribute("open")} onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && event.currentTarget.removeAttribute("open")}>
              <summary aria-label="About this" className={cn("grid size-7 cursor-pointer list-none place-items-center rounded-full text-muted-foreground transition-colors hover:text-foreground [&::-webkit-details-marker]:hidden", focusRing)}>
                <Info aria-hidden className="size-4 stroke-[1.75]" />
              </summary>
              <div tabIndex={-1} className={cn(surface, "absolute top-8 -left-20 w-72 space-y-2 p-3.5 text-[0.8125rem]/5 outline-none sm:left-0")}>
                {!building && version?.answer && (
                  <p>
                    <NoteText text={version.answer} locale={locale} />
                  </p>
                )}
                {counts.length > 0 && <p>{counts.join(", ")}</p>}
                {about && <div className="text-muted-foreground">{about}</div>}
              </div>
            </details>
          </div>
          <p className="truncate text-xs/4.5 text-muted-foreground">{version?.ask ?? "Nothing built yet"}</p>
        </div>
        {!building && (
          <div className="flex flex-wrap items-center gap-2">
            {only && (
              <button type="button" aria-label={`Remove the filter: ${String(only.value)}`} onClick={() => setOnly(null)} className={cn(pill, "pr-2")}>
                {String(only.value)} <X aria-hidden className="size-3.5 text-muted-foreground" />
              </button>
            )}
            {broke && (
              <button type="button" title={version.error ?? "You stopped it. This is what was built so far."} onClick={() => void ask(version.ask, only)} className={pill}>
                <span aria-hidden className="size-2 rounded-full bg-attention" /> {version.status === "stopped" ? "Stopped" : "Broke off"} <span className="text-muted-foreground">Go on</span>
              </button>
            )}
            {leftOut.length > 0 && (
              <details className="relative" onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && event.currentTarget.removeAttribute("open")}>
                <summary className={cn(pill, "cursor-pointer list-none [&::-webkit-details-marker]:hidden")}>
                  <span aria-hidden className="size-2 rounded-full bg-attention" /> {leftOut.length} left out
                </summary>
                <ul tabIndex={-1} className={cn(surface, "absolute top-10 left-0 w-64 space-y-2 p-3.5 text-[0.8125rem]/5 outline-none sm:right-0 sm:left-auto")}>
                  {version!.leftOut.map((entry, index) => (
                    <li key={index}>
                      <span className="block font-medium">{entry.title}</span>
                      <span className="text-muted-foreground">{entry.problem}</span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {waiting.length > 0 && (
              <button type="button" data-walk onClick={() => next(waiting, "waiting")} className={pill}>
                <span aria-hidden className="size-2 rounded-full bg-attention" /> {waiting.length} need{waiting.length === 1 && "s"} you <ChevronRight aria-hidden className="size-3.5 text-muted-foreground" />
              </button>
            )}
            {unchecked.length > 0 && (
              <button type="button" data-walk onClick={() => next(unchecked, "unchecked")} className={pill}>
                <NotChecked why="" /> {unchecked.length} not checked <ChevronRight aria-hidden className="size-3.5 text-muted-foreground" />
              </button>
            )}
          </div>
        )}
      </header>

      <div ref={region} className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-4 sm:px-6" style={{ paddingBlock: edge }}>
        <div ref={board} className="relative" style={{ position: "relative", height }}>
          <Blueprint visible={building || drag !== null || pieces.length === 0} unitX={wideness ? unitX : unitX / 4} unitY={unitY} />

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
                lead={piece.view !== "number" && piece.view !== "note" && (piece.id === leadId || grid.get(piece.id)!.w >= wideLead)}
                before={piece.compare && piece.query && outcome.dataset ? valueBefore(outcome.dataset, piece.query, { only }) : undefined}
                rect={held ? drag.rect : rect}
                view={held && drag.kind === "resize" ? drag.rect : rect}
                held={held}
                lifted={building && piece.pin !== undefined}
                unfiltered={outcome.unfiltered}
                picked={open?.id === piece.id ? open.picked : null}
                open={open?.id === piece.id}
                movable={wideness}
                locale={locale}
                onGrab={(event, kind) => {
                  setOpen(null)
                  grab(event, piece, kind)
                }}
                onNudge={(event) => nudge(event, piece)}
                onPin={() => togglePin(piece)}
                onPick={(picked) => openPiece(piece.id, picked)}
              />
            )
          })}

          {live && <AgentFrame rect={frame} text={live.say} boardWidth={width} />}
        </div>
      </div>

      {opened && outcomes.get(opened.id) && (
        <Floating key={`${opened.id}/${open.picked}`} root={root} region={region} anchor={open} sheet={!wideness} moves={`${wanted}/${width}/${room}/${only?.value}`}>
          {(remeasure) => (
            <PieceCard
              piece={opened}
              outcome={outcomes.get(opened.id)!}
              standing={standings.get(opened.id)!}
              check={dashboard.checks[opened.id]}
              datasets={datasets}
              only={only}
              locale={locale}
              picked={open.picked}
              building={building}
              walk={round.includes(opened) && (open.picked === "?" || walking === "waiting") ? { at: round.indexOf(opened) + 1, of: round.length, onNext: () => next(round, walking) } : undefined}
              onChange={(piece) => edit({ type: "change", piece, place: grid.get(piece.id)! })}
              onCheck={(checked) => check(opened.id, checked ? outcomes.get(opened.id)!.seen : null, person)}
              onOnly={(filter) => {
                setOnly(filter)
                setOpen(null)
              }}
              onPin={() => togglePin(opened)}
              onRemove={() => {
                edit({ type: "remove", id: opened.id })
                close(false)
              }}
              onWish={(use) => {
                edit({ type: use ? "use-wish" : "drop-wish", id: opened.id })
                close()
              }}
              onClose={close}
              onResize={remeasure}
            />
          )}
        </Floating>
      )}

      <Dock
        live={live?.say ?? null}
        notice={building ? null : notice}
        versions={dashboard.versions}
        current={dashboard.current}
        asks={asks.filter((text) => text !== version?.ask)}
        onDismiss={dismiss}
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

// ---- The card that floats next to what was clicked ----

type Spot = { x: number; y: number; w: number; h: number; from: { x: number; y: number } | null }
type FloatingProps = {
  root: React.RefObject<HTMLElement | null>
  region: React.RefObject<HTMLElement | null>
  anchor: { id: string; picked: string | null }
  /** On a narrow screen it comes up from the bottom. */
  sheet: boolean
  /** Changes when the pieces move, so the card moves along. */
  moves: string
  children: (remeasure: () => void) => React.ReactNode
}

function Floating({ root, region, anchor, sheet, moves, children }: FloatingProps) {
  const card = React.useRef<HTMLDivElement>(null)
  const side = React.useRef<"left" | "right" | "over" | null>(null)
  const [spot, setSpot] = React.useState<Spot | null>(null)
  const measure = React.useCallback(() => {
    const [box, area, own] = [root.current?.getBoundingClientRect(), region.current?.getBoundingClientRect(), card.current]
    const piece = root.current?.querySelector(`[data-piece="${CSS.escape(anchor.id)}"]`)
    if (!box || !area || !own || !piece || sheet) return
    const mark = (anchor.picked !== null && piece.querySelector(`[data-key="${CSS.escape(anchor.picked)}"]`)) || piece.querySelector('[data-key=""]') || piece.querySelector("[data-source]") || piece
    const at = mark.getBoundingClientRect()
    const [w, h] = [own.offsetWidth, own.offsetHeight]
    const distance = 28
    // Next to a small piece, so its number stays readable. Next to the bar or the cell itself in the big one.
    const beside = piece.hasAttribute("data-lead") ? at : piece.getBoundingClientRect()
    // Once it is on one side it stays there, also when it gets bigger.
    side.current ??= beside.right + distance + w <= box.right - 12 ? "right" : beside.left - distance - w >= box.left + 12 ? "left" : "over"
    const [right, left] = [side.current === "right", side.current === "left"]
    // A mark as wide as the piece has no free side, so the card goes over its far end.
    const x = Math.max(box.left + 12, Math.min(box.right - 12 - w, right ? beside.right + distance : left ? beside.left - distance - w : box.right))
    const middle = at.top + at.height / 2
    const y = Math.max(area.top + 4, Math.min(area.bottom - h - 4, middle - 34))
    const visible = middle >= area.top && middle <= area.bottom && (right || left)
    const to: Spot = { x: x - box.left, y: y - box.top, w, h, from: visible ? { x: (right ? beside.right + 4 : beside.left - 4) - box.left, y: middle - box.top } : null }
    setSpot((old) => (JSON.stringify(old) === JSON.stringify(to) ? old : to))
  }, [anchor.id, anchor.picked, sheet, root, region])

  React.useLayoutEffect(measure, [measure, moves])
  React.useEffect(() => {
    // Pieces glide for a moment, and the card goes with them.
    const timers = [120, 320, 700].map((ms) => setTimeout(measure, ms))
    const area = region.current
    area?.addEventListener("scroll", measure, { passive: true })
    window.addEventListener("resize", measure)
    return () => {
      timers.forEach(clearTimeout)
      area?.removeEventListener("scroll", measure)
      window.removeEventListener("resize", measure)
    }
  }, [measure, moves, region])

  if (sheet)
    return (
      <div data-floating className={cn(surface, "absolute inset-x-2 bottom-2 z-50 flex max-h-[75%] animate-agent-rise flex-col motion-reduce:animate-none")}>
        {children(measure)}
      </div>
    )
  const edgeX = spot ? (spot.from && spot.from.x > spot.x ? spot.x + spot.w : spot.x) : 0
  return (
    <>
      {spot?.from && (
        <svg aria-hidden className="pointer-events-none absolute inset-0 z-40 size-full">
          <line x1={spot.from.x} y1={spot.from.y} x2={edgeX} y2={Math.max(spot.y + 20, Math.min(spot.y + spot.h - 20, spot.from.y))} className="stroke-foreground/50" />
          <circle cx={spot.from.x} cy={spot.from.y} r={2.5} className="fill-foreground" />
        </svg>
      )}
      <div ref={card} data-floating className={cn(surface, "absolute top-0 left-0 z-50 flex max-h-[80%] w-76 flex-col has-[[data-more]]:w-92", !spot && "invisible")} style={{ transform: `translate(${spot?.x ?? 0}px, ${spot?.y ?? 0}px)` }}>
        <div className="flex min-h-0 animate-agent-in flex-col motion-reduce:animate-none">{children(measure)}</div>
      </div>
    </>
  )
}

const none: Placed[] = []
/** Room around the board, for the frame and the shadows. */
const edge = 14

/** A note needs more rows on a narrow screen. */
function tall(item: Item, { text }: Placed, width: number, rowHeight: number): Item {
  if (text === undefined) return item
  const lines = Math.ceil(text.length / Math.max(10, (width - 34) / 8.4))
  return { ...item, size: { ...item.size, h: Math.max(2, Math.ceil((lines * 28 + 86 + gap) / (rowHeight + gap))) } }
}

// ---- What lies under the pieces ----

function Blueprint({ visible, unitX, unitY }: { visible: boolean; unitX: number; unitY: number }) {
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
      <span className={cn("absolute top-0 max-w-[80%] -translate-y-1/2 truncate rounded-full bg-foreground px-2.5 py-0.5 text-xs font-medium whitespace-nowrap text-background", right ? "right-4" : "left-4")}>{text}</span>
    </div>
  )
}

// ---- A piece ----

type CardProps = {
  piece: Placed
  outcome: Outcome
  standing: Standing
  /** Big and free on the page, without a box. */
  lead: boolean
  before?: number | null
  rect: Rect
  /** The size the content is drawn for. */
  view: Rect
  held: boolean
  lifted: boolean
  unfiltered: boolean
  picked: string | null
  open: boolean
  movable: boolean
  locale: string
  onGrab: (event: React.PointerEvent, kind: Drag["kind"]) => void
  onNudge: (event: React.KeyboardEvent) => void
  onPin: () => void
  onPick: (key: string | null) => void
}

const small = cn("grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground transition-[color,background-color,opacity] hover:bg-foreground/6 hover:text-foreground pointer-coarse:size-9 [&_svg]:size-3.5 [&_svg]:stroke-2", focusRing)
const headHeight = 40

function Card({ piece, outcome, standing, lead, before, rect, view, held, lifted, unfiltered, picked, open, movable, locale, onGrab, onNudge, onPin, onPick }: CardProps) {
  const id = React.useId()
  const enter = useEnter<HTMLElement>([{ opacity: 0, scale: "0.94" }, { opacity: 1, scale: "1" }], { duration: 480, easing: spring })
  const pinned = piece.pin !== undefined
  const quiet = "opacity-0 group-hover/card:opacity-100 group-focus-within/card:opacity-100 pointer-coarse:opacity-100"
  // Draws the marks again when it shows something else, but not when only the size or the data changed.
  const drawn = JSON.stringify([piece.view, piece.query?.by, piece.query?.across, piece.query?.measure, piece.query?.data])
  // A number and a line carry the mark on their number.
  const markOnTitle = piece.view !== "number" && piece.view !== "line"
  const free = lead && !held && !lifted
  const padding = free ? 0 : 16

  return (
    <article
      ref={enter}
      data-piece={piece.id}
      data-lead={lead || undefined}
      data-pinned={pinned || undefined}
      aria-labelledby={id}
      className={cn(
        "group/card flex flex-col rounded-2xl border",
        lead ? "overflow-visible" : "overflow-hidden",
        free ? "border-transparent bg-transparent" : "bg-card",
        held ? "z-20 cursor-grabbing shadow-lift" : glide,
        lifted && "z-10 border-foreground/50 shadow-lift",
        !free && pinned && !lifted && "border-foreground/30",
        !free && open && "border-foreground/60"
      )}
      style={boxStyle(rect)}
    >
      <div
        onPointerDown={(event) => event.pointerType === "mouse" && !(event.target as Element).closest("button:not([data-source])") && onGrab(event, "move")}
        className={cn("flex shrink-0 items-center gap-1.5", movable && (held ? "cursor-grabbing" : "cursor-grab"))}
        style={{ height: headHeight, paddingLeft: padding, paddingRight: free ? 0 : 6 }}
      >
        <h3 id={id} className="flex min-w-0">
          <button type="button" data-source={piece.id} title={piece.title} onClick={() => onPick(null)} className={cn("-mx-1 min-w-0 cursor-[inherit] truncate rounded-md px-1 text-[0.8125rem] font-medium text-muted-foreground transition-colors hover:text-foreground", focusRing)}>
            {piece.title}
          </button>
        </h3>
        {standing === "unchecked" && markOnTitle && <NotChecked why={outcome.doubts[0]?.text ?? ""} onClick={() => onPick("?")} />}
        {standing === "checked" && <Check aria-label="Checked" className="size-3.5 shrink-0 text-muted-foreground" />}
        {unfiltered && <span className="shrink-0 text-xs text-muted-foreground">not filtered</span>}
        <span className="ml-auto flex">
          {movable && (
            <button
              type="button"
              aria-label={`Move ${piece.title}. Arrow keys move it, with Shift they change its size.`}
              title="Move"
              onPointerDown={(event) => onGrab(event, "move")}
              onKeyDown={onNudge}
              className={cn(small, quiet, "cursor-grab touch-none")}
            >
              <GripVertical aria-hidden />
            </button>
          )}
          <button type="button" aria-pressed={pinned} aria-label={`Pin ${piece.title}`} title={pinned ? "Unpin, so the agent can change it" : "Pin, so the agent leaves it alone"} onClick={onPin} className={cn(small, "relative", pinned ? "text-foreground" : quiet)}>
            <Pin aria-hidden className={cn("transition-transform duration-300 ease-spring motion-reduce:transition-none", pinned ? "fill-current" : "rotate-45")} />
            {piece.wish && <span aria-hidden className="absolute top-1 right-1 size-2 rounded-full bg-attention ring-2 ring-card" />}
          </button>
        </span>
      </div>

      <div className="min-h-0 flex-1 pb-3" style={{ paddingInline: padding }}>
        <PieceView key={drawn} piece={piece} outcome={outcome} before={before} unchecked={standing === "unchecked"} lead={lead} width={view.w - 2 - padding * 2} height={view.h - headHeight - 14} locale={locale} picked={picked} onPick={onPick} />
      </div>

      {movable && (
        <span aria-hidden onPointerDown={(event) => onGrab(event, "resize")} className={cn("absolute right-0 bottom-0 grid size-6 cursor-nwse-resize touch-none place-items-end p-2 text-muted-foreground transition-opacity", quiet)}>
          <svg viewBox="0 0 8 8" className="size-2">
            <path d="M7 1v6H1" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" />
          </svg>
        </span>
      )}
    </article>
  )
}

// ---- Asking, and going back ----

type DockProps = {
  live: string | null
  notice: Notice | null
  versions: Version[]
  current: string | null
  asks: string[]
  onDismiss: () => void
  onAsk: (text: string) => void
  onStop: () => void
  onShow: (id: string) => void
}

/** Floats at the bottom in a strip of its own, so it never lies on top of a chart. */
function Dock({ live, notice, versions, current, asks, onDismiss, onAsk, onStop, onShow }: DockProps) {
  const [text, setText] = React.useState("")
  const [asking, setAsking] = React.useState(false)
  const field = React.useRef<HTMLInputElement>(null)
  const strip = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    if (strip.current) strip.current.scrollLeft = strip.current.scrollWidth
  }, [versions.length])
  const send = (what: string) => {
    if (!what.trim() || live !== null) return
    onAsk(what.trim())
    setText("")
    setAsking(false)
    field.current?.blur()
  }
  // An empty field offers the next question, and the arrow asks it.
  const ready = text.trim() || asks[0] || ""
  return (
    <div className="relative z-40 shrink-0 px-3 pt-1 pb-3 sm:pb-4" onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && setAsking(false)} onKeyDown={(event) => event.key === "Escape" && setAsking(false)}>
      <div className="relative mx-auto w-full max-w-2xl">
        {notice ? (
          <div role="status" className={cn(surface, "absolute inset-x-0 bottom-full mb-2 flex animate-agent-in items-center gap-2 py-1.5 pr-1.5 pl-4 motion-reduce:animate-none")}>
            {notice.kind === "failed" && <span aria-hidden className="size-2 shrink-0 rounded-full bg-attention" />}
            <p className="mr-auto min-w-0">{notice.text}</p>
            {notice.kind === "failed" && (
              <button type="button" className={cn(outlined, "h-8")} onClick={() => onAsk(notice.ask)}>
                Try again
              </button>
            )}
            <button type="button" aria-label="Dismiss" onClick={onDismiss} className={cn(button, "size-8 px-0 text-muted-foreground hover:bg-muted")}>
              <X aria-hidden />
            </button>
          </div>
        ) : (
          asking &&
          live === null &&
          !text &&
          asks.length > 0 && (
            <div role="group" aria-label="Questions to pick from" className={cn(surface, "absolute inset-x-0 bottom-full mb-2 animate-agent-in p-1.5 motion-reduce:animate-none")}>
              {asks.map((ask) => (
                <button key={ask} type="button" onClick={() => send(ask)} className={cn("block h-9 w-full truncate rounded-lg px-3 text-left text-[0.8125rem] transition-colors hover:bg-muted", focusRing)}>
                  {ask}
                </button>
              ))}
            </div>
          )
        )}
        <div className={cn(surface, "flex items-center gap-2 p-1.5 transition-colors has-[input:focus]:border-foreground/40")}>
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
                  className={cn("grid h-11 w-12 shrink-0 place-items-center rounded-xl text-foreground/35 transition-colors hover:bg-muted aria-pressed:bg-muted aria-pressed:text-foreground/65 focus-visible:-outline-offset-2", focusRing)}
                >
                  <Miniature version={version} />
                </button>
              ))}
            </div>
          )}
          {live !== null ? (
            <>
              <p className="min-w-0 flex-1 animate-agent-shine truncate bg-[linear-gradient(100deg,var(--muted-foreground)_40%,var(--foreground)_50%,var(--muted-foreground)_60%)] bg-[length:250%_100%] bg-clip-text px-2 text-transparent motion-reduce:animate-none motion-reduce:text-foreground">{live}</p>
              <button type="button" aria-label="Stop" title="Stop" className={cn(outlined, "size-10 rounded-xl px-0")} onClick={onStop}>
                <Square aria-hidden />
              </button>
            </>
          ) : (
            <>
              <input
                ref={field}
                aria-label="What should the dashboard show?"
                value={text}
                onFocus={() => setAsking(true)}
                onChange={(event) => setText(event.target.value)}
                onKeyDown={(event) => event.key === "Enter" && !event.nativeEvent.isComposing && send(ready)}
                placeholder={asks[0] ?? "Ask anything"}
                className="h-11 min-w-0 flex-1 bg-transparent px-2 text-sm outline-none placeholder:text-muted-foreground max-md:text-base"
              />
              <button type="button" aria-label={text.trim() || !ready ? "Build" : `Build: ${ready}`} disabled={!ready} onClick={() => send(ready)} className={cn(solid, "size-10 rounded-xl px-0")}>
                <ArrowUp aria-hidden />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

/** A version as a tiny picture. Pinned pieces are the dark ones. */
function Miniature({ version }: { version: Version }) {
  const leadId = leadOf(version.pieces)
  const size = sizeForLead(version.pieces.flatMap((piece) => piece.pin ?? []))
  const places = arrange([...version.pieces].sort((a, b) => Number(b.id === leadId) - Number(a.id === leadId)).map((piece) => (piece.id === leadId ? { ...piece, size } : piece)))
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
