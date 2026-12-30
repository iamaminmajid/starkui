"use client"

import * as React from "react"
import { Check, GripVertical, LoaderCircle } from "lucide-react"

import {
  effectOf,
  enoughChecked,
  furthestOff,
  groupBySureness,
  likelyRange,
  skipsReview,
  statedSureness,
  tally,
  type LineEffect,
  type ReviewLine,
  type SureCase,
  type SureGroup,
  type SureReading,
} from "@/registry/default/lib/sure-or-right"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

export type SureOrRightProps = Omit<React.ComponentProps<"section">, "children"> & {
  /** Everything the agent decided in the period, also what nobody checked. */
  cases: SureCase[]
  /** How sure it must be to skip review, such as 0.9. With null, nothing skips it. */
  line: ReviewLine
  onLineChange: (line: ReviewLine) => void
  /** The line that applies now. */
  saved?: ReviewLine
  /** Store the line, then pass it back as `saved`. If it rejects, the choice stays and the person can try again. */
  onSave?: (line: ReviewLine) => void | Promise<unknown>
  /** What was decided, as one and as many. */
  noun?: [one: string, many: string]
  /** How long a person needs to check one. Adds the time that is saved. */
  minutesEach?: number
  disabled?: boolean
}

const readings: Record<SureReading, { label: string; text: string }> = {
  over: { label: "Too sure", text: "It was right less often than it said." },
  under: { label: "Careful", text: "It was right more often than it said." },
  fits: { label: "Fits", text: "What it said is inside the likely range, so there is no clear difference." },
  few: { label: "Too few", text: `Fewer than ${enoughChecked} were checked, so this says little.` },
}

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
const button = cn(
  "inline-flex h-9 items-center justify-center gap-2 rounded-lg px-3.5 text-sm font-medium transition-[transform,background-color,opacity] active:scale-97 disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none max-sm:h-11",
  focusRing
)
const slide = "transition-[left,width] duration-200 ease-out motion-reduce:transition-none"

const percent = (share: number) => `${Math.round(share * 100)}%`
/** Never rounds up to a sureness that was not reached. */
const saidPercent = (share: number) => `${Math.floor(share * 100 + 1e-6)}%`
/** Rounds away from the middle, so a range never looks more certain than it is. */
const span = ([low, high]: [number, number]) => `${Math.floor(low * 100 + 1e-6)} to ${Math.ceil(high * 100 - 1e-6)}`
const groupName = ({ from, to }: SureGroup, joint = "–") => `${Math.round(from * 100)}${joint}${Math.round(to * 100)}%`
const isKnown = ({ verdict }: SureCase) => verdict === "right" || verdict === "wrong"

/** The line moves in steps of five points. Finer steps would only fit the past. The last stop is "nothing skips". */
const step = 5
const stopOf = (line: ReviewLine) => (line === null ? 100 : Math.min(100, Math.max(0, line * 100)))
const lineAt = (stop: number): ReviewLine => (stop >= 100 ? null : stop / 100)

function duration(minutes: number) {
  const all = Math.round(minutes)
  const hours = Math.floor(all / 60)
  return hours === 0 ? `${all} min` : all % 60 === 0 ? `${hours} hr` : `${hours} hr ${all % 60} min`
}

const missing = ({ unchecked, unsure }: { unchecked: number; unsure: number }) =>
  [unchecked > 0 && `${unchecked} not checked`, unsure > 0 && `${unsure} nobody could judge`].filter(Boolean).join(" and ")

/** What no rate can count. */
function NotKnown({ unchecked, unsure }: { unchecked: number; unsure: number }) {
  return unchecked + unsure === 0 ? null : (
    <span className="text-foreground">
      <span className="font-medium text-attention">{unchecked > 0 ? "Not checked:" : "Nobody could judge:"}</span> {unchecked || unsure}
      {unchecked > 0 && unsure > 0 && `, and ${unsure} nobody could judge`}.
    </span>
  )
}

