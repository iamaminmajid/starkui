"use client"

import * as React from "react"
import { ChevronRight, FastForward, Pause, Play } from "lucide-react"

import {
  firstTime, formatSpan, readDay, readFloor, readVisits, toDate, waitLimitOf, workLimitOf, YOU,
  type FloorAgent, type FloorJam, type FloorOptions, type FloorPlace, type FloorRoom, type FloorWork,
} from "@/registry/pro/the-floor/floor"
import {
  deskBounds, doorAt, fit, front, MAX_DESKS, pileAt, placeDesks, planBuilding, project, ROOM, roomBounds, sheetHeight, walkBetween,
  type Bounds, type Camera, type Point,
} from "@/registry/pro/the-floor/model"
import { PaperModel, paperStyles, type RoomDrawing, type Sheet, type Walk } from "@/registry/pro/the-floor/paper"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

export { YOU } from "@/registry/pro/the-floor/floor"
export type { FloorAgent, FloorDoubt, FloorJam, FloorMove, FloorRoom, FloorStop, FloorWork } from "@/registry/pro/the-floor/floor"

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

function useWidth() {
  const ref = React.useRef<HTMLDivElement>(null)
  const [width, setWidth] = React.useState(760)
  React.useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const measure = () => element.clientWidth > 0 && setWidth(element.clientWidth)
    measure()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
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

/** What is wrong, in full sentences. */
function explain(jam: FloorJam, clock: Date, crewSize: number, clockText: (date: Date) => string) {
  const { places, room, type } = jam
  const first = places[0]!
  const one = places.length === 1
  const title = `“${first.work.title}”`
  const time = first.since && formatSpan((clock.getTime() - first.since.getTime()) / 1000)
  const oldest = time ? (one ? ` for ${time}` : `, the oldest for ${time}`) : ". Nobody recorded since when"
  const stops = jam.down.filter(({ agent }) => !jam.agent || agent.id === jam.agent.id).map(({ agent, stop }) => {
    const at = toDate(stop.at)
    return `${agent.name} stopped${at ? ` at ${clockText(at)}` : ""}. ${stop.note ?? "It did not say why."}`
  }).join(" ")
  switch (type) {
    case "needs-you":
      return `${one ? `${title} waits` : `${pieces(places.length)} wait`} for you${oldest}.`
    case "gone":
      return `${one ? `${title} was` : `${pieces(places.length)} were`} sent to “${room.id}”, but there is no such room.`
    case "stopped":
      return `${stops} ${one ? `${title} is` : `${pieces(places.length)} are`} stuck there.`
    case "lost":
      return one
        ? `${title} was sent here${time ? ` ${time} ago` : ""}. ${room.name} never confirmed that it got it.`
        : `${room.name} never confirmed that it got ${pieces(places.length)}${time ? `. The first was sent ${time} ago` : ""}.`
    case "circling":
      return one ? `${title} keeps going back and forth between two rooms.` : `${pieces(places.length)} keep going back and forth.`
    case "waiting":
      return `${one ? `${title} waits` : `${pieces(places.length)} wait`} here${oldest}. The limit is ${formatSpan(waitLimitOf(room))}.${stops && ` Only ${crewSize - jam.down.length} of ${crewSize} agents here ${crewSize - jam.down.length === 1 ? "runs" : "run"}. ${stops}`}`
    case "slow":
      return `${one ? title : pieces(places.length)} ${one ? "is" : "are"} still being worked on${oldest}. The limit is ${formatSpan(workLimitOf(room))}.`
  }
}

const jamLabel = (jam: FloorJam) => {
  const count = jam.places.length
  return { "needs-you": `${count} for you`, gone: "No such room", stopped: `${count} stuck`, lost: `${count} not received`, circling: "Going in circles", waiting: `${count} waiting`, slow: `${count} slow` }[jam.type]
}

/** A small building where agents carry work between rooms. Piles grow where work is stuck. */
export function TheFloor({
  title = "The Floor", rooms: listed, agents, work, updatedAt, newsLimit = 60, arriveLimit, circleLimit, action, dayStart, timeZone, now: fixedNow, className, onKeyDown, ...props
}: TheFloorProps) {
  const now = useNow(fixedNow)
  const [stageRef, width] = useWidth()
  const [view, setView] = React.useState<FloorView>({ type: "building" })
  /** The moment to look at, in milliseconds. Null is now. */
  const [at, setAt] = React.useState<number | null>(null)
  const [playing, setPlaying] = React.useState(false)
  const [speed, setSpeed] = React.useState(1)
  const [walking, setWalking] = React.useState<{ id: string; index: number }[]>([])
  const heading = React.useRef<HTMLHeadingElement>(null)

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
    if (fresh.length > 0) setWalking((list) => [...list.filter((walk) => !fresh.some(({ id }) => id === walk.id)), ...fresh.map(({ id, index }) => ({ id, index }))])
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

  const { building, height: natural } = React.useMemo(() => planBuilding(rooms.length, width, width < 560 ? 680 : 600), [rooms.length, width])
  const height = Math.max(340, natural)
  const originOf = (id: string): Point => building.rooms[rooms.findIndex((room) => room.id === id)] ?? building.rooms[0] ?? [0, 0, 0]
  /** Your own room has a desk too, with you at it. */
  const seats = (id: string) => (id === YOU && crewOf(id).length === 0 ? 1 : crewOf(id).length)

  const deskIndex = pickedAgent ? crewOf(pickedAgent.room).indexOf(pickedAgent) : -1
  const desk = pickedAgent && pickedRoom ? placeDesks(originOf(pickedRoom.id), seats(pickedRoom.id))[deskIndex] : undefined
  const bounds: Bounds = desk ? deskBounds(desk) : pickedRoom ? roomBounds(originOf(pickedRoom.id)) : building.bounds
  const camera = useCamera(fit(bounds, width, height, level === "building" ? 0 : 28), `${level}/${pickedAgent?.id ?? pickedRoom?.id ?? ""}`)
  const toScreen = (point: Point) => {
    const [x, y] = project(point)
    return [(x - camera.x) * camera.scale + width / 2, (y - camera.y) * camera.scale + height / 2] as const
  }

  const sheetOf = (place: FloorPlace): Sheet => ({ id: place.work.id, stuck: place.stuck !== null, doubt: place.doubts.length > 0 })
  // While the day plays, work is shown on its way for a moment, also when it took no time. Paused, everything is exactly where it was.
  const walkTime = WALK_SECONDS * speeds[speed]! * 60_000
  const walks = inside.flatMap((place): Walk[] => {
    const { move, work: item, index } = place
    const key = `${item.id}/${index}`
    if (!rooms.some((room) => room.id === move.to)) return []
    const walk = () => ({ key, room: move.to, sheet: sheetOf(place), path: walkBetween(move.from === undefined ? null : originOf(move.from), originOf(move.to)) })
    if (!rewound) return walking.some((one) => one.id === item.id && one.index === index) ? [walk()] : []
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

  const go = (next: FloorView) => {
    setView(next)
    // The button that was pressed is often gone after this, so the focus goes to the new heading.
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }))
  }
  const up = () => (view.type === "agent" && pickedRoom ? go({ type: "room", id: pickedRoom.id }) : view.type !== "building" && go({ type: "building" }))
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

  const workRow = (place: FloorPlace) => (
    <li key={place.work.id}>
      <button
        type="button"
        onClick={() => go({ type: "work", id: place.work.id })}
        className={cn("-mx-2 block w-[calc(100%+1rem)] rounded-lg px-2 py-1.5 text-left text-[0.8125rem]/5 transition-colors hover:bg-muted", focus)}
      >
        <span className="block font-medium wrap-anywhere">{place.work.title}</span>
        <span className={cn("block tabular-nums", place.stuck ? "text-attention" : "text-muted-foreground")}>{stateText(place)}</span>
        {place.doubts.length > 0 && <span className="block"><span className="font-medium text-attention">Not checked:</span> {place.doubts.map((doubt) => doubt.text).join("; ")}</span>}
      </button>
    </li>
  )

  const jamRow = (jam: FloorJam, named: boolean) => {
    const button = rewound ? undefined : action?.(jam)
    const began = jam.began && start && jam.began.getTime() > start.getTime() && jam.began < clock ? jam.began : null
    return (
      <li key={`${jam.room.id}/${jam.type}/${jam.agent?.id ?? ""}`} className="py-3 first:pt-0 last:pb-0">
        {named && (
          <button
            type="button"
            onClick={() => go({ type: "room", id: jam.room.id })}
            className={cn("rounded-sm text-left font-medium underline decoration-transparent underline-offset-3 transition-colors hover:decoration-muted-foreground/60", focus)}
          >
            {jam.room.name}
          </button>
        )}
        <p className={cn("text-[0.8125rem]/5 wrap-anywhere", flagged)}>{explain(jam, clock, crewOf(jam.room.id).length, clockText)}</p>
        {(button || began) && (
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
            {button && <button type="button" onClick={button.onClick} className={outlined}>{button.label}</button>}
            {began && (
              <button type="button" onClick={() => rewindTo(began.getTime())} className={cn(small, "rounded-sm px-0.5 -ml-0.5 text-muted-foreground tabular-nums underline-offset-3 hover:text-foreground hover:underline")}>
                See how it began, {clockText(began)}
              </button>
            )}
          </div>
        )}
      </li>
    )
  }

  const agentLine = (agent: FloorAgent) => {
    const task = taskOf(agent)
    const stop = stopped.get(agent.id)
    if (stop) return { text: "Stopped", alert: task !== undefined }
    if (!task) return { text: "No work", alert: false }
    return { text: (rewound ? undefined : agent.now) ?? task.work.title, alert: task.stuck !== null }
  }

  const list = (label: string, items: FloorPlace[]) =>
    items.length > 0 && (
      <div>
        <h4 className="mb-1 text-xs text-muted-foreground">{label}</h4>
        <ul>{items.map(workRow)}</ul>
      </div>
    )

  const idleStops = agents.filter((agent) => stopped.has(agent.id) && !jams.some((jam) => jam.room.id === agent.room))
  const roomJams = jams.filter((jam) => jam.room.id === pickedRoom?.id)
  const ownJams = pickedAgent ? roomJams.filter((jam) => jam.agent?.id === pickedAgent.id || jam.places.some((place) => place.state === "working" && place.move.agent === pickedAgent.id)) : []
  const done = pickedAgent
    ? work.flatMap((item) => item.moves.flatMap((move, index) => {
        const [began, left] = [toDate(move.startedAt), toDate(item.moves[index + 1]?.sentAt ?? item.finishedAt)]
        return move.agent === pickedAgent.id && began && left && left <= clock ? [{ item, left, took: (left.getTime() - began.getTime()) / 1000 }] : []
      })).sort((a, b) => b.left.getTime() - a.left.getTime())
    : []
  const usual = done.length > 0 ? [...done].map(({ took }) => took).sort((a, b) => a - b)[Math.floor(done.length / 2)]! : null

  const panelTitle =
    level === "agent" ? pickedAgent!.name : level === "room" ? pickedRoom!.name : view.type === "work" && pickedWork ? pickedWork.title : view.type === "unchecked" ? "Not checked" : jams.length > 0 ? "Stuck" : "Nothing is stuck"

  let panel: React.ReactNode
  if (level === "agent") {
    const task = taskOf(pickedAgent!)
    const stop = stopped.get(pickedAgent!.id)
    const since = toDate(stop?.at)
    panel = (
      <>
        {ownJams.length > 0 ? (
          <ul>{ownJams.map((jam) => jamRow(jam, false))}</ul>
        ) : stop ? (
          <p>Stopped{since && ` since ${clockText(since)}`}. {stop.note ?? "It did not say why."}</p>
        ) : (
          <p className="text-muted-foreground">{(rewound ? undefined : pickedAgent!.now) ?? (task ? "Working." : "It has no work.")}</p>
        )}
        {task && list("On the desk", [task])}
        <div>
          <h4 className="mb-1 text-xs text-muted-foreground">Done {rewound ? `until ${clockText(clock)}` : "today"}</h4>
          <p className="text-[0.8125rem]/5 tabular-nums">{done.length === 0 ? "Nothing yet." : `${pieces(done.length)}. Half of them took ${formatSpan(usual!)} or less.`}</p>
          <ul className="mt-1">
            {done.slice(0, 5).map(({ item, left, took }) => (
              <li key={`${item.id}/${left.getTime()}`} className="flex gap-2 py-0.5 text-[0.8125rem]/5">
                <span className="mr-auto min-w-0 truncate">{item.title}</span>
                <span className="shrink-0 text-muted-foreground tabular-nums">{formatSpan(took)}</span>
              </li>
            ))}
          </ul>
        </div>
      </>
    )
  } else if (level === "room") {
    const crew = crewOf(pickedRoom!.id)
    const flagged = new Set(roomJams.flatMap((jam) => jam.places.map((place) => place.work.id)))
    panel = (
      <>
        {roomJams.length > 0 && <ul className="divide-y">{roomJams.map((jam) => jamRow(jam, false))}</ul>}
        {roomJams.length === 0 && crew.filter((agent) => stopped.has(agent.id)).map((agent) => {
          const stop = stopped.get(agent.id)!
          const since = toDate(stop.at)
          return <p key={agent.id} className="text-[0.8125rem]/5">{agent.name} stopped{since && ` at ${clockText(since)}`}. {stop.note ?? "It did not say why."} Nothing is stuck here{rewound ? " yet" : ""}.</p>
        })}
        {crew.length > 0 && (
          <div>
            <h4 className="mb-1 text-xs text-muted-foreground">Agents</h4>
            <ul>
              {crew.map((agent) => {
                const { text, alert } = agentLine(agent)
                return (
                  <li key={agent.id}>
                    <button type="button" onClick={() => go({ type: "agent", id: agent.id })} className={cn("-mx-2 flex w-[calc(100%+1rem)] items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[0.8125rem]/5 transition-colors hover:bg-muted", focus)}>
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{agent.name}</span>
                        <span className={cn("block truncate", alert ? "text-attention" : "text-muted-foreground")}>{text}</span>
                      </span>
                      <ChevronRight aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
        {list("Waiting, longest first", inRoom(pickedRoom!.id, "waiting"))}
        {list("In work", inRoom(pickedRoom!.id, "working"))}
        {list("Sent here", inRoom(pickedRoom!.id, "moving"))}
        {flagged.size === 0 && inRoom(pickedRoom!.id).length === 0 && <p className="text-muted-foreground">{pickedRoom!.id === YOU ? "Nothing waits for you." : "No work is here."}</p>}
      </>
    )
  } else if (view.type === "work" && pickedWork) {
    panel = pickedPlace ? (
      <>
        <p className={cn("tabular-nums", pickedPlace.stuck ? "text-attention" : "text-muted-foreground")}>{stateText(pickedPlace)}</p>
        {pickedPlace.doubts.length > 0 && (
          <div className="rounded-xl bg-attention-soft px-3 py-2.5 text-[0.8125rem]/5 text-foreground">
            <h4 className="font-medium text-attention">Not checked</h4>
            <ul>{pickedPlace.doubts.map((doubt) => <li key={doubt.text}>{doubt.text}{rewound && doubt.undated && " (nobody recorded since when)"}</li>)}</ul>
          </div>
        )}
        <ol aria-label="Way through the building" className="relative">
          {readVisits(pickedPlace, clock).map(({ move, waited, worked, open }, index) => (
            <li key={index} className="relative pb-3 pl-5 text-[0.8125rem]/5 not-last:before:absolute not-last:before:top-3 not-last:before:-bottom-1 not-last:before:left-[3px] not-last:before:w-px not-last:before:bg-border">
              <span aria-hidden className={cn("absolute top-1.5 left-0 size-[7px] rounded-full", open && pickedPlace.stuck ? "bg-attention" : "bg-foreground")} />
              <button type="button" onClick={() => go({ type: "room", id: move.to })} className={cn("rounded-sm font-medium underline decoration-transparent underline-offset-3 hover:decoration-muted-foreground/60", focus)}>
                {roomName(move.to)}
              </button>
              <span className="block text-muted-foreground tabular-nums">
                {[waited !== null && (waited >= 60 || worked === null) && `waited ${formatSpan(waited)}`, worked !== null && `${move.agent === undefined ? "worked on" : agentName(move.agent)} ${formatSpan(worked)}`].filter(Boolean).join(", ") || (open ? "not confirmed" : "no times recorded")}
              </span>
            </li>
          ))}
        </ol>
      </>
    ) : (
      <p className="text-muted-foreground">It had not come in yet at {clockText(clock)}.</p>
    )
  } else if (view.type === "unchecked") {
    panel = unchecked.length > 0 ? <ul>{unchecked.map(workRow)}</ul> : <p className="text-muted-foreground">Nothing is marked as not checked.</p>
  } else {
    panel = (
      <>
        {jams.length > 0 ? <ul className="divide-y">{jams.map((jam) => jamRow(jam, true))}</ul> : <p className="text-muted-foreground">Work waits no longer than its limit in every room.</p>}
        {idleStops.map((agent) => <p key={agent.id} className="text-[0.8125rem]/5 text-muted-foreground">{agent.name} in {roomName(agent.room)} is stopped. Nothing is stuck there.</p>)}
      </>
    )
  }

  const crumbs: { label: string; view: FloorView }[] = [
    { label: "Building", view: { type: "building" } },
    ...(pickedRoom ? [{ label: pickedRoom.name, view: { type: "room", id: pickedRoom.id } as FloorView }] : []),
    ...(level === "agent" ? [{ label: pickedAgent!.name, view }] : []),
  ]
  const wide = width >= 560
  const hours: Date[] = []
  if (start) {
    const total = (latest.getTime() - start.getTime()) / 3_600_000
    const step = Math.max(1, Math.ceil(total / (wide ? 9 : 5)))
    const begin = new Date(start)
    begin.setMinutes(0, 0, 0)
    for (let time = begin.getTime() + 3_600_000; time < latest.getTime(); time += step * 3_600_000) hours.push(new Date(time))
  }
  const partOf = (time: number) => (start ? ((time - start.getTime()) / (latest.getTime() - start.getTime())) * 100 : 100)
  const most = Math.max(4, ...day.map((load) => load.stuck + load.waiting))
  const stuckNow = inside.filter((place) => place.stuck).length

  return (
    <section
      aria-label={title}
      data-slot="the-floor"
      data-live={live && !rewound}
      className={cn("@container relative overflow-hidden rounded-2xl border bg-card text-sm text-card-foreground shadow-xs", className)}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        if (event.key === "Escape" && !event.defaultPrevented) up()
      }}
      {...props}
    >
      <style href="starkui-the-floor" precedence="default">{paperStyles}</style>
      <header className="flex min-h-13 flex-wrap items-center gap-x-3 gap-y-1.5 border-b py-2 pr-2.5 pl-4.5">
        <div className="mr-auto min-w-0">
          <div className="font-semibold">{title}</div>
          <div className="text-xs/4.5 text-muted-foreground tabular-nums">
            {inside.length} in the building, {places.length - inside.length} finished
            {stuckNow > 0 && <span className="text-attention">, {stuckNow} stuck</span>}
          </div>
        </div>
        {unchecked.length > 0 && (
          <button
            type="button"
            aria-pressed={view.type === "unchecked"}
            onClick={() => (view.type === "unchecked" ? setView({ type: "building" }) : setView({ type: "unchecked" }))}
            className={cn(small, "bg-attention-soft text-attention tabular-nums", view.type === "unchecked" && "inset-ring-1 inset-ring-attention/50")}
          >
            {unchecked.length} not checked
          </button>
        )}
      </header>

      {!live && (
        <p role="status" className={cn("border-b px-4.5 py-2 text-[0.8125rem]/5", flagged)}>
          No news for {formatSpan((now.getTime() - latest.getTime()) / 1000)}. This is how it was at {clockText(latest)}, not how it is now.
        </p>
      )}

      <div className="grid @4xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 @4xl:border-r">
          <div className="flex min-h-11 items-center gap-3 px-3 pt-2">
            <nav aria-label="Zoom" className="mr-auto min-w-0">
              <ol className="flex min-w-0 items-center text-[0.8125rem]">
                {crumbs.map((crumb, index) => (
                  <li key={index} className="flex min-w-0 items-center">
                    {index > 0 && <ChevronRight aria-hidden className="size-3 shrink-0 text-muted-foreground" />}
                    <button
                      type="button"
                      aria-current={index === crumbs.length - 1 ? "true" : undefined}
                      onClick={() => go(crumb.view)}
                      className={cn("h-8 truncate rounded-lg px-1.5 transition-colors hover:bg-muted", focus, index === crumbs.length - 1 ? "font-medium" : "text-muted-foreground")}
                    >
                      {crumb.label}
                    </button>
                  </li>
                ))}
              </ol>
            </nav>
            <span className="shrink-0 text-right tabular-nums">
              <span className="font-semibold">{clockText(clock)}</span>{" "}
              <span className="text-muted-foreground">{rewound ? "in the past" : live ? "now" : "last news"}</span>
            </span>
          </div>

          <div ref={stageRef} data-slot="floor-model" data-level={level} className="relative overflow-hidden" style={{ height }}>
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
                if (!room) return level !== "building" && go({ type: "building" })
                if (room !== pickedRoom?.id) return go({ type: "room", id: room })
                const agent = target.closest("[data-agent]")?.getAttribute("data-agent")
                if (agent && agent !== YOU && agent !== pickedAgent?.id) return go({ type: "agent", id: agent })
                const sheet = target.closest("[data-work]")?.getAttribute("data-work")
                if (sheet) go({ type: "work", id: sheet })
              }}
            >
              <g
                className="[&_*]:[vector-effect:non-scaling-stroke]"
                transform={`translate(${width / 2 - camera.x * camera.scale} ${height / 2 - camera.y * camera.scale}) scale(${camera.scale})`}
              >
                <PaperModel building={building} rooms={drawings} picked={pickedRoom?.id} walks={walks} seconds={WALK_SECONDS} route={route} onArrive={arrive} />
              </g>
            </svg>

            {rooms.map((room) => {
              const origin = originOf(room.id)
              const [x, y] = toScreen(origin)
              const own = jams.filter((jam) => jam.room.id === room.id)
              const jam = own[0]
              const waiting = inRoom(room.id, "waiting").length
              const drawing = drawings.find((item) => item.id === room.id)!
              const heap = pileAt(origin)
              // On a small screen there is only room for the number.
              const narrow = ROOM.width * camera.scale < 190
              const [lx, ly, lz] = doorAt(origin)
              const [px, py] = jam?.type === "lost" && waiting === 0 ? toScreen([lx + 0.3, ly, lz + 0.35]) : toScreen([heap[0] + 0.3, heap[1] + 0.3, heap[2] + drawing.pile.length * sheetHeight(drawing.pile.length) + 0.25])
              const label = Math.min(ROOM.slab * front.up * camera.scale, 40)
              return (
                <React.Fragment key={room.id}>
                  {(level === "building" || pickedRoom?.id === room.id) && <button
                    type="button"
                    onClick={() => go({ type: "room", id: room.id })}
                    aria-label={`${room.name}. ${own.length > 0 ? own.map(jamLabel).join(", ") : waiting > 0 ? `${waiting} waiting` : "Nothing waiting"}`}
                    className={cn(
                      "absolute top-0 left-0 flex origin-top-left items-center overflow-hidden px-[0.6em] text-left font-medium whitespace-nowrap hover:underline hover:underline-offset-3 focus-visible:-outline-offset-2",
                      focus
                    )}
                    style={{
                      width: ROOM.width * front.x * camera.scale,
                      height: label,
                      fontSize: Math.max(11, Math.min(17, label * 0.56)),
                      transform: `translate(${x}px, ${y}px) skewY(${front.angle}deg)`,
                    }}
                  >
                    <span className="truncate">{room.name}</span>
                  </button>}
                  {level === "building" && !pickedPlace && (jam || waiting > 0) && (
                    <span
                      aria-hidden
                      data-slot="floor-count"
                      className={cn(
                        "pointer-events-none absolute top-0 left-0 rounded-full px-1.5 text-[0.6875rem]/4.5 font-medium whitespace-nowrap tabular-nums",
                        jam ? "bg-attention text-attention-foreground" : "bg-card text-muted-foreground ring-1 ring-border"
                      )}
                      style={{ transform: `translate(${px}px, ${py}px) translate(${narrow ? "-50%" : "-30%"}, -100%)` }}
                    >
                      {jam ? (narrow ? jam.places.length : jamLabel(jam)) : waiting}
                    </span>
                  )}
                </React.Fragment>
              )
            })}

            {pickedRoom &&
              placeDesks(originOf(pickedRoom.id), crewOf(pickedRoom.id).length).map((place, index) => {
                const agent = crewOf(pickedRoom.id)[index]!
                if (level === "agent" && agent.id !== pickedAgent!.id) return null
                const down = stopped.has(agent.id)
                const [x, y] = toScreen(down ? [place.person[0], place.at[1], place.at[2] + 0.75] : [place.person[0], place.person[1], place.person[2] + 1.12])
                const { text, alert } = agentLine(agent)
                const narrow = level === "room" && place.width * camera.scale < 110
                return (
                  <button
                    key={agent.id}
                    type="button"
                    onClick={() => go({ type: "agent", id: agent.id })}
                    className={cn("absolute top-0 left-0 rounded-lg border bg-card/95 px-2 py-1 text-center text-xs/4 shadow-xs transition-colors hover:bg-muted", focus)}
                    style={{ transform: `translate(${x}px, ${y}px) translate(-50%, -100%)`, maxWidth: level === "agent" ? 240 : Math.max(76, place.width * 1.18 * camera.scale) }}
                  >
                    <span className={cn("font-medium", narrow ? "line-clamp-2" : "block truncate")}>{agent.name}</span>
                    {(!narrow || down) && <span className={cn("block truncate", alert ? "text-attention" : "text-muted-foreground")}>{text}</span>}
                  </button>
                )
              })}
          </div>

          {start && (
            <div className="flex items-start gap-2.5 border-t px-3 pt-3 pb-2.5">
              <button type="button" onClick={play} aria-label={playing ? "Pause" : rewound ? "Play from here" : "Replay the day"} className={cn(outlined, "size-9 justify-center px-0")}>
                {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
              </button>
              <div className="relative min-w-0 flex-1">
                <div className="relative h-9">
                  <svg aria-hidden width="100%" height="100%" viewBox={`0 0 ${day.length} 1`} preserveAspectRatio="none" className="absolute inset-0">
                    {day.map((load, index) => {
                      const [stuck, waiting] = [load.stuck / most, load.waiting / most]
                      const later = rewound && load.at > clock
                      return (
                        <g key={index} className={cn(later && "opacity-35")}>
                          <rect x={index + 0.12} width={0.76} y={1 - stuck - waiting} height={waiting} className="fill-foreground/25" />
                          <rect x={index + 0.12} width={0.76} y={1 - stuck} height={stuck} className="fill-attention" />
                          <rect x={index + 0.12} width={0.76} y={0.97} height={0.03} className="fill-foreground/25" />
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
                <div aria-hidden className="relative mt-1 h-4 text-[0.6875rem] text-muted-foreground tabular-nums">
                  {hours.map((hour) => {
                    const left = partOf(hour.getTime())
                    return left > 2 && left < 97 && <span key={hour.getTime()} className="absolute -translate-x-1/2" style={{ left: `${left}%` }}>{clockText(hour)}</span>
                  })}
                </div>
              </div>
              <button type="button" aria-label={`Speed: ${speeds[speed]} minutes per second`} onClick={() => setSpeed((value) => (value + 1) % speeds.length)} className={cn(small, "hidden h-9 text-muted-foreground tabular-nums hover:bg-muted hover:text-foreground @lg:inline-flex")}>
                <FastForward aria-hidden /> {speeds[speed]} min/s
              </button>
              <button type="button" disabled={!rewound} onClick={() => rewindTo(latest.getTime())} className={cn(outlined, "h-9")}>
                {live ? "Now" : "Latest"}
              </button>
            </div>
          )}
        </div>

        <div data-slot="floor-panel" className="relative border-t @4xl:border-t-0">
          <div className="space-y-4 px-4.5 py-4 @4xl:absolute @4xl:inset-0 @4xl:overflow-y-auto">
            <div>
              {view.type !== "building" && (
                <button type="button" onClick={up} className={cn("mb-1 rounded-sm text-xs text-muted-foreground hover:text-foreground", focus)}>
                  Back to {level === "agent" ? pickedRoom!.name : "the building"}
                </button>
              )}
              <h3 ref={heading} tabIndex={-1} className="font-semibold wrap-anywhere outline-none">{panelTitle}</h3>
            </div>
            {panel}
            {rewound && reading.undated > 0 && (
              <p className={cn("text-[0.8125rem]/5", flagged)}>{pieces(reading.undated)} {reading.undated === 1 ? "has" : "have"} no times and can’t be shown in the past.</p>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
