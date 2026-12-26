import { useEffect, useMemo, useState } from "react"

import { CompareAttempts, type ComparedAttempt } from "@/registry/default/components/compare-attempts"
import type { Measure } from "@/registry/default/lib/attempts"
import { cn } from "@/lib/utils"

type Stop = { name: string; x: number; y: number; before: number }

/** Times are minutes after midnight. Positions are on a map of 100 by 75, where 1 is 0.8 km. */
const depot = { x: 50, y: 40 }
const stops: Stop[] = [
  { name: "Café Lindgren", x: 14, y: 16, before: 11 * 60 },
  { name: "Osei Interiors", x: 84, y: 58, before: 12 * 60 },
  { name: "Hotel Norra", x: 30, y: 60, before: 15 * 60 },
  { name: "Bakery Falk", x: 88, y: 14, before: 9 * 60 + 30 },
  { name: "Studio Berg", x: 60, y: 64, before: 16 * 60 },
  { name: "Villa Strand", x: 10, y: 48, before: 13 * 60 },
  { name: "Tandem Office", x: 68, y: 20, before: 10 * 60 },
  { name: "Ryd School", x: 36, y: 11, before: 14 * 60 },
  { name: "Nyholm Clinic", x: 90, y: 38, before: 10 * 60 + 45 },
  { name: "Brandt & Co", x: 22, y: 34, before: 16 * 60 },
]
const start = 8 * 60
const minutesPerStop = 14
const kmPerHour = 38

/** Stop numbers in order. `depot` splits the work between two vans. */
type Route = (number | "depot")[]
type Leg = { key: string; from: { x: number; y: number }; to: { x: number; y: number } }

function drive(route: Route) {
  const legs: Leg[] = []
  const arrivals: { stop: Stop; at: number; van: number }[] = []
  let km = 0
  let longest = 0
  let worked = 0
  const vans = route.join().split("depot").map((part) => part.split(",").filter(Boolean).map(Number))
  vans.forEach((order, van) => {
    let at = start
    let from = depot
    let last = "d"
    for (const index of [...order, null]) {
      const stop = index === null ? null : stops[index]!
      const to = stop ?? depot
      const name = index === null ? "d" : String(index)
      const distance = Math.hypot(to.x - from.x, to.y - from.y) * 0.8
      km += distance
      at += (distance / kmPerHour) * 60
      // A line keeps its key when the direction flips, so only new lines fade in.
      const key = `${van}:${[last, name].sort().join("-")}`
      if (last !== name && !legs.some((leg) => leg.key === key)) legs.push({ key, from, to })
      if (stop) {
        arrivals.push({ stop, at, van })
        at += minutesPerStop
      }
      from = to
      last = name
    }
    longest = Math.max(longest, at - start)
    worked += at - start
  })
  const late = arrivals.filter(({ stop, at }) => at > stop.before)
  const lateMinutes = late.reduce((sum, { stop, at }) => sum + at - stop.before, 0)
  return { legs, arrivals, km, longest, worked, late: late.length, lateMinutes }
}
type Drive = ReturnType<typeof drive>

/** Adds the stops one by one, then keeps the best small change until nothing helps. Returns every step on the way. */
function plan(first: Route, score: (result: Drive) => number) {
  const frames = first.map((_, index) => first.slice(0, index + 1))
  let route = first
  for (;;) {
    let best = route
    let bestScore = score(drive(route)) - 0.01
    for (let from = 0; from < route.length; from++) {
      for (let to = 0; to < route.length; to++) {
        const moved = route.toSpliced(from, 1).toSpliced(to, 0, route[from]!)
        const flipped = from < to ? [...route.slice(0, from), ...route.slice(from, to + 1).reverse(), ...route.slice(to + 1)] : moved
        for (const next of [moved, flipped]) {
          const nextScore = score(drive(next))
          if (nextScore < bestScore) [best, bestScore] = [next, nextScore]
        }
      }
    }
    if (best === route) return frames
    route = best
    frames.push(route)
  }
}

const booked = stops.map((_, index) => index)
const ways = [
  {
    id: "shortest",
    name: "Shortest route",
    approach: "One van, as few kilometres as possible.",
    frames: plan(booked, (result) => result.km),
    pace: 420,
    unchecked: ["Van height for the low bridge near Ryd School"],
    vanCost: 0,
  },
  {
    id: "promises",
    name: "Promised times first",
    approach: "One van, in the order that keeps the most promises.",
    frames: plan(booked, (result) => result.late * 40 + result.km),
    pace: 620,
    unchecked: [],
    vanCost: 0,
  },
  {
    id: "two",
    name: "Two vans",
    approach: "Splits the stops between two drivers.",
    frames: plan([...booked.slice(0, 5), "depot", ...booked.slice(5)], (result) => result.lateMinutes * 100 + result.longest + result.km),
    pace: 760,
    unchecked: ["Whether a second van is free on Monday"],
    vanCost: 95,
  },
]
/** One turn longer than the frames, because the last one is checked before it counts as finished. */
const turns = ways.map((way) => way.frames.length + 1)

