"use client"

import * as React from "react"
import { Plus } from "lucide-react"

import {
  askedSpot,
  contours,
  describeSpot,
  layoutLabels,
  longestLabel,
  pictureShape,
  readPlace,
  spotDistance,
  type Directions,
  type Idea,
  type Label,
  type LabelSide,
  type Point,
  type Size,
  type Spot,
} from "@/registry/pro/option-space/option-space-lib"
import type { Making } from "@/registry/pro/option-space/use-option-space"
import { cn } from "@/lib/utils"

const still = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches
const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value))
const levels = [0.3, 0.75, 1.35, 2.1, 3, 4.1, 5.4, 7]

function useSize(ref: React.RefObject<HTMLElement | null>): Size {
  const [size, setSize] = React.useState({ width: 960, height: 600 })
  React.useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const read = () => element.clientWidth > 0 && element.clientHeight > 0 && setSize({ width: element.clientWidth, height: element.clientHeight })
    read()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(read)
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])
  return size
}

/** An idea on its way to a new place keeps its old one until the AI says where it goes. */
export type MapItem = { idea: Idea; across: number | null; up: number | null; waiting: boolean; yours: boolean }

type Body = Spot & { speedAcross: number; speedUp: number; pull: number }

export type SpaceMapProps = {
  items: MapItem[]
  directions: Directions
  makings: Making[]
  chosenId: string | null
  one: string
  /** A spot that waits for a second press. */
  pin: Spot | null
  onPin: (spot: Spot | null) => void
  onChoose: (id: string | null) => void
  onMake: (spot: Spot, aspect: number) => void
  onMove: (id: string, spot: Spot) => void
}

