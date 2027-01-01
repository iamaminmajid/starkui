"use client"

import * as React from "react"
import { Plus, RotateCcw, Square, X } from "lucide-react"

import {
  askedSpot,
  contours,
  describeSpot,
  layoutLabels,
  longestLabel,
  pictureShape,
  placeCard,
  readPlace,
  spotDistance,
  type Box,
  type Crowd,
  type Directions,
  type Idea,
  type Label,
  type LabelSide,
  type Point,
  type Size,
  type Spot,
} from "@/registry/default/lib/option-space/option-space-lib"
import type { Making } from "@/registry/default/lib/option-space/use-option-space"
import { cn } from "@/lib/utils"

export const still = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches
const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value))
const levels = [0.3, 0.75, 1.35, 2.1, 3, 4.1, 5.4, 7]
const cardWidth = 236

export const surface = "rounded-2xl border bg-card text-card-foreground shadow-lift"
const focus = "focus-visible:outline-2 focus-visible:outline-ring"

export function useSize<Element extends HTMLElement>(initial: Size) {
  const ref = React.useRef<Element>(null)
  const [size, setSize] = React.useState(initial)
  React.useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const read = () => {
      const { offsetWidth: width, offsetHeight: height } = element
      if (width > 0 && height > 0) setSize((old) => (old.width === width && old.height === height ? old : { width, height }))
    }
    read()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(read)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return [ref, size] as const
}

/** An idea on its way to a new place keeps its old one until the AI says where it goes. */
export type MapItem = { idea: Idea; across: number | null; up: number | null; waiting: boolean; yours: boolean }

type Body = Spot & { speedAcross: number; speedUp: number; pull: number }

export type SpaceMapProps = {
  size: Size
  /** How much of each edge the names of the directions and the floating parts need. */
  inset: { top: number; right: number; bottom: number; left: number }
  compact: boolean
  items: MapItem[]
  directions: Directions
  makings: Making[]
  chosenId: string | null
  /** The crowded part, while someone wants to see it. */
  crowd: Crowd | null
  one: string
  /** An idea without a place. The next spot that is picked is for this one. */
  holding: Idea | null
  /** A spot that waits for a second press. */
  pin: Spot | null
  onPin: (spot: Spot | null) => void
  onChoose: (id: string | null) => void
  onSpot: (spot: Spot, aspect: number) => void
  onMove: (id: string, spot: Spot) => void
  onStopMaking: (id: string) => void
  onRetryMaking: (making: Making) => void
  /** What the card of the chosen idea shows. */
  card: (idea: Idea) => React.ReactNode
}

