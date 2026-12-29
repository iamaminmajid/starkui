"use client"

import * as React from "react"

import type { Column, FutureStep } from "@/registry/pro/two-futures/two-futures-lib"
import { useSprings } from "@/registry/pro/two-futures/use-springs"
import { cn } from "@/lib/utils"

export type Side = "left" | "right"
type Point = { x: number; y: number }

/** How far a step has to be pulled before it comes loose. */
const loose = 46

const curve = (points: Point[]) =>
  points
    .map(({ x, y }, index) => {
      const before = points[index - 1]
      if (!before) return `M${x} ${y}`
      const middle = (before.x + x) / 2
      return `C${middle} ${before.y} ${middle} ${y} ${x} ${y}`
    })
    .join("")

function useWidth(ref: React.RefObject<HTMLElement | null>) {
  const [width, setWidth] = React.useState(960)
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

export type FuturesMapProps = {
  columns: Column[]
  /** False while there is only one future to show. */
  forked: boolean
  names: { left: string; right: string }
  /** How different the results are, from 0 to 1. Null while there is nothing to compare. */
  resultDistance: number | null
  /** How far each future got, counted in columns. */
  heads: { left: number; right: number }
  moving: boolean
  /** The columns the stage below shows. The number of columns stands for the result. */
  shown: { left: number; right: number }
  /** Ids of the steps that lead to the chosen difference. */
  path: string[] | null
  /** The new future is only being written. */
  draft: boolean
  /** Unchanged reruns, drawn as loose threads of the future they started from. */
  threads: { side: Side; from: number; done: number; wanted: number; running: boolean } | null
  onSelect: (column: number) => void
  /** Whose steps can be pulled out. */
  pullable: { left: boolean; right: boolean }
  onPull: (side: Side, step: FutureStep) => void
}

/** Two futures as two strings. The further they are apart, the more that step differs. */
export function FuturesMap({ columns, forked, names, resultDistance, heads, moving, shown, path, draft, threads, pullable, onSelect, onPull }: FuturesMapProps) {
  const scroller = React.useRef<HTMLDivElement>(null)
  const clip = React.useId()
  const width = useWidth(scroller)
  const [pull, setPull] = React.useState<{ side: Side; column: number; by: number } | null>(null)
  const start = React.useRef<{ y: number; moved: boolean } | null>(null)

  const count = columns.length + 1
  const step = Math.max(34, width / count)
  const compact = step < 84
  const height = compact ? 172 : 280
  const middle = height / 2
  const x = (column: number) => (column + 0.5) * step

  let held = 0.5
  const half = [...columns.map((column) => ({ shared: column.shared, distance: column.distance })), { shared: !forked, distance: resultDistance }].map(({ shared, distance }) => {
    if (shared || !forked) return 0
    held = draft ? 1 : (distance ?? held)
    return compact ? 11 + held * 52 : 13 + held * 66
  })

  const targets = new Map<string, number>()
  half.forEach((by, column) => {
    for (const side of ["left", "right"] as const) {
      const base = middle + (side === "left" ? -by : by)
      const near = pull && (pull.side === side || by === 0) ? pull.by * Math.exp(-((column - pull.column) ** 2) / 1.1) : 0
      targets.set(`${compact}${side}${column}`, base + near)
    }
  })
  const spring = useSprings(targets, () => middle, pull !== null)
  const y = (side: Side, column: number) => spring(`${compact}${side}${column}`)
  const line = (side: Side, move = (point: Point, _column: number) => point) =>
    curve([{ x: 0, y: middle }, ...Array.from({ length: count }, (_, column) => move({ x: x(column), y: y(side, column) }, column))])

  const sides: Side[] = forked ? ["left", "right"] : ["left"]
  const ready = pull !== null && Math.abs(pull.by) >= loose
  const farthest = Math.max(heads.left, heads.right)

  // On a phone the map can be wider than the screen, so it follows what is happening.
  React.useEffect(() => {
    const element = scroller.current
    if (element && moving && element.scrollWidth > element.clientWidth) element.scrollLeft = (farthest + 0.5) * step - element.clientWidth / 2
  }, [moving, farthest, step])

  const node = (side: Side, column: number) => {
    const entry = columns[column]!
    const own = entry[side]
    if (!own || (side === "right" && !forked)) return null
    // Both futures share the steps before the fork, so they appear once.
    if (entry.shared && side === "right") return null
    const reached = heads[side] >= column
    const differs = forked && !entry.shared && entry.distance !== 0
    const lit = path?.includes(own.id) && (side === "right" || entry.shared)
    const can = pullable[side] && (own.fields?.length ?? 0) > 0 && reached && own.status !== "running"
    const pulled = pull?.column === column && pull.side === side
    const chosen = shown[side] === column
    const above = side === "left" && !entry.shared
    const state = own.status === "held" ? ", held back" : own.status === "failed" ? ", failed" : ""
    return (
      <button
        key={`${side}${entry.id}`}
        type="button"
        aria-pressed={chosen}
        aria-label={`${own.label}, step ${column + 1}${entry.shared || !forked ? "" : `, ${names[side]}`}${state}${own.unchecked ? ", not checked" : ""}${!entry.shared && forked && entry.left && entry.right && entry.distance === 0 ? ", same in both" : ""}`}
        data-pullable={can || undefined}
        className={cn(
          "group absolute top-0 left-0 grid touch-pan-x place-items-center rounded-lg outline-none select-none",
          can ? (pulled ? "cursor-grabbing" : "cursor-grab") : "cursor-pointer",
          pulled && "z-10"
        )}
        style={{ width: Math.min(step, 44), height: 36, transform: `translate(${x(column) - Math.min(step, 44) / 2}px, ${y(side, column) - 18}px)` }}
        onPointerDown={(event) => {
          if (!can || event.button !== 0) return
          event.currentTarget.setPointerCapture?.(event.pointerId)
          start.current = { y: event.clientY, moved: false }
        }}
        onPointerMove={(event) => {
          if (!start.current) return
          const by = event.clientY - start.current.y
          if (!start.current.moved && Math.abs(by) < 5) return
          start.current.moved = true
          const room = middle - 14
          setPull({ side, column, by: Math.sign(by) * room * (1 - Math.exp(-Math.abs(by) / room)) })
        }}
        onPointerUp={() => {
          if (ready && pulled) onPull(side, own)
          setPull(null)
          // The click that follows a drag must not count as a click.
          const from = start.current
          setTimeout(() => start.current === from && (start.current = null))
        }}
        onPointerCancel={() => {
          start.current = null
          setPull(null)
        }}
        onClick={() => {
          if (!start.current?.moved) onSelect(column)
        }}
      >
        <span
          aria-hidden
          className={cn(
            "grid size-3 place-items-center rounded-full border-2 bg-background transition-[scale,background-color,border-color,box-shadow] duration-200 group-focus-visible:ring-2 group-focus-visible:ring-ring group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-background motion-reduce:transition-none",
            reached ? (side === "left" && forked && !entry.shared ? "border-muted-foreground" : "border-foreground") : "border-border",
            reached && differs && side === "right" && "bg-foreground",
            reached && differs && side === "left" && "bg-muted-foreground",
            own.status === "held" && "rounded-[3px] border-dashed bg-background",
            own.unchecked && reached && "border-attention",
            own.unchecked && reached && differs && side === "right" && "bg-attention",
            can && "group-hover:scale-140",
            lit && "scale-140",
            chosen && "scale-140 shadow-[0_0_0_4px_var(--background),0_0_0_5.5px_var(--foreground)]",
            pulled && "scale-190"
          )}
        />
        {!compact && (
          <span
            className={cn(
              "pointer-events-none absolute text-center text-xs/4 transition-colors",
              above ? "bottom-full mb-0.5" : "top-full mt-0.5",
              chosen || lit ? "font-medium text-foreground" : reached ? "text-muted-foreground" : "text-muted-foreground/50"
            )}
            style={{ width: step - 10 }}
          >
            <span className="line-clamp-2">{own.label}</span>
            {own.status === "held" && reached && <span className="block text-foreground">Held back</span>}
          </span>
        )}
      </button>
    )
  }

  const result = (side: Side) => {
    if (side === "right" && !forked) return null
    const reached = heads[side] >= columns.length
    const chosen = shown[side] === columns.length
    return (
      <button
        key={`${side}result`}
        type="button"
        aria-pressed={chosen}
        aria-label={forked ? `Result, ${names[side]}` : "Result"}
        onClick={() => onSelect(columns.length)}
        className="group absolute top-0 left-0 grid cursor-pointer place-items-center outline-none"
        style={{ width: Math.min(step, 44), height: 36, transform: `translate(${x(columns.length) - Math.min(step, 44) / 2}px, ${y(side, columns.length) - 18}px)` }}
      >
        <span
          aria-hidden
          className={cn(
            "size-5 rounded-md border-2 bg-background transition-[background-color,border-color,box-shadow] duration-300 group-focus-visible:ring-2 group-focus-visible:ring-ring group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-background motion-reduce:transition-none",
            !reached ? "border-dashed border-muted-foreground/40" : side === "left" && forked ? "border-muted-foreground bg-muted-foreground" : "border-foreground bg-foreground",
            chosen && "shadow-[0_0_0_3px_var(--background),0_0_0_4.5px_var(--foreground)]"
          )}
        />
        {!compact && (
          <span className={cn("absolute text-xs/4", side === "left" && forked ? "bottom-full mb-0.5" : "top-full mt-0.5", chosen ? "font-medium" : "text-muted-foreground")}>Result</span>
        )}
      </button>
    )
  }

  const lastShared = columns.filter((column) => column.shared).length - 1

  return (
    <div ref={scroller} data-slot="futures-map" className="relative overflow-x-auto overflow-y-hidden [scrollbar-width:thin]">
      <div className="relative" style={{ width: step * count, height }}>
        <svg aria-hidden width={step * count} height={height} className="fill-none" style={{ position: "absolute", inset: 0 }}>
          <defs>
            {sides.map((side) => (
              <clipPath key={side} id={`${clip}${side}`}>
                <rect x="0" y="-50" width={x(heads[side])} height={height + 100} />
              </clipPath>
            ))}
          </defs>
          {/* A thin tie between the same step in both futures, wherever they differ. */}
          {forked &&
            columns.map((column, index) =>
              !column.shared && column.left && column.right && column.distance !== 0 && heads.left >= index && heads.right >= index ? (
                <path key={column.id} d={`M${x(index)} ${y("left", index) + 9}V${y("right", index) - 9}`} strokeDasharray="1 4" strokeLinecap="round" className="stroke-foreground/35" />
              ) : null
            )}
          {threads &&
            Array.from({ length: threads.wanted }, (_, thread) => {
              const off = (thread - (threads.wanted - 1) / 2) * 7 || 3
              return (
                <path
                  key={thread}
                  d={line(threads.side, (point, column) => ({ x: point.x, y: point.y + (column < threads.from ? 0 : off * Math.min(1, (column - threads.from + 1) / 2)) }))}
                  strokeDasharray={thread < threads.done ? undefined : "3 5"}
                  className={cn("stroke-foreground/25", thread >= threads.done && threads.running && "animate-agent-fork motion-reduce:animate-none")}
                />
              )
            })}
          {pull && <path d={`M${x(0)} ${middle}H${x(count - 1)}`} strokeDasharray="2 5" className={forked ? "stroke-transparent" : "stroke-foreground/30"} />}
          {sides.map((side) => (
            <g key={side}>
              <path d={line(side)} strokeWidth="1.5" strokeDasharray="3 5" className="stroke-foreground/25" />
              <path
                d={line(side)}
                strokeWidth={side === "right" || !forked ? 2.5 : 2}
                strokeLinecap="round"
                clipPath={`url(#${clip}${side})`}
                className={side === "left" && forked ? "stroke-muted-foreground/70" : "stroke-foreground"}
              />
            </g>
          ))}
          {/* The shared past is one string, however many futures it has. */}
          {forked && lastShared >= 0 && (
            <path d={curve([{ x: 0, y: middle }, ...Array.from({ length: lastShared + 1 }, (_, column) => ({ x: x(column), y: y("left", column) }))])} strokeWidth="2.5" strokeLinecap="round" className="stroke-foreground" />
          )}
          {moving &&
            sides.map((side) => {
              const at = heads[side]
              if (at >= columns.length) return null
              const [from, part] = [Math.max(0, Math.floor(at)), at - Math.floor(at)]
              const ease = part * part * (3 - 2 * part)
              const top = y(side, from) + (y(side, Math.min(count - 1, from + 1)) - y(side, from)) * ease
              return (
                <g key={side}>
                  <circle cx={x(at)} cy={top} r="9" className="animate-pulse fill-foreground/15 motion-reduce:animate-none" />
                  <circle cx={x(at)} cy={top} r="4" className={side === "left" ? "fill-muted-foreground" : "fill-foreground"} />
                </g>
              )
            })}
        </svg>
        {columns.map((_, column) => (
          <React.Fragment key={column}>{sides.map((side) => node(side, column))}</React.Fragment>
        ))}
        {sides.map(result)}
        {pull && (
          <div
            aria-hidden
            className="pointer-events-none absolute top-0 left-0 z-20 w-max rounded-md bg-primary px-2 py-1 text-xs font-medium text-primary-foreground"
            style={{
              transform: `translate(${Math.min(Math.max(x(pull.column) + 16, 4), step * count - 140)}px, ${y(pull.side, pull.column) - 13}px)`,
              opacity: ready ? 1 : 0.6,
            }}
          >
            {ready ? "Let go to change it" : "Pull further"}
          </div>
        )}
      </div>
    </div>
  )
}
