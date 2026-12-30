"use client"

import * as React from "react"
import { CornerDownRight, Mail, MessageSquare, Ticket, Users, X, type LucideIcon } from "lucide-react"

import {
  findSimilar,
  HELD,
  lastingMoves,
  markWords,
  placeOf,
  readSorting,
  SORTER,
  toDate,
  wrongTurns,
  YOU,
  type RequestChannel,
  type RequestMove,
  type SortingRequest,
  type SortingTeam,
} from "@/registry/default/lib/request-sorting"
import { corners, roundCorners, toKeyframes, toPath, type Point, type Rail } from "@/registry/default/lib/request-sorting-rails"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

export type RequestSortingProps = Omit<React.ComponentProps<"section">, "title" | "children"> & {
  title?: string
  /** Where requests can go, in the order on screen. */
  teams: SortingTeam[]
  /** Every request, also finished ones. Similar requests can only be found among these. */
  requests: SortingRequest[]
  /**
   * The person moved requests. Store it, then pass them back with the new move. If it rejects, nothing moves and
   * the person can try again. `to` is `HELD` when the person takes back a move of a held request.
   */
  onMove: (ids: string[], to: string) => void | Promise<unknown>
  /** What the sorting agent is called. */
  sorter?: string
  /** A full sentence on why the sorter stopped. Left out: it runs. */
  stopped?: string
  /** A fixed time. Left out: the current time. */
  now?: Date
}

type Open =
  | { type: "request"; id: string }
  /** What a team has, what is held, or what went to a wrong place first. */
  | { type: "team"; id: string }
  | { type: "held" }
  | { type: "wrong" }
  /** Right after a move. `like` is the request to compare others with, until the person has looked at them. */
  | { type: "moved"; ids: string[]; from: string; to: string; like?: string }
  | null

const ARRIVING = "arriving"
const READING = "reading"
/** How many requests fit in one place before the rest becomes a number. */
const ROOM = 5

const channels: Record<RequestChannel, { icon: LucideIcon; label: string }> = {
  mail: { icon: Mail, label: "Mail" },
  chat: { icon: MessageSquare, label: "Chat" },
  ticket: { icon: Ticket, label: "Ticket" },
}

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
const button = cn(
  "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 text-[0.8125rem] font-medium transition-[transform,background-color,color,opacity] active:scale-97 disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none max-sm:h-11 [&_svg]:size-3.5 [&_svg]:stroke-[1.75]",
  focusRing
)
const outlined = cn(button, "border bg-background shadow-xs hover:bg-muted")
const filled = cn(button, "bg-primary text-primary-foreground hover:bg-primary/90")
const shine =
  "animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none"

const count = (number: number, noun = "request") => `${number} ${noun}${number === 1 ? "" : "s"}`

function useNow(fixed?: Date) {
  const [now, setNow] = React.useState(() => new Date())
  const ticking = fixed === undefined
  React.useEffect(() => {
    if (!ticking) return
    const timer = setInterval(() => setNow(new Date()), 15_000)
    return () => clearInterval(timer)
  }, [ticking])
  return fixed ?? now
}

function formatAge(value: string | Date | undefined, now: Date) {
  const date = toDate(value)
  if (!date) return null
  const minutes = Math.floor((now.getTime() - date.getTime()) / 60_000)
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  return hours < 24 ? `${hours} hr ago` : count(Math.floor(hours / 24), "day") + " ago"
}

const canMove = () =>
  typeof Element.prototype.animate === "function" && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches

/** Where an element is inside another one. Unlike the box on the screen, this ignores a running animation. */
function offsetIn(element: HTMLElement, root: HTMLElement): Point {
  let [x, y] = [0, 0]
  let at: HTMLElement | null = element
  while (at && at !== root) {
    x += at.offsetLeft
    y += at.offsetTop
    at = at.offsetParent as HTMLElement | null
  }
  return { x, y }
}

const middle = (element: HTMLElement, root: HTMLElement): Point => {
  const { x, y } = offsetIn(element, root)
  return { x: x + element.offsetWidth / 2, y: y + element.offsetHeight / 2 }
}

type Spot = { place: string; element: HTMLElement; at: Point; inside: Point }

/**
 * Moves requests on the screen after their place in the page changed. Between two places they travel along the rails.
 * Inside a place they close the gap. Returns the rails to draw.
 */
