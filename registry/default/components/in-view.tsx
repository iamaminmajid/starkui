"use client"

import * as React from "react"
import { Bookmark, ChevronLeft, ChevronRight, FileText, Pause, Pin, PinOff, Play, ScrollText, UserRound, Wrench, type LucideIcon } from "lucide-react"

import {
  changesOf,
  findMisses,
  fitNext,
  keptState,
  mattersOf,
  readRun,
  removalOf,
  stateAt,
  wholeSize,
  type KeptItem,
  type ReadRun,
  type ViewChange,
  type ViewKind,
  type ViewMiss,
  type ViewRun,
} from "@/registry/default/lib/in-view"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
const control = cn(
  "inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-[transform,background-color,color] hover:bg-muted hover:text-foreground active:scale-97 disabled:pointer-events-none disabled:opacity-40 motion-reduce:transition-none [&_svg]:size-4 [&_svg]:stroke-[1.75]",
  focus
)
const stripes = "bg-[repeating-linear-gradient(135deg,currentColor_0_2px,transparent_2px_5px)]"

const rowHeight = 34
const shownInside = 7
const shownOutside = 4
const playMs = 1500
const glideMs = 420

const kinds: Record<ViewKind, { label: string; icon: LucideIcon; bar: string; area: string }> = {
  instruction: { label: "Instruction", icon: ScrollText, bar: "bg-foreground/90", area: "fill-foreground/90" },
  message: { label: "Message", icon: UserRound, bar: "bg-foreground/65", area: "fill-foreground/65" },
  memory: { label: "Memory", icon: Bookmark, bar: "bg-foreground/48", area: "fill-foreground/48" },
  tool: { label: "Tool result", icon: Wrench, bar: "bg-foreground/32", area: "fill-foreground/32" },
  file: { label: "File", icon: FileText, bar: "bg-foreground/18", area: "fill-foreground/18" },
}

const missText: Record<ViewMiss["state"], string> = {
  shortened: "cut short",
  summary: "only in a summary",
  out: "not in view",
  never: "never in view",
}