export function SpaceMap({
  size, inset, compact, items, directions, makings, chosenId, crowd, one, holding, pin, onPin, onChoose, onSpot, onMove, onStopMaking, onRetryMaking, card,
}: SpaceMapProps) {
  const plot: Box = React.useMemo(
    () => ({ x: inset.left, y: inset.top, width: Math.max(80, size.width - inset.left - inset.right), height: Math.max(80, size.height - inset.top - inset.bottom) }),
    [size.width, size.height, inset.top, inset.right, inset.bottom, inset.left]
  )
  const aspect = plot.width / plot.height
  const toPoint = React.useCallback((spot: Spot): Point => ({ x: plot.x + spot.across * plot.width, y: plot.y + (1 - spot.up) * plot.height }), [plot])
  const toSpot = (x: number, y: number): Spot => ({ across: clamp((x - plot.x) / plot.width), up: clamp(1 - (y - plot.y) / plot.height) })

  // ---- Where everything is, and where it is going ----
  const stage = React.useRef<HTMLDivElement>(null)
  const bodies = React.useRef(new Map<string, Body>())
  const nodes = React.useRef(new Map<string, HTMLElement>())
  const hills = React.useRef<(SVGPathElement | null)[]>([])
  const ties = React.useRef<SVGGElement>(null)
  const frame = React.useRef(0)
  const [drag, setDrag] = React.useState<{ id: string; spot: Spot } | null>(null)

  const placed = items.map((item) => {
    const body = bodies.current.get(item.idea.id)
    const asked = askedSpot(item.idea.asked, directions)
    const target: Spot = drag?.id === item.idea.id ? drag.spot : { across: item.across ?? asked?.across ?? body?.across ?? 0.5, up: item.up ?? asked?.up ?? body?.up ?? 0.5 }
    return { ...item, asked, target }
  })
  placed.forEach(({ idea, target, asked, yours }, index) => {
    if (bodies.current.has(idea.id)) return
    const from = still() || yours ? target : (asked ?? { across: 0.5, up: 0.5 })
    bodies.current.set(idea.id, { ...from, speedAcross: 0, speedUp: 0, pull: 70 + ((index * 37) % 60) })
  })
  const present = new Set(items.map(({ idea }) => idea.id))
  for (const id of bodies.current.keys()) if (!present.has(id)) bodies.current.delete(id)

  const goal = React.useRef({ placed, dragId: drag?.id, toPoint, size, compact })
  const draw = React.useCallback(() => {
    const { toPoint, size, compact } = goal.current
    const points: Point[] = []
    const lines = [...(ties.current?.querySelectorAll<SVGLineElement>("line") ?? [])]
    for (const [id, body] of bodies.current) {
      const { x, y } = toPoint(body)
      points.push({ x, y })
      const node = nodes.current.get(id)
      if (node) node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
      for (const line of lines) {
        if (line.dataset.to !== id) continue
        line.setAttribute("x2", String(x))
        line.setAttribute("y2", String(y))
      }
    }
    contours(points, size, levels, compact ? 28 : 54).forEach((path, index) => hills.current[index]?.setAttribute("d", path))
  }, [])

  React.useLayoutEffect(() => {
    goal.current = { placed, dragId: drag?.id, toPoint, size, compact }
    draw()
  })

  const signature = placed.map(({ idea, target }) => `${idea.id}:${target.across.toFixed(3)},${target.up.toFixed(3)}`).join()
  React.useEffect(() => {
    let last = performance.now()
    const tick = (time: number) => {
      // A slow frame is split up, or everything would fly past its place.
      const steps = clamp(Math.round((time - last) / 8), 1, 8)
      last = time
      let moving = false
      for (const { idea, target } of goal.current.placed) {
        const body = bodies.current.get(idea.id)
        if (!body) continue
        if (still() || goal.current.dragId === idea.id) {
          Object.assign(body, target, { speedAcross: 0, speedUp: 0 })
          continue
        }
        for (let n = 0; n < steps; n++) {
          body.speedAcross += ((target.across - body.across) * body.pull - body.speedAcross * 13) * 0.008
          body.speedUp += ((target.up - body.up) * body.pull - body.speedUp * 13) * 0.008
          body.across += body.speedAcross * 0.008
          body.up += body.speedUp * 0.008
        }
        const near = Math.abs(target.across - body.across) + Math.abs(target.up - body.up) < 0.0006
        if (near && Math.abs(body.speedAcross) + Math.abs(body.speedUp) < 0.004) Object.assign(body, target, { speedAcross: 0, speedUp: 0 })
        else moving = true
      }
      draw()
      if (moving) frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame.current)
  }, [signature, draw])

  // Everything starts in the middle, where the words would lie on top of each other. They appear on the way out.
  const [apart, setApart] = React.useState(still)
  React.useEffect(() => {
    const timer = setTimeout(() => setApart(true), 450)
    return () => clearTimeout(timer)
  }, [])

  // ---- What is written where ----
  const chosen = placed.find(({ idea }) => idea.id === chosenId)
  const open = chosen !== undefined && !chosen.waiting && drag === null
  const labels = React.useMemo(
    () => {
      const middle = plot.y + plot.height / 2
      const edge = { y: middle - (compact ? 70 : 20), height: compact ? 140 : 40 }
      return layoutLabels(
        placed.map(({ idea, target }) => ({
          id: idea.id, text: idea.text, picture: Boolean(idea.picture), rank: idea.id === chosenId ? 2 : idea.kept ? 1 : 0,
          // The card already says it.
          silent: open && idea.id === chosenId && !idea.picture,
          ...toPoint(target),
        })),
        {
          compact,
          area: { x: 6, y: plot.y - 14, width: size.width - 12, height: plot.height + 28 },
          blocked: [{ x: 0, width: inset.left - 14, ...edge }, { x: size.width - inset.right + 14, width: inset.right - 14, ...edge }],
        }
      )
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the signature stands for every place
    [signature, chosenId, open, items, plot, size, compact]
  )

  // ---- Moving around with the keyboard ----
  const [entry, setEntry] = React.useState<string | null>(null)
  const entryId = placed.some(({ idea }) => idea.id === entry) ? entry : (placed[0]?.idea.id ?? null)
  const help = React.useId()
  const walk = (from: Spot, id: string, [dx, dy]: [number, number]) => {
    let best: { id: string; far: number } | null = null
    for (const { idea, target } of placed) {
      const [across, up] = [target.across - from.across, (target.up - from.up) / aspect]
      const ahead = across * dx + up * dy
      if (idea.id === id || ahead <= 0.001) continue
      const far = ahead + 2.5 * Math.abs(across * dy + up * dx)
      if (!best || far < best.far) best = { id: idea.id, far }
    }
    if (best) nodes.current.get(best.id)?.querySelector("button")?.focus()
  }

  const press = React.useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const pointerAt = (event: { clientX: number; clientY: number }): Point => {
    const box = stage.current!.getBoundingClientRect()
    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }
  const pointerSpot = (event: { clientX: number; clientY: number }) => {
    const { x, y } = pointerAt(event)
    return toSpot(x, y)
  }

  // ---- The card of the chosen idea ----
  const [cardRef, cardSize] = useSize<HTMLDivElement>({ width: cardWidth, height: 190 })
  const byKeyboard = React.useRef(false)
  const chosenPoint = chosen && toPoint(chosen.target)
  const pictureWidth = chosen?.idea.picture ? (labels.get(chosen.idea.id)?.size ?? 0) : 0
  const spot = open && !compact ? placeCard(chosenPoint!, { width: cardWidth, height: cardSize.height }, { x: 16, y: 64, width: size.width - 32, height: size.height - 64 - 88 }, 34 + pictureWidth / 2) : null
  React.useEffect(() => {
    if (!open || !byKeyboard.current) return
    byKeyboard.current = false
    cardRef.current?.querySelector("button")?.focus({ preventScroll: true })
  }, [open, chosenId, cardRef])
  const close = () => {
    if (chosenId && cardRef.current?.contains(document.activeElement)) nodes.current.get(chosenId)?.querySelector("button")?.focus({ preventScroll: true })
    onChoose(null)
  }

  const chosenAi = chosen && { across: readPlace(chosen.idea, directions.across).ai, up: readPlace(chosen.idea, directions.up).ai }
  const guess = chosenAi?.across && chosenAi.up ? { spot: { across: chosenAi.across.at, up: chosenAi.up.at }, give: { across: chosenAi.across.give, up: chosenAi.up.give } } : null
  const guessPoint = guess && toPoint(guess.spot)
  const askedPoint = chosen?.asked && toPoint(chosen.asked)
  const away = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y) > 12
  const middle = toPoint({ across: 0.5, up: 0.5 })

  return (
    <div
      ref={stage}
      data-slot="space-map"
      className="absolute inset-0 select-none"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !chosenId) return
        event.stopPropagation()
        close()
      }}
    >
      <svg aria-hidden width={size.width} height={size.height} className="pointer-events-none fill-none" style={{ position: "absolute", inset: 0 }}>
        {levels.map((level, index) => (
          <path
            key={level}
            ref={(path) => void (hills.current[index] = path)}
            fillRule="evenodd"
            strokeWidth={index % 4 === 3 ? 1.25 : 0.75}
            className={cn("fill-foreground/[0.024] dark:fill-foreground/[0.032]", index % 4 === 3 ? "stroke-foreground/28" : "stroke-foreground/16")}
          />
        ))}
        <path d={`M${inset.left - 12} ${middle.y}H${size.width - inset.right + 12}M${middle.x} ${inset.top - 12}V${size.height - inset.bottom + 12}`} className="stroke-foreground/14" />
        {crowd && (
          <rect
            x={toPoint(crowd.corner).x}
            y={toPoint({ across: 0, up: crowd.corner.up + crowd.side }).y}
            width={crowd.side * plot.width}
            height={crowd.side * plot.height}
            rx="10"
            strokeWidth="1.5"
            strokeDasharray="4 5"
            className="animate-agent-in fill-foreground/5 stroke-foreground motion-reduce:animate-none"
          />
        )}
      </svg>

      <Aim
        size={size}
        plot={plot}
        aspect={aspect}
        toPoint={toPoint}
        pointerAt={pointerAt}
        pointerSpot={pointerSpot}
        directions={directions}
        spots={placed.map(({ target }) => target)}
        one={one}
        holding={holding}
        pin={pin}
        onPin={onPin}
        onSpot={onSpot}
        // With a card open, a click beside it only closes it.
        onLeave={chosenId ? () => onChoose(null) : null}
        compact={compact}
      />

      {/* What belongs to the chosen idea: where it was asked for, what the AI thought, and the line to its card. */}
      <svg aria-hidden width={size.width} height={size.height} className="pointer-events-none fill-none" style={{ position: "absolute", inset: 0 }}>
        <g ref={ties} key={chosenId}>
          {guess && guessPoint && (guess.give.across || guess.give.up) ? (
            <ellipse
              cx={guessPoint.x}
              cy={guessPoint.y}
              rx={Math.max(8, (guess.give.across ?? 0) * plot.width)}
              ry={Math.max(8, (guess.give.up ?? 0) * plot.height)}
              strokeDasharray="1 5"
              strokeLinecap="round"
              strokeWidth="1.5"
              className="animate-agent-in fill-foreground/5 stroke-foreground/50 motion-reduce:animate-none"
            />
          ) : null}
          {askedPoint && chosenPoint && away(askedPoint, chosenPoint) && (
            <>
              <circle cx={askedPoint.x} cy={askedPoint.y} r="9" strokeDasharray="3 4" className="stroke-foreground/60" />
              <line data-to={chosen.idea.id} x1={askedPoint.x} y1={askedPoint.y} x2={chosenPoint.x} y2={chosenPoint.y} strokeDasharray="2 5" strokeLinecap="round" className="stroke-foreground/60" />
            </>
          )}
          {chosen && guessPoint && chosenPoint && (chosen.yours || drag) && away(guessPoint, chosenPoint) && (
            <>
              <line data-to={chosen.idea.id} x1={guessPoint.x} y1={guessPoint.y} x2={chosenPoint.x} y2={chosenPoint.y} className="stroke-foreground/35" />
              <circle cx={guessPoint.x} cy={guessPoint.y} r="4.5" strokeWidth="1.5" className="fill-card stroke-foreground/60" />
            </>
          )}
          {spot && chosenPoint && (
            <line data-to={chosen!.idea.id} x1={spot.side === "right" ? spot.x : spot.x + cardWidth} y1={spot.y + 40} x2={chosenPoint.x} y2={chosenPoint.y} className="stroke-foreground" />
          )}
        </g>
      </svg>

      <span id={help} className="sr-only">
        Arrow keys go to the next idea. Shift and an arrow key move this one.
      </span>
      {placed.map(({ idea, target, waiting, yours }) => {
        const label = labels.get(idea.id)
        const isChosen = idea.id === chosenId
        const held = drag?.id === idea.id
        const body = toPoint(bodies.current.get(idea.id)!)
        return (
          <div
            key={idea.id}
            ref={(node) => {
              if (node) nodes.current.set(idea.id, node)
              else nodes.current.delete(idea.id)
            }}
            data-idea={idea.id}
            className={cn("absolute top-0 left-0 size-0 focus-within:z-20 hover:z-20", isChosen && "z-10", held && "z-30")}
            style={{ transform: `translate(${body.x.toFixed(1)}px, ${body.y.toFixed(1)}px)` }}
          >
            {/* The shadow stays on the map where the idea will land. */}
            <span aria-hidden className={cn("absolute -top-1 -left-2 h-2 w-4 rounded-[50%] bg-foreground/35 transition-opacity duration-200 motion-reduce:transition-none", !held && "opacity-0")} />
            <button
              type="button"
              tabIndex={idea.id === entryId ? 0 : -1}
              aria-pressed={isChosen}
              aria-describedby={help}
              aria-label={`${idea.text}. ${waiting ? "Being placed" : `${describeSpot(target, directions)}, ${yours ? "placed by you" : "the AI’s guess"}`}${idea.kept ? ", kept" : ""}`}
              className={cn(
                "group absolute -top-3.5 -left-3.5 grid size-7 touch-none place-items-center rounded-full outline-none transition-[translate,scale] duration-300 ease-spring motion-reduce:transition-none",
                held ? "-translate-y-3.5 scale-112 cursor-grabbing" : "cursor-grab"
              )}
              onFocus={() => setEntry(idea.id)}
              onKeyDown={(event) => {
                const way = ({ ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as Record<string, [number, number]>)[event.key]
                if (!way) return
                event.preventDefault()
                if (event.shiftKey) onMove(idea.id, { across: clamp(target.across + way[0] * 0.03), up: clamp(target.up + way[1] * 0.03) })
                else walk(target, idea.id, way)
              }}
              onPointerDown={(event) => {
                if (event.button !== 0) return
                event.currentTarget.setPointerCapture?.(event.pointerId)
                press.current = { x: event.clientX, y: event.clientY, moved: false }
              }}
              onPointerMove={(event) => {
                const from = press.current
                if (!from) return
                if (!from.moved && Math.hypot(event.clientX - from.x, event.clientY - from.y) < 5) return
                if (!from.moved) onChoose(idea.id)
                from.moved = true
                setDrag({ id: idea.id, spot: pointerSpot(event) })
              }}
              onPointerUp={(event) => {
                const from = press.current
                if (from?.moved) onMove(idea.id, pointerSpot(event))
                setDrag(null)
                // The click that follows a drag must not count as a click.
                setTimeout(() => press.current === from && (press.current = null))
              }}
              onPointerCancel={() => {
                press.current = null
                setDrag(null)
              }}
              onClick={(event) => {
                if (press.current?.moved) return
                byKeyboard.current = event.detail === 0
                onChoose(isChosen ? null : idea.id)
              }}
            >
              <Mark idea={idea} label={apart ? label : undefined} chosen={isChosen} open={isChosen && open} yours={yours} waiting={waiting} held={held} />
            </button>
            {held && (
              <span aria-hidden className="absolute top-3 left-0 -translate-x-1/2 text-xs/4 font-medium whitespace-nowrap">
                {describeSpot(target, directions)}
              </span>
            )}
          </div>
        )
      })}

      {makings.map((making) => {
        const spot = askedSpot(making.asked, directions)
        if (!spot) return null
        const { x, y } = toPoint(spot)
        const right = x > size.width - 200
        const failed = making.status === "failed"
        const width = compact ? 44 : 78
        return (
          <div key={making.id} className="absolute top-0 left-0 z-20" style={{ transform: `translate(${x}px, ${y}px)` }}>
            {!failed && making.draft.picture && (
              <img src={making.draft.picture} alt="" draggable={false} className="absolute max-w-none -translate-1/2 rounded-[3px] shadow-lift" style={{ width, height: width * pictureShape }} />
            )}
            <svg aria-hidden width="44" height="44" className="absolute -top-5.5 -left-5.5 fill-none">
              <circle cx="22" cy="22" r="14" strokeWidth="1.5" strokeDasharray="4 6" className={failed ? "stroke-attention" : making.draft.picture ? "stroke-transparent" : "animate-agent-fork stroke-foreground motion-reduce:animate-none"} />
            </svg>
            {failed ? (
              <div role="alert" className={cn(surface, "absolute top-5 w-48 animate-agent-in p-3 motion-reduce:animate-none", x > size.width - 110 ? "right-0" : x < 110 ? "left-0" : "-left-24")}>
                <MakingProblem making={making} onRetry={() => onRetryMaking(making)} onDismiss={() => onStopMaking(making.id)} />
              </div>
            ) : (
              <>
                <button type="button" aria-label={`Stop making this ${one}`} onClick={() => onStopMaking(making.id)} className={cn("absolute -top-3 -left-3 grid size-6 place-items-center rounded-full bg-card text-muted-foreground transition-colors hover:text-foreground", focus)}>
                  <Square aria-hidden className="size-2.5 fill-current" />
                </button>
                <span className={cn("pointer-events-none absolute top-0 -translate-y-1/2 text-2xl/7 font-semibold tracking-tight whitespace-nowrap", right ? "right-6" : "left-6")}>{!making.draft.picture && making.draft.text}</span>
              </>
            )}
          </div>
        )
      })}

      {open && (
        <div
          ref={cardRef}
          key={chosen.idea.id}
          role="group"
          aria-label={chosen.idea.text}
          data-slot="space-card"
          className={cn(surface, "absolute z-30", compact ? "inset-x-3 animate-agent-rise p-3.5 motion-reduce:animate-none" : "top-0 left-0 p-3")}
          // On a phone it goes to the half of the map where the idea is not.
          style={spot ? { width: cardWidth, transform: `translate(${spot.x}px, ${spot.y}px)` } : chosen.target.up > 0.5 ? { bottom: 84 } : { top: inset.top - 34 }}
        >
          <div className={cn(!compact && "animate-agent-in motion-reduce:animate-none")}>{card(chosen.idea)}</div>
          {compact && (
            <button type="button" aria-label="Close" onClick={close} className={cn("absolute top-2.5 right-2.5 grid size-8 place-items-center rounded-full text-muted-foreground", focus)}>
              <X aria-hidden className="size-4 stroke-[1.75]" />
            </button>
          )}
        </div>
      )}
    </div>
  )
}

