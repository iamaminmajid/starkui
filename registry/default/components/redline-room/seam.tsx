"use client"

import * as React from "react"

import type { ClauseLink, Hit, Position, ReadClause } from "@/registry/default/lib/redline-room/contract"
import { cn } from "@/lib/utils"

/** How long the light takes from one clause to the next, in milliseconds. */
export const STEP = 420

const hatch = "border border-foreground/60 bg-[repeating-linear-gradient(135deg,transparent_0_3px,color-mix(in_oklab,var(--foreground)_45%,transparent)_3px_4.5px)]"

function toneOf(position: Position | undefined, clause: ReadClause, own: boolean, hit?: Hit) {
  if (own && clause.state === "yours") return "bg-attention"
  if (hit) return hit.depth === 1 ? "bg-attention/75" : "bg-attention/30"
  if (clause.state === "agreed") return "bg-foreground/18"
  if (!position) return "border border-dashed border-foreground/40"
  return position.person ? "bg-foreground" : hatch
}

/** A bar for each side, theirs on the left. They close to one when both agree, and are hatched when only an agent said so. */
export function Seam({ clause, hit, slim, className }: { clause: ReadClause; hit?: Hit; slim?: boolean; className?: string }) {
  const { state, yours, theirs } = clause
  const together = yours && theirs && yours.text === theirs.text
  const gap = (hit ? 5 : state === "agreed" ? 0 : together ? 2 : 7) * (slim ? 0.45 : 1)
  const delay = { transitionDelay: hit ? `${hit.depth * STEP - 80}ms` : "0ms" }
  const bar = "min-w-0 flex-1 transition-[background-color,border-color] duration-300 motion-reduce:transition-none"
  return (
    <span aria-hidden data-slot="redline-room-seam" className={cn("flex transition-[column-gap] duration-500 ease-spring motion-reduce:transition-none", className)} style={{ ...delay, columnGap: gap }}>
      <span className={cn(bar, "rounded-l-[3px]", gap > 0 && "rounded-r-[1.5px]", toneOf(theirs, clause, false, hit))} style={delay} />
      <span className={cn(bar, "rounded-r-[3px]", gap > 0 && "rounded-l-[1.5px]", toneOf(yours, clause, true, hit))} style={delay} />
    </span>
  )
}

type Layout = { width: number; height: number; at: Map<string, number> }

/** Arcs down the side of the contract, from each clause to the ones that hang on it. */
export function Arcs({ list, links, hits, selected, wave }: {
  /** Holds the clauses. Each has `data-clause`, and `data-anchor` where its arcs should end. */
  list: React.RefObject<HTMLElement | null>
  links: ClauseLink[]
  hits: Hit[]
  selected: string | null
  /** Changes when the light should run again. */
  wave: string
}) {
  const svg = React.useRef<SVGSVGElement>(null)
  const [layout, setLayout] = React.useState<Layout>({ width: 0, height: 0, at: new Map() })

  const measure = React.useCallback(() => {
    const box = list.current?.getBoundingClientRect()
    if (!box || !list.current) return
    const at = new Map<string, number>()
    let width = 0
    for (const row of list.current.querySelectorAll<HTMLElement>("[data-clause]")) {
      const anchor = row.querySelector<HTMLElement>("[data-anchor]")?.getBoundingClientRect()
      if (!anchor) continue
      at.set(row.dataset.clause!, Math.round(anchor.top - box.top))
      width = Math.round(anchor.left - box.left)
    }
    const next = { width, height: Math.round(box.height), at }
    setLayout((now) => (now.width === next.width && now.height === next.height && now.at.size === at.size && [...at].every(([id, y]) => now.at.get(id) === y) ? now : next))
  }, [list])

  // Clauses get taller when they open or wrap, so this looks after every draw and whenever one changes its size.
  React.useLayoutEffect(measure)
  React.useEffect(() => {
    if (!list.current || typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(measure)
    observer.observe(list.current)
    for (const row of list.current.children) observer.observe(row)
    return () => observer.disconnect()
  }, [list, measure, links])

  const { width, height, at } = layout
  const places = [...at.values()]
  const reach = Math.max(1, Math.max(0, ...places) - Math.min(...(places.length ? places : [0])))
  const arc = (from: string, to: string) => {
    const [a, b] = [at.get(from)!, at.get(to)!]
    const bulge = 6 + (width - 10) * Math.sqrt(Math.abs(a - b) / reach)
    const x = width - (Math.min(bulge, width - 3) * 4) / 3
    return `M${width} ${a}C${x} ${a} ${x} ${b} ${width} ${b}`
  }
  const known = (link: ClauseLink) => at.has(link.to) && at.has(link.from)
  // Two clauses can be tied together more than once. One line is enough.
  const pairs = [...new Map(links.filter(known).map((link) => [`${link.to}>${link.from}`, link])).values()]
  const lit = hits.flatMap((hit) => [...new Map(hit.links.filter(known).map((link) => [link.to, link])).values()].map((link) => ({ link, depth: hit.depth })))

  return (
    // Out of the flow, whatever the page's styles say: its height is measured, so it must never add to it.
    <svg ref={svg} aria-hidden width={width} height={height} className="pointer-events-none overflow-visible" style={{ position: "absolute", top: 0, left: 0 }}>
      {width > 0 && (
        <>
          {pairs.map((link) => {
            const near = selected === link.to || selected === link.from
            return (
              <path
                key={`${link.to}>${link.from}`}
                d={arc(link.to, link.from)}
                fill="none"
                className={cn("transition-[stroke] duration-300 motion-reduce:transition-none", near ? "stroke-foreground/45" : "stroke-foreground/15")}
                strokeDasharray={link.noticed && !link.noticed.check ? "3 4" : undefined}
              />
            )
          })}
          <g key={wave}>
            {lit.map(({ link, depth }) => {
              const unchecked = link.noticed && !link.noticed.check
              const wait = `${(depth - 1) * STEP}ms`
              return (
                <g key={`${link.to}>${link.from}`} data-slot="redline-room-lit" className={cn(depth > 1 && "opacity-50")}>
                  <path
                    d={arc(link.to, link.from)}
                    fill="none"
                    strokeWidth={depth === 1 ? 2 : 1.25}
                    strokeLinecap="round"
                    pathLength={unchecked ? undefined : 100}
                    strokeDasharray={unchecked ? "3 5" : 100}
                    className={cn("stroke-attention motion-reduce:animate-none", unchecked ? "animate-agent-fork" : "animate-agent-countdown")}
                    style={unchecked ? undefined : { animationDuration: `${STEP}ms`, animationDelay: wait, animationFillMode: "both", animationTimingFunction: "ease-out" }}
                  />
                  <circle cx={width} cy={at.get(link.from)} r={3} className="animate-agent-in fill-attention stroke-sidebar motion-reduce:animate-none" strokeWidth={1.5} style={{ animationDelay: `${depth * STEP - 80}ms` }} />
                </g>
              )
            })}
          </g>
          {selected && at.has(selected) && <circle cx={width} cy={at.get(selected)} r={3} className="fill-foreground stroke-sidebar" strokeWidth={1.5} />}
        </>
      )}
    </svg>
  )
}
