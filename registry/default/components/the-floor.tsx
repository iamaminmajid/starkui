"use client"

import * as React from "react"
import { ChevronRight, FastForward, Info, Pause, Play } from "lucide-react"

import {
  firstTime, formatSpan, readDay, readFloor, readVisits, toDate, waitLimitOf, workLimitOf, YOU,
  type FloorAgent, type FloorJam, type FloorOptions, type FloorPlace, type FloorRoom, type FloorWork,
} from "@/registry/default/lib/the-floor/floor"
import { CARD, placeCards, type CardSpot } from "@/registry/default/lib/the-floor/cards"
import {
  buildingOutlines, deskBounds, deskOutline, doorAt, fit, front as slope, MAX_DESKS, pileAt, placeDesks, planBuilding, project, ROOM, roomBounds, roomOutline, sheetHeight, walkBetween,
  type Bounds, type Camera, type Flat, type Point,
} from "@/registry/default/lib/the-floor/model"
import { PaperModel, paperStyles, type RoomDrawing, type Sheet, type Walk } from "@/registry/default/components/the-floor/paper"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

export { YOU } from "@/registry/default/lib/the-floor/floor"
export type { FloorAgent, FloorDoubt, FloorJam, FloorMove, FloorRoom, FloorStop, FloorWork } from "@/registry/default/lib/the-floor/floor"

export type TheFloorProps = Omit<React.ComponentProps<"section">, "title" | "children"> &
  Pick<FloorOptions, "arriveLimit" | "circleLimit"> & {
    title?: string
    /** In the order you want them, from the top left. Use `YOU` as the id of your own room. */
    rooms: FloorRoom[]
    agents: FloorAgent[]
    work: FloorWork[]
    /** When you last heard from the server. If that is too long ago, the screen says that it may be out of date. */
    updatedAt?: string | Date
    /** Seconds without news before it says so. */
    newsLimit?: number
    /** A button next to something that is stuck, such as "Restart". Only shown in the present. Return nothing to show no button. */
    action?: (jam: FloorJam) => { label: string; onClick: () => void } | undefined
    /** A short note about what this shows, behind a small "i" next to the title. */
    about?: React.ReactNode
    /** Where rewinding starts. Left out: the first time in the work. */
    dayStart?: string | Date
    /** Such as "Europe/Berlin". Left out: the zone of the browser. */
    timeZone?: string
    /** A fixed time. Left out: the current time. */
    now?: Date
  }

export type FloorView =
  | { type: "building" }
  | { type: "room"; id: string }
  | { type: "agent"; id: string }
  | { type: "work"; id: string }
  | { type: "unchecked" }

const WALK_SECONDS = 2.4
/** Minutes of the day that pass in one second. */
const speeds = [2, 5, 15]

const focus = "focus-visible:outline-2 focus-visible:outline-ring"
const small = cn(
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-[transform,background-color,color] active:scale-97 disabled:pointer-events-none disabled:opacity-45 motion-reduce:transition-none [&_svg]:size-3.5 [&_svg]:stroke-[1.75]",
  focus
)
const outlined = cn(small, "border bg-background shadow-xs hover:bg-muted")
const quiet = cn("rounded-sm text-xs/4.5 text-muted-foreground underline-offset-3 hover:text-foreground hover:underline", focus)
const chip = cn(small, "rounded-full border bg-card px-3 tabular-nums shadow-xs hover:bg-muted")
const pieces = (count: number) => `${count} ${count === 1 ? "piece" : "pieces"} of work`
const calm = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true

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

function useSize() {
  const ref = React.useRef<HTMLElement>(null)
  const [size, setSize] = React.useState({ width: 1200, height: 760 })
  React.useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = element
      if (width > 0 && height > 0) setSize((old) => (old.width === width && old.height === height ? old : { width, height }))
    }
    measure()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return [ref, size] as const
}