export function SpaceMap({ items, directions, makings, chosenId, one, pin, onPin, onChoose, onMake, onMove }: SpaceMapProps) {
  const plot = React.useRef<HTMLDivElement>(null)
  const size = useSize(plot)
  const compact = size.width < 560
  const aspect = size.width / size.height
  // Ideas at the very end of a direction still need room for half a dot.
  const inset = compact ? 12 : 20
  const toPoint = React.useCallback(
    (spot: Spot): Point => ({ x: inset + spot.across * (size.width - 2 * inset), y: size.height - inset - spot.up * (size.height - 2 * inset) }),
    [size, inset]
  )
  const toSpot = (x: number, y: number): Spot => ({ across: clamp((x - inset) / (size.width - 2 * inset)), up: clamp((size.height - inset - y) / (size.height - 2 * inset)) })

  // ---- Where everything is, and where it is going ----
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
  placed.forEach(({ idea, target, asked }, index) => {
    if (bodies.current.has(idea.id)) return
    const from = still() ? target : (asked ?? { across: 0.5, up: 0.5 })
    bodies.current.set(idea.id, { ...from, speedAcross: 0, speedUp: 0, pull: 70 + ((index * 37) % 60) })
  })
  const present = new Set(items.map(({ idea }) => idea.id))
  for (const id of bodies.current.keys()) if (!present.has(id)) bodies.current.delete(id)

  const goal = React.useRef({ placed, dragId: drag?.id, toPoint, size, compact })
  const draw = React.useCallback(() => {
    const { toPoint, size, compact } = goal.current
    const points: Point[] = []
    for (const [id, body] of bodies.current) {
      const { x, y } = toPoint(body)
      points.push({ x, y })
      const node = nodes.current.get(id)
      if (node) node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
      for (const line of ties.current?.querySelectorAll<SVGLineElement>("line") ?? []) {
        if (line.dataset.to !== id) continue
        line.setAttribute("x2", String(x))
        line.setAttribute("y2", String(y))
      }
    }
    contours(points, size, levels, compact ? 26 : 46).forEach((path, index) => hills.current[index]?.setAttribute("d", path))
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
  const labels = React.useMemo(
    () =>
      layoutLabels(
        placed.map(({ idea, target }) => ({ id: idea.id, text: idea.text, picture: Boolean(idea.picture), rank: idea.id === chosenId ? 2 : idea.kept ? 1 : 0, ...toPoint(target) })),
        size,
        compact
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the signature stands for every place
    [signature, chosenId, items, toPoint, size, compact]
  )

  // ---- Moving around with the arrow keys ----
  const [entry, setEntry] = React.useState<string | null>(null)
  const entryId = placed.some(({ idea }) => idea.id === entry) ? entry : (placed[0]?.idea.id ?? null)
  const walk = (from: Spot, id: string, key: string) => {
    const [dx, dy] = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[key] ?? [0, 0]
    let best: { id: string; far: number } | null = null
    for (const { idea, target } of placed) {
      const [across, up] = [target.across - from.across, (target.up - from.up) / aspect]
      const ahead = across * dx! + up * dy!
      if (idea.id === id || ahead <= 0.001) continue
      const far = ahead + 2.5 * Math.abs(across * dy! + up * dx!)
      if (!best || far < best.far) best = { id: idea.id, far }
    }
    if (best) nodes.current.get(best.id)?.querySelector("button")?.focus()
  }

  const press = React.useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const pointerSpot = (event: { clientX: number; clientY: number }) => {
    const box = plot.current!.getBoundingClientRect()
    return toSpot(event.clientX - box.left, event.clientY - box.top)
  }

  const chosenAi = chosen && { across: readPlace(chosen.idea, directions.across).ai, up: readPlace(chosen.idea, directions.up).ai }
  const guess = chosenAi?.across && chosenAi.up ? { spot: { across: chosenAi.across.at, up: chosenAi.up.at }, give: { across: chosenAi.across.give, up: chosenAi.up.give } } : null
  const guessPoint = guess && toPoint(guess.spot)
  const chosenPoint = chosen && toPoint(chosen.target)
  const askedPoint = chosen?.asked && toPoint(chosen.asked)
  const away = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y) > 12

  return (
    <div data-slot="space-map" className="relative h-[clamp(22rem,52dvh,44rem)] @4xl:h-[clamp(26rem,66dvh,44rem)] overflow-hidden rounded-2xl border bg-card select-none">
      <Ends directions={directions} />
      <div ref={plot} className="absolute inset-y-0 right-0 bottom-10 left-9 sm:left-11">
        <svg aria-hidden width={size.width} height={size.height} className="pointer-events-none overflow-visible" style={{ position: "absolute", inset: 0 }}>
          {levels.map((level, index) => (
            <path
              key={level}
              ref={(path) => void (hills.current[index] = path)}
              fillRule="evenodd"
              strokeWidth={index % 4 === 3 ? 1.25 : 0.75}
              className={cn("fill-foreground/[0.022] dark:fill-foreground/[0.03]", index % 4 === 3 ? "stroke-foreground/25" : "stroke-foreground/14")}
            />
          ))}
        </svg>

        <Aim
          size={size}
          aspect={aspect}
          toPoint={toPoint}
          pointerSpot={pointerSpot}
          directions={directions}
          spots={placed.map(({ target }) => target)}
          one={one}
          pin={pin}
          onPin={onPin}
          onMake={onMake}
          onLeave={() => onChoose(null)}
          compact={compact}
        />

        {/* What belongs to the chosen idea: where it was asked for, and what the AI thought. */}
        <svg aria-hidden width={size.width} height={size.height} className="pointer-events-none fill-none" style={{ position: "absolute", inset: 0 }}>
          <g ref={ties} key={chosenId}>
            {guess && guessPoint && (guess.give.across || guess.give.up) ? (
              <ellipse
                cx={guessPoint.x}
                cy={guessPoint.y}
                rx={Math.max(8, (guess.give.across ?? 0) * (size.width - 2 * inset))}
                ry={Math.max(8, (guess.give.up ?? 0) * (size.height - 2 * inset))}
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
            {chosen?.yours && guessPoint && chosenPoint && away(guessPoint, chosenPoint) && (
              <>
                <line data-to={chosen.idea.id} x1={guessPoint.x} y1={guessPoint.y} x2={chosenPoint.x} y2={chosenPoint.y} className="stroke-foreground/35" />
                <circle cx={guessPoint.x} cy={guessPoint.y} r="4.5" strokeWidth="1.5" className="fill-card stroke-foreground/60" />
              </>
            )}
          </g>
        </svg>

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
              className={cn("absolute top-0 left-0 size-0 hover:z-20 focus-within:z-20", isChosen && "z-10", held && "z-30")}
              style={{ transform: `translate(${body.x.toFixed(1)}px, ${body.y.toFixed(1)}px)` }}
            >
              <button
                type="button"
                tabIndex={idea.id === entryId ? 0 : -1}
                aria-pressed={isChosen}
                aria-label={`${idea.text}. ${waiting ? "Being placed" : `${describeSpot(target, directions)}, ${yours ? "placed by you" : "the AI’s guess"}`}${idea.kept ? ", kept" : ""}`}
                className={cn("group absolute -top-3.5 -left-3.5 grid size-7 touch-none place-items-center rounded-full outline-none", held ? "cursor-grabbing" : "cursor-pointer")}
                onFocus={() => setEntry(idea.id)}
                onKeyDown={(event) => {
                  if (event.key.startsWith("Arrow")) {
                    event.preventDefault()
                    walk(target, idea.id, event.key)
                  } else if (event.key === "Escape") onChoose(null)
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
                  from.moved = true
                  setDrag({ id: idea.id, spot: pointerSpot(event) })
                }}
                onPointerUp={(event) => {
                  const from = press.current
                  if (from?.moved) {
                    onMove(idea.id, pointerSpot(event))
                    onChoose(idea.id)
                  }
                  setDrag(null)
                  // The click that follows a drag must not count as a click.
                  setTimeout(() => press.current === from && (press.current = null))
                }}
                onPointerCancel={() => {
                  press.current = null
                  setDrag(null)
                }}
                onClick={() => {
                  if (!press.current?.moved) onChoose(isChosen ? null : idea.id)
                }}
              >
                <Mark idea={idea} label={apart ? label : undefined} chosen={isChosen} yours={yours} waiting={waiting} held={held} />
              </button>
            </div>
          )
        })}

        {makings.map((making) => {
          const spot = askedSpot(making.asked, directions)
          if (!spot) return null
          const { x, y } = toPoint(spot)
          const right = x > size.width - 170
          return (
            <div key={making.id} className="pointer-events-none absolute top-0 left-0 z-20" style={{ transform: `translate(${x}px, ${y}px)` }}>
              <svg aria-hidden width="44" height="44" className="absolute -top-5.5 -left-5.5 fill-none">
                <circle cx="22" cy="22" r="14" strokeWidth="1.5" strokeDasharray="4 6" className={cn(making.status === "running" ? "animate-agent-fork stroke-foreground motion-reduce:animate-none" : "stroke-attention")} />
              </svg>
              {making.draft.picture ? (
                <img src={making.draft.picture} alt="" draggable={false} className="absolute max-w-none -translate-1/2 rounded-[3px] shadow-lift" style={{ width: compact ? 44 : 72, height: (compact ? 44 : 72) * pictureShape }} />
              ) : (
                <span className={cn("absolute top-0 -translate-y-1/2 text-lg/6 font-semibold tracking-tight whitespace-nowrap", right ? "right-6" : "left-6")}>{making.draft.text}</span>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** The names of the two directions, written along the edges like on a paper map. */
function Ends({ directions: { across, up } }: { directions: Directions }) {
  const end = "max-w-[45%] truncate text-sm font-semibold tracking-tight sm:text-base"
  const line = "relative h-px flex-1 bg-foreground/20 after:absolute after:top-1/2 after:right-0 after:size-1.5 after:-translate-y-1/2 after:rotate-45 after:border-t after:border-r after:border-foreground/50"
  return (
    <div aria-hidden className="pointer-events-none">
      <div className="absolute right-4 bottom-0 left-9 flex h-10 items-center gap-3 sm:left-11">
        <span key={`from ${across.from}`} className={cn(end, "animate-agent-word motion-reduce:animate-none")}>{across.from}</span>
        <span className={line} />
        <span key={`to ${across.to}`} className={cn(end, "animate-agent-word motion-reduce:animate-none")}>{across.to}</span>
      </div>
      <div className="absolute top-4 bottom-10 left-0 w-9 sm:w-11">
        <div className="flex size-full rotate-180 items-center justify-between gap-3 [writing-mode:vertical-rl]">
          <span key={`from ${up.from}`} className={cn(end, "max-h-[45%] max-w-none animate-agent-word motion-reduce:animate-none")}>{up.from}</span>
          <span className="w-px flex-1 bg-foreground/20" />
          <span key={`to ${up.to}`} className={cn(end, "max-h-[45%] max-w-none animate-agent-word motion-reduce:animate-none")}>{up.to}</span>
        </div>
      </div>
    </div>
  )
}

const besides: Record<LabelSide, string> = {
  right: "left-[calc(50%+9px)] top-1/2 -translate-y-1/2",
  left: "right-[calc(50%+9px)] top-1/2 -translate-y-1/2",
  above: "bottom-[calc(50%+7px)] left-1/2 -translate-x-1/2",
  below: "top-[calc(50%+7px)] left-1/2 -translate-x-1/2",
  middle: "top-1/2 left-1/2 -translate-1/2",
}

type MarkProps = { idea: Idea; label: Label | undefined; chosen: boolean; yours: boolean; waiting: boolean; held: boolean }

/** A dot with the idea next to it. Hollow is the AI's guess, solid is where a person put it. */
function Mark({ idea, label, chosen, yours, waiting, held }: MarkProps) {
  const dot = (
    <span
      aria-hidden
      className={cn(
        "size-2.25 rounded-full border-[1.5px] transition-[scale,background-color,box-shadow] duration-200 group-hover:scale-140 group-focus-visible:ring-2 group-focus-visible:ring-ring group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-card motion-reduce:transition-none",
        yours ? "border-foreground bg-foreground" : "border-foreground/70 bg-card",
        waiting && "border-dashed opacity-50",
        (chosen || held) && "scale-140 shadow-[0_0_0_3px_var(--card),0_0_0_4px_var(--foreground)]"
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
            "pointer-events-none absolute top-1/2 left-1/2 -translate-1/2 rounded-[3px] transition-[width,height,opacity,box-shadow] duration-300 motion-reduce:transition-none",
            label ? "pointer-events-auto shadow-lift" : "opacity-0 shadow-lift group-hover:opacity-100 group-focus-visible:opacity-100",
            waiting && "opacity-60",
            "group-focus-visible:ring-2 group-focus-visible:ring-ring",
            chosen && "ring-2 ring-foreground ring-offset-2 ring-offset-card"
          )}
          style={{ width, height: width * pictureShape }}
        >
          <img src={idea.picture} alt="" draggable={false} className="size-full rounded-[3px]" />
          <span className={cn("absolute -right-1.5 -bottom-1.5 grid size-4 place-items-center rounded-full bg-card", !idea.kept && "size-3.5")}>
            <span className={cn("size-2 rounded-full border-[1.5px]", yours ? "border-foreground bg-foreground" : "border-foreground/70", idea.kept && "size-2.5 border-foreground ring-1 ring-foreground ring-offset-2 ring-offset-card")} />
          </span>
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
          "absolute max-w-none truncate rounded-md font-medium tracking-tight whitespace-nowrap transition-[font-size,opacity] duration-300 motion-reduce:transition-none",
          besides[label?.side ?? "above"],
          (chosen || held) && { right: "translate-x-1.5", left: "-translate-x-1.5", above: "-mb-0.5", below: "mt-1.5", middle: "" }[label?.side ?? "above"],
          label ? "opacity-100" : "pointer-events-none bg-card px-1.5 py-0.5 opacity-0 shadow-lift group-hover:opacity-100 group-focus-visible:opacity-100",
          waiting && label && "opacity-45",
          chosen && "font-semibold",
          idea.kept && "bg-primary px-1.5 text-primary-foreground"
        )}
        style={{ fontSize: label?.size ?? 14, lineHeight: 1.3, maxWidth: longestLabel }}
      >
        {idea.text}
      </span>
    </>
  )
}

type AimProps = {
  size: Size
  aspect: number
  compact: boolean
  toPoint: (spot: Spot) => Point
  pointerSpot: (event: { clientX: number; clientY: number }) => Spot
  directions: Directions
  spots: Spot[]
  one: string
  pin: Spot | null
  onPin: (spot: Spot | null) => void
  onMake: (spot: Spot, aspect: number) => void
  onLeave: () => void
}

/** The empty part of the map. The ring grows until it touches the closest idea, so it shows how much room there is. */
function Aim({ size, aspect, compact, toPoint, pointerSpot, directions, spots, one, pin, onPin, onMake, onLeave }: AimProps) {
  const [hover, setHover] = React.useState<Spot | null>(null)
  const down = React.useRef({ type: "mouse", x: 0, y: 0 })
  const help = React.useId()
  const spot = hover ?? pin
  const at = spot && toPoint(spot)
  const near = spot
    ? spots
        .map((other) => ({ other, far: spotDistance(other, spot, aspect) }))
        .sort((a, b) => a.far - b.far)
        .slice(0, 3)
        .map(({ other }) => toPoint(other))
    : []
  const room = at && near[0] ? Math.hypot(near[0].x - at.x, near[0].y - at.y) : 200
  const ring = clamp(room - 8, 10, compact ? 90 : 150)
  const make = (where: Spot) => {
    onPin(null)
    setHover(null)
    onMake(where, aspect)
  }

  return (
    <>
      <button
        type="button"
        aria-label={`Pick a spot on the map for a new ${one}`}
        aria-describedby={help}
        className="absolute inset-0 size-full cursor-crosshair rounded-lg outline-none focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-ring"
        onPointerDown={(event) => void (down.current = { type: event.pointerType, x: event.clientX, y: event.clientY })}
        onPointerMove={(event) => event.pointerType !== "touch" && setHover(pointerSpot(event))}
        onPointerLeave={() => setHover(null)}
        onClick={(event) => {
          // The keyboard has no pointer, so it uses the pin that the arrow keys move.
          if (event.detail === 0) return pin ? make(pin) : onPin({ across: 0.5, up: 0.5 })
          // Letting go somewhere else is a drag that missed an idea, not a wish for a new one.
          if (Math.hypot(event.clientX - down.current.x, event.clientY - down.current.y) > 8) return
          if (down.current.type === "touch") {
            onLeave()
            return onPin(pointerSpot(event))
          }
          make(pointerSpot(event))
        }}
        onKeyDown={(event) => {
          const by = event.shiftKey ? 0.01 : 0.05
          const [across, up] = { ArrowRight: [by, 0], ArrowLeft: [-by, 0], ArrowUp: [0, by], ArrowDown: [0, -by] }[event.key] ?? [0, 0]
          if (event.key === "Escape") onPin(null)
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
        {pin && `${describeSpot(pin, directions)}`}
      </span>
      {spot && at && (
        <>
          <svg aria-hidden width={size.width} height={size.height} className="pointer-events-none overflow-hidden fill-none" style={{ position: "absolute", inset: 0 }}>
            <path d={`M${at.x} 0V${size.height}M0 ${at.y}H${size.width}`} className="stroke-foreground/12" />
            {near.map((point, index) => (
              <path key={index} d={`M${at.x} ${at.y}L${point.x} ${point.y}`} strokeDasharray="1 5" strokeLinecap="round" strokeWidth="1.5" className="stroke-foreground/45" />
            ))}
            <circle cx={at.x} cy={at.y} r={ring} className="fill-card/60 stroke-foreground/45" />
            <path d={`M${at.x - 5} ${at.y}h10M${at.x} ${at.y - 5}v10`} strokeWidth="1.5" strokeLinecap="round" className="stroke-foreground" />
          </svg>
          <div
            className={cn("absolute top-0 left-0 z-30 flex w-52 justify-center", hover && "pointer-events-none")}
            style={{ transform: `translate(${clamp(at.x - 104, 4, Math.max(4, size.width - 212))}px, ${at.y + 82 > size.height ? at.y - 78 : at.y + 14}px)` }}
          >
            <button
              type="button"
              tabIndex={-1}
              aria-hidden={hover ? true : undefined}
              onClick={() => make(spot)}
              className="flex flex-col items-center rounded-lg bg-primary px-3 py-2 text-center text-primary-foreground shadow-lift"
            >
              <span className="flex items-center gap-1 text-[0.8125rem]/5 font-medium">
                <Plus aria-hidden className="size-3.5" /> Make the missing {one}
              </span>
              <span className="text-xs/4 opacity-70">{describeSpot(spot, directions)}</span>
            </button>
          </div>
        </>
      )}
    </>
  )
}