function headline(groups: SureGroup[]) {
  const off = furthestOff(groups)
  if (off?.reading === "over") return "It is surer than it is right"
  if (off) return "It is right more often than it says"
  return groups.some((group) => group.reading === "fits") ? "No group is clearly off" : "Too little is checked to say"
}

/** One case. The shape says what a person found, so it also works without color. */
function Mark({ entry, skips, active }: { entry: SureCase; skips: boolean; active?: boolean }) {
  const { verdict } = entry
  return (
    <span
      data-mark={verdict ?? "unchecked"}
      data-skips={skips || undefined}
      className={cn(
        "grid size-2 shrink-0 place-items-center rounded-[2px] border transition-colors duration-200 motion-reduce:transition-none @xl:size-2.75 @xl:rounded-[3px]",
        verdict === "right" && "border-transparent bg-foreground/22",
        verdict === "wrong" && (skips ? "border-foreground bg-foreground text-background" : "border-foreground/60 bg-background text-foreground"),
        !isKnown(entry) && "border-attention bg-transparent text-attention",
        verdict === undefined && "border-dashed",
        active && "outline-2 outline-offset-1 outline-foreground"
      )}
    >
      {(verdict === "wrong" || verdict === "unsure") && (
        <svg viewBox="0 0 10 10" className="size-full" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
          <path d={verdict === "wrong" ? "M2.5 2.5l5 5M7.5 2.5l-5 5" : "M2.5 5h5"} />
        </svg>
      )}
    </span>
  )
}

const order = (entry: SureCase) => (entry.verdict === "wrong" ? 0 : isKnown(entry) ? 2 : 1)

/** The same as h-52. */
const plotHeight = 208

type ColumnProps = {
  group: SureGroup
  line: ReviewLine
  open: boolean
  /** Many groups leave no room for every word on a phone. */
  tight: boolean
  y: (share: number) => string
  /** How many pixels lie between two shares. */
  distance: (share: number) => number
  activeId: string | null
  controls: string
  onOpen: () => void
}

/**
 * Lines can cross the middle of a group, so the dot stands left of it and the numbers right of it. This leaves
 * a gap where the names of the groups are.
 */
const aroundNames = "[mask-image:linear-gradient(#000_0_14.5rem,transparent_14.5rem_var(--names-end),#000_var(--names-end))] [--names-end:20rem] @xl:[--names-end:19rem]"