/** Lets the cards glide to their new places. They move in here and not in CSS, so their lines can follow them. */
function useGlide(spots: Map<string, CardSpot>) {
  const places = React.useRef(new Map<string, Flat>())
  const [, redraw] = React.useReducer((count: number) => count + 1, 0)
  const wanted = JSON.stringify([...spots].map(([key, { x, y }]) => [key, x, y]))
  React.useLayoutEffect(() => {
    const goals = JSON.parse(wanted) as [string, number, number][]
    const keys = new Set(goals.map(([key]) => key))
    for (const key of places.current.keys()) if (!keys.has(key)) places.current.delete(key)
    for (const [key, x, y] of goals) if (!places.current.has(key) || calm()) places.current.set(key, [x, y])
    let before = performance.now()
    let frame = requestAnimationFrame(function step(time) {
      const part = 1 - Math.exp(-Math.max(0, time - before) / 90)
      before = time
      let moving = false
      let moved = false
      for (const [key, x, y] of goals) {
        const [a, b] = places.current.get(key)!
        if (a === x && b === y) continue
        const near = Math.hypot(x - a, y - b) < 0.5
        places.current.set(key, near ? [x, y] : [a + (x - a) * part, b + (y - b) * part])
        moved = true
        moving ||= !near
      }
      if (moved) redraw()
      if (moving) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [wanted])
  return (key: string): Flat => {
    const spot = spots.get(key)
    return places.current.get(key) ?? [spot?.x ?? 0, spot?.y ?? 0]
  }
}

/** Heights of the cards as they really are, by key. They float, so this can't push anything around. */
function useHeights() {
  const [heights, setHeights] = React.useState<Record<string, number>>({})
  const observers = React.useRef(new Map<string, ResizeObserver>())
  React.useEffect(() => {
    const all = observers.current
    return () => all.forEach((observer) => observer.disconnect())
  }, [])
  const measure = React.useCallback((key: string) => (element: HTMLElement | null) => {
    if (!element) return
    const read = () => {
      const height = element.offsetHeight
      if (height > 0) setHeights((old) => (old[key] === height ? old : { ...old, [key]: height }))
    }
    read()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(read)
    observer.observe(element)
    observers.current.set(key, observer)
    return () => {
      observer.disconnect()
      observers.current.delete(key)
    }
  }, [])
  return [heights, measure] as const
}

/** Flies to a new place when the view changes, and jumps when only the size did. */
function useCamera(target: Camera, view: string) {
  const [camera, setCamera] = React.useState(target)
  const current = React.useRef({ camera: target, view })
  const { x, y, scale } = target
  React.useLayoutEffect(() => {
    const from = current.current.camera
    const move = (next: Camera) => {
      current.current = { camera: next, view }
      setCamera(next)
    }
    if (current.current.view === view || calm()) return move({ x, y, scale })
    current.current.view = view
    const start = performance.now()
    let frame = requestAnimationFrame(function step(time) {
      const t = Math.min(1, Math.max(0, (time - start) / 600))
      const s = 1 - (1 - t) ** 3
      const size = from.scale * (scale / from.scale) ** s
      // Following the size keeps the target steady on screen while it grows.
      const way = Math.abs(scale - from.scale) < 0.01 ? s : (1 / size - 1 / from.scale) / (1 / scale - 1 / from.scale)
      move({ scale: size, x: from.x + (x - from.x) * way, y: from.y + (y - from.y) * way })
      if (t < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [x, y, scale, view])
  return camera
}

/** Only what the numbers and marks on the card don't already say. */
function explain(jam: FloorJam, clockText: (date: Date) => string, nameOf: (room: string) => string) {
  const { room, type } = jam
  const { from } = jam.places[0]!.move
  const stops = jam.down.filter(({ agent }) => !jam.agent || agent.id === jam.agent.id).map(({ agent, stop }) => {
    const at = toDate(stop.at)
    return `${agent.name} stopped${at ? ` at ${clockText(at)}` : ""}. ${stop.note ?? "It did not say why."}`
  }).join(" ")
  switch (type) {
    case "needs-you":
      return ""
    case "stopped":
      return stops
    case "gone":
      return `There is no room called “${room.id}”.`
    case "lost":
      return `${from === undefined ? "Sent" : `${nameOf(from)} sent it`}, but ${room.name} never confirmed it.`
    case "circling":
      return `It keeps going between ${from === undefined ? "two rooms" : `${nameOf(from)} and ${room.name}`}.`
    case "waiting":
      return stops || `The limit here is ${formatSpan(waitLimitOf(room))}.`
    case "slow":
      return `The limit here is ${formatSpan(workLimitOf(room))}.`
  }
}

/** The word after the number. */
const jamWord: Record<FloorJam["type"], string> = {
  "needs-you": "for you", gone: "sent nowhere", stopped: "held up", lost: "not received", circling: "going in circles", waiting: "waiting", slow: "slow",
}
const jamKey = (jam: FloorJam) => JSON.stringify([jam.room.id, jam.type, jam.agent?.id ?? null])
const jamLabel = (jam: FloorJam) => `${jam.places.length} ${jamWord[jam.type]}`

/** How long each piece has waited, next to the limit. */
function WaitBars({ waits, limit }: { waits: (number | null)[]; limit?: number }) {
  const shown = waits.slice(0, 12)
  const most = Math.max(limit ? limit * 1.2 : 1, ...shown.map((wait) => wait ?? 0))
  return (
    <span aria-hidden className="relative flex h-7 items-end gap-[3px]">
      {shown.map((wait, index) => (
        <span
          key={index}
          className={cn("w-[5px] rounded-[1.5px]", wait === null ? "border border-dashed border-muted-foreground" : !limit || wait > limit ? "bg-foreground" : "bg-foreground/25")}
          style={{ height: wait === null ? "100%" : `${Math.max(8, (wait / most) * 100)}%` }}
        />
      ))}
      {limit && <span className="absolute -inset-x-1 border-t border-dashed border-muted-foreground" style={{ bottom: `${(limit / most) * 100}%` }} />}
    </span>
  )
}

/** The mark for something nobody verified. */
const DoubtMark = () => (
  <span role="img" aria-label="Not checked" className="grid size-4 shrink-0 place-items-center rounded-full bg-attention text-[0.625rem] font-bold text-attention-foreground">?</span>
)

/** Sent, and never arrived. */
const Gap = () => (
  <svg aria-hidden width="58" height="12" viewBox="0 0 58 12" fill="none" className="stroke-foreground" strokeWidth="1.5">
    <circle cx="6" cy="6" r="3.5" className="fill-foreground" />
    <path d="M13 6H28" />
    <path d="M32 6H46" strokeDasharray="2 3" className="stroke-muted-foreground" />
    <circle cx="52" cy="6" r="4" strokeDasharray="2 2" className="stroke-muted-foreground" />
  </svg>
)

/** Who is in the room: solid runs, dashed stopped. */
function Crew({ running, stopped }: { running: number; stopped: number }) {
  return (
    <span role="img" aria-label={`${running} of ${running + stopped} agents run`} className="flex items-end gap-1">
      {Array.from({ length: Math.min(8, running + stopped) }, (_, index) => (
        <svg key={index} aria-hidden width="9" height="17" viewBox="-4.5 -16.5 9 17" className={index < running ? "fill-foreground" : "fill-none stroke-muted-foreground"} strokeDasharray="1.6 1.4">
          <path d="M-2.4 0L-3.4 -7.5Q-3.4 -10.5 0 -10.5Q3.4 -10.5 3.4 -7.5L2.4 0Z" />
          <circle cy={-13.6} r={2.4} />
        </svg>
      ))}
    </span>
  )
}

/** A small building where agents carry work between rooms. Piles grow where work is stuck. */
export function TheFloor({
  title = "The Floor", rooms: listed, agents, work, updatedAt, newsLimit = 60, arriveLimit, circleLimit, action, about, dayStart, timeZone, now: fixedNow, className, onKeyDown, ...props
}: TheFloorProps) {
  const now = useNow(fixedNow)
  const [stageRef, { width, height }] = useSize()
  /** The card that shows everything. */
  const [open, setOpen] = React.useState<string | null>(null)
  /** On a phone: the card in the middle of the strip. */
  const [front, setFront] = React.useState(0)
  const [view, setView] = React.useState<FloorView>({ type: "building" })
  /** The moment to look at, in milliseconds. Null is now. */
  const [at, setAt] = React.useState<number | null>(null)
  const [playing, setPlaying] = React.useState(false)
  const [speed, setSpeed] = React.useState(1)
  const [walking, setWalking] = React.useState<{ id: string; index: number; startedAt: number }[]>([])
  const heading = React.useRef<HTMLButtonElement>(null)
  const strip = React.useRef<HTMLUListElement>(null)
  const [heights, measureOf] = useHeights()

  const heard = toDate(updatedAt)
  const latest = heard && heard < now ? heard : now
  const live = (now.getTime() - latest.getTime()) / 1000 <= newsLimit
  const first = toDate(dayStart) ?? firstTime(work)
  const start = first && first < latest ? first : null
  const rewound = at !== null && at < latest.getTime()

  const options = { arriveLimit, circleLimit }
  const reading = readFloor(listed, agents, work, { now, heardUntil: updatedAt, ...options, at: rewound ? new Date(at) : undefined })
  const { clock, places, jams, unchecked, stopped } = reading
  // The building must not change its shape while you rewind, so it is planned from how it is now.
  const present = rewound ? readFloor(listed, agents, work, { now, heardUntil: updatedAt }) : reading
  const rooms = present.rooms

  const minute = Math.floor(latest.getTime() / 60_000)
  const day = React.useMemo(
    () => (start ? readDay(listed, agents, work, start, latest, 96, { arriveLimit, circleLimit }) : []),
    // Once a minute is enough. The bars are wider than that.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [listed, agents, work, minute, start?.getTime(), arriveLimit, circleLimit]
  )

  // Playing the day.
  const end = React.useRef(latest.getTime())
  React.useEffect(() => void (end.current = latest.getTime()))
  React.useEffect(() => {
    if (!playing) return
    let before = performance.now()
    let frame = requestAnimationFrame(function step(time) {
      const passed = Math.max(0, time - before)
      before = time
      setAt((value) => (value === null ? null : Math.min(end.current, value + passed * speeds[speed]! * 60)))
      frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [playing, speed])
  const atEnd = at !== null && at >= latest.getTime()
  React.useEffect(() => {
    if (!atEnd) return
    setAt(null)
    setPlaying(false)
  }, [atEnd])

  // Only handovers that happen while you look are shown as movement.
  const seen = React.useRef<Set<string> | null>(null)
  React.useLayoutEffect(() => {
    const keys = work.flatMap((item) => item.moves.map((_, index) => ({ id: item.id, index, key: `${item.id}/${index}` })))
    const known = seen.current
    seen.current = new Set(keys.map(({ key }) => key))
    if (!known || calm()) return
    const fresh = keys.filter(({ key }) => !known.has(key))
    if (fresh.length > 0) setWalking((list) => [...list.filter((walk) => !fresh.some(({ id }) => id === walk.id)), ...fresh.map(({ id, index }) => ({ id, index, startedAt: performance.now() }))])
  }, [work])

  const clockText = (date: Date) => date.toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone })
  const roomName = (id: string) => rooms.find((room) => room.id === id)?.name ?? id
  const agentName = (id: string) => agents.find((agent) => agent.id === id)?.name ?? id
  const span = (since: Date | null) => (since ? formatSpan((clock.getTime() - since.getTime()) / 1000) : null)
  const age = (place: FloorPlace) => place.since?.getTime() ?? 0
  const inside = places.filter((place) => place.state !== "finished")
  const inRoom = (id: string, state?: FloorPlace["state"]) =>
    inside.filter((place) => place.move.to === id && (!state || place.state === state)).sort((a, b) => age(a) - age(b))
  const crewOf = (id: string) => agents.filter((agent) => agent.room === id)
  const taskOf = (agent: FloorAgent) => inside.find((place) => place.state === "working" && place.move.agent === agent.id && place.move.to === agent.room)

  // What you look at can disappear.
  const pickedAgent = view.type === "agent" ? agents.find((agent) => agent.id === view.id) : undefined
  const roomId = view.type === "room" ? view.id : pickedAgent?.room
  const pickedRoom = rooms.find((room) => room.id === roomId)
  const pickedPlace = view.type === "work" ? places.find((place) => place.work.id === view.id) : undefined
  const pickedWork = view.type === "work" ? work.find((item) => item.id === view.id) : undefined
  const level = pickedAgent && pickedRoom ? "agent" : pickedRoom ? "room" : "building"

  // Cards float on both sides, on one side, or in a strip below, depending on the width.
  const layout = width >= 1080 ? "both" : width >= 720 ? "one" : "strip"
  const side = CARD.width + CARD.margin + CARD.distance
  const notices = Number(!live) + Number(rewound && reading.undated > 0)
  const inset = {
    top: (layout === "strip" ? 100 : 64) + notices * 36,
    bottom: layout !== "strip" ? 100 : view.type === "building" ? 212 : view.type === "unchecked" ? 90 : 368,
    left: layout === "both" ? side : 12,
    right: layout === "strip" ? 12 : side,
  }
  const area = { width: Math.max(120, width - inset.left - inset.right), height: Math.max(160, height - inset.top - inset.bottom) }
  const { building } = React.useMemo(() => planBuilding(rooms.length, area.width, area.height), [rooms.length, area.width, area.height])
  const originOf = (id: string): Point => building.rooms[rooms.findIndex((room) => room.id === id)] ?? building.rooms[0] ?? [0, 0, 0]
  /** Your own room has a desk too, with you at it. */
  const seats = (id: string) => (id === YOU && crewOf(id).length === 0 ? 1 : crewOf(id).length)

  const deskIndex = pickedAgent ? crewOf(pickedAgent.room).indexOf(pickedAgent) : -1
  const desk = pickedAgent && pickedRoom ? placeDesks(originOf(pickedRoom.id), seats(pickedRoom.id))[deskIndex] : undefined
  const bounds: Bounds = desk ? deskBounds(desk) : pickedRoom ? roomBounds(originOf(pickedRoom.id)) : building.bounds
  const fitted = fit(bounds, area.width, area.height, level === "building" ? 0 : 12)
  const target = {
    scale: fitted.scale,
    x: fitted.x - (inset.left + area.width / 2 - width / 2) / fitted.scale,
    y: fitted.y - (inset.top + area.height / 2 - height / 2) / fitted.scale,
  }
  const camera = useCamera(target, `${level}/${pickedAgent?.id ?? pickedRoom?.id ?? ""}`)
  const see = ([x, y]: Flat, from: Camera): Flat => [(x - from.x) * from.scale + width / 2, (y - from.y) * from.scale + height / 2]
  const toScreen = (point: Point, from: Camera = camera) => see(project(point), from)

  const sheetOf = (place: FloorPlace): Sheet => ({ id: place.work.id, stuck: place.stuck !== null, doubt: place.doubts.length > 0 })
  // While the day plays, work is shown on its way for a moment, also when it took no time. Paused, everything is exactly where it was.
  const walkTime = WALK_SECONDS * speeds[speed]! * 60_000
  const walks = inside.flatMap((place): Walk[] => {
    const { move, work: item, index } = place
    const key = `${item.id}/${index}`
    if (!rooms.some((room) => room.id === move.to)) return []
    const walk = () => ({ key, room: move.to, sheet: sheetOf(place), path: walkBetween(move.from === undefined ? null : originOf(move.from), originOf(move.to)) })
    if (!rewound) {
      const own = walking.find((one) => one.id === item.id && one.index === index)
      return own ? [{ ...walk(), startedAt: own.startedAt }] : []
    }
    const sent = toDate(move.sentAt)
    const part = sent && playing && !calm() ? (clock.getTime() - sent.getTime()) / walkTime : 1
    return part < 1 ? [{ ...walk(), part }] : []
  })
  const onTheWay = new Set(walks.map((walk) => walk.sheet.id))
  const arrive = React.useCallback((key: string) => setWalking((list) => list.filter((walk) => `${walk.id}/${walk.index}` !== key)), [])
  // Handovers that were never drawn, because you were looking at the past, are over by the time you come back.
  React.useEffect(() => {
    if (rewound) setWalking([])
  }, [rewound])

  const carrying = new Set(inside.flatMap((place) => {
    const by = onTheWay.has(place.work.id) ? place.work.moves[place.index - 1]?.agent : undefined
    return by === undefined ? [] : [by]
  }))
  const drawings = rooms.map((room): RoomDrawing => {
    const origin = originOf(room.id)
    const staff = crewOf(room.id)
    const here = inRoom(room.id).filter((place) => !onTheWay.has(place.work.id))
    return {
      id: room.id,
      origin,
      desks: placeDesks(origin, seats(room.id)),
      crew:
        room.id === YOU && staff.length === 0
          ? [{ id: YOU, state: here.length > 0 ? "working" : "idle" }]
          : staff.slice(0, MAX_DESKS).map((agent) => {
              const task = here.find((place) => place.state === "working" && place.move.agent === agent.id)
              const state = stopped.has(agent.id) ? "stopped" : task ? "working" : carrying.has(agent.id) ? "away" : "idle"
              return { id: agent.id, state, sheet: task && sheetOf(task) }
            }),
      // Work that somebody has, without saying who, stays on the pile where you can see it.
      pile: here.filter((place) => place.state === "waiting" || (place.state === "working" && !staff.slice(0, MAX_DESKS).some((agent) => agent.id === place.move.agent))).map(sheetOf),
      outside: here.filter((place) => place.state === "moving").map(sheetOf),
    }
  })
  const route = pickedPlace?.work.moves
    .slice(0, pickedPlace.index + 1)
    .filter((move) => rooms.some((room) => room.id === move.to))
    .flatMap((move) => walkBetween(move.from === undefined ? null : originOf(move.from), originOf(move.to)))

  /** The card of a room: what is stuck there, or else the room itself. */
  const cardOf = (id: string) => {
    const jam = jams.find((one) => one.room.id === id)
    return jam ? jamKey(jam) : `room/${id}`
  }
  const go = (next: FloorView) => {
    setView(next)
    setOpen(next.type === "room" ? cardOf(next.id) : null)
    // The button that was pressed is often gone after this, so the focus goes to the new heading.
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }))
  }
  const up = () => (open !== null && view.type === "building" ? setOpen(null) : view.type === "agent" && pickedRoom ? go({ type: "room", id: pickedRoom.id }) : view.type !== "building" && go({ type: "building" }))
  const rewindTo = (time: number) => {
    if (!start) return
    setPlaying(false)
    setAt(time >= latest.getTime() ? null : Math.max(start.getTime(), time))
  }
  const play = () => {
    if (playing) return setPlaying(false)
    if (!start) return
    if (!rewound) setAt(start.getTime())
    setPlaying(true)
  }

  const stateText = (place: FloorPlace) => {
    const { move, state, since } = place
    const time = span(since)
    const long = time ? `, ${time}` : ""
    if (state === "finished") return `Finished${since ? ` at ${clockText(since)}` : ""}`
    if (state === "moving") return `Sent to ${roomName(move.to)}, not confirmed${long}`
    if (state === "waiting") return `Waits ${move.to === YOU ? "for you" : `in ${roomName(move.to)}`}${long}`
    return `${move.to === YOU ? "You have it" : `${move.agent === undefined ? "Someone" : agentName(move.agent)} works on it`}${long}`
  }

  const agentLine = (agent: FloorAgent) => {
    const task = taskOf(agent)
    if (stopped.has(agent.id)) return { text: "Stopped", alert: task !== undefined }
    if (!task) return { text: "No work", alert: false }
    return { text: (rewound ? undefined : agent.now) ?? task.work.title, alert: task.stuck !== null }
  }

  const workRow = (place: FloorPlace, doubtful = false) => (
    <li key={place.work.id}>
      <button
        type="button"
        onClick={() => go({ type: "work", id: place.work.id })}
        className={cn("-mx-1.5 block w-[calc(100%+0.75rem)] rounded-lg px-1.5 py-1 text-left text-xs/4.5 transition-colors hover:bg-muted", focus)}
      >
        <span className="flex gap-2">
          <span className={cn("mr-auto min-w-0", doubtful ? "font-medium" : "truncate")}>{place.work.title}</span>
          {!doubtful && place.doubts.length > 0 && <DoubtMark />}
          {!doubtful && <span className="shrink-0 text-muted-foreground tabular-nums">{span(place.since) ?? "?"}</span>}
        </span>
        {doubtful && <span className="block text-muted-foreground">{place.doubts.map((doubt) => doubt.text).join("; ")}</span>}
      </button>
    </li>
  )

  const beganLink = (jam: FloorJam) => {
    const began = jam.began && start && jam.began.getTime() > start.getTime() && jam.began < clock ? jam.began : null
    return began && (
      <button type="button" onClick={() => { go({ type: "room", id: jam.room.id }); rewindTo(began.getTime()) }} className={cn(quiet, "tabular-nums")}>
        See how it began, {clockText(began)}
      </button>
    )
  }

  const jamBody = (jam: FloorJam, full: boolean) => {
    const button = rewound ? undefined : action?.(jam)
    const key = jamKey(jam)
    const oldest = span(jam.places[0]!.since)
    const limit = jam.type === "waiting" ? waitLimitOf(jam.room) : jam.type === "slow" ? workLimitOf(jam.room) : undefined
    const why = explain(jam, clockText, roomName)
    const size = crewOf(jam.room.id).length
    return (
      <>
        <button
          type="button"
          aria-expanded={full}
          aria-label={`${jam.room.name}: ${jamLabel(jam)}${oldest ? `, ${oldest}` : ""}`}
          onClick={() => setOpen(full ? null : key)}
          className={cn("block w-full rounded-lg text-left", focus)}
        >
          <span className="flex items-baseline gap-2 text-xs/4">
            <span className="mr-auto min-w-0 truncate text-muted-foreground">{jam.room.name}</span>
            <span className="shrink-0 tabular-nums">{oldest ?? "time unknown"}</span>
          </span>
          <span className="mt-1.5 flex h-7 items-center gap-2">
            <span aria-hidden className="size-2 shrink-0 rounded-full bg-attention" />
            <span className="text-2xl/7 font-semibold tracking-tight tabular-nums">{jam.places.length}</span>
            <span className="mr-auto min-w-0 truncate text-[0.8125rem] font-medium">{jamWord[jam.type]}</span>
            {jam.type === "lost" ? <Gap /> : (
              <WaitBars waits={jam.places.map((place) => place.since && (clock.getTime() - place.since.getTime()) / 1000)} limit={limit} />
            )}
          </span>
        </button>
        {full && why && <p className="mt-2.5 text-xs/4.5 text-pretty wrap-anywhere text-muted-foreground">{why}</p>}
        {(button || jam.down.length > 0) && (
          <div className="mt-2.5 flex items-center justify-between gap-2">
            {button && <button type="button" onClick={button.onClick} className={cn(outlined, "min-w-0")}><span className="truncate">{button.label}</span></button>}
            {jam.down.length > 0 && <Crew running={size - jam.down.length} stopped={jam.down.length} />}
          </div>
        )}
        {full && (
          <>
            <ul aria-label="Work that is stuck" className="-mx-1.5 mt-2.5 max-h-31 in-data-[slot=floor-sheet]:max-h-none overflow-x-hidden overflow-y-auto border-t px-1.5 pt-1.5 [scrollbar-width:thin]">{jam.places.map((place) => workRow(place))}</ul>
            <div className="mt-1.5">{beganLink(jam)}</div>
          </>
        )}
      </>
    )
  }

  const roomBody = (room: FloorRoom) => {
    const crew = crewOf(room.id)
    const waiting = inRoom(room.id, "waiting")
    const down = crew.filter((agent) => stopped.has(agent.id))
    return (
      <>
        <div className="flex h-7 items-center gap-2">
          <span className="text-2xl/7 font-semibold tracking-tight tabular-nums">{waiting.length}</span>
          <span className="mr-auto text-[0.8125rem] font-medium">waiting</span>
          {waiting.length > 0 && <WaitBars waits={waiting.map((place) => place.since && (clock.getTime() - place.since.getTime()) / 1000)} limit={room.id === YOU ? undefined : waitLimitOf(room)} />}
          {crew.length > 0 && waiting.length === 0 && <Crew running={crew.length - down.length} stopped={down.length} />}
        </div>
        {down.map((agent) => {
          const stop = stopped.get(agent.id)!
          const since = toDate(stop.at)
          return <p key={agent.id} className="mt-2 text-xs/4.5 text-muted-foreground">{agent.name} stopped{since && ` at ${clockText(since)}`}. {stop.note ?? "It did not say why."} Nothing is stuck here{rewound ? " yet" : ""}.</p>
        })}
        {waiting.length > 0 && <ul className="-mx-1.5 mt-2 max-h-40 in-data-[slot=floor-sheet]:max-h-none overflow-x-hidden overflow-y-auto border-t px-1.5 pt-1.5 [scrollbar-width:thin]">{waiting.map((place) => workRow(place))}</ul>}
      </>
    )
  }

  const agentBody = (agent: FloorAgent) => {
    const task = taskOf(agent)
    const stop = stopped.get(agent.id)
    const since = toDate(stop?.at)
    const done = work.flatMap((item) => item.moves.flatMap((move, index) => {
      const [began, left] = [toDate(move.startedAt), toDate(item.moves[index + 1]?.sentAt ?? item.finishedAt)]
      return move.agent === agent.id && began && left && left <= clock ? [{ left, took: (left.getTime() - began.getTime()) / 1000 }] : []
    })).sort((a, b) => a.left.getTime() - b.left.getTime())
    const usual = done.map(({ took }) => took).sort((a, b) => a - b)[Math.floor(done.length / 2)]
    const most = Math.max(1, ...done.slice(-24).map(({ took }) => took))
    return (
      <>
        <p className="text-[0.8125rem]/5 font-medium">{agent.name}</p>
        <p className="text-xs/4.5 text-muted-foreground">
          {stop ? <>Stopped{since && ` at ${clockText(since)}`}. {stop.note ?? "It did not say why."}</> : ((rewound ? undefined : agent.now) ?? (task ? "Working" : "It has no work."))}
        </p>
        {task && <ul className="mt-1.5">{workRow(task)}</ul>}
        <div className="mt-2.5 border-t pt-2.5">
          {done.length > 0 && (
            <span aria-hidden className="mb-1.5 flex h-7 items-end gap-0.5">
              {done.slice(-24).map(({ left, took }, index) => <span key={`${left.getTime()}/${index}`} className="w-1.5 rounded-[1.5px] bg-foreground/25" style={{ height: `${Math.max(8, (took / most) * 100)}%` }} />)}
            </span>
          )}
          <p className="text-xs/4.5 tabular-nums"><span className="font-medium">{done.length} done</span>{usual !== undefined && <span className="text-muted-foreground">, usually {formatSpan(usual)}</span>}</p>
        </div>
      </>
    )
  }

  const workBody = (item: FloorWork) => {
    if (!pickedPlace) return <p className="text-xs/4.5 text-muted-foreground">{item.title} had not come in yet at {clockText(clock)}.</p>
    const visits = readVisits(pickedPlace, clock)
    const most = Math.max(1, ...visits.map(({ waited, worked }) => (waited ?? 0) + (worked ?? 0)))
    return (
      <>
        <p className="text-[0.8125rem]/5 font-medium wrap-anywhere">{item.title}</p>
        <p className="text-xs/4.5 text-muted-foreground tabular-nums">
          {pickedPlace.stuck && <span aria-hidden className="mr-1.5 mb-px inline-block size-1.5 rounded-full bg-attention" />}{stateText(pickedPlace)}
        </p>
        {pickedPlace.doubts.map((doubt) => (
          <p key={doubt.text} className="mt-2 flex gap-1.5 text-xs/4.5"><DoubtMark /><span>{doubt.text}{rewound && doubt.undated && " (nobody recorded since when)"}</span></p>
        ))}
        <ol aria-label="Way through the building" className="mt-2.5 border-t pt-1.5">
          {visits.map(({ move, waited, worked, open: here }, index) => {
            const total = waited === null && worked === null ? null : (waited ?? 0) + (worked ?? 0)
            const by = move.agent === undefined ? "" : `, ${agentName(move.agent)}`
            return (
              <li key={index}>
                <button
                  type="button"
                  onClick={() => go({ type: "room", id: move.to })}
                  title={total === null ? undefined : `Waited ${waited === null ? "for an unknown time" : formatSpan(waited)}${worked === null ? "" : `, worked on for ${formatSpan(worked)}`}${by}`}
                  className={cn("-mx-1.5 grid w-[calc(100%+0.75rem)] grid-cols-[4.75rem_minmax(0,1fr)_auto] items-center gap-2 rounded-md px-1.5 py-0.5 text-left text-xs/4.5 transition-colors hover:bg-muted", focus)}
                >
                  <span className="truncate">{roomName(move.to)}</span>
                  <span aria-hidden className="flex h-1.5 gap-px">
                    <span className="rounded-full bg-foreground/20" style={{ width: `${((waited ?? 0) / most) * 100}%` }} />
                    <span className="rounded-full bg-foreground" style={{ width: `${((worked ?? 0) / most) * 100}%` }} />
                  </span>
                  <span className="text-muted-foreground tabular-nums">{total === null ? (here ? "not received" : "no times") : formatSpan(total)}</span>
                </button>
              </li>
            )
          })}
        </ol>
      </>
    )
  }

  // Everything that can float now, the most important first.
  type Floating = { key: string; anchor: Point; label: string; body: (full: boolean) => React.ReactNode; full: boolean; jam?: FloorJam }
  const pileTop = (id: string): Point => {
    const [x, y, z] = pileAt(originOf(id))
    const count = drawings.find((drawing) => drawing.id === id)?.pile.length ?? 0
    return [x + 0.36, y + 0.26, z + Math.min(count, 40) * sheetHeight(count)]
  }
  const deskTop = (agent: FloorAgent): Point => {
    const place = placeDesks(originOf(agent.room), seats(agent.room))[crewOf(agent.room).indexOf(agent)]
    return place ? [place.at[0] + place.width / 2, place.at[1] + 0.25, place.at[2] + 0.46] : pileTop(agent.room)
  }
  const headOf = (agent: FloorAgent): Point => {
    const place = placeDesks(originOf(agent.room), seats(agent.room))[crewOf(agent.room).indexOf(agent)]
    if (!place || stopped.has(agent.id)) return deskTop(agent)
    return [place.person[0] + 0.12, place.person[1], place.person[2] + 0.86]
  }
  const jamAnchor = (jam: FloorJam): Point => {
    const first = jam.places[0]!
    if (first.state === "moving") {
      const [x, y, z] = doorAt(originOf(jam.room.id))
      return [x + 0.36, y, z + 0.05]
    }
    const holder = first.state === "working" ? agents.find((agent) => agent.id === first.move.agent && agent.room === jam.room.id) : undefined
    return holder ? deskTop(holder) : pileTop(jam.room.id)
  }
  const jamCard = (jam: FloorJam): Floating => ({ key: jamKey(jam), anchor: jamAnchor(jam), label: jam.room.name, jam, full: open === jamKey(jam), body: (full) => jamBody(jam, full) })
  const floating: Floating[] = (() => {
    if (view.type === "unchecked") return []
    if (view.type === "work" && pickedWork) {
      const last = pickedPlace && rooms.some((room) => room.id === pickedPlace.move.to) ? pickedPlace.move.to : rooms[0]?.id
      return [{ key: `work/${pickedWork.id}`, anchor: route?.at(-1) ?? (last === undefined ? [0, 0, 0] : pileTop(last)), label: pickedWork.title, full: true, body: () => workBody(pickedWork) }]
    }
    if (level === "agent") return [{ key: `agent/${pickedAgent!.id}`, anchor: headOf(pickedAgent!), label: pickedAgent!.name, full: true, body: () => agentBody(pickedAgent!) }]
    const here = pickedRoom ? jams.filter((jam) => jam.room.id === pickedRoom.id) : jams
    if (pickedRoom && here.length === 0) return [{ key: `room/${pickedRoom.id}`, anchor: pileTop(pickedRoom.id), label: pickedRoom.name, full: true, body: () => roomBody(pickedRoom) }]
    const cards = here.map(jamCard)
    return [...cards.filter((card) => card.full), ...cards.filter((card) => !card.full)]
  })()

  const outlines = desk ? [deskOutline(desk)] : pickedRoom ? [roomOutline(originOf(pickedRoom.id))] : buildingOutlines(building)
  // Placed for where the camera ends up, so the cards go there once instead of chasing it.
  const spots =
    layout === "strip"
      ? new Map<string, CardSpot>()
      : placeCards(
          floating.map((card) => {
            const [x, y] = toScreen(card.anchor, target)
            return { key: card.key, x, y, height: heights[card.key] ?? (card.full ? 230 : CARD.height) }
          }),
          { width, top: inset.top, bottom: height - 92, sides: layout === "both" ? ["left", "right"] : ["right"], outlines: outlines.map((outline) => outline.map((point) => see(point, target))) }
        )
  // At a desk the wall next to the agent is free, and the pile stays in sight.
  if (desk && layout !== "strip") {
    const [x, y] = toScreen([desk.person[0], desk.person[1], desk.person[2] + 0.95], target)
    const key = floating[0]!.key
    spots.set(key, { x: Math.min(width - CARD.margin - CARD.width, x + 0.62 * target.scale), y: Math.max(inset.top, y - 40), side: "right" })
  }
  const placeOf = useGlide(spots)
  const shown = floating.filter((card) => spots.has(card.key))

  // A solved card stays for a moment, so you see it go.
  const last = React.useRef(new Map<string, { at: Flat; card: Floating }>())
  const [leaving, setLeaving] = React.useState<{ key: string; at: Flat; card: Floating }[]>([])
  const shownKeys = JSON.stringify(shown.map((card) => card.key))
  React.useEffect(() => {
    const keys = new Set(JSON.parse(shownKeys) as string[])
    const gone = [...last.current].filter(([key]) => !keys.has(key)).map(([key, old]) => ({ key, ...old }))
    for (const { key } of gone) last.current.delete(key)
    if (gone.length === 0 || calm()) return
    setLeaving((list) => [...list, ...gone])
    const timer = setTimeout(() => setLeaving((list) => list.filter((card) => !gone.some(({ key }) => key === card.key))), 260)
    return () => clearTimeout(timer)
  }, [shownKeys])
  React.useEffect(() => {
    for (const card of shown) last.current.set(card.key, { at: placeOf(card.key), card })
  })

  const strips = layout === "strip" && view.type === "building" ? jams.map(jamCard) : []
  const inFront = strips[Math.min(front, strips.length - 1)]
  const sheet = layout === "strip" ? floating.find((card) => card.full) : undefined
  const showNext = () => {
    if (jams.length === 0) return
    const current = layout === "strip" ? Math.min(front, jams.length - 1) : jams.findIndex((jam) => jamKey(jam) === open)
    const index = view.type !== "building" && layout === "strip" ? 0 : (current + 1) % jams.length
    setView({ type: "building" })
    if (layout !== "strip") return setOpen(jamKey(jams[index]!))
    setOpen(null)
    setFront(index)
    requestAnimationFrame(() => {
      const item = strip.current?.children[index] as HTMLElement | undefined
      item?.scrollIntoView?.({ inline: "center", block: "nearest", behavior: calm() ? "auto" : "smooth" })
    })
  }
  const showPile = (id: string) => {
    const jam = jams.find((one) => one.room.id === id)
    if (!jam) return go({ type: "room", id })
    setOpen(open === jamKey(jam) ? null : jamKey(jam))
  }

  const crumbs: { label: string; view: FloorView }[] = [
    { label: title, view: { type: "building" } },
    ...(pickedRoom ? [{ label: pickedRoom.name, view: { type: "room", id: pickedRoom.id } as FloorView }] : []),
    ...(level === "agent" ? [{ label: pickedAgent!.name, view }] : []),
    ...(view.type === "work" && pickedWork ? [{ label: pickedWork.title, view }] : []),
  ]
  const hours: Date[] = []
  if (start) {
    const total = (latest.getTime() - start.getTime()) / 3_600_000
    const step = Math.max(1, Math.ceil(total / (layout === "strip" ? 4 : 8)))
    const begin = new Date(start)
    begin.setMinutes(0, 0, 0)
    for (let time = begin.getTime() + 3_600_000; time < latest.getTime(); time += step * 3_600_000) hours.push(new Date(time))
  }
  const partOf = (time: number) => (start ? ((time - start.getTime()) / (latest.getTime() - start.getTime())) * 100 : 100)
  const most = Math.max(4, ...day.map((load) => load.stuck + load.waiting))
  const stuckNow = inside.filter((place) => place.stuck).length
  const surface = "rounded-2xl border bg-card text-card-foreground shadow-lift"

  return (
    <section
      ref={stageRef}
      aria-label={title}
      data-slot="the-floor"
      data-live={live && !rewound}
      className={cn("relative h-[46rem] min-h-[34rem] w-full overflow-hidden text-sm text-foreground", className)}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        if (event.key === "Escape" && !event.defaultPrevented) up()
      }}
      {...props}
    >
      <style href="starkui-the-floor" precedence="default">{paperStyles}</style>

      <div data-slot="floor-model" data-level={level} className="absolute inset-0">
        <svg
          aria-hidden
          width={width}
          height={height}
          className="absolute inset-0 select-none"
          strokeWidth={1}
          strokeLinejoin="round"
          onClick={(event) => {
            const target = event.target as Element
            const room = target.closest("[data-room]")?.getAttribute("data-room")
            if (!room) return open !== null && view.type === "building" ? setOpen(null) : view.type !== "building" && go({ type: "building" })
            const piece = target.closest("[data-work]")?.getAttribute("data-work")
            if (room !== pickedRoom?.id) return piece && view.type === "building" ? showPile(room) : go({ type: "room", id: room })
            const agent = target.closest("[data-agent]")?.getAttribute("data-agent")
            if (agent && agent !== YOU && agent !== pickedAgent?.id) return go({ type: "agent", id: agent })
            if (piece) go({ type: "work", id: piece })
          }}
        >
          <g
            className="[&_*]:[vector-effect:non-scaling-stroke]"
            transform={`translate(${width / 2 - camera.x * camera.scale} ${height / 2 - camera.y * camera.scale}) scale(${camera.scale})`}
          >
            <PaperModel building={building} rooms={drawings} picked={pickedRoom?.id} walks={walks} seconds={WALK_SECONDS} route={route} onArrive={arrive} />
          </g>
          {shown.map((card) => {
            const [x, y] = toScreen(card.anchor)
            const [left, top] = placeOf(card.key)
            const edge = spots.get(card.key)!.side === "left" ? left + CARD.width : left
            return (
              <g key={card.key} data-slot="floor-line" className="pointer-events-none">
                <path d={`M${edge} ${top + 40}L${x} ${y}`} fill="none" className={cn("transition-[stroke] duration-200", card.full ? "stroke-foreground" : "stroke-foreground/40")} />
                <circle cx={x} cy={y} r={3} className="fill-foreground stroke-sidebar" strokeWidth={1.5} />
              </g>
            )
          })}
        </svg>

        {rooms.map((room) => {
          const origin = originOf(room.id)
          const own = jams.filter((jam) => jam.room.id === room.id)
          const waiting = inRoom(room.id, "waiting").length
          // Work that is still being carried in is not on the pile yet.
          const piled = drawings.find((drawing) => drawing.id === room.id)?.pile.length ?? 0
          // Stuck work without a card next to it still has its number.
          const bare = own.find((jam) => !spots.has(jamKey(jam)))
          const [x, y] = toScreen(origin)
          const [px, py] = toScreen(bare ? jamAnchor(bare) : pileTop(room.id))
          const down = crewOf(room.id).filter((agent) => stopped.has(agent.id)).length
          const label = Math.min(ROOM.slab * slope.up * camera.scale, 40)
          return (
            <React.Fragment key={room.id}>
              {(level === "building" || pickedRoom?.id === room.id) && (
                <button
                  type="button"
                  onClick={() => go({ type: "room", id: room.id })}
                  aria-label={`${room.name}. ${own.length > 0 ? own.map(jamLabel).join(", ") : waiting > 0 ? `${waiting} waiting` : "Nothing waiting"}${down > 0 ? `, ${down} stopped` : ""}`}
                  className={cn("absolute top-0 left-0 flex origin-top-left items-center overflow-hidden px-[0.6em] text-left font-medium whitespace-nowrap hover:underline hover:underline-offset-3 focus-visible:-outline-offset-2", focus)}
                  style={{
                    width: ROOM.width * slope.x * camera.scale,
                    height: label,
                    fontSize: Math.max(11, Math.min(17, label * 0.56)),
                    transform: `translate(${x}px, ${y}px) skewY(${slope.angle}deg)`,
                  }}
                >
                  <span className="truncate">{room.name}</span>
                </button>
              )}
              {view.type === "building" && (bare || (own.length === 0 && piled > 0)) && (
                <span
                  aria-hidden
                  data-slot="floor-count"
                  className={cn(
                    "pointer-events-none absolute top-0 left-0 min-w-4.5 rounded-full px-1 text-center text-[0.6875rem]/4.5 font-medium tabular-nums ring-1",
                    !bare ? "bg-card text-muted-foreground ring-border" : layout === "strip" && inFront?.jam && jamKey(inFront.jam) !== jamKey(bare) ? "bg-card text-attention ring-attention" : "bg-attention text-attention-foreground ring-attention"
                  )}
                  style={{ transform: `translate(${px}px, ${py - 12}px) translate(-50%, -100%)` }}
                >
                  {bare ? bare.places.length : piled}
                </span>
              )}
            </React.Fragment>
          )
        })}

        {pickedRoom && level === "room" &&
          placeDesks(originOf(pickedRoom.id), crewOf(pickedRoom.id).length).map((place, index) => {
            const agent = crewOf(pickedRoom.id)[index]!
            const down = stopped.has(agent.id)
            const [x, y] = toScreen(down ? [place.person[0], place.at[1], place.at[2] + 0.75] : [place.person[0], place.person[1], place.person[2] + 1.12])
            const { text } = agentLine(agent)
            const narrow = place.width * camera.scale < 110
            return (
              <button
                key={agent.id}
                type="button"
                onClick={() => go({ type: "agent", id: agent.id })}
                className={cn("absolute top-0 left-0 rounded-lg border bg-card px-2 py-1 text-center text-xs/4 shadow-xs transition-colors hover:bg-muted", focus)}
                style={{ transform: `translate(${x}px, ${y + (narrow && down ? 16 : 0)}px) translate(-50%, -100%)`, maxWidth: Math.max(76, place.width * 1.18 * camera.scale) }}
              >
                <span className={cn("font-medium", narrow ? "line-clamp-2" : "block truncate")}>{agent.name}</span>
                {(!narrow || down) && <span className="block truncate text-muted-foreground">{text}</span>}
              </button>
            )
          })}
      </div>

      {/* The cards beside the building. */}
      <ul aria-label="Stuck work" className="pointer-events-none absolute inset-0">
        {shown.map((card) => {
          const [x, y] = placeOf(card.key)
          return (
            <li key={card.key} aria-label={card.label} data-slot="floor-card" className={cn("pointer-events-auto absolute top-0 left-0", card.full && "z-10")} style={{ width: CARD.width, transform: `translate(${x}px, ${y}px)` }}>
              <div ref={measureOf(card.key)} className={cn(surface, "animate-agent-in p-3 motion-reduce:animate-none")}>{card.body(card.full)}</div>
            </li>
          )
        })}
      </ul>
      {leaving.map((card) => (
        <div key={card.key} aria-hidden inert className="pointer-events-none absolute top-0 left-0" style={{ width: CARD.width, transform: `translate(${card.at[0]}px, ${card.at[1]}px)` }}>
          <div className={cn(surface, "scale-95 p-3 opacity-0 transition-[opacity,scale] duration-250 starting:scale-100 starting:opacity-100")}>{card.card.body(card.card.full)}</div>
        </div>
      ))}

      {/* On a phone they are a strip to swipe through, and open as a sheet. */}
      {strips.length > 0 && !sheet && (
        <ul
          ref={strip}
          aria-label="Stuck work"
          data-slot="floor-strip"
          onScroll={({ currentTarget: { scrollLeft, scrollWidth, clientWidth } }) => setFront(scrollWidth > clientWidth ? Math.round((scrollLeft / (scrollWidth - clientWidth)) * (strips.length - 1)) : 0)}
          className="absolute inset-x-0 bottom-19 flex snap-x snap-mandatory items-end gap-2.5 overflow-x-auto px-3 pt-2 pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {strips.map((card) => (
            <li key={card.key} aria-label={card.label} className={cn(surface, "w-[min(17rem,82%)] shrink-0 animate-agent-in snap-center p-3 motion-reduce:animate-none", card !== inFront && "shadow-xs")}>{card.body(false)}</li>
          ))}
        </ul>
      )}
      {sheet && (
        <div key={sheet.key} data-slot="floor-sheet" className={cn(surface, "absolute inset-x-3 bottom-22 z-10 max-h-68 animate-agent-rise overflow-y-auto p-3.5 [scrollbar-width:none] motion-reduce:animate-none")}>
          {sheet.jam && view.type === "building" && (
            <button type="button" aria-label="Close" onClick={() => setOpen(null)} className={cn("mx-auto -mt-2 mb-1 grid h-5 w-16 place-items-center rounded-full", focus)}><span aria-hidden className="h-1 w-9 rounded-full bg-foreground/20" /></button>
          )}
          {sheet.body(true)}
        </div>
      )}

      <header className="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-x-4 gap-y-2 p-3 sm:px-5 sm:pt-4 *:pointer-events-auto">
        <div className="min-w-0">
          <div className="flex min-w-0 items-center">
            <nav aria-label="Zoom" className="min-w-0">
              <ol className="flex min-w-0 items-center">
                {crumbs.map((crumb, index) => (
                  <li key={index} className={cn("flex min-w-0 items-center", index === 0 && crumbs.length > 1 && "shrink-0")}>
                    {index > 0 && <ChevronRight aria-hidden className="mx-0.5 size-3.5 shrink-0 text-muted-foreground" />}
                    <button
                      ref={index === crumbs.length - 1 ? heading : undefined}
                      type="button"
                      aria-current={index === crumbs.length - 1 ? "true" : undefined}
                      onClick={() => go(crumb.view)}
                      className={cn("h-7 truncate rounded-md px-1 text-base transition-colors hover:text-foreground", focus, index === crumbs.length - 1 ? "font-semibold" : "text-muted-foreground")}
                    >
                      {crumb.label}
                    </button>
                  </li>
                ))}
              </ol>
            </nav>
            {about && (
              <details className="relative ml-1 shrink-0" onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && event.currentTarget.removeAttribute("open")}>
                <summary aria-label="About this" className={cn("grid size-7 cursor-pointer list-none place-items-center rounded-full text-muted-foreground transition-colors hover:text-foreground [&::-webkit-details-marker]:hidden", focus)}><Info aria-hidden className="size-4 stroke-[1.75]" /></summary>
                <div className={cn(surface, "absolute top-8 left-0 z-30 w-60 max-w-[70vw] p-3 text-xs/4.5 text-muted-foreground")}>{about}</div>
              </details>
            )}
          </div>
          <p className="px-1 text-xs/4.5 text-muted-foreground tabular-nums">{inside.length} inside, {places.length - inside.length} finished</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={jams.length === 0} onClick={showNext} aria-label={jams.length === 0 ? "Nothing is stuck" : `${jams.length} ${jams.length === 1 ? "place needs" : "places need"} you, show the next`} className={cn(chip, "disabled:opacity-100 disabled:text-muted-foreground")}>
            {jams.length > 0 && <span aria-hidden className="size-2 rounded-full bg-attention" />}
            {jams.length === 0 ? "Nothing is stuck" : `${jams.length} ${jams.length === 1 ? "needs" : "need"} you`}
            {jams.length > 0 && <ChevronRight aria-hidden className="-mr-1 text-muted-foreground" />}
          </button>
          {(unchecked.length > 0 || view.type === "unchecked") && (
            <button type="button" aria-expanded={view.type === "unchecked"} onClick={() => { setOpen(null); setView({ type: view.type === "unchecked" ? "building" : "unchecked" }) }} className={cn(chip, view.type === "unchecked" && "bg-muted")}>
              <DoubtMark /> {unchecked.length} not checked
            </button>
          )}
        </div>
      </header>
      {view.type === "unchecked" && (
        <div data-slot="floor-unchecked" className={cn(surface, "absolute top-24 right-3 z-20 max-h-[calc(100%-12rem)] w-80 max-w-[calc(100%-1.5rem)] animate-agent-in overflow-y-auto p-3 motion-reduce:animate-none sm:top-14 sm:right-5")}>
          {unchecked.length > 0 ? <ul aria-label="Not checked" className="space-y-1">{unchecked.map((place) => workRow(place, true))}</ul> : <p className="text-xs/4.5 text-muted-foreground">Nothing is marked as not checked.</p>}
        </div>
      )}

      {notices > 0 && (
        <div className="pointer-events-none absolute inset-x-3 top-24 flex flex-col items-center gap-1.5 sm:top-15">
          {!live && <p role="status" className={cn("rounded-full border bg-card px-3 py-1 text-center text-xs/4.5 shadow-xs", flagged)}>No news for {formatSpan((now.getTime() - latest.getTime()) / 1000)}. This is how it was at {clockText(latest)}.</p>}
          {rewound && reading.undated > 0 && <p className={cn("rounded-full border bg-card px-3 py-1 text-center text-xs/4.5 shadow-xs", flagged)}>{pieces(reading.undated)} without times, not shown in the past.</p>}
        </div>
      )}

      {start && (
        <div data-slot="floor-day" className={cn(surface, "absolute bottom-3 left-1/2 flex w-[min(44rem,calc(100%-1.5rem))] -translate-x-1/2 items-center gap-2.5 p-2 sm:bottom-4 sm:gap-3")}>
          <button type="button" onClick={play} aria-label={playing ? "Pause" : rewound ? "Play from here" : "Replay the day"} className={cn(small, "size-9 justify-center px-0 hover:bg-muted [&_svg]:size-4")}>
            {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
          </button>
          <span className="w-11 shrink-0 tabular-nums">
            <span className="block text-[0.9375rem]/5 font-semibold">{clockText(clock)}</span>
            <span className="block text-[0.6875rem]/3.5 text-muted-foreground">{rewound ? "past" : live ? "now" : "last news"}</span>
          </span>
          <div className="relative min-w-0 flex-1">
            <div className="relative h-7">
              <svg aria-hidden width="100%" height="100%" viewBox={`0 0 ${day.length} 1`} preserveAspectRatio="none" className="absolute inset-0">
                {day.map((load, index) => {
                  const [stuck, waiting] = [load.stuck / most, load.waiting / most]
                  return (
                    <g key={index} className={cn(rewound && load.at > clock && "opacity-35")}>
                      <rect x={index + 0.12} width={0.76} y={1 - stuck - waiting} height={waiting} className="fill-foreground/20" />
                      <rect x={index + 0.12} width={0.76} y={1 - stuck} height={stuck} className="fill-foreground/70" />
                      <rect x={index + 0.12} width={0.76} y={0.96} height={0.04} className="fill-foreground/20" />
                    </g>
                  )
                })}
              </svg>
              <span aria-hidden className="pointer-events-none absolute -top-1 -bottom-1 w-0.5 -translate-x-1/2 rounded-full bg-foreground" style={{ left: `${partOf(clock.getTime())}%` }} />
              <input
                type="range"
                aria-label="Time of day"
                aria-valuetext={`${clockText(clock)}, ${stuckNow} stuck`}
                min={start.getTime()}
                max={latest.getTime()}
                step={60_000}
                value={clock.getTime()}
                onChange={(event) => {
                  const time = Number(event.target.value)
                  // The last step can be shorter than a minute.
                  rewindTo(latest.getTime() - time < 60_000 ? latest.getTime() : time)
                }}
                className={cn("absolute inset-0 m-0 size-full cursor-ew-resize touch-none opacity-0 focus-visible:opacity-100 focus-visible:[appearance:none] focus-visible:bg-transparent focus-visible:[&::-moz-range-thumb]:opacity-0 focus-visible:[&::-webkit-slider-thumb]:opacity-0", focus)}
              />
            </div>
            <div aria-hidden className="relative mt-0.5 h-3.5 text-[0.625rem]/3.5 text-muted-foreground tabular-nums">
              {hours.map((hour) => {
                const left = partOf(hour.getTime())
                return left > 4 && left < 96 && <span key={hour.getTime()} className="absolute -translate-x-1/2" style={{ left: `${left}%` }}>{clockText(hour)}</span>
              })}
            </div>
          </div>
          {layout !== "strip" && (
            <button type="button" aria-label={`Speed: ${speeds[speed]} minutes per second`} onClick={() => setSpeed((value) => (value + 1) % speeds.length)} className={cn(small, "h-9 text-muted-foreground tabular-nums hover:bg-muted hover:text-foreground")}>
              <FastForward aria-hidden /> {speeds[speed]} min/s
            </button>
          )}
          <button type="button" disabled={!rewound} onClick={() => rewindTo(latest.getTime())} className={cn(small, "h-9 hover:bg-muted")}>
            {live ? "Now" : "Latest"}
          </button>
        </div>
      )}
      <p role="status" className="sr-only">{rewound ? "" : jams.length === 0 ? "Nothing is stuck" : jams.map((jam) => `${jam.room.name}: ${jamLabel(jam)}`).join(". ")}</p>
    </section>
  )
}