const tiny = cn("inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-[transform,background-color] active:scale-97 motion-reduce:transition-none", focus)

export function MakingProblem({ making, onRetry, onDismiss }: { making: Making; onRetry: () => void; onDismiss: () => void }) {
  return (
    <>
      <p className="flex gap-2 text-xs/4.5">
        <span aria-hidden className="mt-1.25 size-2 shrink-0 rounded-full bg-attention" />
        {making.problem}
      </p>
      <div className="mt-2 flex gap-1">
        <button type="button" onClick={onRetry} className={cn(tiny, "border bg-background shadow-xs hover:bg-muted")}>
          <RotateCcw aria-hidden className="size-3.5 stroke-[1.75]" /> Try again
        </button>
        <button type="button" aria-label="Dismiss" onClick={onDismiss} className={cn(tiny, "w-8 justify-center px-0 text-muted-foreground hover:bg-muted")}>
          <X aria-hidden className="size-3.5 stroke-[1.75]" />
        </button>
      </div>
    </>
  )
}

const besides: Record<LabelSide, string> = {
  right: "left-[calc(50%+9px)] top-1/2 -translate-y-1/2",
  left: "right-[calc(50%+9px)] top-1/2 -translate-y-1/2",
  above: "bottom-[calc(50%+7px)] left-1/2 -translate-x-1/2",
  below: "top-[calc(50%+7px)] left-1/2 -translate-x-1/2",
  middle: "top-1/2 left-1/2 -translate-1/2",
}