/** One group: what it said against how often it was right, and every case underneath. */
function Column({ group, line, open, tight, y, distance, activeId, controls, onOpen }: ColumnProps) {
  const { said, rate, range, reading, judged, right } = group
  const few = reading === "few"
  const middle = (group.from + group.to) / 2
  // Moves the number off the line of what it said when the two are close.
  const room = said === null || rate === null ? 0 : Math.max(0, 10 - distance(Math.abs(said - rate)))
  const push = rate !== null && said !== null && rate > said ? -room : room
  const halves = [0, 1].map((half) =>
    group.cases.filter((entry) => (entry.sure! >= middle - 1e-9 ? 1 : 0) === half).sort((a, b) => order(a) - order(b))
  )

  return (
    <button
      type="button"
      data-reading={reading}
      aria-pressed={open}
      aria-controls={controls}
      aria-label={[
        `${groupName(group, " to ")} sure`,
        judged > 0 ? `right in ${right} of ${judged} checked` : "none checked",
        judged > 0 && `likely ${span(range)}%`,
        judged > 0 && readings[reading].label,
        missing(group),
      ].filter(Boolean).join(", ")}
      onClick={onOpen}
      className="group/column relative flex min-w-0 cursor-pointer flex-col rounded-lg text-xs/4 tabular-nums outline-none hover:bg-foreground/3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
    >
      <span className="relative block h-52 w-full">
        {said !== null && rate !== null && (
          <>
            <span
              data-part="range"
              className={cn("absolute left-[30%] w-3 -translate-x-1/2 rounded-full", few ? "border border-dashed border-foreground/40" : "bg-foreground/12")}
              style={{ top: y(range[1]), bottom: `calc(100% - ${y(range[0])})` }}
            />
            {(reading === "over" || reading === "under") && (
              <span
                data-part="gap"
                className="absolute left-[30%] w-0.5 -translate-x-1/2 bg-foreground"
                style={{ top: y(Math.max(said, rate)), bottom: `calc(100% - ${y(Math.min(said, rate))})` }}
              />
            )}
            <span data-part="said" className="absolute inset-x-[8%] h-0.5 -translate-y-1/2 rounded-full bg-foreground/55" style={{ top: y(said) }} />
            {/* On the side of the line that is away from the dot, so the two numbers never touch. */}
            <span
              className={cn("absolute left-[56%] whitespace-nowrap text-muted-foreground @max-xl:hidden", rate > said ? "translate-y-0.75" : "-translate-y-[calc(100%+0.1875rem)]")}
              style={{ top: y(said) }}
            >
              {!tight && "said "}{percent(said)}
            </span>
            <span
              data-part="right"
              className={cn("absolute left-[30%] size-3 -translate-1/2 rounded-full border-2", few ? "border-foreground/60 bg-background" : "border-background bg-foreground")}
              style={{ top: y(rate) }}
            />
            <span
              className={cn("absolute left-[56%] -translate-y-1/2 whitespace-nowrap @max-xl:left-[53%]", few ? "text-muted-foreground" : "font-medium", tight && "@max-xl:hidden")}
              style={{ top: `calc(${y(rate)} + ${push}px)` }}
            >
              {few ? <>{right}<span className="@max-xl:hidden"> of </span><span className="@xl:hidden">/</span>{judged}</> : percent(rate)}
            </span>
          </>
        )}
      </span>
      <span className="mt-1.5 flex w-full flex-col items-center gap-0.5 border-t border-foreground/15 pt-2">
        <span className={cn("rounded-md px-0.5 py-0.5 whitespace-nowrap transition-colors @xl:px-2", open ? "bg-primary font-medium text-primary-foreground" : "group-hover/column:bg-foreground/8")}>
          {tight ? (
            <>
              <span className="@xl:hidden">{Math.round(group.from * 100)}</span>
              <span className="@max-xl:hidden">{groupName(group)}</span>
            </>
          ) : (
            <>{groupName(group).slice(0, -1)}<span className="@max-xl:hidden">%</span></>
          )}
        </span>
        {/* Two lines on a phone. */}
        <span className={cn("text-center text-muted-foreground @max-xl:h-8 @max-xl:w-min", tight && "@max-xl:hidden")}>{judged} checked</span>
        <span className={cn(reading === "over" ? "font-medium" : "text-muted-foreground", tight && "@max-xl:hidden")}>
          {judged > 0 ? readings[reading].label : "–"}
        </span>
      </span>
      <span className="grid w-full grid-cols-2 pt-3 pb-3">
        {halves.map((cases, half) => (
          <span key={half} className="flex flex-wrap content-start justify-center gap-0.5 px-0.5 @xl:px-1">
            {cases.map((entry) => (
              <Mark key={entry.id} entry={entry} skips={skipsReview(entry.sure, line)} active={entry.id === activeId} />
            ))}
          </span>
        ))}
      </span>
    </button>
  )
}

type ChartProps = {
  groups: SureGroup[]
  line: ReviewLine
  saved?: ReviewLine
  effect: LineEffect
  openFrom: number | null
  activeId: string | null
  controls: string
  disabled: boolean
  onOpen: (from: number) => void
  onLineChange: (line: ReviewLine) => void
}

