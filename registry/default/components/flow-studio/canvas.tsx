"use client"

import * as React from "react"
import { Plus } from "lucide-react"

import { canConnect, missingIn, START, stepAt, kindOf, type Flow, type FlowEdit, type Result, type Spot, type StepKind } from "@/registry/default/lib/flow-studio/flow"
import { cardWidth, headHeight, wayKey, type River } from "@/registry/default/lib/flow-studio/river"
import { flagged, focusRing, plural, shine } from "@/registry/default/components/flow-studio/parts"
import { cn } from "@/lib/utils"

export type Picked = { type: "step"; id: string } | { type: "way"; spot: Spot } | { type: "work"; id: string; group?: string } | { type: "group"; key: string } | { type: "publish" } | { type: "open" } | null

export type FlowCanvasProps = {
  flow: Flow
  kinds: StepKind[]
  results: Result[]
  edits: FlowEdit[]
  untried: Set<string>
  picked: Picked
  /** Only these lines stand out. Empty for all. */
  lit: Set<string>
  asking: boolean
  icons?: Record<string, React.ReactNode>
  river: River
  zoom: number
  /** Where the river starts, in pixels. */
  offset: { x: number; y: number }
  onPick: (picked: Picked) => void
  onConnect: (spot: Spot, to: string) => void
  onMove: (id: string, spot: Spot) => void
}

type Drag = { type: "way"; spot: Spot; x: number; y: number; toX: number; toY: number; over?: string } | { type: "step"; id: string; toX: number; toY: number; over?: string }