const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(Math.floor(minutes % 60)).padStart(2, "0")}`
const measures: Measure[] = [
  { id: "late", label: "Late deliveries", better: "less", format: (value) => String(value) },
  { id: "km", label: "Driving", better: "less", format: (value) => `${value} km` },
  {
    id: "shift",
    label: "Longest shift",
    better: "less",
    limit: 8 * 60,
    format: (value) => [value >= 60 && `${Math.floor(value / 60)} hr`, (value % 60 > 0 || value === 0) && `${value % 60} min`].filter(Boolean).join(" "),
  },
  { id: "cost", label: "Cost", better: "less", format: (value) => `€${value}` },
]

function RouteMap({ result }: { result: Drive }) {
  const placed = new Map(result.arrivals.map((arrival) => [arrival.stop, arrival]))
  return (
    <svg viewBox="0 0 100 75" className="absolute inset-0 size-full" fill="none" role="img" aria-label="Map of the route">
      <g className="stroke-foreground/7" strokeWidth="1.2">
        <path d="M-2 26H102M-2 53H102M24 -2V77M75 -2V77M50 -2V77" />
      </g>
      <path d="M-4 8C20 26 34 20 46 28S74 48 104 46" className="stroke-foreground/7" strokeWidth="6" />
      {result.legs.map(({ key, from, to }) => (
        <path
          key={key}
          d={`M${from.x} ${from.y}L${to.x} ${to.y}`}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeDasharray={key.startsWith("1") ? "0.5 2.8" : undefined}
          className="animate-agent-in stroke-foreground motion-reduce:animate-none"
        />
      ))}
      {stops.map((stop) => {
        const arrival = placed.get(stop)
        const late = arrival && arrival.at > stop.before
        return (
          <circle
            key={stop.name}
            cx={stop.x}
            cy={stop.y}
            r={arrival ? 2.6 : 1.8}
            strokeWidth="1.5"
            className={cn(
              "transition-[fill,r] duration-300",
              !arrival ? "fill-foreground/20" : late ? "fill-background stroke-foreground dark:fill-card" : "fill-foreground"
            )}
          />
        )
      })}
      <rect x={depot.x - 3.5} y={depot.y - 3.5} width="7" height="7" rx="1.8" className="fill-foreground stroke-background dark:stroke-card" strokeWidth="1.5" />
    </svg>
  )
}

function StopList({ result }: { result: Drive }) {
  const vans = [...new Set(result.arrivals.map((arrival) => arrival.van))]
  return (
    <div className={cn("grid gap-x-8 gap-y-3", vans.length > 1 && "@lg:grid-cols-2")}>
      {vans.map((van) => (
        <ol key={van}>
          {vans.length > 1 && <li className="text-xs/5 font-medium text-muted-foreground">Van {van + 1}</li>}
          {result.arrivals
            .filter((arrival) => arrival.van === van)
            .map(({ stop, at }) => (
              <li key={stop.name} className="flex gap-3 border-b py-1.5 last:border-b-0">
                <span className="w-9 shrink-0">{clock(at)}</span>
                <span className="min-w-0 flex-1 font-medium">{stop.name}</span>
                <span className={at > stop.before ? "font-medium" : "text-muted-foreground"}>
                  {at > stop.before ? `Late, promised by ${clock(stop.before)}` : `By ${clock(stop.before)}`}
                </span>
              </li>
            ))}
        </ol>
      ))}
    </div>
  )
}

/** Plans the route three ways at once, for real: the lines and numbers come from the plan at that moment. */
export function AttemptsDemo({ instant = false, className }: { instant?: boolean; className?: string }) {
  const [turn, setTurn] = useState(() => ways.map((_, index) => (instant ? turns[index]! : 1)))
  const [stopped, setStopped] = useState<string[]>([])
  const [picked, setPicked] = useState<string | null>(null)

  useEffect(() => {
    if (instant) return
    const timers = ways.flatMap((way, index) =>
      stopped.includes(way.id)
        ? []
        : [setInterval(() => setTurn((all) => (all[index]! < turns[index]! ? all.with(index, all[index]! + 1) : all)), way.pace)]
    )
    return () => timers.forEach(clearInterval)
  }, [instant, stopped])

  const attempts = useMemo(
    () =>
      ways.map((way, index): ComparedAttempt => {
        const at = turn[index]!
        const done = at === turns[index]
        const result = drive(way.frames[Math.min(at, way.frames.length) - 1]!)
        const placing = result.arrivals.length < stops.length
        return {
          id: way.id,
          name: way.name,
          approach: way.approach,
          status: done ? "done" : stopped.includes(way.id) ? "stopped" : "working",
          now: placing ? `Placing stop ${result.arrivals.length} of ${stops.length}` : at > way.frames.length - 1 ? "Checking the times" : "Swapping stops",
          values: {
            late: { value: result.late },
            km: { value: Math.round(result.km) },
            shift: { value: Math.round(result.longest / 5) * 5 },
            cost: { value: Math.round(result.km * 0.55 + (result.worked / 60) * 28 + way.vanCost), checked: way.vanCost === 0 },
          },
          unchecked: way.unchecked,
          preview: <RouteMap result={result} />,
          detail: done ? <StopList result={result} /> : undefined,
        }
      }),
    [turn, stopped]
  )

  const stop = (ids: string[]) => setStopped((all) => [...new Set([...all, ...ids])])

  return (
    <div className={className}>
      <CompareAttempts
        task="Plan Monday’s route for 10 deliveries"
        attempts={attempts}
        measures={measures}
        pickedId={picked}
        onPick={(id) => {
          setPicked(id)
          if (id) stop(attempts.filter((attempt) => attempt.status === "working").map((attempt) => attempt.id))
        }}
        onStop={(id) => stop([id])}
      />
      <p className="mt-3 text-center text-xs/5 text-muted-foreground">
        On the maps, a ring is a delivery that comes late. A dotted line is the second van.
      </p>
    </div>
  )
}
