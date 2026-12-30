"use client"

import * as React from "react"
import { ArrowRight, X } from "lucide-react"

import {
  findRoutes,
  readMap,
  routeKey,
  toDate,
  YOU,
  type MapAgent,
  type MapJam,
  type MapOptions,
  type MapRoute,
  type MapWork,
  type WorkPlace,
} from "@/registry/default/lib/agent-map"
import { layoutMap } from "@/registry/default/lib/agent-map-layout"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

export type AgentMapProps = Omit<React.ComponentProps<"section">, "title" | "children"> &
  Pick<MapOptions, "arriveLimit" | "circleLimit"> & {
    title?: string
    agents: MapAgent[]
    work: MapWork[]
    /** Ways you expect work to go. They show before anything used them, and keep the map from rearranging later. */
    routes?: MapRoute[]
    /** When you last heard from the server. If that is too long ago, the map says that it may be out of date. */
    updatedAt?: string | Date
    /** Seconds without news before the map says so. */
    newsLimit?: number
    /** A button next to something that is stuck, such as "Review". Return nothing to show no button. */
    action?: (jam: MapJam) => { label: string; onClick: () => void } | undefined
    /** A fixed time. Left out: the current time. */
    now?: Date
  }

type Picked = { type: "agent" | "work"; id: string } | { type: "unchecked" } | null

/** Space between two pieces of work that wait on the same line. */
const QUEUE_STEP = 22

const small =
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-[transform,background-color,color] active:scale-97 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none [&_svg]:size-3.5 [&_svg]:stroke-[1.75]"

const pieces = (count: number) => `${count} ${count === 1 ? "piece" : "pieces"} of work`