function Chart({ groups, line, saved, effect, openFrom, activeId, controls, disabled, onOpen, onLineChange }: ChartProps) {
  const plot = React.useRef<HTMLDivElement>(null)
  const start = Math.round(groups[0]!.from * 100)
  const stop = Math.max(start, stopOf(line))
  const x = (at: number) => `${((at - start) / (100 - start)) * 100}%`
  // The scale starts at a quarter below the lowest value, so ranges are never cut off.
  const values = groups.flatMap(({ said, range }) => (said === null ? [] : [said, range[0]]))
  const floor = Math.min(0.75, Math.floor(Math.min(...values, 0.5) * 4) / 4)
  const y = (share: number) => `${((1 - share) / (1 - floor)) * 100}%`
  const moved = saved !== undefined && saved !== line

  const moveTo = (next: number) => {
    const target = lineAt(Math.min(100, Math.max(start, Math.round(next / step) * step)))
    if (target !== line) onLineChange(target)
  }
  const follow = (event: React.PointerEvent) => {
    const box = plot.current!.getBoundingClientRect()
    if (box.width > 0) moveTo(start + ((event.clientX - box.left) / box.width) * (100 - start))
  }

  return (
    <div>
      <div className="flex justify-between gap-4 text-[0.8125rem]/5">
        <span>
          <span className="font-medium">A person checks</span> <span className="text-muted-foreground tabular-nums">{effect.reviewed.total}</span>
        </span>
        <span className="text-right">
          <span className="font-medium">Skips review</span> <span className="text-muted-foreground tabular-nums">{effect.skipped.total}</span>
        </span>
      </div>
      <div className="mr-4 ml-9">
        <div className="relative h-11">
          <span aria-hidden className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-foreground/10" />
          <span aria-hidden className={cn("absolute top-1/2 right-0 h-1.5 -translate-y-1/2 rounded-full bg-foreground/80", slide)} style={{ left: x(stop) }} />
          {/* Half a thumb wider on both sides, so the middle of the native thumb is on the line. */}
          <input
            type="range"
            min={start}
            max={100}
            step={step}
            value={stop}
            disabled={disabled}
            aria-label="How sure it must be to skip review"
            aria-valuetext={line === null ? "Nothing skips review" : `${percent(line)} sure or more`}
            onChange={(event) => moveTo(event.target.valueAsNumber)}
            className="peer absolute inset-y-0 -left-4 z-20 h-full w-[calc(100%+2rem)] cursor-ew-resize appearance-none opacity-0 disabled:cursor-default [&::-moz-range-thumb]:size-8 [&::-webkit-slider-thumb]:size-8 [&::-webkit-slider-thumb]:appearance-none"
          />
          <span
            aria-hidden
            className={cn(
              "absolute top-1/2 z-10 flex h-7 w-14 -translate-1/2 items-center justify-center gap-0.5 rounded-full border bg-background pr-1 text-xs font-medium tabular-nums shadow-lift peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring peer-disabled:opacity-60 dark:bg-[color-mix(in_oklab,var(--foreground)_18%,var(--background))]",
              slide
            )}
            style={{ left: x(stop) }}
          >
            <GripVertical className="size-3 text-muted-foreground" />
            {line === null ? "None" : percent(line)}
          </span>
        </div>

        <div ref={plot} className="relative">
          <div aria-hidden className={cn("absolute inset-y-0 left-0 rounded-l-xl bg-foreground/5 dark:bg-foreground/2", slide)} style={{ width: x(stop) }} />
          <div aria-hidden className={cn("absolute inset-y-0 right-0 rounded-r-xl border border-l-0 bg-card dark:bg-foreground/7", slide, stop === 100 && "border-0")} style={{ left: x(stop) }} />
          <div aria-hidden className="absolute inset-x-0 top-4 h-52 text-xs/4 text-muted-foreground tabular-nums">
            {[0, 0.25, 0.5, 0.75, 1].filter((tick) => tick >= floor).map((tick) => (
              <span key={tick} className="absolute inset-x-0 border-t border-foreground/8" style={{ top: y(tick) }}>
                <span className="absolute right-full -translate-y-1/2 pr-1.5">{tick * 100}%</span>
              </span>
            ))}
          </div>
          <div role="group" aria-label="Groups by how sure it said it was" className="relative grid pt-4" style={{ gridTemplateColumns: `repeat(${groups.length}, minmax(0, 1fr))` }}>
            {groups.map((group) => (
              <Column
                key={group.from}
                group={group}
                line={line}
                open={group.from === openFrom}
                tight={groups.length > 6}
                y={y}
                distance={(share) => (share / (1 - floor)) * plotHeight}
                activeId={activeId}
                controls={controls}
                onOpen={() => onOpen(group.from)}
              />
            ))}
          </div>
          {moved && (
            <span aria-hidden data-part="saved" className="absolute inset-y-0" style={{ left: `calc(${x(Math.max(start, stopOf(saved)))} - 1px)` }}>
              <span className={cn("absolute inset-y-0 border-l-2 border-dashed border-foreground/45", aroundNames)} />
              <span className="absolute top-full mt-1 -translate-x-1/2 text-xs/4 text-muted-foreground">Now</span>
            </span>
          )}
          {/* The slider above does the same for the keyboard and for screen readers. */}
          <div
            aria-hidden
            data-part="line"
            onPointerDown={(event) => {
              if (disabled || event.button !== 0) return
              event.preventDefault()
              event.currentTarget.setPointerCapture(event.pointerId)
            }}
            onPointerMove={(event) => event.currentTarget.hasPointerCapture(event.pointerId) && follow(event)}
            className={cn("absolute -top-2 bottom-0 w-4 -translate-x-1/2 touch-none", !disabled && "cursor-ew-resize", slide)}
            style={{ left: x(stop) }}
          >
            <span className="absolute top-0 left-1/2 h-2 w-0.5 -translate-x-1/2 bg-foreground" />
            <span className={cn("absolute top-2 bottom-0 left-1/2 w-0.5 -translate-x-1/2 bg-foreground", aroundNames)} />
          </div>
        </div>
      </div>
      <p aria-hidden className="mt-6 text-center text-xs/4 text-muted-foreground">How sure it said it was</p>
    </div>
  )
}