type MarkProps = { idea: Idea; label: Label | undefined; chosen: boolean; open: boolean; yours: boolean; waiting: boolean; held: boolean }

/** A dot with the idea next to it. Hollow is the AI's guess, solid is where a person put it. */
function Mark({ idea, label, chosen, open, yours, waiting, held }: MarkProps) {
  const dot = (
    <span
      aria-hidden
      className={cn(
        "size-2.25 rounded-full border-[1.5px] transition-[scale,background-color,box-shadow] duration-200 group-hover:scale-140 group-focus-visible:ring-2 group-focus-visible:ring-ring group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-sidebar motion-reduce:transition-none",
        yours || held ? "border-foreground bg-foreground" : "border-foreground/70 bg-card",
        waiting && "border-dashed opacity-50",
        chosen && !held && "scale-140 shadow-[0_0_0_3px_var(--sidebar),0_0_0_4px_var(--foreground)]"
      )}
    />
  )
  if (idea.picture) {
    const width = label?.size ?? 64
    return (
      <>
        {dot}
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute top-1/2 left-1/2 -translate-1/2 rounded-[3px] shadow-lift transition-[width,height,opacity,box-shadow] duration-300 motion-reduce:transition-none",
            label || held ? "pointer-events-auto" : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100",
            waiting && "opacity-60",
            "group-focus-visible:ring-2 group-focus-visible:ring-ring",
            chosen && "ring-2 ring-foreground ring-offset-2 ring-offset-sidebar"
          )}
          style={{ width, height: width * pictureShape }}
        >
          <img src={idea.picture} alt="" draggable={false} className="size-full rounded-[3px]" />
          <span className="absolute -right-1.5 -bottom-1.5 grid size-3.5 place-items-center rounded-full bg-card">
            <span className={cn("size-2 rounded-full border-[1.5px]", yours || held ? "border-foreground bg-foreground" : "border-foreground/70")} />
          </span>
          {idea.kept && (
            <span className="absolute -top-1.5 -right-1.5 grid size-4 place-items-center rounded-full bg-primary text-primary-foreground ring-2 ring-card">
              <svg viewBox="0 0 10 10" className="size-2.5 fill-none stroke-current" strokeWidth="1.75"><path d="M2 5.2L4.2 7.3L8 3" /></svg>
            </span>
          )}
        </span>
      </>
    )
  }
  return (
    <>
      {dot}
      <span
        aria-hidden
        className={cn(
          "absolute max-w-none truncate rounded-md font-medium tracking-tight whitespace-nowrap transition-[font-size,opacity,background-color,box-shadow] duration-300 motion-reduce:transition-none",
          besides[held ? "above" : (label?.side ?? "above")],
          label || held ? "opacity-100" : "pointer-events-none bg-card px-1.5 py-0.5 opacity-0 shadow-lift",
          !label && !held && !open && "group-hover:opacity-100 group-focus-visible:opacity-100",
          waiting && label && "opacity-45",
          chosen && "font-semibold",
          idea.kept ? "bg-primary px-1.5 text-primary-foreground" : held && "bg-card px-2 py-0.5",
          held && "shadow-lift ring-1 ring-border"
        )}
        style={{ fontSize: held ? 20 : (label?.size ?? 14), lineHeight: 1.3, maxWidth: longestLabel }}
      >
        {idea.text}
      </span>
    </>
  )
}