function formatSeconds(seconds: number) {
  if (seconds < 120) return `${Math.max(0, Math.round(seconds))}s`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} min`
  const rest = minutes % 60
  return `${Math.floor(minutes / 60)} hr${rest ? ` ${rest} min` : ""}`
}

const formatSince = (since: Date, clock: Date) => formatSeconds((clock.getTime() - since.getTime()) / 1000)

/** A clock that ticks every second, unless a fixed time is given. */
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
  const [width, setWidth] = React.useState(860)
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

const hopKey = (work: MapWork, index: number) => `${work.id}/${index}`

/** A piece of work. The question mark means that something in it was not checked. */
function Parcel({ unchecked, lost, className }: { unchecked: boolean; lost?: boolean; className?: string }) {
  return (
    <span
      className={cn(
        "grid size-4 place-items-center rounded-[5px] text-[0.625rem] leading-none font-bold transition-colors duration-300 motion-reduce:transition-none",
        lost
          ? "border-[1.5px] border-dashed border-attention bg-card text-attention"
          : unchecked
            ? "bg-attention text-attention-foreground"
            : "bg-foreground text-background",
        className
      )}
    >
      {unchecked && "?"}
    </span>
  )
}

/** What is wrong, in full sentences. */
function explain(jam: MapJam, nameOf: (id: string) => string, clock: Date) {
  const { agent, places, reason } = jam
  const first = places[0]!
  const one = places.length === 1
  const title = `“${first.work.title}”`
  const time = first.since && formatSince(first.since, clock)
  const oldest = time ? (one ? ` for ${time}` : `, the oldest for ${time}`) : ". It is not known since when"
  const from = first.hop.from === undefined ? "outside" : nameOf(first.hop.from)
  switch (reason.type) {
    case "needs-you":
      return `${one ? `${title} waits` : `${pieces(places.length)} wait`} for you${oldest}.`
    case "gone":
      return `${one ? `${title} was` : `${pieces(places.length)} were`} sent here, but no such agent is running.`
    case "stopped":
      return `${agent.note ?? "It stopped."} ${one ? `${title} is` : `${pieces(places.length)} are`} stuck there.`
    case "lost":
      return one
        ? `${title} left ${from}${time ? ` ${time} ago` : ""}. ${agent.name} never confirmed that it got it.`
        : `${agent.name} never confirmed that it got ${pieces(places.length)}${time ? `. The first left ${time} ago` : ""}.`
    case "circling":
      return one
        ? `${title} went back and forth between ${from} and ${agent.name} ${reason.times} times.`
        : `${pieces(places.length)} keep going back and forth.`
    case "waiting":
      return `${one ? `${title} waits` : `${pieces(places.length)} wait`} here${oldest}. The limit is ${formatSeconds(reason.limit)}.`
    case "slow":
      return `It has worked on ${one ? title : pieces(places.length)}${one ? ` for ${time}` : oldest}. The limit is ${formatSeconds(reason.limit)}.`
  }
}

/** Agents and the work that moves between them: who passes what to whom, and where it is stuck. */
export function AgentMap({
  title = "Agent map",
  agents: listed,
  work,
  routes: expected,
  updatedAt,
  newsLimit = 30,
  arriveLimit,
  circleLimit,
  action,
  now: fixedNow,
  className,
  onKeyDown,
  ...props
}: AgentMapProps) {
  const now = useNow(fixedNow)
  const [ref, width] = useWidth()
  const panelId = React.useId()
  const [picked, setPicked] = React.useState<Picked>(null)
  // Only handovers that happen while you look are shown as movement.
  const [before] = React.useState(() => new Set(work.flatMap((item) => item.hops.map((_, index) => hopKey(item, index)))))

  const heard = toDate(updatedAt)
  const clock = heard && heard < now ? heard : now
  const live = (now.getTime() - clock.getTime()) / 1000 <= newsLimit

  const { agents, gone, places, jams, unchecked } = readMap(listed, work, { now, heardUntil: updatedAt, arriveLimit, circleLimit })
  const routes = findRoutes(work, expected)
  const layoutKey = JSON.stringify([agents.map((agent) => agent.id), routes.map(({ from, to }) => [from, to])])
  const layout = React.useMemo(() => {
    const [ids, pairs] = JSON.parse(layoutKey) as [string[], [string, string][]]
    return layoutMap(ids, pairs.map(([from, to]) => ({ from, to })), width)
  }, [layoutKey, width])

  const names = new Map(agents.map((agent) => [agent.id, agent.name]))
  const nameOf = (id: string) => (id === YOU ? "you" : (names.get(id) ?? id))
  const open = places.filter((place) => place.state !== "finished")
  const finished = places.length - open.length
  const age = (place: WorkPlace) => place.since?.getTime() ?? 0

  const latest = work
    .flatMap((item) => item.hops.map((hop) => ({ item, hop, at: toDate(hop.sentAt)?.getTime() ?? 0 })))
    .filter(({ hop }) => hop.from !== undefined)
    .reduce<{ item: MapWork; hop: MapWork["hops"][number]; at: number } | null>((a, b) => (a && a.at > b.at ? a : b), null)

  // What was picked can disappear while you look at it.
  const pickedAgent = picked?.type === "agent" ? agents.find((agent) => agent.id === picked.id) : undefined
  const pickedPlace = picked?.type === "work" ? places.find((place) => place.work.id === picked.id) : undefined
  const showUnchecked = picked?.type === "unchecked" && unchecked.length > 0
  const isPicked = Boolean(pickedAgent || pickedPlace || showUnchecked)

  const journey = pickedPlace?.work.hops ?? []
  const litAgents = pickedPlace
    ? new Set(journey.flatMap(({ from, to }) => (from === undefined ? [to] : [from, to])))
    : showUnchecked
      ? new Set(unchecked.filter((place) => place.state !== "finished").map((place) => place.hop.to))
      : null
  const litLines = new Set(journey.flatMap(({ from, to }) => (from === undefined ? [] : [routeKey({ from, to })])))
  const isLit = (place: WorkPlace) =>
    pickedPlace ? place.work.id === pickedPlace.work.id : showUnchecked ? unchecked.includes(place) : true

  const line = (place: WorkPlace) =>
    place.hop.from === undefined ? undefined : layout.lines.get(routeKey({ from: place.hop.from, to: place.hop.to }))
  const queues = new Map<string, WorkPlace[]>()
  for (const place of open.filter((item) => item.state === "waiting").sort((a, b) => age(a) - age(b))) {
    const key = JSON.stringify([place.hop.from ?? null, place.hop.to])
    queues.set(key, [...(queues.get(key) ?? []), place])
  }

  const at = (agentId: string, state: WorkPlace["state"]) =>
    open.filter((place) => place.hop.to === agentId && place.state === state).sort((a, b) => age(a) - age(b))

  const describe = (agent: MapAgent): { text: string; alert: boolean; busy: boolean } => {
    const own = jams.filter((jam) => jam.agent.id === agent.id)
    const [working, waiting] = [at(agent.id, "working"), at(agent.id, "waiting")]
    const jam = own[0]
    const time = jam?.places[0]!.since
    const since = time ? `, ${formatSince(time, clock)}` : ""
    if (jam) {
      const count = jam.places.length
      const text = {
        "needs-you": `${count} for you`,
        gone: "Not running",
        stopped: `Stopped, ${count} stuck`,
        lost: `${count} never arrived`,
        circling: "Going in circles",
        waiting: `${count} waiting${since}`,
        slow: `Slow${since}`,
      }[jam.reason.type]
      return { text, alert: true, busy: false }
    }
    if (agent.stopped) return { text: "Stopped", alert: false, busy: false }
    if (working.length > 0) return { text: agent.now ?? working[0]!.work.title, alert: false, busy: true }
    if (waiting.length > 0) return { text: `${waiting.length} waiting`, alert: false, busy: false }
    if (agent.now) return { text: agent.now, alert: false, busy: true }
    return { text: agent.id === YOU ? "Nothing for you" : "No work", alert: false, busy: false }
  }

  const togglePick = (next: NonNullable<Picked>) =>
    setPicked((current) => (JSON.stringify(current) === JSON.stringify(next) ? null : next))

  const stateText = (place: WorkPlace) => {
    const since = place.since ? `, ${formatSince(place.since, clock)}` : ""
    const to = nameOf(place.hop.to)
    if (place.state === "finished") return "Finished"
    if (place.state === "moving") return `On its way to ${to}, not confirmed${since}`
    if (place.state === "waiting") return `Waits ${place.hop.to === YOU ? "for you" : `at ${to}`}${since}`
    return `${place.hop.to === YOU ? "You have it" : `${to} works on it`}${since}`
  }

  const doubts = (place: WorkPlace) =>
    (place.work.unchecked?.length ?? 0) > 0 && (
      <p className="text-foreground"><span className="font-medium text-attention">Not checked:</span> {place.work.unchecked!.join("; ")}</p>
    )

  const workRow = (place: WorkPlace) => (
    <li key={place.work.id}>
      <button
        type="button"
        onClick={() => setPicked({ type: "work", id: place.work.id })}
        className="-mx-2 flex w-[calc(100%+1rem)] items-start gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span aria-hidden className="mt-0.5">
          <Parcel unchecked={(place.work.unchecked?.length ?? 0) > 0} lost={place.stuck?.type === "lost"} />
        </span>
        <span className="min-w-0 flex-1 text-[0.8125rem]/5">
          <span className="block font-medium wrap-anywhere">{place.work.title}</span>
          <span className={cn("block", place.stuck ? "text-attention" : "text-muted-foreground")}>{stateText(place)}</span>
          {doubts(place)}
        </span>
      </button>
    </li>
  )

  const jamRow = (jam: MapJam) => {
    const button = action?.(jam)
    return (
      <li key={`${jam.agent.id}/${jam.reason.type}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5 first:pt-0 last:pb-0">
        <div className="min-w-0 flex-1 basis-60">
          <button
            type="button"
            onClick={() => setPicked({ type: "agent", id: jam.agent.id })}
            className="rounded-sm text-left font-medium underline decoration-transparent underline-offset-3 transition-colors hover:decoration-muted-foreground/60 focus-visible:outline-2 focus-visible:outline-ring"
          >
            {jam.agent.name}
          </button>
          <p className={cn("text-[0.8125rem]/5", flagged)}>{explain(jam, nameOf, clock)}</p>
        </div>
        {button && (
          <button type="button" onClick={button.onClick} className={cn(small, "border bg-background shadow-xs hover:bg-muted")}>
            {button.label}
          </button>
        )}
      </li>
    )
  }

  const heading = pickedAgent?.name ?? pickedPlace?.work.title ?? (showUnchecked ? "Not checked" : null)
  const held = pickedAgent ? [...at(pickedAgent.id, "working"), ...at(pickedAgent.id, "waiting"), ...at(pickedAgent.id, "moving")] : []
  const agentJams = pickedAgent ? jams.filter((jam) => jam.agent.id === pickedAgent.id) : []

  return (
    <section
      aria-label={title}
      data-slot="agent-map"
      data-live={live}
      className={cn("relative rounded-2xl border bg-card text-sm text-card-foreground shadow-xs", className)}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        if (event.key === "Escape") setPicked(null)
      }}
      {...props}
    >
      <header className="flex min-h-13 flex-wrap items-center gap-x-3 gap-y-1.5 border-b py-2 pr-2.5 pl-4.5">
        <div className="mr-auto min-w-0">
          <div className="font-semibold">{title}</div>
          <div role="status" className="text-xs/4.5 text-muted-foreground tabular-nums">
            {open.length} in progress, {finished} finished
            {jams.length > 0 && <span className="text-attention">, stuck in {jams.length === 1 ? "1 place" : `${jams.length} places`}</span>}
          </div>
        </div>
        {unchecked.length > 0 && (
          <button
            type="button"
            aria-pressed={showUnchecked}
            onClick={() => togglePick({ type: "unchecked" })}
            className={cn(small, "bg-attention-soft text-attention tabular-nums", showUnchecked && "inset-ring-1 inset-ring-attention/50")}
          >
            {unchecked.length} not checked
          </button>
        )}
      </header>

      {!live && (
        <p role="status" className={cn("border-b px-4.5 py-2 text-[0.8125rem]/5", flagged)}>
          No news for {formatSince(clock, now)}. This is how it was then, not how it is now.
        </p>
      )}

      <div className="px-4.5 py-6">
        <div ref={ref} className="relative" style={{ height: layout.height }}>
          <svg aria-hidden width={layout.width} height={layout.height} className="absolute inset-0 overflow-visible" fill="none">
            {routes.map((route) => {
              const key = routeKey(route)
              const path = layout.lines.get(key)
              if (!path) return null
              const lit = litLines.has(key)
              const passes = work.flatMap((item) =>
                item.hops.flatMap((hop, index) => (hop.from === route.from && hop.to === route.to ? [hopKey(item, index)] : []))
              )
              const fresh = passes.some((pass) => !before.has(pass))
              return (
                <g
                  key={key}
                  data-slot="agent-map-line"
                  data-used={route.used}
                  className={cn("transition-opacity duration-300 motion-reduce:transition-none", litAgents && !lit && "opacity-35")}
                >
                  <path
                    d={path.d}
                    strokeWidth={1.5}
                    strokeDasharray={route.used ? undefined : "2 5"}
                    strokeLinecap="round"
                    className={cn("transition-[stroke] duration-300 motion-reduce:transition-none", lit ? "stroke-foreground" : "stroke-muted-foreground/40")}
                  />
                  <path
                    d="M-5 -4L0 0L-5 4"
                    transform={`translate(${path.end.join(" ")}) rotate(${path.angle})`}
                    strokeWidth={1.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className={lit ? "stroke-foreground" : "stroke-muted-foreground/70"}
                  />
                  {/* Draws itself behind the work that just went this way, then fades. */}
                  {fresh && live && (
                    <path
                      key={passes.length}
                      d={path.d}
                      pathLength={1}
                      strokeDasharray="1 2"
                      strokeWidth={1.75}
                      className="stroke-foreground opacity-0 transition-[stroke-dashoffset,opacity] delay-[0s,1.5s] duration-[1.4s,0.9s] ease-in-out [stroke-dashoffset:0] motion-reduce:hidden starting:opacity-100 starting:[stroke-dashoffset:1.05]"
                    />
                  )}
                </g>
              )
            })}
          </svg>

          <ul aria-label="Agents">
            {agents.map((agent) => {
              const box = layout.boxes.get(agent.id)!
              const { text, alert, busy } = describe(agent)
              const working = at(agent.id, "working")
              // Work that came in from outside has no line to wait on.
              const inside = [...working, ...(queues.get(JSON.stringify([null, agent.id])) ?? [])]
              const active = pickedAgent?.id === agent.id
              return (
                <li
                  key={agent.id}
                  className={cn(
                    "absolute top-0 left-0 transition-[translate,opacity] duration-500 motion-reduce:transition-none",
                    litAgents && !litAgents.has(agent.id) && "opacity-40"
                  )}
                  style={{ width: box.width, height: box.height, translate: `${box.x}px ${box.y}px` }}
                >
                  <button
                    type="button"
                    data-slot="agent-map-agent"
                    data-alert={alert}
                    aria-pressed={active}
                    aria-controls={panelId}
                    onClick={() => togglePick({ type: "agent", id: agent.id })}
                    className={cn(
                      "flex size-full flex-col justify-center border bg-card px-3 text-left transition-[box-shadow,border-color,background-color] duration-300 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none",
                      agent.person ? "rounded-[1.875rem] px-5" : "rounded-xl",
                      busy && live && "shadow-lift",
                      gone.includes(agent.id) && "border-dashed",
                      alert && "border-attention/60",
                      active && "border-foreground"
                    )}
                  >
                    <span className="flex w-full items-center gap-1.5">
                      <span className="min-w-0 flex-1 truncate font-medium">{agent.name}</span>
                      <span aria-hidden className="flex shrink-0 -space-x-1.5">
                        {inside.slice(0, 3).map((place) => (
                          <span
                            key={hopKey(place.work, place.work.hops.length)}
                            className={cn(
                              "transition-[opacity,scale] duration-300 motion-reduce:transition-none",
                              !before.has(hopKey(place.work, place.work.hops.length - 1)) && "delay-[1.2s] starting:scale-50 starting:opacity-0"
                            )}
                          >
                            <Parcel
                              unchecked={(place.work.unchecked?.length ?? 0) > 0}
                              className={cn("size-3.5 ring-2 ring-card", !isLit(place) && "opacity-25")}
                            />
                          </span>
                        ))}
                      </span>
                    </span>
                    <span className={cn("block w-full truncate text-xs/4.5", alert ? "font-medium text-attention" : "text-muted-foreground")}>
                      <span
                        className={cn(
                          busy &&
                            live &&
                            "animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none"
                        )}
                      >
                        {text}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>

          {/* The lists below the map say the same in words. These are a shortcut for the mouse. */}
          <div aria-hidden>
            {open.map((place) => {
              const path = line(place)
              if (!path) return null
              const key = hopKey(place.work, place.work.hops.length - 1)
              const queue = queues.get(JSON.stringify([place.hop.from, place.hop.to])) ?? []
              const spot = queue.indexOf(place)
              const entered = place.state === "working"
              // The end of a long queue would run into the agent it came from. The count is in the agent's own text.
              const fits = 18 + spot * QUEUE_STEP < path.length - 8
              const distance = entered ? "100%" : place.state === "moving" ? "50%" : `calc(100% - ${18 + spot * QUEUE_STEP}px)`
              return (
                <span
                  key={key}
                  data-slot="agent-map-work"
                  data-state={place.state}
                  title={place.work.title}
                  onClick={() => togglePick({ type: "work", id: place.work.id })}
                  className={cn(
                    "absolute top-0 left-0 cursor-pointer transition-[offset-distance,opacity] duration-[1.4s,0.3s] ease-in-out [offset-rotate:0deg] before:absolute before:-inset-1 motion-reduce:transition-none",
                    entered && "pointer-events-none opacity-0 delay-[0s,1.15s]",
                    !entered && (!fits || !isLit(place)) && "opacity-20",
                    !entered && !fits && "pointer-events-none opacity-0",
                    !before.has(key) && "starting:opacity-100 starting:[offset-distance:0%]"
                  )}
                  style={{ offsetPath: `path("${path.d}")`, offsetDistance: distance }}
                >
                  <Parcel
                    unchecked={(place.work.unchecked?.length ?? 0) > 0}
                    lost={place.stuck?.type === "lost"}
                    className="ring-3 ring-card"
                  />
                </span>
              )
            })}
          </div>
        </div>
      </div>

      <div id={panelId} data-slot="agent-map-details" className="border-t px-4.5 py-3.5 wrap-anywhere">
        {isPicked ? (
          <div key={JSON.stringify(picked)} className="animate-agent-in motion-reduce:animate-none">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1 pt-1">
                <div className="font-semibold wrap-anywhere">{heading}</div>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setPicked(null)}
                className={cn(small, "-mr-2 w-8 justify-center px-0 text-muted-foreground hover:bg-muted hover:text-foreground")}
              >
                <X aria-hidden />
              </button>
            </div>
            {pickedAgent && (
              <>
                {agentJams.length > 0
                  ? agentJams.map((jam) => (
                      <p key={jam.reason.type} className={cn("text-[0.8125rem]/5", flagged)}>
                        {explain(jam, nameOf, clock)}
                      </p>
                    ))
                  : (pickedAgent.note || pickedAgent.now) && (
                      <p className="text-[0.8125rem]/5 text-muted-foreground">{pickedAgent.note ?? pickedAgent.now}</p>
                    )}
                {held.length > 0 ? (
                  <ul aria-label={`Work at ${pickedAgent.name}`} className="mt-1.5">
                    {held.map(workRow)}
                  </ul>
                ) : (
                  <p className="text-[0.8125rem]/5 text-muted-foreground">No work here right now.</p>
                )}
              </>
            )}
            {pickedPlace && (
              <div className="space-y-1.5 text-[0.8125rem]/5">
                <p className={pickedPlace.stuck ? "text-attention" : "text-muted-foreground"}>{stateText(pickedPlace)}</p>
                {doubts(pickedPlace)}
                <ol aria-label="Where it went" className="flex flex-wrap items-center gap-x-1.5 gap-y-1 pt-0.5">
                  {journey.map((hop, index) => (
                    <React.Fragment key={index}>
                      {index === 0 && hop.from !== undefined && <li className="font-medium">{names.get(hop.from) ?? hop.from}</li>}
                      <li className="flex items-center gap-1.5">
                        {(index > 0 || hop.from !== undefined) && <ArrowRight aria-hidden className="size-3.5 stroke-[1.75] text-muted-foreground" />}
                        <span className={cn(hop.arrivedAt === undefined && hop.startedAt === undefined ? "text-attention" : "font-medium")}>
                          {names.get(hop.to) ?? hop.to}
                          {hop.arrivedAt === undefined && hop.startedAt === undefined && " (not confirmed)"}
                        </span>
                      </li>
                    </React.Fragment>
                  ))}
                </ol>
              </div>
            )}
            {showUnchecked && <ul className="mt-1.5">{unchecked.map(workRow)}</ul>}
          </div>
        ) : jams.length > 0 ? (
          <ul aria-label="Where work is stuck" className="divide-y">
            {jams.map(jamRow)}
          </ul>
        ) : (
          <p className="text-[0.8125rem]/5 text-muted-foreground">
            {live ? "Nothing is stuck." : "Nothing was stuck."}{" "}
            {latest && `Last handover: “${latest.item.title}” from ${nameOf(latest.hop.from!)} to ${nameOf(latest.hop.to)}.`}
          </p>
        )}
      </div>
    </section>
  )
}
