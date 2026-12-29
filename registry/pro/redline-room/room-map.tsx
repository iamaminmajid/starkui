"use client"

import * as React from "react"

import type { Hit, Position, ReadClause, ReadRoom } from "@/registry/pro/redline-room/contract"
import { focusRing, Mark } from "@/registry/pro/redline-room/parts"
import { cn } from "@/lib/utils"

export type RoomMapProps = {
  read: ReadRoom
  selected: string | null
  /** What the wording on the table would reach. */
  hits: Hit[]
  /** Changes when the ripple should run again. */
  wave: string
  /** Agents at work, by clause id. */
  working: Map<string, { yours: boolean }>
  onSelect: (id: string) => void
  stateText: (clause: ReadClause) => string
}

const arcRoom = 76
/** How long the light takes from one clause to the next, in milliseconds. */
const step = 420

const hatch = "border border-foreground/60 bg-[repeating-linear-gradient(135deg,transparent_0_3px,color-mix(in_oklab,var(--foreground)_45%,transparent)_3px_4.5px)]"

function laneOf(position: Position | undefined, clause: ReadClause, own: boolean, hit?: Hit) {
  if (own && clause.state === "yours") return "bg-attention"
  if (hit) return hit.depth === 1 ? "bg-attention/75" : "bg-attention/30"
  if (clause.state === "agreed") return "bg-foreground/18"
  if (!position) return "border border-dashed border-foreground/40"
  return position.person ? "bg-foreground" : hatch
}

/** The whole contract as one line. Every clause has a half for each side, and the halves close when both agree. */
export function RoomMap({ read, selected, hits, wave, working, onSelect, stateText }: RoomMapProps) {
  const box = React.useRef<HTMLDivElement>(null)
  const [width, setWidth] = React.useState(0)
  React.useLayoutEffect(() => {
    const element = box.current
    if (!element) return
    const update = () => setWidth(element.clientWidth)
    update()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(update)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const { clauses } = read
  const place = new Map(clauses.map((item, index) => [item.clause.id, index]))
  const hitById = new Map(hits.map((hit) => [hit.id, hit]))
  const at = (id: string) => ((place.get(id)! + 0.5) * width) / clauses.length
  const arc = (from: string, to: string) => {
    const span = Math.abs(place.get(from)! - place.get(to)!)
    const height = 10 + (arcRoom - 14) * Math.sqrt(span / Math.max(1, clauses.length - 1))
    const top = arcRoom - (height * 4) / 3
    return `M${at(from)} ${arcRoom}C${at(from)} ${top} ${at(to)} ${top} ${at(to)} ${arcRoom}`
  }
  // Two clauses can be tied together more than once. One line is enough.
  const pairs = [...new Map(read.links.map((link) => [`${link.to}>${link.from}`, link])).values()]
  const lit = hits.flatMap((hit) => [...new Map(hit.links.map((link) => [link.to, link])).values()].map((link) => ({ link, depth: hit.depth })))

  return (
    <div className="flex">
      <div aria-hidden className="hidden w-32 shrink-0 flex-col pr-4 text-right text-xs font-medium md:flex" style={{ paddingTop: arcRoom }}>
        <span className="flex h-7 items-center justify-end truncate">{read.theirSide.name}</span>
        <span className="flex h-7 items-center justify-end">You</span>
      </div>
      <div ref={box} className="relative min-w-0 flex-1">
        <svg aria-hidden className="pointer-events-none absolute inset-x-0 top-0 overflow-visible" width={width} height={arcRoom} style={{ position: "absolute" }}>
          {width > 0 && (
            <>
              {pairs.map((link) => {
                const near = selected === link.to || selected === link.from
                return (
                  <path
                    key={`${link.to}>${link.from}`}
                    d={arc(link.to, link.from)}
                    fill="none"
                    className={cn("transition-[stroke,opacity] duration-300 motion-reduce:transition-none", near ? "stroke-foreground/45" : "stroke-foreground/13", hits.length > 0 && !near && "opacity-60")}
                    strokeDasharray={link.noticed && !link.noticed.check ? "3 4" : undefined}
                  />
                )
              })}
              <g key={wave}>
                {lit.map(({ link, depth }) => {
                  const unchecked = link.noticed && !link.noticed.check
                  return (
                    <path
                      key={`${link.to}>${link.from}`}
                      data-slot="redline-room-lit"
                      d={arc(link.to, link.from)}
                      fill="none"
                      strokeWidth={depth === 1 ? 2 : 1.25}
                      strokeLinecap="round"
                      pathLength={unchecked ? undefined : 100}
                      strokeDasharray={unchecked ? "3 5" : 100}
                      className={cn("stroke-attention motion-reduce:animate-none", depth > 1 && "opacity-50", unchecked ? "animate-agent-fork" : "animate-agent-countdown")}
                      style={unchecked ? undefined : { animationDuration: `${step}ms`, animationDelay: `${(depth - 1) * step}ms`, animationFillMode: "both", animationTimingFunction: "ease-out" }}
                    />
                  )
                })}
              </g>
            </>
          )}
        </svg>
        <ol className="flex" style={{ paddingTop: arcRoom }}>
          {clauses.map((item) => {
            const { clause, state, yours, theirs } = item
            const hit = hitById.get(clause.id)
            const agent = working.get(clause.id)
            const apart = hit ? 6 : state === "agreed" ? 0 : yours && theirs && yours.text === theirs.text ? 3 : 8
            const delay = { transitionDelay: hit ? `${hit.depth * step - 80}ms` : "0ms" }
            const lane = "w-full transition-[background-color,height,border-color] duration-300 motion-reduce:transition-none"
            return (
              <li key={clause.id} className="min-w-0 flex-1">
                <button
                  type="button"
                  aria-label={`${clause.number} ${clause.title}. ${stateText(item)}.${hit ? (hit.depth === 1 ? " Hangs on this change." : " May have to follow.") : ""}`}
                  aria-current={selected === clause.id ? "true" : undefined}
                  title={`${clause.number} ${clause.title}`}
                  onClick={() => onSelect(clause.id)}
                  className={cn("group flex w-full flex-col items-stretch rounded-md px-px pb-1 sm:px-0.5", focusRing)}
                >
                  <span className="flex h-14 flex-col justify-center transition-transform group-hover:-translate-y-0.5 motion-reduce:transition-none">
                    <span className={cn(lane, "rounded-t-sm", laneOf(theirs, item, false, hit), apart > 0 && "rounded-b-[2px]")} style={{ ...delay, height: 24 - apart / 2 }} />
                    <span className="shrink-0 transition-[height] duration-300 motion-reduce:transition-none" style={{ ...delay, height: apart }} />
                    <span className={cn(lane, "rounded-b-sm", laneOf(yours, item, true, hit), apart > 0 && "rounded-t-[2px]")} style={{ ...delay, height: 24 - apart / 2 }} />
                  </span>
                  <span className={cn("mx-auto grid h-5 min-w-5 place-items-center rounded-full px-1 text-xs tabular-nums", selected === clause.id ? "bg-foreground font-semibold text-background" : "text-muted-foreground group-hover:text-foreground")}>
                    {agent ? <Mark kind="agent" yours={agent.yours} className="animate-pulse motion-reduce:animate-none" /> : clause.number}
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
      </div>
    </div>
  )
}
