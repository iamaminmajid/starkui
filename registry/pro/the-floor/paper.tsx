"use client"

// The drawing: walls, desks, paper figures and piles. It gets plain values and knows nothing about time or reasons.
import * as React from "react"

import {
  box, doorAt, LIFT, MAX_SHEETS, pileAt, pointOn, polygon, project, ROOM, SHEET, sheetHeight, WALK,
  type Building, type Desk, type Point,
} from "@/registry/pro/the-floor/model"
import { cn } from "@/lib/utils"

export type Sheet = { id: string; stuck: boolean; doubt: boolean }
export type Figure = { id: string; state: "idle" | "working" | "stopped" | "away"; sheet?: Sheet }
export type RoomDrawing = {
  id: string
  origin: Point
  desks: Desk[]
  crew: Figure[]
  pile: Sheet[]
  /** Sent here, but nobody took it in. */
  outside: Sheet[]
}

/** Light paper in a light room, and the same model at night. */
export const paperStyles = `
[data-slot=floor-model]{--p-ground:color-mix(in oklab,var(--foreground) 4%,var(--card));--p-floor:color-mix(in oklab,var(--foreground) 1%,var(--card));--p-top:var(--card);--p-wall:color-mix(in oklab,var(--foreground) 4%,var(--card));--p-front:color-mix(in oklab,var(--foreground) 6%,var(--card));--p-side:color-mix(in oklab,var(--foreground) 13%,var(--card));--p-line:color-mix(in oklab,var(--foreground) 17%,var(--card))}
.dark [data-slot=floor-model]{--p-ground:color-mix(in oklab,var(--foreground) 4%,var(--card));--p-floor:color-mix(in oklab,var(--foreground) 14%,var(--card));--p-top:color-mix(in oklab,var(--foreground) 24%,var(--card));--p-wall:color-mix(in oklab,var(--foreground) 9%,var(--card));--p-front:color-mix(in oklab,var(--foreground) 18%,var(--card));--p-side:color-mix(in oklab,var(--foreground) 5%,var(--card));--p-line:color-mix(in oklab,var(--foreground) 32%,var(--card))}
@keyframes floor-land{from{opacity:0;transform:translateY(-.45px)}}
@keyframes floor-nod{50%{transform:translateY(.035px)}}
@keyframes floor-write{from{stroke-dashoffset:.34}60%,to{stroke-dashoffset:0}}
[data-slot=floor-model] .floor-land{animation:floor-land .35s ease-out backwards}
[data-slot=floor-model] .floor-nod{animation:floor-nod 1.1s ease-in-out infinite}
[data-slot=floor-model] .floor-write{animation:floor-write 1.6s linear infinite}
@media (prefers-reduced-motion:reduce){[data-slot=floor-model] :is(.floor-land,.floor-nod,.floor-write){animation:none}}
`

const edge = "stroke-(--p-line)"

function Block({ at, width, depth, height, tone }: { at: Point; width: number; depth: number; height: number; tone?: "stuck" | "lost" }) {
  const faces = box(at, width, depth, height)
  const stroke = tone === "lost" ? "stroke-attention" : tone ? "stroke-attention-soft" : edge
  const lost = tone === "lost"
  return (
    <g className={stroke} strokeDasharray={lost ? "3 2" : undefined}>
      <polygon points={faces.side} className={lost ? "fill-card" : tone ? "fill-attention" : "fill-(--p-side)"} />
      <polygon points={faces.front} className={lost ? "fill-card" : tone ? "fill-attention" : "fill-(--p-front)"} />
      <polygon points={faces.top} className={tone ? "fill-attention-soft" : "fill-(--p-top)"} />
    </g>
  )
}

/** The paper tab on work with something nobody verified. */
function Tab({ at: [x, y, z] }: { at: Point }) {
  return <polygon points={polygon([x, y, z], [x + 0.17, y, z], [x + 0.17, y - 0.13, z], [x, y - 0.13, z])} className="fill-attention stroke-none" />
}

function PaperSheet({ sheet, at, height, lost }: { sheet: Sheet; at: Point; height: number; lost?: boolean }) {
  return (
    <g data-work={sheet.id} className="floor-land">
      <Block at={at} width={SHEET.width} depth={SHEET.depth} height={height} tone={lost ? "lost" : sheet.stuck ? "stuck" : undefined} />
      {sheet.doubt && <Tab at={[at[0] + 0.12, at[1], at[2] + height]} />}
    </g>
  )
}