const listOf = (words: string[]) => new Intl.ListFormat("en").format(words)
const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`

function percentOf(size: number, limit: number, estimated = false) {
  if (limit <= 0 || size <= 0) return "0%"
  const share = (size / limit) * 100
  return share < 1 ? "<1%" : `${estimated ? "~" : ""}${Math.round(share)}%`
}

const defaultAmount = (size: number) => `${Math.round(size).toLocaleString("en")} tokens`

/** "step 6", or "step 5 or 6" when nobody recorded the step in between. */
function stepsOf({ from, index }: ViewChange) {
  if (from === index) return `step ${index + 1}`
  return index - from === 1 ? `step ${from + 1} or ${index + 1}` : `one of steps ${from + 1} to ${index + 1}`
}

/** Puts rows next to what they name, without letting them overlap. */
function spread(middles: number[], height: number) {
  const tops: number[] = []
  middles.forEach((middle, at) => tops.push(Math.max(middle - rowHeight / 2, at > 0 ? tops[at - 1]! + rowHeight : 0)))
  let bottom = height
  for (let at = tops.length - 1; at >= 0; at--) {
    tops[at] = Math.max(at * rowHeight, Math.min(tops[at]!, bottom - rowHeight))
    bottom = tops[at]!
  }
  return tops
}

/** Top and bottom in the column, top of the row, and how visible it is. */
type Place = [from: number, to: number, row: number, seen: number]

/** Moves everything from where it is now to where it belongs. Things that weren't there fade in. */
function useGlide(target: Record<string, Place>) {
  const [shown, setShown] = React.useState(target)
  const latest = React.useRef(shown)
  const key = JSON.stringify(target)

  React.useEffect(() => {
    const goal = JSON.parse(key) as Record<string, Place>
    const set = (next: Record<string, Place>) => {
      latest.current = next
      setShown(next)
    }
    const start = latest.current
    if (JSON.stringify(start) === key) return
    if (document.hidden || (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false)) return set(goal)
    const began = performance.now()
    let request = requestAnimationFrame(function tick(now) {
      const passed = Math.min(1, Math.max(0, now - began) / glideMs)
      if (passed === 1) return set(goal)
      const eased = 1 - (1 - passed) ** 3
      set(
        Object.fromEntries(
          Object.entries(goal).map(([id, to]) => {
            const from = start[id] ?? [to[0], to[1], to[2], 0]
            return [id, to.map((value, at) => from[at]! + (value - from[at]!) * eased) as Place]
          })
        )
      )
      request = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(request)
  }, [key])

  return (id: string): Place => shown[id] ?? [target[id]![0], target[id]![1], target[id]![2], 0]
}

/** One shape for each stretch in which an item stayed in view. Oldest at the bottom, so it stays put while the view fills up. */
function areasOf(run: ReadRun) {
  const { scale, steps } = run
  const shapes: { key: string; kind: ViewKind | null; path: string }[] = []
  const places = steps.map((step) => {
    let level = scale
    const place = new Map<string, [number, number]>()
    for (const item of step.items) {
      place.set(item.id, [level - item.size, level])
      level -= item.size
    }
    if (step.unexplained > 0) place.set("", [level - step.unexplained, level])
    return place
  })
  for (const id of new Set(places.flatMap((place) => [...place.keys()]))) {
    let start = 0
    while (start < steps.length) {
      if (!places[start]!.has(id)) {
        start++
        continue
      }
      let end = start
      while (places[end + 1]?.has(id)) end++
      const at = (index: number) => places[index]!.get(id)!
      const bend = (x: number, from: number, to: number) => `C${x} ${from} ${x} ${to}`
      const middle = (index: number) => (at(index)[0] + at(index)[1]) / 2
      // It grows out of nothing after a recorded step, and ends in nothing before one.
      const grows = start > 0 && steps[start - 1]!.recorded
      const ends = end + 1 < steps.length && steps[end + 1]!.recorded
      let path = grows ? `M${start - 0.05} ${middle(start)}${bend(start + 0.05, middle(start), at(start)[0])} ${start + 0.15} ${at(start)[0]}` : `M${start} ${at(start)[0]}`
      for (let index = start; index < end; index++) path += `L${index + 0.85} ${at(index)[0]}${bend(index + 1, at(index)[0], at(index + 1)[0])} ${index + 1.15} ${at(index + 1)[0]}`
      path += ends ? `L${end + 0.85} ${at(end)[0]}${bend(end + 0.95, at(end)[0], middle(end))} ${end + 1.05} ${middle(end)}${bend(end + 0.95, middle(end), at(end)[1])} ${end + 0.85} ${at(end)[1]}` : `L${end + 1} ${at(end)[0]}L${end + 1} ${at(end)[1]}`
      for (let index = end; index > start; index--) path += `L${index + 0.15} ${at(index)[1]}${bend(index, at(index)[1], at(index - 1)[1])} ${index - 0.15} ${at(index - 1)[1]}`
      path += grows ? `L${start + 0.15} ${at(start)[1]}${bend(start + 0.05, at(start)[1], middle(start))} ${start - 0.05} ${middle(start)}Z` : `L${start} ${at(start)[1]}Z`
      shapes.push({ key: `${id}:${start}`, kind: run.items.get(id)?.kind ?? null, path })
      start = end + 1
    }
  }
  return shapes
}

type Row = {
  id: string
  size: number
  /** Not in view any more. */
  outside: boolean
  tag?: string
  share: string
}

/** Which items get a row at a step. The rest is counted, so nothing is left out silently. */
function rowsAt(run: ReadRun, index: number, always: string[], all: boolean) {
  const step = run.steps[index]!
  const tagOf = (id: string) => {
    const change = changesOf(run, id).findLast((entry) => entry.index === index)
    return change && index > 0 ? { in: "new", back: "back", shortened: "shortened", whole: "whole again", out: "just left" }[change.kind] : undefined
  }
  const inside: Row[] = step.items.map((item) => ({
    id: item.id,
    size: item.size,
    outside: false,
    tag: tagOf(item.id) ?? (item.shortened ? "shortened" : undefined),
    share: item.sizeKnown ? percentOf(item.size, run.limit, item.estimated) : "size unknown",
  }))
  const weight = (row: Row) => (always.includes(row.id) ? 4 : 0) + (mattersOf(run.items.get(row.id)!) ? 2 : 0) + (row.tag ? 1 : 0) + row.size / run.scale
  const picked = new Set([...inside].sort((a, b) => weight(b) - weight(a)).slice(0, all ? undefined : shownInside).map((row) => row.id))

  const left = step.recorded
    ? [...run.items.values()].flatMap((item) => {
        const state = stateAt(run, item.id, index)
        if (state !== "out" && state !== "summary" && !(state === "never" && mattersOf(item))) return []
        const since = changesOf(run, item.id).findLast((entry) => entry.kind === "out" && entry.index <= index)?.index ?? -1
        const row: Row = {
          id: item.id,
          size: state === "never" ? 0 : (wholeSize(run, item.id)?.size ?? 0),
          outside: true,
          tag: state === "never" ? undefined : since === index ? "just left" : undefined,
          share: state === "summary" ? "in a summary" : state === "never" ? "never in view" : `gone by step ${since + 1}`,
        }
        return [{ row, since }]
      })
    : []
  const outWeight = ({ row, since }: (typeof left)[number]) => (always.includes(row.id) ? 2e6 : 0) + (mattersOf(run.items.get(row.id)!) ? 1e6 : 0) + since
  const outside = left.sort((a, b) => outWeight(b) - outWeight(a)).map((entry) => entry.row)
  return {
    // The newest is on top, and the oldest is next to the way out.
    inside: inside.filter((row) => picked.has(row.id)).reverse(),
    outside: all ? outside : outside.slice(0, shownOutside),
    more: inside.length - picked.size + (all ? 0 : Math.max(0, outside.length - shownOutside)),
  }
}

export type InViewProps = Omit<React.ComponentProps<"section">, "children" | "title"> &
  ViewRun & {
    /** What the run was about, such as "Offer for Nordhafen Clinic". */
    title: string
    /** The id of a step to open at. Defaults to the last answer that missed something, or else the last step. */
    openAt?: string
    /** What a person wants to keep in view. */
    kept?: KeptItem[]
    /** Leave it out when the run has ended, or when your app can't choose what the agent gets. */
    onKeptChange?: (kept: KeptItem[]) => void
    /** Writes a size in words. Defaults to "1,200 tokens". */
    formatSize?: (size: number) => string
  }

/** Everything an agent had in view at each step of a run, drawn to scale, and what was gone when it answered. */
export function InView({ title, items, steps, limit, openAt, kept = [], onKeptChange, formatSize = defaultAmount, className, ...props }: InViewProps) {
  const headingId = React.useId()
  const strip = React.useRef<HTMLInputElement>(null)
  const run = React.useMemo(() => readRun({ items, steps, limit }), [items, steps, limit])
  const misses = React.useMemo(() => findMisses(run), [run])
  const areas = React.useMemo(() => areasOf(run), [run])

  const count = run.steps.length
  const indexOf = (id: string | undefined) => run.steps.findIndex((step) => step.id === id)
  const [stepId, setStepId] = React.useState<string | undefined>(() => openAt ?? run.steps[misses.at(-1)?.index ?? count - 1]?.id)
  const [picked, setPicked] = React.useState<string | null>(null)
  const [pointed, setPointed] = React.useState<string | null>(null)
  const [all, setAll] = React.useState(false)
  const [playing, setPlaying] = React.useState(false)

  const [openedAt, setOpenedAt] = React.useState(openAt)
  if (openedAt !== openAt) {
    setOpenedAt(openAt)
    if (openAt !== undefined) setStepId(openAt)
  }
  // Follows the run, unless the person is looking at an earlier step.
  const newest = run.steps.at(-1)?.id
  const [lastSeen, setLastSeen] = React.useState(newest)
  if (lastSeen !== newest) {
    setLastSeen(newest)
    if (stepId === lastSeen || stepId === undefined) setStepId(newest)
  }

  const found = indexOf(stepId)
  const index = found < 0 ? count - 1 : found
  const step = run.steps[index]
  const go = (to: number) => setStepId(run.steps[Math.min(count - 1, Math.max(0, to))]?.id)

  const running = playing && index < count - 1
  React.useEffect(() => {
    if (!running) return
    const timer = setTimeout(() => setStepId(run.steps[index + 1]?.id), playMs)
    return () => clearTimeout(timer)
  }, [running, index, run])
  if (playing && !running) setPlaying(false)

  const missesHere = misses.filter((miss) => miss.index === index)
  const visible = (id: string | null | undefined) => id && run.items.has(id) && !["before", "unknown"].includes(stateAt(run, id, index))
  const selected = visible(picked) ? picked! : (missesHere[0]?.itemId ?? step?.items.at(-1)?.id)

  // The frame keeps its size from step to step, so the same height always means the same amount.
  const sizes = React.useMemo(() => {
    const rows = run.steps.map((_, at) => rowsAt(run, at, [], false))
    return {
      inside: Math.max(6, ...rows.map((row, at) => row.inside.length + 1 + (run.steps[at]!.unexplained > 0 ? 1 : 0))),
      outside: Math.max(0, ...rows.map((row) => row.outside.length)),
    }
  }, [run])
  const rows = step ? rowsAt(run, index, [selected, picked, ...kept.map((entry) => entry.id)].filter((id) => id != null), all) : { inside: [], outside: [], more: 0 }
  const extra = 1 + (step && step.unexplained > 0 ? 1 : 0)
  const frame = Math.max(sizes.inside, rows.inside.length + extra) * rowHeight
  const toPixels = (size: number) => (size / run.scale) * frame

  const segments: Record<string, [number, number]> = {}
  let level = frame
  for (const item of step?.items ?? []) {
    segments[item.id] = [level - toPixels(item.size), level]
    level -= toPixels(item.size)
  }
  const unexplained: [number, number] = [level - toPixels(step?.unexplained ?? 0), level]
  const free: [number, number] = [0, unexplained[0]]

  const labelled = [
    { id: ":free", at: free },
    ...(extra === 2 ? [{ id: ":unexplained", at: unexplained }] : []),
    ...rows.inside.map((row) => ({ id: row.id, at: segments[row.id]! })),
  ]
  const target: Record<string, Place> = {}
  const tops = spread(labelled.map(({ at }) => (at[0] + at[1]) / 2), frame)
  labelled.forEach(({ id, at }, place) => (target[id] = [at[0], at[1], tops[place]!, 1]))
  // Items without a row still have their place in the column.
  for (const [id, at] of Object.entries(segments)) target[id] ??= [at[0], at[1], at[0], 1]

  const outsideTop = frame + rowHeight + 6
  let edge = outsideTop
  const ghosts = rows.outside.map((row) => {
    const at: [number, number] = [edge, edge + Math.max(row.size > 0 ? 3 : 0, toPixels(row.size))]
    edge = at[1] + 4
    return at
  })
  const outsideTops = spread(ghosts.map((at) => (at[0] + at[1]) / 2 - outsideTop), Infinity)
  rows.outside.forEach((row, place) => (target[row.id] = [...ghosts[place]!, outsideTop + outsideTops[place]!, 1]))
  const outsideRows = Math.max(sizes.outside, rows.outside.length)
  const height = outsideRows > 0 ? Math.max(outsideTop + outsideRows * rowHeight, edge, outsideTop + (outsideTops.at(-1) ?? 0) + rowHeight) : frame
  const placeOf = useGlide(target)

  if (!step) {
    return (
      <section aria-labelledby={headingId} data-slot="in-view" className={cn("rounded-2xl border bg-card px-4.5 py-3.5 text-sm text-card-foreground shadow-xs", className)} {...props}>
        <h3 id={headingId} className="text-base/6 font-semibold tracking-tight">
          {title}
        </h3>
        <p className="mt-1 text-[0.8125rem]/5 text-muted-foreground">No steps yet. What the agent has in view shows here once it starts.</p>
      </section>
    )
  }

  const nameOf = (id: string) => run.items.get(id)?.name ?? "something unnamed"
  const answers = run.steps.filter((entry) => entry.answer)
  const badAnswers = new Set(misses.map((miss) => miss.index)).size
  const blindAnswers = answers.filter((entry) => !entry.recorded).length
  const isMiss = (id: string) => missesHere.some((miss) => miss.itemId === id)
  const over = step.used > run.limit
  const fullness = !step.recorded
    ? "Not recorded"
    : `${step.incomplete ? "At least " : ""}${percentOf(step.used, run.limit, step.estimated)} full`
  const missSentence = step.recorded
    ? missesHere.map((miss) => `“${nameOf(miss.itemId)}” was ${missText[miss.state]} when the agent answered.`)
    : ["Nobody recorded what was in view at this step."]

  // The important things as lines through the run. The ones that went missing come first.
  const lanes = [...run.items.values()]
    .filter((item) => mattersOf(item))
    .map((item) => ({ item, misses: misses.filter((miss) => miss.itemId === item.id) }))
    .sort((a, b) => b.misses.length - a.misses.length)
  const shownLanes = lanes.slice(0, Math.max(3, lanes.filter((lane) => lane.misses.length > 0).length))

  const pickAt = (event: React.PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    if (box.width > 0) go(Math.floor(((event.clientX - box.left) / box.width) * count))
  }
  const active = pointed ?? selected
  const tone = (row: Row) => (isMiss(row.id) ? "text-attention" : row.outside ? "text-muted-foreground" : "")

  const fit = fitNext(run, kept)
  const keptBy = (state: ReturnType<typeof keptState>) => kept.filter((entry) => keptState(run, entry) === state)
  const [asked, followed, ignored, unclear] = [keptBy("asked"), keptBy("kept"), keptBy("ignored"), keptBy("unknown")]
  const named = (entries: KeptItem[]) => listOf(entries.map((entry) => `“${nameOf(entry.id)}”`))
  const toggleKept = (id: string) =>
    onKeptChange?.(kept.some((entry) => entry.id === id) ? kept.filter((entry) => entry.id !== id) : [...kept, { id, after: newest! }])

  const more = (rows.more > 0 || all) && (
    <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className={cn("rounded underline-offset-4 hover:text-foreground hover:underline", focus)}>
      {all ? "Show fewer" : `Show ${rows.more} more`}
    </button>
  )

  return (
    <section
      aria-labelledby={headingId}
      data-slot="in-view"
      className={cn("@container relative rounded-2xl border bg-card text-sm text-card-foreground shadow-xs", className)}
      {...props}
    >
      <header className="flex flex-wrap items-baseline gap-x-4 px-4.5 pt-3.5 pb-3 tabular-nums">
        <h3 id={headingId} className="min-w-0 flex-1 basis-56 text-base/6 font-semibold tracking-tight">
          {title}
        </h3>
        <p className="text-[0.8125rem]/5 text-muted-foreground">
          {plural(answers.length, "answer")}
          {badAnswers > 0 && <span className="text-attention">, {badAnswers} without all that mattered</span>}
          {blindAnswers > 0 && <span className="text-attention">, {blindAnswers} not recorded</span>}
        </p>
      </header>

      <div className="px-4.5">
        <div
          data-slot="in-view-strip"
          className="relative h-24 cursor-pointer touch-pan-y"
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture?.(event.pointerId)
            setPlaying(false)
            pickAt(event)
          }}
          onPointerMove={(event) => event.buttons > 0 && pickAt(event)}
          onPointerUp={() => strip.current?.focus({ preventScroll: true, focusVisible: false } as FocusOptions)}
        >
          <input
            ref={strip}
            type="range"
            aria-label="Step of the run"
            aria-valuetext={`Step ${index + 1} of ${count}, ${step.label}. ${fullness}.`}
            min={0}
            max={count - 1}
            value={index}
            onChange={(event) => {
              setPlaying(false)
              go(Number(event.target.value))
            }}
            className="peer pointer-events-none absolute inset-0 size-full opacity-0"
          />
          <div aria-hidden className="absolute inset-0 overflow-hidden rounded-lg bg-foreground/5">
            <svg viewBox={`0 0 ${count} ${run.scale}`} preserveAspectRatio="none" className="absolute inset-0 size-full">
              {areas.map(({ key, kind, path }) => (
                <path
                  key={key}
                  d={path}
                  vectorEffect="non-scaling-stroke"
                  className={cn("stroke-card stroke-[0.75]", kind ? kinds[kind].area : "fill-attention/35")}
                />
              ))}
            </svg>
            {run.steps.map(
              (entry, at) =>
                !entry.recorded && (
                  <span key={entry.id} className={cn(stripes, "absolute inset-y-0 text-attention/40")} style={{ left: `${(at / count) * 100}%`, width: `${100 / count}%` }} />
                )
            )}
            {run.scale > run.limit && <span className="absolute inset-x-0 border-t border-dashed border-attention" style={{ top: `${(1 - run.limit / run.scale) * 100}%` }} />}
          </div>
          <span
            aria-hidden
            className="absolute -inset-y-1 rounded-lg border-2 border-foreground transition-[left] duration-300 ease-out peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring motion-reduce:transition-none"
            style={{ left: `${(index / count) * 100}%`, width: `${100 / count}%` }}
          />
        </div>

        {count <= 14 && (
          <div aria-hidden className="mt-1.5 flex text-center text-[0.6875rem]/4 text-muted-foreground tabular-nums">
            {run.steps.map((entry, at) => (
              <span key={entry.id} className={cn("min-w-0 flex-1", at === index && "font-medium text-foreground", entry.answer && misses.some((miss) => miss.index === at) && "text-attention")}>
                {entry.answer && count <= 9 ? "Answer" : at + 1}
              </span>
            ))}
          </div>
        )}

        {shownLanes.length > 0 && (
          <div role="group" aria-label="What mattered" className="mt-2.5">
            {shownLanes.map(({ item, misses: missed }) => {
              const said = missed.length > 0 ? `${missText[missed.at(-1)!.state]} at step ${missed.at(-1)!.index + 1}` : answers.length > blindAnswers ? "in view each time" : "no answer yet"
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setPicked(item.id)
                    setPlaying(false)
                    if (missed.length > 0) go(missed.at(-1)!.index)
                  }}
                  className={cn("-mx-1.5 block w-[calc(100%+0.75rem)] rounded-lg px-1.5 pt-1 pb-1.5 text-left transition-colors hover:bg-muted motion-reduce:transition-none", focus)}
                >
                  <span className="flex gap-3 text-xs/5">
                    <span className="min-w-0 flex-1 truncate font-medium">{item.name}</span>
                    <span className={cn("shrink-0", missed.length > 0 ? "text-attention" : "text-muted-foreground")}>{said}</span>
                  </span>
                  <span aria-hidden className="flex h-2 items-center">
                    {run.steps.map((entry, at) => {
                      const state = stateAt(run, item.id, at)
                      return (
                        <span key={entry.id} className="relative flex h-2 flex-1 items-center">
                          {state === "whole" && <span className="h-1 w-[calc(100%+1px)] shrink-0 bg-muted-foreground" />}
                          {(state === "shortened" || state === "summary") && <span className="h-0.5 w-full bg-foreground/35" />}
                          {state === "unknown" && <span className={cn(stripes, "h-1 w-full text-attention/60")} />}
                          {(state === "out" || state === "never") && <span className="w-full border-t border-dashed border-foreground/25" />}
                          {entry.answer && state !== "before" && state !== "unknown" && (
                            <span className={cn("absolute left-1/2 size-2 -translate-x-1/2 rounded-full ring-2 ring-card", state === "whole" ? "bg-foreground" : "bg-attention")} />
                          )}
                        </span>
                      )
                    })}
                  </span>
                </button>
              )
            })}
            {lanes.length > shownLanes.length && <p className="mt-0.5 text-xs/5 text-muted-foreground">{lanes.length - shownLanes.length} more that mattered, always in view when it counted</p>}
          </div>
        )}
      </div>

      <div className="mt-3 flex items-center gap-1 border-t px-3 py-2">
        <button type="button" aria-label="Previous step" disabled={index === 0} onClick={() => go(index - 1)} className={control}>
          <ChevronLeft />
        </button>
        <button
          type="button"
          aria-label={running ? "Pause" : "Play the run"}
          onClick={() => {
            if (!running && index === count - 1) go(0)
            setPlaying(!running)
          }}
          disabled={count < 2}
          className={cn(control, "[&_svg]:fill-current")}
        >
          {running ? <Pause /> : <Play />}
        </button>
        <button type="button" aria-label="Next step" disabled={index === count - 1} onClick={() => go(index + 1)} className={control}>
          <ChevronRight />
        </button>
        <p className="ml-2 min-w-0 flex-1 text-sm/5 text-pretty">
          <span className="font-medium">{step.label}</span>{" "}
          <span className="text-[0.8125rem] whitespace-nowrap text-muted-foreground tabular-nums">
            step {index + 1} of {count}
          </span>
        </p>
        <span className={cn("shrink-0 pr-1.5 text-[0.8125rem]/5 tabular-nums", over || !step.recorded ? "text-attention" : "text-muted-foreground")}>{over ? "Over the limit" : fullness}</span>
      </div>

      <div className="grid border-t @2xl:grid-cols-[minmax(0,1fr)_17.5rem]">
        <div className="min-w-0 px-4.5 py-4">
          <div className="relative" style={{ height }}>
            {/* The view itself. Its height is all the room there is. */}
            <div aria-hidden className="absolute top-0 left-0 w-10 overflow-hidden rounded-lg border border-foreground/25 bg-foreground/5 @md:w-16" style={{ height: frame }}>
              {!step.recorded && <span className={cn(stripes, "absolute inset-0 text-attention/40")} />}
            </div>
            {run.scale > run.limit && (
              <span aria-hidden className="absolute left-0 z-10 w-10 border-t border-dashed border-attention @md:w-16" style={{ top: (1 - run.limit / run.scale) * frame }} />
            )}
            {step.recorded && (
              <div aria-hidden>
                {step.unexplained > 0 && (
                  <div className={cn(stripes, "absolute left-px w-9.5 text-attention/60 @md:w-15.5")} style={{ top: placeOf(":unexplained")[0], height: placeOf(":unexplained")[1] - placeOf(":unexplained")[0] }} />
                )}
                {step.items.map((item) => {
                  const [from, to, , seen] = placeOf(item.id)
                  return (
                    <div
                      key={item.id}
                      onClick={() => setPicked(item.id)}
                      onPointerEnter={() => setPointed(item.id)}
                      onPointerLeave={() => setPointed(null)}
                      className={cn("absolute left-px w-9.5 cursor-pointer @md:w-15.5", kinds[run.items.get(item.id)!.kind].bar, active === item.id && "z-10 outline-2 outline-foreground")}
                      // A sliver of space between two items, unless that would hide a small one.
                      style={{ top: from, height: Math.max(1.5, to - from - (to - from > 4 ? 1 : 0)), opacity: seen }}
                    />
                  )
                })}
                {rows.outside.map((row) => {
                  const [from, to, , seen] = placeOf(row.id)
                  return (
                    row.size > 0 && (
                      <div
                        key={row.id}
                        className={cn("absolute left-0 w-10 rounded-[3px] border border-dashed @md:w-16", isMiss(row.id) ? "border-attention bg-attention/15" : "border-foreground/35")}
                        style={{ top: from, height: Math.max(3, to - from), opacity: seen }}
                      />
                    )
                  )
                })}
                {/* Leads from the true size to a row that can be read. */}
                <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" className="absolute top-0 left-10 h-full w-6 @md:left-16 @md:w-14" style={{ height }}>
                  {[...labelled.map(({ id }) => ({ id, outside: false })), ...rows.outside.filter((row) => row.size > 0)].map(({ id }) => {
                    const [from, to, row, seen] = placeOf(id)
                    const [top, bottom] = [row + 3, row + rowHeight - 3]
                    const end = Math.max(to, from + 1)
                    return (
                      <path
                        key={id}
                        d={`M0 ${from}C50 ${from} 50 ${top} 100 ${top}L100 ${bottom}C50 ${bottom} 50 ${end} 0 ${end}Z`}
                        style={{ opacity: seen }}
                        className={cn(
                          id === ":free" ? "fill-none" : id === ":unexplained" || isMiss(id) ? "fill-attention/14" : active === id ? "fill-foreground/16" : "fill-foreground/6"
                        )}
                      />
                    )
                  })}
                </svg>
              </div>
            )}

            <div className="absolute inset-y-0 right-0 left-16 @md:left-30">
              {step.recorded ? (
                <>
                  <p className="absolute inset-x-0 flex items-center gap-2 px-2.5 text-[0.8125rem]/5 text-muted-foreground tabular-nums" style={{ top: placeOf(":free")[2], height: rowHeight }}>
                    <span className="flex-1">{over ? "No room left" : "Free room"}</span>
                    {percentOf(Math.max(0, run.limit - step.used), run.limit, step.estimated)}
                  </p>
                  {step.unexplained > 0 && (
                    <p className="absolute inset-x-0 flex items-center gap-2 rounded-lg bg-attention/14 px-2.5 text-[0.8125rem]/5 text-attention tabular-nums" style={{ top: placeOf(":unexplained")[2] + 3, height: rowHeight - 6 }}>
                      <span className="min-w-0 flex-1 truncate">Nobody named this part</span>
                      {percentOf(step.unexplained, run.limit)}
                    </p>
                  )}
                  <ul>
                    {[...rows.inside, ...rows.outside].map((row) => {
                      const item = run.items.get(row.id)!
                      const Icon = kinds[item.kind].icon
                      const [, , top, seen] = placeOf(row.id)
                      return (
                        <li key={row.id} className="absolute inset-x-0" style={{ top: top + 3, height: rowHeight - 6, opacity: seen }}>
                          <button
                            type="button"
                            aria-pressed={selected === row.id}
                            onClick={() => setPicked(row.id)}
                            onPointerEnter={() => setPointed(row.id)}
                            onPointerLeave={() => setPointed(null)}
                            className={cn(
                              "flex size-full items-center gap-2 rounded-r-lg px-2.5 text-left text-[0.8125rem]/5 tabular-nums",
                              focus,
                              isMiss(row.id) ? "bg-attention/14" : active === row.id ? "bg-foreground/16" : "bg-foreground/6",
                              selected === row.id && "font-medium",
                              tone(row)
                            )}
                          >
                            <Icon aria-hidden className="size-3.5 shrink-0 stroke-[1.75]" />
                            <span className="min-w-0 flex-1 truncate">{item.name}</span>
                            {kept.some((entry) => entry.id === row.id) && <Pin aria-label="Kept" className="size-3.5 shrink-0" />}
                            {row.tag && <span className={cn("shrink-0 text-xs font-normal", !isMiss(row.id) && "text-muted-foreground")}>{row.tag}</span>}
                            {!(row.outside && row.tag) && (
                              <span className={cn("shrink-0 text-right font-normal", row.outside ? "text-xs" : "min-w-8", !isMiss(row.id) && "text-muted-foreground")}>{row.share}</span>
                            )}
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </>
              ) : (
                <p className={cn("px-2.5 pt-1.5 text-[0.8125rem]/5 text-pretty", flagged)}>Nobody recorded what was in view here. Something may have come in or dropped out.</p>
              )}
            </div>
            {step.recorded && outsideRows > 0 && (
              <div className="absolute inset-x-0 flex justify-between gap-3 text-xs/5 text-muted-foreground" style={{ top: frame + 13 }}>
                <p>{rows.outside.length > 0 ? "No longer in view" : "Nothing has dropped out yet"}</p>
                {more}
              </div>
            )}
          </div>
          {step.recorded && outsideRows === 0 && <div className="mt-2 text-right text-xs/5 text-muted-foreground">{more}</div>}
        </div>

        <Detail
          run={run}
          index={index}
          id={selected}
          missing={step.answer && step.recorded ? missSentence : []}
          kept={kept.some((entry) => entry.id === selected)}
          onKeep={onKeptChange && toggleKept}
          onGo={go}
          formatSize={formatSize}
        />
      </div>

      {kept.length > 0 && (
        <div data-slot="in-view-kept" className="border-t px-4.5 py-3 text-[0.8125rem]/5">
          {ignored.length > 0 && (
            <p className={flagged}>
              {named(ignored)} {ignored.length === 1 ? "was" : "were"} not kept as you asked.
            </p>
          )}
          {unclear.length > 0 && <p className={flagged}>Nobody recorded if {named(unclear)} stayed in view.</p>}
          {followed.length > 0 && (
            <p className="text-muted-foreground">
              {named(followed)} stayed in view, as you asked.
            </p>
          )}
          {asked.length > 0 && (
            <p>
              <span className="font-medium">For the next step</span> <span className="text-muted-foreground">you asked to keep {named(asked)} in view.</span>{" "}
              {fit.fits === undefined ? (
                <span className={flagged}>Nobody knows if there is room.</span>
              ) : fit.fits ? (
                <span className="text-muted-foreground">There is room for it.</span>
              ) : (
                <span className={flagged}>Something else has to go: it needs {formatSize(fit.adds - Math.max(0, fit.free))} more than there is.</span>
              )}
            </p>
          )}
        </div>
      )}

      <p className="border-t px-4.5 py-3 text-xs/5 text-pretty text-muted-foreground">
        In view means the agent could read it, not that it used it.
        {run.steps.some((entry) => entry.items.some((item) => item.estimated)) && " Sizes with ~ are estimates."}
      </p>
      <div role="status" className="sr-only">
        {!running && `Step ${index + 1}, ${step.label}. ${fullness}. ${step.answer ? missSentence.join(" ") : ""}`}
      </div>
    </section>
  )
}

type DetailProps = {
  run: ReadRun
  index: number
  id?: string
  missing: string[]
  kept: boolean
  onKeep?: (id: string) => void
  onGo: (index: number) => void
  formatSize: (size: number) => string
}

function Detail({ run, index, id, missing, kept, onKeep, onGo, formatSize }: DetailProps) {
  const item = id ? run.items.get(id) : undefined
  const state = item && stateAt(run, item.id, index)
  const now = item && run.steps[index]!.items.find((entry) => entry.id === item.id)
  const whole = item && wholeSize(run, item.id)
  const nameOf = (other: string) => run.items.get(other)?.name ?? "something unnamed"
  // Of a summary, the person should be able to read what it says.
  const into = item && state === "summary" ? run.steps[index]!.items.find((entry) => entry.id === removalOf(run, item.id, index)?.into) : undefined
  const summary = into && (into.text ?? run.items.get(into.id)?.text)
  const verbs = { in: "Came in", back: "Came back", shortened: "Shortened", whole: "Whole again", out: "Dropped out" }

  return (
    <div data-slot="in-view-detail" className="min-w-0 border-t px-4.5 py-4 text-[0.8125rem]/5 @2xl:border-t-0 @2xl:border-l">
      {missing.map((sentence) => (
        <p key={sentence} className={cn("mb-3 font-medium text-pretty", flagged)}>
          {sentence}
        </p>
      ))}
      {!run.steps[index]!.recorded && <Gap run={run} index={index} />}
      {item && (
        <>
          <p className="text-muted-foreground">
            {kinds[item.kind].label}
            {item.from && ` from ${item.from}`}
          </p>
          <h4 className="text-sm/5 font-medium break-words">{item.name}</h4>
          {now?.shortened ? (
            <>
              <Quote label="What was left of it" text={now.text} none="Nobody recorded what was left of it." />
              {item.text && <Quote label="All of it" text={item.text} quiet />}
            </>
          ) : (
            <>
              {summary && <Quote label={`What “${nameOf(into!.id)}” says`} text={summary} />}
              {(now?.text ?? item.text) && <Quote label={now ? undefined : "What it said"} text={now?.text ?? item.text} quiet={!now} />}
            </>
          )}
          {(now ?? whole) && (
            <p className="mt-3 text-muted-foreground tabular-nums">
              {now && !now.sizeKnown
                ? "Nobody recorded how much room it took."
                : `${(now ?? whole)!.estimated ? "About " : ""}${formatSize((now ?? whole)!.size)}${now?.shortened && whole ? `, was ${formatSize(whole.size)}` : ""}`}
            </p>
          )}
          {state === "never" ? (
            <p className="mt-3 text-pretty text-muted-foreground">No recorded step had this in view.</p>
          ) : (
            <ol className="mt-3 space-y-1">
              {changesOf(run, item.id).map((change) => (
                <li key={`${change.kind}:${change.index}`} className="text-pretty text-muted-foreground">
                  <button type="button" aria-current={change.index === index || undefined} onClick={() => onGo(change.index)} className={cn("rounded text-left text-foreground underline decoration-foreground/25 underline-offset-3 hover:decoration-foreground", focus)}>
                    {verbs[change.kind]} at {stepsOf(change)}
                  </button>
                  {change.kind === "out" && (
                    <>
                      {". "}
                      {change.reason ?? (change.into ? "" : <span className="text-attention">Nobody recorded why.</span>)}
                      {change.into && ` Summed up in “${nameOf(change.into)}”.`}
                    </>
                  )}
                </li>
              ))}
            </ol>
          )}
          {onKeep && (
            <button
              type="button"
              aria-pressed={kept}
              onClick={() => onKeep(item.id)}
              className={cn(
                "mt-4 inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 font-medium transition-[transform,background-color] hover:bg-muted active:scale-97 motion-reduce:transition-none",
                focus,
                kept ? "bg-muted" : "bg-background shadow-xs"
              )}
            >
              {kept ? <PinOff aria-hidden className="size-3.5" /> : <Pin aria-hidden className="size-3.5" />}
              {kept ? "Don’t keep in view" : "Keep in view for the next step"}
            </button>
          )}
        </>
      )}
    </div>
  )
}

/** What is known about a step that nobody recorded: the difference between the steps around it. */
function Gap({ run, index }: { run: ReadRun; index: number }) {
  const before = run.steps.findLastIndex((step, at) => at < index && step.recorded)
  const after = run.steps.findIndex((step, at) => at > index && step.recorded)
  if (before < 0 || after < 0) return <p className="text-pretty text-muted-foreground">There is no recorded step on both sides to compare.</p>
  const [old, next] = [run.steps[before]!.items, run.steps[after]!.items]
  const only = (these: typeof old, those: typeof old) => these.filter((item) => !those.some((other) => other.id === item.id)).map((item) => run.items.get(item.id)!.name)
  const lists = [
    { label: "Dropped out", names: only(old, next) },
    { label: "Came in", names: only(next, old) },
  ]
  return (
    <>
      <p className="font-medium">
        Between step {before + 1} and step {after + 1}
      </p>
      {lists.map(({ label, names }) => (
        <div key={label} className="mt-2.5">
          <p className="text-xs/5 text-muted-foreground">{label}</p>
          {names.length > 0 ? (
            <ul>
              {names.map((name, at) => (
                <li key={at} className="truncate">
                  {name}
                </li>
              ))}
            </ul>
          ) : (
            <p>Nothing</p>
          )}
        </div>
      ))}
    </>
  )
}

function Quote({ label, text, none, quiet }: { label?: string; text?: string; none?: string; quiet?: boolean }) {
  return (
    <div className="mt-2.5">
      {label && <p className="text-xs/5 text-muted-foreground">{label}</p>}
      {text ? (
        <p className={cn("max-h-40 overflow-auto rounded-lg bg-foreground/5 px-2.5 py-1.5 break-words whitespace-pre-wrap", quiet && "text-muted-foreground")}>{text}</p>
      ) : (
        <p className={flagged}>{none}</p>
      )}
    </div>
  )
}