function useRails(root: React.RefObject<HTMLDivElement | null>, trails: React.RefObject<SVGGElement | null>, teamCount: number) {
  const [size, setSize] = React.useState({ wide: true, width: 0 })
  const [rails, setRails] = React.useState<string[]>([])
  const spots = React.useRef({ width: -1, all: new Map<string, Spot>() })
  /** How far a request was dragged before it was dropped, so it goes on from there. */
  const dropped = React.useRef<{ id: string; by: Point } | null>(null)

  React.useLayoutEffect(() => {
    const element = root.current
    if (!element) return
    const measure = () => {
      const width = element.clientWidth
      if (width > 0) setSize({ width, wide: width >= Math.max(620, teamCount * 108) })
    }
    measure()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [root, teamCount])

  // Runs after every render, because every change can move something.
  React.useLayoutEffect(() => {
    const stage = root.current
    if (!stage) return
    const ends = [...stage.querySelectorAll<HTMLElement>("[data-rail]")]
    const start = ends.find((end) => end.dataset.rail === READING)
    if (!start || stage.clientWidth === 0) return

    const bottom = (end: HTMLElement) => offsetIn(end, stage).y + end.offsetHeight
    const teams = ends.filter((end) => end.dataset.rail !== READING && end.dataset.rail !== HELD)
    const upper = ends.find((end) => end.dataset.rail === HELD)
    const firstTeam = teams[0] ? offsetIn(teams[0], stage).y : 0
    const rail: Rail = size.wide ? { across: true, at: upper ? (bottom(upper) + firstTeam) / 2 : firstTeam } : { across: false, at: 7 }
    // On a narrow screen a request hangs on the rail by its icon, so it stays on the screen.
    const hold = (element: HTMLElement, inside: HTMLElement) => {
      const point = middle(element, inside)
      return size.wide ? point : { x: point.x - element.offsetWidth / 2 + 15, y: point.y }
    }
    const from = middle(start, stage)
    const drawn = ends
      .filter((end) => end !== start)
      .map((end) => {
        const { x, y } = offsetIn(end, stage)
        const center = middle(end, stage)
        const target = size.wide ? { x: center.x, y: end === upper ? y + end.offsetHeight : y } : { x, y: end === upper ? center.y : y + 18 }
        return toPath(roundCorners(corners(from, target, rail)))
      })
    setRails((old) => (old.join() === drawn.join() ? old : drawn))

    const before = spots.current
    const moving = before.width === stage.clientWidth && canMove()
    const all = new Map<string, Spot>()
    for (const element of stage.querySelectorAll<HTMLElement>("[data-request]")) {
      const id = element.dataset.request!
      const home = element.closest<HTMLElement>("[data-place]")!
      const spot = { place: home.dataset.place!, element, at: hold(element, stage), inside: hold(element, home) }
      all.set(id, spot)
      const old = before.all.get(id)
      if (!moving || !old) continue
      if (dropped.current?.id === id && old.place !== spot.place) {
        const { frames } = toKeyframes([{ x: old.at.x + dropped.current.by.x, y: old.at.y + dropped.current.by.y }, spot.at])
        element.animate(frames, { duration: 320, easing: "cubic-bezier(0.2, 0.9, 0.25, 1.08)" })
        dropped.current = null
      } else if (old.place !== spot.place) {
        const straight = old.place === ARRIVING && spot.place === READING
        const way = straight ? [old.at, spot.at] : roundCorners(corners(old.at, spot.at, rail))
        const { frames, length } = toKeyframes(way)
        if (frames.length === 0) continue
        const duration = straight ? 480 : Math.min(1700, 750 + length * 0.9)
        element.style.zIndex = "20"
        const travel = element.animate(frames, { duration, easing: "cubic-bezier(0.5, 0, 0.2, 1)" })
        travel.onfinish = () => (element.style.zIndex = "")
        if (!straight && trails.current) drawTrail(trails.current, toPath(way), duration)
      } else if (Math.hypot(old.inside.x - spot.inside.x, old.inside.y - spot.inside.y) > 0.5) {
        const { frames } = toKeyframes([old.inside, spot.inside])
        element.animate(frames, { duration: 360, easing: "cubic-bezier(0.2, 0.9, 0.25, 1.08)", composite: "add" })
      }
    }
    spots.current = { width: stage.clientWidth, all }
  })

  return { ...size, rails, dropped }
}

/** Draws itself behind a request, then fades. */
function drawTrail(parent: SVGGElement, d: string, duration: number) {
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path")
  path.setAttribute("d", d)
  path.setAttribute("pathLength", "1")
  path.setAttribute("stroke-dasharray", "1 2")
  parent.append(path)
  path.animate([{ strokeDashoffset: 1.02 }, { strokeDashoffset: 0 }], { duration, easing: "cubic-bezier(0.5, 0, 0.2, 1)" })
  path.animate([{ opacity: 1 }, { opacity: 0 }], { delay: duration, duration: 900, fill: "forwards" }).onfinish = () => path.remove()
}

type Drag = { id: string; over: string | null }

/** Dragging with a mouse or a pen. A finger scrolls the page instead, and taps to open. */
function useDrag(
  root: React.RefObject<HTMLDivElement | null>,
  onDrop: (id: string, to: string, by: Point) => void
) {
  const [drag, setDrag] = React.useState<Drag | null>(null)
  const wasDragged = React.useRef(false)
  const stop = React.useRef<(() => void) | null>(null)
  const drop = React.useRef(onDrop)
  React.useLayoutEffect(() => {
    drop.current = onDrop
  })
  React.useEffect(() => () => stop.current?.(), [])

  const start = (event: React.PointerEvent<HTMLElement>, id: string, from: string) => {
    wasDragged.current = false
    if (event.button !== 0 || event.pointerType === "touch" || stop.current) return
    const element = event.currentTarget
    const origin = { x: event.clientX, y: event.clientY }
    const pointer = event.pointerId
    let active = false
    let over: string | null = null
    let by: Point = { x: 0, y: 0 }

    const move = (event: PointerEvent) => {
      if (event.pointerId !== pointer) return
      const [dx, dy] = [event.clientX - origin.x, event.clientY - origin.y]
      if (!active && Math.hypot(dx, dy) < 5) return
      active = true
      by = { x: dx, y: dy }
      wasDragged.current = true
      element.style.translate = `${dx}px ${dy}px`
      element.style.zIndex = "30"
      const targets = [...(root.current?.querySelectorAll<HTMLElement>("[data-drop]") ?? [])]
      const hit = targets.find((target) => {
        const box = target.getBoundingClientRect()
        return event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom
      })
      over = hit && hit.dataset.drop !== from ? hit.dataset.drop! : null
      setDrag({ id, over })
    }
    const end = (keep: boolean) => {
      stop.current?.()
      if (!active) return
      element.style.translate = ""
      element.style.zIndex = ""
      setDrag(null)
      if (keep && over) drop.current(id, over, by)
    }
    const up = (event: PointerEvent) => event.pointerId === pointer && end(true)
    const cancel = (event: PointerEvent) => event.pointerId === pointer && end(false)
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !active) return
      event.stopPropagation()
      end(false)
    }
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", up)
    window.addEventListener("pointercancel", cancel)
    window.addEventListener("keydown", key, true)
    stop.current = () => {
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", up)
      window.removeEventListener("pointercancel", cancel)
      window.removeEventListener("keydown", key, true)
      stop.current = null
    }
  }
  return { drag, start, wasDragged }
}