/** A little different for every sheet, but always the same for one sheet. */
function crooked(id: string) {
  let hash = 7
  for (const letter of id) hash = (hash * 31 + letter.charCodeAt(0)) % 9973
  return [((hash % 13) - 6) / 100, ((hash % 11) - 5) / 100] as const
}

export function PaperPerson({ at, state, className }: { at: Point; state: Figure["state"]; className?: string }) {
  const [x, y] = project(at)
  const down = state === "stopped"
  return (
    <g transform={`translate(${x.toFixed(3)} ${y.toFixed(3)})`} className={className}>
      <g transform={down ? "translate(-.42 -.1) rotate(90)" : undefined}>
        <g
          strokeDasharray={down ? "2 2" : undefined}
          className={cn(state === "working" ? "floor-nod fill-foreground stroke-foreground" : "fill-(--p-top) stroke-muted-foreground")}
        >
          <path d="M-.12 0L-.17 -.5Q-.17 -.68 0 -.68Q.17 -.68 .17 -.5L.12 0Z" />
          <circle cy={-0.86} r={0.135} />
        </g>
      </g>
    </g>
  )
}

const same = (a: { drawing: RoomDrawing }, b: { drawing: RoomDrawing }) => JSON.stringify(a.drawing) === JSON.stringify(b.drawing)

const Room = React.memo(function Room({ drawing }: { drawing: RoomDrawing }) {
  const { origin, desks, crew, pile, outside } = drawing
  const [x, y, z] = origin
  const { width: W, depth: D, height: H, slab } = ROOM
  const low = 0.7
  const heap = pileAt(origin)
  const thick = sheetHeight(pile.length)
  const window = (from: number) => polygon([x + from, D, z + 0.5], [x + from + 0.8, D, z + 0.5], [x + from + 0.8, D, z + 1.75], [x + from, D, z + 1.75])
  const fallen = crew.flatMap((figure, index) => (figure.state === "stopped" && desks[index] ? [{ figure, desk: desks[index] }] : []))

  return (
    <g data-room={drawing.id} className="cursor-pointer">
      <Block at={[x, y, z - slab]} width={W} depth={D} height={slab} />
      <polygon points={polygon([x, WALK, z], [x + W, WALK, z], [x + W, D, z], [x, D, z])} className={cn("fill-(--p-floor)", edge)} />
      <Block at={[x, D, z]} width={W} depth={0.1} height={H} />
      <g className={cn("fill-(--p-floor)", edge)}>
        {[0.55, 1.6, 2.65].map((from) => <polygon key={from} points={window(from)} />)}
      </g>
      <g className="fill-foreground/5 stroke-none">
        <polygon points={polygon([x, WALK, z], [x + 0.3, WALK, z], [x + 1.15, D, z], [x, D, z])} />
        <polygon points={polygon([x, D, z], [x, D - 0.35, z], [x + W, D - 0.35, z], [x + W, D, z])} />
        {desks.map(({ at: [a, b], width }) => <polygon key={`${a}/${b}`} points={polygon([a, b, z], [a + width, b, z], [a + width + 0.42, b + 0.12, z], [a + width + 0.42, b + 0.5, z], [a, b + 0.5, z])} />)}
      </g>
      {/* The wall to the next room is cut open at the front, like in a model. */}
      <g className={edge}>
        <polygon points={polygon([x, WALK, z], [x, D, z], [x, D, z + H], [x, WALK, z + low])} className="fill-(--p-side)" />
        <polygon points={polygon([x - 0.08, WALK, z], [x, WALK, z], [x, WALK, z + low], [x - 0.08, WALK, z + low])} className="fill-(--p-front)" />
        <polygon points={polygon([x - 0.08, WALK, z + low], [x, WALK, z + low], [x, D, z + H], [x - 0.08, D, z + H])} className="fill-(--p-top)" />
      </g>

      {crew.map((figure, index) => {
        const desk = desks[index]
        if (!desk) return null
        const [dx, dy, dz] = desk.at
        const paper: Point = [dx + desk.width / 2 - 0.25, dy + 0.06, dz + 0.42]
        return (
          <g key={figure.id} data-agent={figure.id}>
            {(figure.state === "idle" || figure.state === "working") && <PaperPerson at={desk.person} state={figure.state} />}
            <Block at={desk.at} width={desk.width} depth={0.5} height={0.42} />
            {figure.sheet && (
              <g data-work={figure.sheet.id} className="floor-land">
                <Block at={paper} width={0.5} depth={0.36} height={0.04} tone={figure.sheet.stuck ? "stuck" : undefined} />
                {[0.27, 0.19, 0.11].map((line, row) => {
                  const [a, b] = [project([paper[0] + 0.08, paper[1] + line, paper[2] + 0.04]), project([paper[0] + 0.42, paper[1] + line, paper[2] + 0.04])]
                  return (
                    <line
                      key={line}
                      x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]}
                      strokeDasharray={figure.state === "working" ? 0.34 * 1.1 : undefined}
                      style={{ vectorEffect: "none", strokeWidth: 0.025, animationDelay: `${row * 0.25}s` }}
                      className={cn("stroke-muted-foreground", figure.state === "working" && "floor-write")}
                    />
                  )
                })}
                {figure.sheet.doubt && <Tab at={[paper[0] + 0.06, paper[1], paper[2] + 0.04]} />}
              </g>
            )}
          </g>
        )
      })}
      {fallen.map(({ figure, desk }) => (
        <g key={figure.id} data-agent={figure.id}>
          <PaperPerson at={[desk.person[0] - 0.1, desk.at[1] - 0.3, z]} state="stopped" />
        </g>
      ))}

      {pile.slice(0, MAX_SHEETS).map((sheet, index) => {
        const [a, b] = crooked(sheet.id)
        return <PaperSheet key={sheet.id} sheet={sheet} at={[heap[0] + a, heap[1] + b, z + index * thick]} height={thick} />
      })}
      {outside.slice(0, 4).map((sheet, index) => {
        const [a, b, c] = doorAt(origin, index)
        return <PaperSheet key={sheet.id} sheet={sheet} at={[a, b - 0.25, c]} height={0.05} lost={sheet.stuck} />
      })}
    </g>
  )
}, same)