function Legend() {
  const mark = (verdict: SureCase["verdict"], skips = false) => <Mark entry={{ id: "", title: "", answer: "", verdict }} skips={skips} />
  const items: [React.ReactNode, string][] = [
    [<span className="h-0.5 w-4 rounded-full bg-foreground/55" />, "How sure it said it was"],
    [<span className="size-2.5 rounded-full bg-foreground" />, "How often it was right"],
    [<span className="h-3.5 w-2.5 rounded-full bg-foreground/12" />, "Likely range"],
    [mark("right"), "Right"],
    [mark("wrong"), "Wrong, a person catches it"],
    [mark("wrong", true), "Wrong, slips through"],
    [mark(undefined), "Not checked"],
  ]
  return (
    <ul aria-label="What the marks mean" className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs/5 text-muted-foreground">
      {items.map(([sign, label]) => (
        <li key={label} className="flex items-center gap-1.5">
          <span aria-hidden className="grid min-w-3 place-items-center">{sign}</span>
          {label}
        </li>
      ))}
    </ul>
  )
}

type EffectTextProps = { effect: LineEffect; before: LineEffect | null; line: ReviewLine; total: number; noun: [string, string]; minutesEach?: number }

/** The same as the chart shows right of the line, in words. */
function EffectText({ effect: { skipped }, before, line, total, noun, minutesEach }: EffectTextProps) {
  const many = (count: number) => `${count} ${count === 1 ? noun[0] : noun[1]}`
  const mistakes = (count: number) => (count === 0 ? "no known mistake" : `${count} known mistake${count === 1 ? "" : "s"}`)
  const [low, high] = likelyRange(skipped.wrong, skipped.judged)

  return (
    <div role="status" className="min-h-41 max-w-prose @xl:min-h-26">
      <p className="text-base/6 font-medium text-pretty">
        {line === null
          ? `A person checks all ${many(total)}.`
          : skipped.total === 0
            ? `Nothing was ${percent(line)} sure or more, so nothing would skip review.`
            : `From ${percent(line)} sure, ${mistakes(skipped.wrong)} would have slipped through.`}
      </p>
      <p className="mt-0.5 text-sm/5 text-pretty text-muted-foreground">
        {skipped.total > 0 && (
          <>
            {skipped.total} of {many(total)} would skip review, {percent(skipped.total / total)} less to check
            {minutesEach !== undefined && `, about ${duration(skipped.total * minutesEach)}`}.{" "}
            {skipped.judged < enoughChecked
              ? "Too few of them were checked to say how many mistakes to expect. "
              : `In 100 like these, expect ${span([low, high])} mistakes. `}
            <NotKnown {...skipped} />{" "}
          </>
        )}
        {before && `With the line you have now: ${before.skipped.total} skip review, ${mistakes(before.skipped.wrong)}.`}
      </p>
    </div>
  )
}