function MarkedText({ request }: { request: SortingRequest }) {
  return markWords(request.text, request.words).parts.map((part, index) =>
    part.marked ? (
      <mark key={index} className="rounded-[3px] bg-foreground/10 box-decoration-clone px-0.5 font-medium text-foreground">
        {part.text}
      </mark>
    ) : (
      <React.Fragment key={index}>{part.text}</React.Fragment>
    )
  )
}

/** Requests from every channel come in live. An agent reads each one and sends it to the team that should handle it. */
export function RequestSorting({
  title = "Requests",
  teams: listed,
  requests,
  onMove,
  sorter = "Sorter",
  stopped,
  now: fixedNow,
  className,
  onKeyDown,
  ...props
}: RequestSortingProps) {
  const now = useNow(fixedNow)
  const panelId = React.useId()
  const root = React.useRef<HTMLDivElement>(null)
  const trails = React.useRef<SVGGElement>(null)
  const panel = React.useRef<HTMLDivElement>(null)
  const heading = React.useRef<HTMLHeadingElement>(null)
  const opener = React.useRef<HTMLElement | null>(null)
  const [open, setOpen] = React.useState<Open>(null)
  const [skipped, setSkipped] = React.useState<string[]>([])
  const [saving, setSaving] = React.useState(false)
  const [failed, setFailed] = React.useState(false)

  const { arriving, reading, held, waiting, done, wrong, latest, sorted } = readSorting(requests)
  const known = new Set(listed.map((team) => team.id))
  // Requests at a team that is not listed must not disappear.
  const teams = [...listed, ...[...waiting.keys()].filter((id) => !known.has(id)).map((id): SortingTeam => ({ id, name: id }))]
  const { wide, width, rails, dropped } = useRails(root, trails, teams.length)

  const nameOf = (id: string) =>
    id === HELD ? "the held ones" : id === SORTER ? sorter : id === YOU ? "You" : (teams.find((team) => team.id === id)?.name ?? id)
  const find = (id: string) => requests.find((request) => request.id === id)

  const similar = open?.type === "moved" && open.like ? findSimilar(requests, open.like, open.from) : []
  // A finished request was already answered, so moving it is a choice the person has to make.
  const chosen = similar.filter(({ request }) => (request.doneAt ? skipped.includes(`+${request.id}`) : !skipped.includes(request.id)))
  const doubted = new Set(similar.map(({ request }) => request.id))

  const show = (next: Open, from?: HTMLElement) => {
    if (from) opener.current = from
    setFailed(false)
    setSkipped([])
    setOpen(next)
  }
  const close = () => {
    const id = open?.type === "request" ? open.id : open?.type === "moved" ? open.ids[0] : undefined
    show(null)
    // A moved request is a new element in its new place.
    const chips = [...(root.current?.querySelectorAll<HTMLElement>("[data-request]") ?? [])]
    const back = opener.current?.isConnected ? opener.current : chips.find((chip) => chip.dataset.request === id)
    back?.focus({ preventScroll: true })
  }

  // What was opened takes the focus, so it is read out and the keyboard goes on from there.
  const openKey = open && JSON.stringify([open.type, "id" in open && open.id, "ids" in open && open.ids])
  React.useEffect(() => {
    if (!openKey) return
    heading.current?.focus({ preventScroll: true })
    panel.current?.scrollIntoView?.({ block: "nearest", behavior: canMove() ? "smooth" : "auto" })
  }, [openKey])

  const move = async (ids: string[], to: string, next: Open) => {
    setSaving(true)
    setFailed(false)
    try {
      await onMove(ids, to)
      show(next)
    } catch {
      dropped.current = null
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }
  const moveOne = (id: string, to: string) => {
    const from = placeOf(find(id)!)
    if (from === to || saving) return
    // A request that was not sorted yet has nothing to compare or take back.
    void move([id], to, from === null ? { type: "request", id } : { type: "moved", ids: [id], from, to, like: id })
  }

  const { drag, start, wasDragged } = useDrag(root, (id, to, by) => {
    if (!find(id) || saving) return
    dropped.current = { id, by }
    setOpen({ type: "request", id })
    moveOne(id, to)
  })

  const chip = (request: SortingRequest, place: string, iconOnly = false) => {
    const { icon: Icon, label } = channels[request.channel]
    const turns = wrongTurns(request)
    const doubt = doubted.has(request.id)
    const active = open?.type === "request" && open.id === request.id
    const faded = open?.type === "wrong" ? turns.length === 0 : doubted.size > 0 && !doubt && !(open?.type === "moved" && open.ids.includes(request.id))
    const says = [
      request.from,
      label,
      turns.length > 0 && `was at ${nameOf(turns.at(-1)!.from)} first`,
      doubt && "may be in the wrong place",
      request.unchecked?.length && "something not checked",
    ]
    return (
      <button
        key={request.id}
        type="button"
        data-slot="request-chip"
        data-request={request.id}
        data-doubt={doubt}
        aria-label={says.filter(Boolean).join(", ")}
        aria-pressed={active}
        aria-controls={panelId}
        onPointerDown={(event) => start(event, request.id, place)}
        onClick={(event) => {
          if (wasDragged.current) return
          if (active) close()
          else show({ type: "request", id: request.id }, event.currentTarget)
        }}
        className={cn(
          "relative flex h-8 min-w-0 shrink-0 items-center gap-1.5 rounded-lg border bg-card px-2 text-left text-[0.8125rem] font-medium shadow-xs transition-[border-color,background-color,box-shadow] duration-300 select-none hover:bg-muted motion-reduce:transition-none [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:stroke-[1.75]",
          "before:absolute before:-inset-y-1.5 before:inset-x-0 sm:before:hidden",
          focusRing,
          wide ? "w-full" : "h-9 max-w-40",
          place === ARRIVING && "animate-agent-in motion-reduce:animate-none",
          latest?.id === request.id && "border-foreground/40",
          (doubt || place === HELD) && "border-attention/60",
          active && "border-foreground bg-muted",
          drag?.id === request.id ? "cursor-grabbing shadow-lift" : place !== READING && "cursor-pointer"
        )}
      >
        <span className={cn("flex min-w-0 flex-1 items-center gap-1.5 transition-opacity duration-300", faded && "opacity-30")}>
          <Icon aria-hidden className="text-muted-foreground" />
          {!iconOnly && <span className="min-w-0 flex-1 truncate">{request.from}</span>}
          {turns.length > 0 && <CornerDownRight aria-hidden data-slot="request-turned" />}
          {(doubt || (request.unchecked?.length ?? 0) > 0) && !iconOnly && (
            <span aria-hidden className="grid size-3.5 shrink-0 place-items-center rounded-[4px] bg-attention text-[0.625rem] leading-none font-bold text-attention-foreground">
              ?
            </span>
          )}
        </span>
      </button>
    )
  }

  /** The newest ones and the one that is next. What is in between becomes a number. */
  const pile = (list: SortingRequest[], place: string, more: () => Open) => {
    if (list.length <= ROOM) return list.map((request) => chip(request, place))
    const rest = list.length - ROOM + 1
    return [
      ...list.slice(0, ROOM - 2).map((request) => chip(request, place)),
      <button
        key="more"
        type="button"
        onClick={(event) => show(more(), event.currentTarget)}
        className={cn("h-7 shrink-0 rounded-md px-2 text-left text-xs text-muted-foreground tabular-nums hover:text-foreground max-sm:h-9", focusRing)}
      >
        {rest} more
      </button>,
      chip(list.at(-1)!, place),
    ]
  }

  const row = (request: SortingRequest) => {
    const { label } = channels[request.channel]
    const turns = wrongTurns(request)
    const moved = request.moves.at(-1)
    return (
      <li key={request.id}>
        <button
          type="button"
          onClick={() => show({ type: "request", id: request.id })}
          className={cn("-mx-2 block w-[calc(100%+1rem)] rounded-lg px-2 py-1.5 text-left text-[0.8125rem]/5 transition-colors hover:bg-muted", focusRing)}
        >
          <span className="font-medium">{request.from}</span>{" "}
          <span className="text-muted-foreground">
            {[label, formatAge(moved?.at, now), request.doneAt && "done"].filter(Boolean).join(", ")}
          </span>
          <span className="block truncate text-muted-foreground">{request.text}</span>
          {turns.map((turn, index) => (
            <span key={index} className="flex items-start gap-1.5">
              <CornerDownRight aria-hidden className="mt-0.75 size-3.5 shrink-0 stroke-[1.75]" />
              <span>
                {turn.by === YOU ? `You moved it from ${nameOf(turn.from)} to ${nameOf(turn.to)}.` : `${nameOf(turn.by)} sent it on to ${nameOf(turn.to)}.`}{" "}
                <span className="text-muted-foreground">{turn.reason}</span>
              </span>
            </span>
          ))}
        </button>
      </li>
    )
  }

  const saysMove = (request: SortingRequest, { to, by }: RequestMove, index: number) => {
    const who = nameOf(by)
    if (to === HELD) return by === YOU ? "You put it back with the held ones" : `${who} wasn’t sure and held it`
    if (by === YOU) return `You moved it to ${nameOf(to)}`
    return index === 0 || placeBefore(request, index) === HELD ? `${who} sent it to ${nameOf(to)}` : `${who} sent it on to ${nameOf(to)}`
  }
  const placeBefore = (request: SortingRequest, index: number) => request.moves[index - 1]?.to

  const failure = failed && (
    <p role="alert" className={cn("text-[0.8125rem]/5", flagged)}>
      It was not moved. Try again.
    </p>
  )

  const details = (request: SortingRequest) => {
    const place = placeOf(request)
    const between = place === HELD ? (lastingMoves(request.moves).at(-1)?.between ?? []).filter((id) => teams.some((team) => team.id === id)) : []
    const { missing } = markWords(request.text, request.words)
    const others = teams.filter((team) => !between.includes(team.id))
    const doubts = request.unchecked ?? []
    return (
      <div className="grid gap-x-8 gap-y-4 text-[0.8125rem]/5 sm:grid-cols-2">
        <div className="space-y-3">
          <p className="text-sm/6 wrap-anywhere">
            <MarkedText request={request} />
          </p>
          {request.moves.length === 0 ? (
            <p className="text-muted-foreground">Not sorted yet.</p>
          ) : (
            <ol aria-label="Where it went and why" className="space-y-2">
              {request.moves.map((step, index) => (
                <li key={index} className="flex gap-2.5">
                  <span aria-hidden className={cn("mt-1.75 size-1.5 shrink-0 rounded-full", index === request.moves.length - 1 ? "bg-foreground" : "bg-foreground/30")} />
                  <span>
                    <span className="font-medium">{saysMove(request, step, index)}.</span>{" "}
                    {step.reason ? <span className="text-muted-foreground">{step.reason}</span> : step.by !== YOU && <span className="text-attention">It gave no reason.</span>}
                  </span>
                </li>
              ))}
            </ol>
          )}
          {doubts.length > 0 && (
            <p className="text-foreground">
              <b className="font-semibold text-attention">Not checked:</b> {doubts.join("; ")}
            </p>
          )}
          {missing.length > 0 && (
            <p className={flagged}>
              {sorter} went by {missing.map((word) => `“${word}”`).join(", ")}, but the request doesn’t say that.
            </p>
          )}
        </div>
        <div className="space-y-2">
          {request.doneAt && <p className="text-muted-foreground">{nameOf(place!)} finished it. Moving it opens it again.</p>}
          {between.length > 0 && (
            <div role="group" aria-label="The sorter could not choose between these">
              <p className="mb-1.5 font-medium">{between.length === 1 ? "Its best guess" : "It could not choose between"}</p>
              <div className="flex flex-wrap gap-2">
                {between.map((id) => (
                  <button key={id} type="button" disabled={saving} onClick={() => moveOne(request.id, id)} className={filled}>
                    {nameOf(id)}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div role="group" aria-label="Move it to">
            <p className="mb-1.5 font-medium">{between.length > 0 ? "Or somewhere else" : place === null ? "Sort it yourself" : "Move it to"}</p>
            <div className="flex flex-wrap gap-2">
              {others.map((team) =>
                team.id === place ? (
                  <span key={team.id} className={cn(button, "border border-dashed text-muted-foreground")}>
                    {team.name}
                    <span className="font-normal">has it</span>
                  </span>
                ) : (
                  <button key={team.id} type="button" disabled={saving} onClick={() => moveOne(request.id, team.id)} className={outlined}>
                    {team.name}
                  </button>
                )
              )}
            </div>
          </div>
          {failure}
        </div>
      </div>
    )
  }

  const afterMove = (moved: Extract<Open, { type: "moved" }>) => {
    const from = nameOf(moved.from)
    const fromHeld = moved.from === HELD
    return (
      <div className="space-y-3 text-[0.8125rem]/5">
        {similar.length > 0 ? (
          <>
            <div>
              <p className={cn("font-medium", flagged)}>
                {fromHeld
                  ? `${count(similar.length, "similar request")} ${similar.length === 1 ? "is" : "are"} held too`
                  : `${count(similar.length, "similar request")} at ${from} may be in the wrong place too`}
              </p>
              <p className="text-muted-foreground">
                {fromHeld ? "They may belong in the same place." : `${sorter} put ${similar.length === 1 ? "it" : "them"} there for the same reason.`} Nobody has checked{" "}
                {similar.length === 1 ? "it" : "them"} yet.
              </p>
            </div>
            <ul aria-label="Similar requests" className="divide-y border-y">
              {similar.map(({ request, word, kind }) => {
                const key = request.doneAt ? `+${request.id}` : request.id
                return (
                  <li key={request.id}>
                    <label className="flex cursor-pointer items-start gap-3 py-2.5">
                      <input
                        type="checkbox"
                        checked={chosen.some((entry) => entry.request.id === request.id)}
                        disabled={saving}
                        onChange={() => setSkipped((all) => (all.includes(key) ? all.filter((id) => id !== key) : [...all, key]))}
                        className="mt-0.5 size-4 shrink-0 accent-primary"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="font-medium">{request.from}</span>{" "}
                        <span className="text-muted-foreground">
                          {word ? `also says “${word}”` : `also sorted as “${kind}”`}
                          {request.doneAt && `. ${from} already finished it, so moving it opens it again.`}
                        </span>
                        <span className="block wrap-anywhere">{request.text}</span>
                      </span>
                    </label>
                  </li>
                )
              })}
            </ul>
          </>
        ) : (
          moved.like && <p className="text-muted-foreground">{fromHeld ? "No similar request is held." : `No similar request found at ${from}.`}</p>
        )}
        <div className="flex flex-wrap gap-2">
          {similar.length > 0 && (
            <button
              type="button"
              disabled={saving || chosen.length === 0}
              onClick={() => {
                const ids = chosen.map(({ request }) => request.id)
                void move(ids, moved.to, { type: "moved", ids, from: moved.from, to: moved.to })
              }}
              className={filled}
            >
              Move {chosen.length || ""} to {nameOf(moved.to)}
            </button>
          )}
          {similar.length > 0 && (
            <button type="button" disabled={saving} onClick={close} className={outlined}>
              Leave {similar.length === 1 ? "it" : "them"}
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => void move(moved.ids, moved.from, moved.ids.length === 1 ? { type: "request", id: moved.ids[0]! } : null)}
            className={similar.length > 0 ? cn(button, "text-muted-foreground hover:bg-muted hover:text-foreground") : outlined}
          >
            Undo
          </button>
        </div>
        {failure}
      </div>
    )
  }

  const opened = open?.type === "request" ? find(open.id) : undefined
  const team = open?.type === "team" ? teams.find((entry) => entry.id === open.id) : undefined
  const listOf = {
    team: team && [...(waiting.get(team.id) ?? []), ...(done.get(team.id) ?? [])],
    held,
    wrong,
  }
  const list = open?.type === "team" || open?.type === "held" || open?.type === "wrong" ? listOf[open.type] : undefined
  const panelTitle =
    open?.type === "moved"
      ? `Moved ${open.ids.length === 1 ? (find(open.ids[0]!)?.from ?? "it") : count(open.ids.length)} to ${nameOf(open.to)}`
      : (opened?.from ?? team?.name ?? (open?.type === "held" ? "Held" : open?.type === "wrong" ? "Went to the wrong place first" : null))

  const latestMove = latest?.moves.at(-1)
  const held3 = held.slice(0, held.length > 3 ? 2 : 3)

  const heldPlace = (
    <div
      data-place={HELD}
      data-rail={HELD}
      role="group"
      aria-label="Held, the sorter wasn’t sure"
      className={cn("relative flex min-w-0 flex-col rounded-xl border border-dashed p-2.5", held.length > 0 && "border-attention/60 bg-attention-soft")}
    >
      <p className={cn("mb-2 px-0.5 text-[0.8125rem]/5 font-medium", held.length > 0 ? "text-attention" : "text-muted-foreground")}>
        {held.length > 0 ? `${held.length} held, not sure` : "Nothing held"}
      </p>
      <div className={cn("flex gap-1.5", wide ? "flex-col" : "min-h-9 flex-wrap")}>
        {held3.map((request) => chip(request, HELD))}
        {held.length > held3.length && (
          <button type="button" onClick={(event) => show({ type: "held" }, event.currentTarget)} className={cn("h-7 rounded-md px-2 text-left text-xs font-medium text-attention max-sm:h-9", focusRing)}>
            {held.length - held3.length} more
          </button>
        )}
      </div>
    </div>
  )

  return (
    <section
      aria-label={title}
      data-slot="request-sorting"
      className={cn("rounded-2xl border bg-card text-sm text-card-foreground shadow-xs", className)}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        if (event.key === "Escape" && open) close()
      }}
      {...props}
    >
      <header className="flex min-h-13 flex-wrap items-center gap-x-3 gap-y-1.5 border-b py-2 pr-2.5 pl-4.5">
        <div className="mr-auto min-w-0">
          <h2 className="font-semibold">{title}</h2>
          <p className="text-xs/4.5 text-muted-foreground tabular-nums">
            {sorted} sorted{held.length > 0 && <span className="text-attention">, {held.length} held for you</span>}
          </p>
        </div>
        {wrong.length > 0 && (
          <button
            type="button"
            aria-pressed={open?.type === "wrong"}
            aria-controls={panelId}
            onClick={(event) => (open?.type === "wrong" ? close() : show({ type: "wrong" }, event.currentTarget))}
            className={cn(button, "tabular-nums hover:bg-muted", open?.type === "wrong" && "bg-muted")}
          >
            <CornerDownRight aria-hidden />
            {wrong.length} went wrong first
          </button>
        )}
      </header>

      <div className={cn("px-4.5 py-5", !wide && "pl-3")}>
        <div ref={root} className={cn("relative", wide ? "space-y-11" : "space-y-4 pl-5")}>
          <svg aria-hidden width={width} height="100%" fill="none" className="pointer-events-none absolute inset-0 overflow-visible">
            <g className="stroke-foreground opacity-15" strokeWidth={1.5} strokeLinecap="round">
              {rails.map((d, index) => (
                <path key={index} d={d} />
              ))}
            </g>
            <g ref={trails} className="stroke-foreground" strokeWidth={1.75} strokeLinecap="round" />
          </svg>

          <div className={cn(wide ? "grid h-44 grid-cols-[minmax(0,1fr)_minmax(0,2.1fr)_minmax(0,1.15fr)] gap-4" : "space-y-3")}>
            <div data-place={ARRIVING} role="group" aria-label="Just in" className={cn("relative flex min-w-0", wide ? "flex-col gap-1.5 py-2.5" : "min-h-9 items-center gap-1.5")}>
              <p className={cn("text-[0.8125rem]/5 font-medium text-muted-foreground", wide ? "mb-0.5" : "mr-1")}>Just in</p>
              {arriving.slice(0, arriving.length > 3 && wide ? 2 : 3).map((request) => chip(request, ARRIVING, !wide))}
              {arriving.length > 3 && (
                <span className="px-2 text-xs/7 text-muted-foreground tabular-nums">{arriving.length - (wide ? 2 : 3)} more</span>
              )}
            </div>

            <div data-place={READING} role="group" aria-label={sorter} className={cn("relative flex min-w-0 flex-col rounded-xl border bg-card p-2.5 shadow-lift", wide ? "h-44" : "h-41")}>
              <div className="flex items-center gap-2.5">
                <div data-rail={READING} className={cn("flex h-8 w-36 shrink-0", !reading && "rounded-lg border border-dashed", !wide && "h-9")}>
                  {reading && chip(reading, READING)}
                </div>
                <p className={cn("min-w-0 flex-1 truncate text-right text-xs", stopped ? "font-medium text-attention" : "text-muted-foreground")}>
                  {stopped ? `${sorter} stopped` : reading ? <span className={shine}>{wide ? `${sorter} is reading` : "Reading"}</span> : sorter}
                </p>
              </div>
              <div className="mt-3 min-h-0 flex-1 px-1">
                {stopped ? (
                  <p className={flagged}>{stopped} New requests wait until you sort them.</p>
                ) : reading ? (
                  <p key={reading.id} className="line-clamp-3 text-[0.9375rem]/6 wrap-anywhere">
                    {/* One gradient runs through all lines, so the text gets darker in the order it is read. */}
                    <span className="bg-[linear-gradient(90deg,var(--foreground)_45%,color-mix(in_oklab,var(--foreground)_30%,transparent)_55%)] bg-[length:220%_100%] bg-[position:0%_0] bg-clip-text text-transparent transition-[background-position] duration-[2.2s] ease-linear motion-reduce:transition-none starting:bg-[position:100%_0]">
                      <MarkedText request={reading} />
                    </span>
                  </p>
                ) : (
                  <p className="text-muted-foreground">{arriving.length > 0 ? "Takes the next one." : "Waits for the next request."}</p>
                )}
              </div>
              <p className="h-5 truncate px-1 text-xs/5 text-muted-foreground">
                {reading?.kind ? (
                  <span key={reading.id} className="inline-block animate-agent-in motion-reduce:animate-none">
                    Looks like: <span className="font-medium text-foreground">{reading.kind}</span>
                  </span>
                ) : (
                  !reading && latest && latestMove?.by === SORTER && `${latest.from} ${latestMove.to === HELD ? "is held" : `went to ${nameOf(latestMove.to)}`}`
                )}
              </p>
            </div>

            {heldPlace}
          </div>

          <ul
            aria-label="Where requests go"
            className={cn(wide ? "grid gap-2.5" : "space-y-3")}
            style={wide ? { gridTemplateColumns: `repeat(${teams.length}, minmax(0, 1fr))` } : undefined}
          >
            {teams.map((entry) => {
              const own = waiting.get(entry.id) ?? []
              const finished = done.get(entry.id)?.length ?? 0
              const target = drag?.over === entry.id
              const label = (
                <button
                  type="button"
                  aria-controls={panelId}
                  aria-pressed={open?.type === "team" && open.id === entry.id}
                  onClick={(event) => (open?.type === "team" && open.id === entry.id ? close() : show({ type: "team", id: entry.id }, event.currentTarget))}
                  className={cn("block w-full min-w-0 rounded-md px-1 text-left", focusRing, !wide && "min-h-9")}
                >
                  <span className="flex items-center gap-1.5 font-medium">
                    <span className="truncate">{entry.name}</span>
                    {entry.people && <Users aria-label="People" className="size-3.5 shrink-0 stroke-[1.75] text-muted-foreground" />}
                    <span className="ml-auto text-xs font-normal text-muted-foreground tabular-nums">
                      {finished > 0 && (
                        <span key={finished} className="inline-block animate-agent-in motion-reduce:animate-none">
                          {finished} done
                        </span>
                      )}
                    </span>
                  </span>
                  <span className="block truncate text-xs/4.5 text-muted-foreground">
                    {entry.now && own.length > 0 ? <span className={shine}>{entry.now}</span> : own.length > 0 ? `${own.length} waiting` : "Nothing to do"}
                  </span>
                </button>
              )
              return (
                <li key={entry.id} data-drop={entry.id} data-rail={entry.id} className="min-w-0">
                  {!wide && label}
                  {/* Open at the top: requests drop in, and the team takes them out at the bottom. */}
                  <div
                    data-place={entry.id}
                    className={cn(
                      "relative flex gap-1.5 transition-colors duration-200 motion-reduce:transition-none",
                      wide
                        ? "h-49 flex-col justify-end rounded-b-xl border border-t-0 bg-linear-to-b from-transparent to-foreground/5 p-1.5"
                        : "min-h-12 flex-wrap rounded-xl bg-foreground/5 p-1.5",
                      target && "border-foreground bg-foreground/8 ring-1 ring-foreground"
                    )}
                  >
                    {pile(own, entry.id, () => ({ type: "team", id: entry.id }))}
                  </div>
                  {wide && <div className="pt-2">{label}</div>}
                </li>
              )
            })}
          </ul>
        </div>
      </div>

      <div ref={panel} id={panelId} data-slot="request-sorting-details" className="scroll-mb-4 border-t px-4.5 py-3.5">
        {panelTitle ? (
          <div key={openKey} className="animate-agent-in motion-reduce:animate-none">
            <div className="mb-2 flex items-start gap-3">
              <div className="min-w-0 flex-1 pt-1">
                <h3 ref={heading} tabIndex={-1} className="font-semibold wrap-anywhere outline-none">
                  {panelTitle}
                </h3>
                {opened && (
                  <p className="text-[0.8125rem]/5 text-muted-foreground">
                    {[channels[opened.channel].label, formatAge(opened.receivedAt, now)].filter(Boolean).join(", ")}
                  </p>
                )}
              </div>
              <button type="button" aria-label="Close" onClick={close} className={cn(button, "-mr-2 w-9 px-0 text-muted-foreground hover:bg-muted hover:text-foreground max-sm:w-11")}>
                <X aria-hidden />
              </button>
            </div>
            {opened && details(opened)}
            {open?.type === "moved" && afterMove(open)}
            {list && (list.length > 0 ? <ul aria-label={panelTitle}>{list.map(row)}</ul> : <p className="text-[0.8125rem]/5 text-muted-foreground">Nothing here.</p>)}
          </div>
        ) : (
          <p className="text-[0.8125rem]/5 text-muted-foreground">
            {latest && latestMove ? (
              <>
                <span className="font-medium text-foreground">{latest.from}:</span> {saysMove(latest, latestMove, latest.moves.length - 1)}. {latestMove.reason}
              </>
            ) : (
              "Nothing sorted yet."
            )}
          </p>
        )}
      </div>
    </section>
  )
}