/** The ground, the lift and the trees. Nothing here changes with the work. */
const Shell = React.memo(function Shell({ building }: { building: Building }) {
  const { slab, height, depth } = ROOM
  const right = Math.max(...building.rooms.map(([x]) => x)) + ROOM.width
  const top = (building.storeys - 1) * (height + slab) + height * 0.55
  const post = (x: number, y: number) => {
    const [[x1, y1], [x2, y2]] = [project([x, y, -slab]), project([x, y, top])]
    return <line x1={x1} y1={y1} x2={x2} y2={y2} />
  }
  const tree = (x: number, y: number, size: number) => {
    const [a, b] = project([x, y, -slab])
    return (
      <g transform={`translate(${a} ${b})`} className={cn("fill-(--p-top)", edge)}>
        <line y2={-size} />
        <circle cy={-size} r={size * 0.42} />
      </g>
    )
  }
  return (
    <g>
      <polygon points={polygon([-LIFT - 0.4, -1.05, -slab - 0.1], [right + 0.75, -1.05, -slab - 0.1], [right + 0.75, depth + 0.4, -slab - 0.1], [-LIFT - 0.4, depth + 0.4, -slab - 0.1])} className="fill-foreground/8 stroke-none" />
      <Block at={[-LIFT - 0.6, -0.9, -slab - 0.1]} width={right + LIFT + 1.1} depth={depth + 1.4} height={0.1} />
      <polygon
        points={polygon([-LIFT - 0.6, -0.9, -slab], [right + 0.5, -0.9, -slab], [right + 0.5, depth + 0.5, -slab], [-LIFT - 0.6, depth + 0.5, -slab])}
        className="fill-(--p-ground) stroke-none"
      />
      {tree(-LIFT - 0.1, 3, 1.7)}
      <g className={edge}>
        <polygon points={polygon([-LIFT, 0, -slab], [0, 0, -slab], [0, WALK, -slab], [-LIFT, WALK, -slab])} className="fill-(--p-floor)" />
        {post(-LIFT + 0.1, WALK)}
        {post(-0.15, WALK)}
        {post(-LIFT + 0.1, 0.05)}
        {post(-0.15, 0.05)}
        <polygon points={polygon([-LIFT + 0.1, 0.05, top], [-0.15, 0.05, top], [-0.15, WALK, top], [-LIFT + 0.1, WALK, top])} className="fill-(--p-top)" />
      </g>
      {tree(-LIFT - 0.25, -0.55, 0.95)}
      {tree(-LIFT + 0.2, -0.65, 0.6)}
    </g>
  )
})