type Filter = "wrong" | "unknown" | "right"
const filters: { id: Filter; label: string; holds: (entry: SureCase) => boolean }[] = [
  { id: "wrong", label: "Wrong", holds: (entry) => entry.verdict === "wrong" },
  { id: "unknown", label: "Not known", holds: (entry) => !isKnown(entry) },
  { id: "right", label: "Right", holds: (entry) => entry.verdict === "right" },
]

function verdictText({ verdict, note, by }: SureCase) {
  if (verdict === undefined) return "Nobody checked this one."
  const who = by ?? "A person"
  const text = verdict === "right" ? `${who} found it right` : verdict === "wrong" ? `${who} found it wrong` : `${who} couldn’t tell`
  return note ? `${text}: ${note}` : `${text}.`
}

type CaseListProps = { cases: SureCase[]; line: ReviewLine; label: string; onActive?: (id: string | null) => void }

/** The cases themselves, mistakes first. */
function CaseList({ cases, line, label, onActive }: CaseListProps) {
  const shown = filters.map((filter) => ({ ...filter, cases: cases.filter(filter.holds) })).filter((filter) => filter.cases.length > 0)
  const [picked, setPicked] = React.useState<Filter>()
  const current = shown.find((filter) => filter.id === picked) ?? shown[0]
  if (!current) return <p className="mt-3 text-sm/5 text-muted-foreground">Nothing in this group.</p>

  return (
    <>
      <div role="group" aria-label={`Which cases of ${label}`} className="mt-3 flex flex-wrap gap-1.5">
        {shown.map((filter) => (
          <button
            key={filter.id}
            type="button"
            aria-pressed={filter === current}
            onClick={() => setPicked(filter.id)}
            className={cn(
              "h-8 rounded-lg border px-3 text-[0.8125rem] font-medium tabular-nums transition-colors max-sm:h-11",
              focusRing,
              filter === current ? "border-transparent bg-primary text-primary-foreground" : cn("bg-background hover:bg-muted", filter.id === "unknown" && "text-attention")
            )}
          >
            {filter.label} {filter.cases.length}
          </button>
        ))}
      </div>
      <ul key={current.id} className="mt-2 animate-agent-in divide-y motion-reduce:animate-none">
        {[...current.cases].sort((a, b) => (statedSureness(b) ?? -1) - (statedSureness(a) ?? -1)).map((entry) => {
          const stated = statedSureness(entry)
          return (
            <li
              key={entry.id}
              onPointerEnter={() => onActive?.(entry.id)}
              onPointerLeave={() => onActive?.(null)}
              className="relative grid grid-cols-[3rem_minmax(0,1fr)] gap-x-2 py-2.5 text-sm/5"
            >
              <span className="font-medium tabular-nums">
                {stated === undefined ? <span aria-label="Didn’t say how sure">–</span> : <>{saidPercent(stated)}<span className="sr-only"> sure</span></>}
              </span>
              <div className="min-w-0 wrap-anywhere">
                <p className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <span><span className="text-muted-foreground">{entry.title}:</span> <span className="font-medium">{entry.answer}</span></span>
                  <span className="text-xs/5 text-muted-foreground">{skipsReview(entry.sure, line) ? "Skips review" : "A person checks"}</span>
                </p>
                <p className={cn("text-[0.8125rem]/5", isKnown(entry) ? "text-muted-foreground" : flagged)}>{verdictText(entry)}</p>
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}

function AsTable({ groups }: { groups: SureGroup[] }) {
  const head = "py-2 pr-3 text-left font-medium"
  const cell = "py-2 pr-3 align-top"
  return (
    <details className="mt-6 border-t pt-3">
      <summary className={cn("w-fit cursor-pointer rounded-md text-[0.8125rem]/6 font-medium max-sm:py-2.5", focusRing)}>The chart as a table</summary>
      <table className="mt-2 w-full text-[0.8125rem]/5 tabular-nums">
        <thead className="border-b text-muted-foreground">
          <tr>
            <th scope="col" className={head}>It said</th>
            <th scope="col" className={head}>It was right</th>
            <th scope="col" className={head}>Likely range</th>
            <th scope="col" className={cn(head, "pr-0")}>Not known</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {groups.map((group) => (
            <tr key={group.from}>
              <th scope="row" className={cn(cell, "text-left font-medium")}>
                {groupName(group)}
                {group.said !== null && <span className="block font-normal text-muted-foreground">on average {percent(group.said)}</span>}
              </th>
              <td className={cell}>
                {group.judged === 0 ? "None checked" : `${group.right} of ${group.judged}`}
                {group.judged > 0 && (
                  <span className="block text-muted-foreground">{group.reading !== "few" && `${percent(group.rate!)}, `}{readings[group.reading].label.toLowerCase()}</span>
                )}
              </td>
              <td className={cell}>{group.judged === 0 ? "–" : `${span(group.range)}%`}</td>
              <td className={cn(cell, "pr-0")}>{group.unchecked + group.unsure}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  )
}

/** Compares how sure an agent said it was with how often it was right, and lets a person choose what skips review. */
export function SureOrRight({
  cases,
  line,
  onLineChange,
  saved,
  onSave,
  noun = ["case", "cases"],
  minutesEach,
  disabled = false,
  className,
  ...props
}: SureOrRightProps) {
  const id = React.useId()
  const [status, setStatus] = React.useState<"idle" | "saving" | "saved" | "failed">("idle")
  const [activeId, setActiveId] = React.useState<string | null>(null)
  const groups = React.useMemo(() => groupBySureness(cases, Math.min(0.5, line ?? 1, saved ?? 1)), [cases, line, saved])
  const off = furthestOff(groups)
  // Undefined until the person picks one. Until then it is the group that is furthest off.
  const [pickedFrom, setPickedFrom] = React.useState<number>()
  const open = groups.find((group) => group.from === pickedFrom) ?? off ?? groups.findLast((group) => group.total > 0)
  const all = React.useMemo(() => tally(cases), [cases])
  const effect = React.useMemo(() => effectOf(cases, line), [cases, line])
  const unsaid = cases.filter((entry) => statedSureness(entry) === undefined)

  React.useEffect(() => {
    if (status !== "saved") return
    const timer = setTimeout(() => setStatus("idle"), 2500)
    return () => clearTimeout(timer)
  }, [status])

  const changed = saved !== undefined && saved !== line
  const saving = status === "saving"
  const change = (next: ReviewLine) => {
    setStatus("idle")
    onLineChange(next)
  }
  const save = async () => {
    setStatus("saving")
    try {
      await onSave?.(line)
      setStatus("saved")
    } catch {
      setStatus("failed")
    }
  }

  return (
    <section data-slot="sure-or-right" aria-labelledby={id} className={cn("@container text-sm", className)} {...props}>
      <h2 id={id} className="text-xl/7 font-semibold tracking-tight text-balance">{headline(groups)}</h2>
      <p className="mt-1 max-w-prose text-sm/5.5 text-muted-foreground">
        {off && `When it said ${groupName(off, " to ")}, it was right in ${off.right} of ${off.judged}. `}
        {all.judged} of {cases.length} {cases.length === 1 ? noun[0] : noun[1]} were judged by a person, and only those count.
        {" "}<NotKnown {...all} />
      </p>

      {cases.length === unsaid.length ? (
        <p className={cn("mt-6 rounded-xl bg-attention-soft px-4 py-3", flagged)}>
          {cases.length === 0 ? "There is nothing to compare yet." : "The agent never said how sure it was, so there is nothing to compare."} Everything needs review.
        </p>
      ) : (
        <>
          <div className="mt-6 mb-5 flex flex-col gap-x-6 gap-y-3 @xl:flex-row @xl:justify-between">
            <EffectText effect={effect} before={changed ? effectOf(cases, saved) : null} line={line} total={cases.length} noun={noun} minutesEach={minutesEach} />
            {onSave && (
              <div className="min-h-9 shrink-0 max-sm:min-h-11 @xl:min-w-40">
                <div className="flex gap-2 @xl:justify-end">
                  {(changed || saving) && (
                    <>
                      <button type="button" disabled={saving || disabled} onClick={() => change(saved!)} className={cn(button, "hover:bg-muted")}>Reset</button>
                      <button type="button" disabled={saving || disabled} onClick={save} className={cn(button, "bg-primary text-primary-foreground hover:opacity-90")}>
                        {saving && <LoaderCircle aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />}
                        {saving ? "Saving" : status === "failed" ? "Try again" : "Save line"}
                      </button>
                    </>
                  )}
                </div>
                <p role="status" className="text-[0.8125rem]/5 @xl:text-right">
                  {status === "saved" && !changed && <span className="inline-flex h-9 items-center gap-1.5 text-success"><Check aria-hidden className="size-4" /> Saved</span>}
                  {status === "failed" && <span className={cn("mt-1.5 block", flagged)}>Not saved. The old line still applies.</span>}
                </p>
              </div>
            )}
          </div>

          <Chart
            groups={groups}
            line={line}
            saved={saved}
            effect={effect}
            openFrom={open?.from ?? null}
            activeId={activeId}
            controls={`${id}-cases`}
            disabled={disabled || saving}
            onOpen={setPickedFrom}
            onLineChange={change}
          />
          <Legend />

          {open && (
            <section id={`${id}-cases`} aria-labelledby={`${id}-group`} className="mt-7 border-t pt-4">
              <h3 id={`${id}-group`} className="text-base/6 font-semibold">{groupName(open, " to ")} sure</h3>
              <p className="max-w-prose text-[0.8125rem]/5 text-muted-foreground">
                {open.said === null
                  ? "None of these were judged, so nobody knows how often it was right."
                  : `It said ${percent(open.said)} on average and was right in ${open.right} of ${open.judged}. The real share is likely ${span(open.range)}%. ${readings[open.reading].text}`}
              </p>
              <CaseList key={open.from} cases={open.cases} line={line} label={groupName(open, " to ")} onActive={setActiveId} />
            </section>
          )}
        </>
      )}

      {unsaid.length > 0 && cases.length > unsaid.length && (
        <details className="mt-6 border-t pt-3">
          <summary className={cn("w-fit cursor-pointer rounded-md text-[0.8125rem]/6 font-medium text-attention max-sm:py-2.5", focusRing)}>
            {unsaid.length} without a sureness, always checked
          </summary>
          <CaseList cases={unsaid} line={line} label="those without a sureness" />
        </details>
      )}
      {cases.length > unsaid.length && <AsTable groups={groups} />}
    </section>
  )
}