export function FlowCanvas({ flow, kinds, results, edits, untried, picked, lit, asking, icons = {}, river, zoom, offset, onPick, onConnect, onMove }: FlowCanvasProps) {
  const plane = React.useRef<HTMLDivElement>(null)
  const [drag, setDrag] = React.useState<Drag | null>(null)
  /** A drag ends with a click on what it started on. That click is not meant as one. */
  const dragged = React.useRef(false)

  const editOf = new Map(edits.map((edit) => [edit.stepId, edit.what]))
  const byId = new Map(results.map((result) => [result.item.id, result]))
  const stopped = new Map<string, Result[]>()
  for (const result of results) {
    const { end } = result.after
    if (end.type !== "done") stopped.set(end.stepId, [...(stopped.get(end.stepId) ?? []), result])
  }

  const pointAt = (event: React.PointerEvent) => {
    const rect = plane.current!.getBoundingClientRect()
    return { toX: (event.clientX - rect.left) / zoom, toY: (event.clientY - rect.top) / zoom }
  }
  const under = (event: React.PointerEvent, name: "step" | "way") =>
    (document.elementsFromPoint?.(event.clientX, event.clientY) ?? []).map((element) => element.closest<HTMLElement>(`[data-${name}]`)?.dataset[name]).find(Boolean)

  const move = (event: React.PointerEvent) => {
    if (!drag) return
    const to = pointAt(event)
    if (drag.type === "way") {
      const over = under(event, "step")
      setDrag({ ...drag, ...to, over: over && canConnect(flow, drag.spot, over) ? over : undefined })
    } else setDrag({ ...drag, ...to, over: under(event, "way") })
  }
  const drop = () => {
    if (!drag) return
    // After the click that ends this drag, a press on Enter counts again.
    setTimeout(() => void (dragged.current = false))
    if (drag.over && drag.type === "way") onConnect(drag.spot, drag.over)
    const way = drag.type === "step" && river.ways.find((one) => one.key === drag.over)
    if (way && drag.type === "step") onMove(drag.id, { from: way.from, way: way.way })
    setDrag(null)
  }
  /** Fingers scroll the canvas. On a touch screen, the cards do what dragging does here. */
  const canDrag = (event: React.PointerEvent) => event.button === 0 && event.pointerType !== "touch"

  const chosenWork = picked?.type === "work" ? byId.get(picked.id) : undefined
  const ghost = chosenWork && (chosenWork.state === "different" || chosenWork.state === "untested" || chosenWork.state === "failed") ? ghostOf(river, chosenWork) : null

  return (
    <div
      ref={plane}
      role="group"
      aria-label="Workflow"
      className={cn("absolute top-0 left-0 origin-top-left transition-transform duration-400 ease-spring motion-reduce:transition-none", drag && "cursor-grabbing select-none")}
      style={{ width: river.width, height: river.height, transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})` }}
      onPointerMove={move}
      onPointerUp={drop}
      onPointerCancel={() => setDrag(null)}
    >
              {river.steps.map(({ id, x, y, height: tall, count, connected }) => {
                const step = stepAt(flow, id)
                const kind = step && kindOf(kinds, step)
                const missing = step ? missingIn(kinds, step) : []
                const held = stopped.get(id) ?? []
                const waiting = held.some((result) => result.after.end.type === "waiting")
                const failed = held.filter((result) => result.after.end.type === "failed")
                const chosen = picked?.type === "step" && picked.id === id
                const [say, tone] =
                  id === START
                    ? ["", ""]
                    : missing.length
                      ? ["Not filled in", flagged]
                      : !connected
                        ? ["Nothing leads here", flagged]
                        : asking && waiting
                          ? [`Asking about ${held.length}`, shine]
                          : failed.length
                            ? [plural(failed.length, "error"), "text-foreground"]
                            : held.length
                              ? [`${held.length} not tested`, flagged]
                              : untried.has(id)
                                ? ["No past work came here", flagged]
                                : editOf.has(id)
                                  ? [editOf.get(id) === "added" ? "New" : "Changed", "text-muted-foreground"]
                                  : ["", ""]
                return (
                  <div
                    key={id}
                    data-slot="flow-studio-step"
                    data-step={id === START ? undefined : id}
                    className="absolute transition-[left,top] duration-400 ease-spring motion-reduce:transition-none"
                    style={{ left: x, top: y, width: cardWidth, height: tall }}
                  >
                    {say && <span className={cn("absolute bottom-full left-1 mb-0.5 text-xs font-medium whitespace-nowrap", tone)}>{say}</span>}
                    <div
                      className={cn(
                        "h-full overflow-hidden rounded-xl border bg-card transition-[box-shadow,border-color,opacity]",
                        id === START ? "bg-transparent" : "shadow-lift",
                        chosen && "border-foreground/60 ring-3 ring-foreground/10",
                        drag?.type === "way" && drag.over === id && "border-foreground ring-3 ring-foreground/20",
                        drag?.type === "step" && drag.id === id && "opacity-50",
                        !connected && "border-dashed shadow-none"
                      )}
                    >
                      {step ? (
                        <button
                          type="button"
                          aria-label={[step.name, kind?.summary?.(step.settings), `${count} came here`, say].filter(Boolean).join(". ")}
                          aria-current={chosen ? "true" : undefined}
                          onPointerDown={(event) => {
                            dragged.current = false
                            if (!canDrag(event)) return
                            const at = { x: event.clientX, y: event.clientY }
                            const button = event.currentTarget
                            const wait = (next: PointerEvent) => {
                              if (Math.hypot(next.clientX - at.x, next.clientY - at.y) < 6) return
                              dragged.current = true
                              stop()
                              setDrag({ type: "step", id, toX: -1000, toY: -1000 })
                            }
                            const stop = () => {
                              button.ownerDocument.removeEventListener("pointermove", wait)
                              button.ownerDocument.removeEventListener("pointerup", stop)
                            }
                            button.ownerDocument.addEventListener("pointermove", wait)
                            button.ownerDocument.addEventListener("pointerup", stop)
                          }}
                          onClick={() => !dragged.current && onPick({ type: "step", id })}
                          className={cn("relative block w-full rounded-t-xl px-3 text-left hover:bg-muted", focusRing, "focus-visible:-outline-offset-2")}
                          style={{ height: headHeight }}
                        >
                          <span className="flex items-center gap-1.5 text-[0.8125rem]/5 font-semibold [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:stroke-2">
                            {icons[step.kind]}
                            <span className="truncate">{step.name}</span>
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">{kind?.summary?.(step.settings) || kind?.label}</span>
                        </button>
                      ) : (
                        <div className="flex flex-col justify-center px-3" style={{ height: headHeight }}>
                          <span className="truncate text-[0.8125rem]/5 font-semibold">{flow.trigger}</span>
                          <span className="text-xs text-muted-foreground">{results.length} came in</span>
                        </div>
                      )}
                      <div className="h-full border-t bg-muted/60" />
                    </div>
                  </div>
                )
              })}

              <svg aria-hidden className="pointer-events-none absolute top-0 left-0 overflow-visible" width={river.width} height={river.height} style={{ position: "absolute" }}>
                {river.ways.map((way) => (
                  way.count === 0 && <path key={way.key} d={way.line} fill="none" strokeDasharray="2 5" strokeLinecap="round" strokeWidth={1.5} className="stroke-foreground/35" />
                ))}
                {river.strands
                  .map((strand, index) => ({ strand, index, result: byId.get(strand.id)! }))
                  // What matters most is drawn last, so it lies on top.
                  .sort((a, b) => weight(a.result) - weight(b.result))
                  .map(({ strand, index, result }) => {
                    const chosen = picked?.type === "work" && picked.id === strand.id
                    const dim = lit.size > 0 && !lit.has(strand.id)
                    const open = result.state === "untested"
                    return (
                      <g key={strand.id} className={cn("transition-opacity duration-300 motion-reduce:transition-none", dim && "opacity-20")}>
                        <path
                          // A line that takes another way is drawn anew, so the eye catches it.
                          key={strand.route}
                          data-slot="flow-studio-strand"
                          data-state={result.state}
                          d={strand.path}
                          fill="none"
                          pathLength={100}
                          strokeDasharray={100}
                          strokeLinecap="round"
                          strokeWidth={chosen ? 3.5 : result.state === "same" ? 1.25 : 2}
                          className={cn(
                            "animate-agent-countdown transition-[d,stroke,stroke-width] duration-400 motion-reduce:animate-none motion-reduce:transition-none",
                            open ? "stroke-attention" : result.state === "same" && !chosen ? "stroke-foreground/28" : "stroke-foreground"
                          )}
                          style={{ animationDuration: "900ms", animationDelay: `${Math.min(index * 9, 500)}ms`, animationFillMode: "both", animationTimingFunction: "cubic-bezier(0.4, 0, 0.2, 1)" }}
                        />
                        {strand.stopped && <circle cx={strand.end.x} cy={strand.end.y} r={chosen ? 4 : 2.5} className={open ? "fill-attention" : "fill-foreground"} />}
                        <path d={strand.path} fill="none" stroke="transparent" data-hit="" pointerEvents="stroke" strokeWidth={6} className="cursor-pointer" onClick={() => onPick({ type: "work", id: strand.id })}>
                          <title>{result.item.label}</title>
                        </path>
                      </g>
                    )
                  })}
                {ghost && (
                  <g data-slot="flow-studio-ghost">
                    <path d={ghost.path} fill="none" strokeWidth={2} strokeDasharray="1 6" strokeLinecap="round" className="stroke-foreground" />
                    <circle cx={ghost.x} cy={ghost.y} r={4.5} strokeWidth={2} className="fill-card stroke-foreground" />
                  </g>
                )}
                {drag?.type === "way" && <path d={`M${drag.x} ${drag.y}L${drag.toX} ${drag.toY}`} fill="none" strokeWidth={2} strokeLinecap="round" className="stroke-foreground" />}
              </svg>

              {river.ways.map((way) => {
                const chosen = picked?.type === "way" && wayKey(picked.spot) === way.key
                const from = way.from === START ? flow.trigger : stepAt(flow, way.from)!.name
                const name = way.label ? `${from}, ${way.label}` : from
                return (
                  <React.Fragment key={way.key}>
                    {way.label && (
                      <span className="pointer-events-none absolute flex max-w-34 -translate-x-full gap-1 rounded-sm bg-card/85 px-1 text-xs whitespace-nowrap" style={{ left: way.x - 5, top: way.labelY }}>
                        <span className="truncate font-medium">{way.label}</span> <span className="text-muted-foreground">{way.count}</span>
                      </span>
                    )}
                    <span
                      aria-hidden
                      title="Drag to another step"
                      onPointerDown={(event) => {
                        if (!canDrag(event)) return
                        event.preventDefault()
                        setDrag({ type: "way", spot: { from: way.from, way: way.way }, x: way.x, y: way.y, toX: way.x, toY: way.y })
                      }}
                      className="absolute size-3 -translate-1/2 cursor-crosshair rounded-full border-2 border-foreground/70 bg-card transition-transform hover:scale-140 motion-reduce:transition-none pointer-coarse:hidden"
                      style={{ left: way.x, top: way.y }}
                    />
                    <button
                      type="button"
                      data-way={way.key}
                      aria-label={way.to ? `Add a step after ${name}` : `Add a step at the end of ${name}`}
                      aria-current={chosen ? "true" : undefined}
                      onClick={() => onPick({ type: "way", spot: { from: way.from, way: way.way } })}
                      className={cn(
                        "absolute grid size-5 -translate-1/2 place-items-center rounded-full border bg-card text-muted-foreground transition-[left,top,transform,background-color,color] duration-400 before:absolute before:-inset-2 pointer-coarse:before:-inset-3 hover:scale-120 hover:bg-primary hover:text-primary-foreground motion-reduce:transition-none",
                        focusRing,
                        (chosen || (drag?.type === "step" && drag.over === way.key)) && "scale-120 bg-primary text-primary-foreground",
                        drag?.type === "step" && "ring-4 ring-foreground/10"
                      )}
                      style={{ left: way.plus.x, top: way.plus.y }}
                    >
                      <Plus aria-hidden className="size-3" />
                    </button>
                  </React.Fragment>
                )
              })}
              {drag?.type === "step" && (
                <span className="pointer-events-none absolute z-10 rounded-lg border bg-card px-2.5 py-1.5 text-[0.8125rem] font-semibold whitespace-nowrap shadow-lift" style={{ left: drag.toX + 10, top: drag.toY + 10 }}>
                  {stepAt(flow, drag.id)?.name}
                </span>
              )}
    </div>
  )
}

/** The way it goes in the published version, from where the two versions part. */
function ghostOf(river: River, { before, after }: Result): { path: string; x: number; y: number } | null {
  let shared = 0
  while (shared < before.hops.length && before.hops[shared]!.stepId === after.hops[shared]?.stepId && before.hops[shared]!.way === after.hops[shared]?.way) shared++
  const from = Math.max(0, shared - 1)
  // Steps that you removed are not on the canvas any more, so the line skips them.
  const stops = before.hops.slice(from).flatMap((hop) => {
    const box = river.steps.find((step) => step.id === hop.stepId)
    const way = river.ways.find((one) => one.from === hop.stepId && one.way === hop.way)
    return box ? [{ x: box.x, in: box.y + box.height - (box.height - headHeight) / 2, out: way?.y ?? box.y + headHeight + (box.height - headHeight) / 2 }] : []
  })
  if (stops.length < 2) return null
  let path = ""
  stops.forEach((stop, index) => {
    const last = stops[index - 1]
    if (!last) return void (path = `M${stop.x + cardWidth} ${stop.out}`)
    const half = (last.x + cardWidth + stop.x) / 2
    const inner = stop.x + cardWidth / 2
    path += `C${half} ${last.out} ${half} ${stop.in} ${stop.x} ${stop.in}C${inner} ${stop.in} ${inner} ${stop.out} ${stop.x + cardWidth} ${stop.out}`
  })
  const end = stops.at(-1)!
  return { path, x: end.x + cardWidth, y: end.out }
}

const weight = (result: Result) => ({ same: 0, untested: 1, different: 2, failed: 3 })[result.state]