type AimProps = {
  size: Size
  plot: Box
  aspect: number
  compact: boolean
  toPoint: (spot: Spot) => Point
  pointerAt: (event: { clientX: number; clientY: number }) => Point
  pointerSpot: (event: { clientX: number; clientY: number }) => Spot
  directions: Directions
  spots: Spot[]
  one: string
  holding: Idea | null
  pin: Spot | null
  onPin: (spot: Spot | null) => void
  onSpot: (spot: Spot, aspect: number) => void
  onLeave: (() => void) | null
}

/** The empty part of the map. The ring grows until it touches the closest idea, so it shows how much room there is. */
function Aim({ size, plot, aspect, compact, toPoint, pointerAt, pointerSpot, directions, spots, one, holding, pin, onPin, onSpot, onLeave }: AimProps) {
  const [hover, setHover] = React.useState<Spot | null>(null)
  const down = React.useRef({ type: "mouse", x: 0, y: 0 })
  const help = React.useId()
  const spot = onLeave ? null : (hover ?? pin)
  const at = spot && toPoint(spot)
  const near = spot && !holding
    ? spots
        .map((other) => ({ other, far: spotDistance(other, spot, aspect) }))
        .sort((a, b) => a.far - b.far)
        .slice(0, 3)
        .map(({ other }) => toPoint(other))
    : []
  const room = at && near[0] ? Math.hypot(near[0].x - at.x, near[0].y - at.y) : holding ? 24 : 200
  const ring = clamp(room - 8, 10, compact ? 90 : 170)
  const onMap = (event: { clientX: number; clientY: number }) => {
    const { x, y } = pointerAt(event)
    return x > plot.x - 24 && x < plot.x + plot.width + 24 && y > plot.y - 24 && y < plot.y + plot.height + 24
  }
  const take = (where: Spot) => {
    onPin(null)
    setHover(null)
    onSpot(where, aspect)
  }

  return (
    <>
      <button
        type="button"
        aria-label={holding ? `Pick a spot on the map for ${holding.text}` : `Pick a spot on the map for a new ${one}`}
        aria-describedby={help}
        className={cn("absolute inset-0 size-full outline-none focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-ring", onLeave ? "cursor-default" : "cursor-crosshair")}
        onPointerDown={(event) => void (down.current = { type: event.pointerType, x: event.clientX, y: event.clientY })}
        onPointerMove={(event) => event.pointerType !== "touch" && setHover(onMap(event) ? pointerSpot(event) : null)}
        onPointerLeave={() => setHover(null)}
        onClick={(event) => {
          if (onLeave) return onLeave()
          // The keyboard has no pointer, so it uses the pin that the arrow keys move.
          if (event.detail === 0) return pin ? take(pin) : onPin({ across: 0.5, up: 0.5 })
          // Letting go somewhere else is a drag that missed an idea, not a wish for a new one.
          if (Math.hypot(event.clientX - down.current.x, event.clientY - down.current.y) > 8) return
          if (!onMap(event)) return onPin(null)
          if (down.current.type === "touch") return onPin(pointerSpot(event))
          take(pointerSpot(event))
        }}
        onKeyDown={(event) => {
          const by = event.shiftKey ? 0.01 : 0.05
          const [across, up] = { ArrowRight: [by, 0], ArrowLeft: [-by, 0], ArrowUp: [0, by], ArrowDown: [0, -by] }[event.key] ?? [0, 0]
          if (!across && !up) return
          event.preventDefault()
          const from = pin ?? { across: 0.5, up: 0.5 }
          onPin({ across: clamp(from.across + across!), up: clamp(from.up + up!) })
        }}
      />
      <span id={help} className="sr-only">
        Move the spot with the arrow keys and press Enter.
      </span>
      <span className="sr-only" aria-live="polite">
        {pin && describeSpot(pin, directions)}
      </span>
      {spot && at && (
        <>
          <svg aria-hidden width={size.width} height={size.height} className="pointer-events-none overflow-hidden fill-none" style={{ position: "absolute", inset: 0 }}>
            <path d={`M${at.x} ${plot.y}V${plot.y + plot.height}M${plot.x} ${at.y}H${plot.x + plot.width}`} className="stroke-foreground/12" />
            {near.map((point, index) => (
              <path key={index} d={`M${at.x} ${at.y}L${point.x} ${point.y}`} strokeDasharray="1 5" strokeLinecap="round" strokeWidth="1.5" className="stroke-foreground/45" />
            ))}
            <circle cx={at.x} cy={at.y} r={ring} className="fill-card/50 stroke-foreground/45" />
            <path d={`M${at.x - 5} ${at.y}h10M${at.x} ${at.y - 5}v10`} strokeWidth="1.5" strokeLinecap="round" className="stroke-foreground" />
          </svg>
          <div
            className={cn("absolute top-0 left-0 z-30 flex w-52 justify-center", hover && "pointer-events-none")}
            style={{ transform: `translate(${clamp(at.x - 104, 4, Math.max(4, size.width - 212))}px, ${at.y + 70 > plot.y + plot.height ? at.y - 66 : at.y + 14}px)` }}
          >
            <button type="button" tabIndex={-1} aria-hidden={hover ? true : undefined} onClick={() => take(spot)} className="flex max-w-full flex-col items-center rounded-xl bg-primary px-3 py-1.5 text-center text-primary-foreground shadow-lift">
              <span className="flex max-w-full items-center gap-1 text-[0.8125rem]/5 font-medium">
                {!holding && <Plus aria-hidden className="size-3.5" />}
                <span className="truncate">{holding ? `Put ${holding.text} here` : `Make the missing ${one}`}</span>
              </span>
              <span className="text-xs/4 opacity-70">{describeSpot(spot, directions)}</span>
            </button>
          </div>
        </>
      )}
    </>
  )
}