export type Walk = {
  key: string
  /** The id of the room it goes to. */
  room: string
  path: Point[]
  sheet: Sheet
  /** How far along, from 0 to 1. Left out: it starts now and moves by itself. */
  part?: number
}

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2)

/** One figure that carries one sheet. It moves by itself, so the rest doesn't have to redraw for it. */
function Courier({ walk, seconds, onArrive }: { walk: Walk; seconds: number; onArrive?: (key: string) => void }) {
  const [own, setOwn] = React.useState(0)
  const arrive = React.useRef(onArrive)
  React.useEffect(() => void (arrive.current = onArrive))
  const alone = walk.part === undefined
  React.useEffect(() => {
    if (!alone) return
    const start = performance.now()
    let frame = requestAnimationFrame(function step(time) {
      const part = (time - start) / (seconds * 1000)
      if (part >= 1) return arrive.current?.(walk.key)
      setOwn(Math.max(0, part))
      frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [alone, seconds, walk.key])

  const at = pointOn(walk.path, ease(walk.part ?? own))
  return (
    <g data-slot="floor-courier" className="pointer-events-none">
      {at[0] < -0.1 && <Block at={[-LIFT + 0.15, 0.1, at[2] - 0.05]} width={LIFT - 0.35} depth={WALK - 0.15} height={0.05} />}
      <PaperPerson at={at} state="working" />
      <Block at={[at[0] - 0.02, at[1] - 0.2, at[2] + 0.36]} width={0.46} depth={0.1} height={0.32} tone={walk.sheet.stuck ? "stuck" : undefined} />
      {walk.sheet.doubt && <Tab at={[at[0] + 0.1, at[1] - 0.2, at[2] + 0.68]} />}
    </g>
  )
}

export function PaperModel({ building, rooms, picked, walks, seconds, route, onArrive }: {
  building: Building
  rooms: RoomDrawing[]
  /** The id of the room to bring forward. The rest goes behind a sheet of tracing paper. */
  picked?: string
  walks: Walk[]
  /** How long one walk takes. */
  seconds: number
  /** The way one piece of work went. */
  route?: Point[]
  onArrive?: (key: string) => void
}) {
  // From the bottom up, and from left to right. That is from far to near.
  const order = [...rooms].sort((a, b) => a.origin[2] - b.origin[2] || a.origin[0] - b.origin[0])
  const chosen = order.find((drawing) => drawing.id === picked)
  const { left, top, right, bottom } = building.bounds
  const courier = (walk: Walk) => <Courier key={walk.key} walk={walk} seconds={seconds} onArrive={onArrive} />
  return (
    <>
      <Shell building={building} />
      {order.map((drawing) => drawing !== chosen && <Room key={drawing.id} drawing={drawing} />)}
      {chosen && walks.filter((walk) => walk.room !== picked).map(courier)}
      {chosen && (
        <>
          <rect
            x={left - 20} y={top - 20} width={right - left + 40} height={bottom - top + 40}
            className="pointer-events-none fill-card stroke-none opacity-70 transition-opacity duration-500 motion-reduce:transition-none starting:opacity-0"
          />
          <Room drawing={chosen} />
        </>
      )}
      {route && route.length > 1 && (
        <>
        <rect x={left - 20} y={top - 20} width={right - left + 40} height={bottom - top + 40} className="pointer-events-none fill-card stroke-none opacity-55 transition-opacity duration-300 motion-reduce:transition-none starting:opacity-0" />
        <g fill="none" strokeLinecap="round" strokeLinejoin="round" className="pointer-events-none">
          <polyline points={polygon(...route)} className="stroke-card" style={{ strokeWidth: 5 }} />
          <polyline points={polygon(...route)} className="stroke-foreground" style={{ strokeWidth: 2 }} />
          <circle cx={project(route.at(-1)!)[0]} cy={project(route.at(-1)!)[1]} r={0.13} className="fill-foreground stroke-card" />
        </g>
        </>
      )}
      {walks.filter((walk) => !chosen || walk.room === picked).map(courier)}
    </>
  )
}
