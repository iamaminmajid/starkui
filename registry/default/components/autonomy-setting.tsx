"use client"

import * as React from "react"
import { ArrowRight, Check, LoaderCircle, TriangleAlert } from "lucide-react"

import { describeRule, type PermissionAction, type PermissionRules } from "@/registry/default/lib/agent-permissions"
import {
  findMoves,
  rulesFor,
  sortActions,
  summarize,
  wasRefused,
  type AutonomyLevel,
  type AutonomyResult,
  type AutonomySummary,
  type PastAction,
  type SortedAction,
} from "@/registry/default/lib/autonomy"
import { cn } from "@/lib/utils"

export type AutonomySettingProps = Omit<React.ComponentProps<"section">, "children"> & {
  /** From the least to the most freedom. */
  levels: AutonomyLevel[]
  /** The id of the level on screen. */
  value: string
  onValueChange: (id: string) => void
  /** The id of the level that applies now. */
  saved: string
  /** Store the level, then pass it back as `saved`. If it rejects, the choice stays and the person can try again. */
  onSave: (id: string) => void | Promise<unknown>
  /** The kinds of actions, the same as on the permissions screen. */
  kinds: PermissionAction[]
  /** Rules that were set by hand. They win over every level. */
  exceptions?: PermissionRules
  /** What the agent did or asked for in the period, in order. */
  actions: PastAction[]
  /** Every day of the period, such as "2026-12-14", so days without an action show too. */
  days: string[]
  /** Such as "Last week". */
  period?: string
  disabled?: boolean
}

const lanes: { id: AutonomyResult; label: string; box: string; mark: string }[] = [
  { id: "allow", label: "Does it alone", box: "border bg-card", mark: "border-transparent bg-foreground/80" },
  { id: "ask", label: "Asks first", box: "bg-foreground/5", mark: "border-foreground/55 bg-background" },
  { id: "never", label: "Not allowed", box: "border border-dashed", mark: "border-transparent bg-foreground/18" },
  { id: "unknown", label: "Can’t tell", box: "bg-attention-soft", mark: "border-dashed border-attention bg-transparent" },
]
const laneOf = (id: AutonomyResult) => lanes.find((lane) => lane.id === id)!

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
const button = cn(
  "inline-flex h-9 items-center justify-center gap-2 rounded-lg px-3.5 text-sm font-medium transition-[transform,background-color,opacity] active:scale-97 disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none max-sm:h-11",
  focusRing
)

const times = (count: number) => (count === 1 ? "once" : `${count} times`)

/** What could not be sorted may have been a question too, so it is a range then. */
const asked = ({ ask, unknown }: AutonomySummary) => (unknown > 0 ? `${ask} to ${ask + unknown} times` : ask === 0 ? "never" : times(ask))

function dayName(day: string, format: "short" | "long") {
  const date = new Date(`${day}T00:00:00Z`)
  return Number.isNaN(date.getTime()) ? day : date.toLocaleDateString("en", { weekday: format, timeZone: "UTC" })
}

function whatHappened({ person }: PastAction) {
  if (!person) return "No decision by a person on record."
  const by = person.by ?? "A person"
  const text = person.verdict === "approved" ? `${by} approved it` : person.verdict === "rejected" ? `${by} said no` : `${by} undid it`
  return `${text}${person.note ? `: ${person.note}` : ""}.`
}

type LevelSliderProps = {
  levels: AutonomyLevel[]
  index: number
  savedIndex: number
  disabled?: boolean
  labelledBy: string
  onIndexChange: (index: number) => void
}

function LevelSlider({ levels, index, savedIndex, disabled, labelledBy, onIndexChange }: LevelSliderProps) {
  const last = levels.length - 1
  const at = (stop: number) => `${last > 0 ? (stop / last) * 100 : 0}%`
  const slide = "transition-[left,width] duration-300 ease-out motion-reduce:transition-none"

  return (
    <div className={cn(disabled && "opacity-60")}>
      <div className="relative h-11 rounded-full has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
        <div aria-hidden className="absolute inset-x-1 top-1/2 h-2 -translate-y-1/2 rounded-full bg-foreground/10" />
        {/* As far in from both ends as the middle of the thumb, so the stops are where the native slider has them. */}
        <div aria-hidden className="absolute inset-x-4 inset-y-0">
          <span className={cn("absolute top-1/2 -left-3 h-2 -translate-y-1/2 rounded-full bg-foreground/80", slide)} style={{ width: `calc(${at(index)} + 0.75rem)` }} />
          {levels.map((level, stop) => (
            <span
              key={level.id}
              className={cn("absolute top-1/2 size-1 -translate-1/2 rounded-full", stop < index ? "bg-background" : "bg-foreground/40")}
              style={{ left: at(stop) }}
            />
          ))}
          {savedIndex >= 0 && (
            <span
              data-slot="autonomy-saved"
              className={cn("absolute top-1/2 size-4 -translate-1/2 rounded-full border-2 border-foreground/60 bg-background", slide)}
              style={{ left: at(savedIndex) }}
            />
          )}
          <span
            className={cn("absolute top-1/2 grid size-8 -translate-1/2 place-items-center rounded-full border bg-background shadow-lift dark:bg-[color-mix(in_oklab,var(--foreground)_18%,var(--background))]", slide)}
            style={{ left: at(index) }}
          >
            <span className="size-2.5 rounded-full bg-foreground" />
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={last}
          step={1}
          value={index}
          disabled={disabled}
          aria-labelledby={labelledBy}
          aria-valuetext={`${levels[index]?.label}${index === savedIndex ? ", applies now" : ""}`}
          onChange={(event) => onIndexChange(event.target.valueAsNumber)}
          className="absolute inset-0 size-full cursor-pointer appearance-none opacity-0 disabled:cursor-default [&::-moz-range-thumb]:size-8 [&::-webkit-slider-thumb]:size-8 [&::-webkit-slider-thumb]:appearance-none"
        />
      </div>
      {/* The slider says the same to a screen reader. */}
      <div aria-hidden className="relative mx-4 mt-1 h-9 text-xs/4 text-muted-foreground">
        {levels.map((level, stop) => (
          <span
            key={level.id}
            onClick={() => !disabled && onIndexChange(stop)}
            className={cn(
              "absolute top-0 cursor-pointer whitespace-nowrap transition-colors",
              stop === 0 ? "-left-3 text-left" : stop === last ? "-right-3 text-right" : "-translate-x-1/2 text-center",
              stop === index && "font-medium text-foreground",
              // There is no room for every name on a phone. The heading has the one that is picked.
              stop > 0 && stop < last && stop !== savedIndex && "@max-2xl:hidden"
            )}
            style={stop > 0 && stop < last ? { left: at(stop) } : undefined}
          >
            <span className={cn(stop > 0 && stop < last && "@max-2xl:hidden")}>{level.label}</span>
            {stop === savedIndex && <span className="block font-normal text-muted-foreground">Now</span>}
          </span>
        ))}
      </div>
    </div>
  )
}

const perRow = 3

/** Where everything goes. Lanes are as high as the level that fills them most, so nothing below jumps. */
function layOut(sorted: SortedAction[], all: SortedAction[][], days: string[]) {
  const rowsIn = (list: SortedAction[], lane: AutonomyResult) =>
    Math.max(0, ...days.map((day) => Math.ceil(list.filter((entry) => entry.result === lane && entry.action.day === day).length / perRow)))
  let top = 0
  const boxes = lanes.flatMap((lane) => {
    const rows = Math.max(...all.map((list) => rowsIn(list, lane.id)))
    if (lane.id === "unknown" && rows === 0) return []
    const box = { ...lane, rows: Math.max(1, rows), before: top }
    top += box.rows
    return [box]
  })
  const filled = new Map<string, number>()
  const marks = sorted.map(({ action, result }) => {
    const cell = `${result} ${action.day}`
    const place = filled.get(cell) ?? 0
    filled.set(cell, place + 1)
    const lane = boxes.findIndex((box) => box.id === result)
    return { lane, row: boxes[lane]!.before + Math.floor(place / perRow), column: place % perRow, day: days.indexOf(action.day) }
  })
  return { boxes, marks, rows: top }
}

type WeekProps = {
  sorted: SortedAction[]
  /** The same actions at every level. */
  all: SortedAction[][]
  before: SortedAction[] | null
  now: AutonomySummary
  was: AutonomySummary | null
  days: string[]
  label: string
  pickedId: string | null
  onPick: (id: string | null) => void
}

/** Each mark is one past action. It stays on its day and moves up or down when the level changes. */
function Week({ sorted, all, before, now, was, days, label, pickedId, onPick }: WeekProps) {
  const { boxes, marks, rows } = layOut(sorted, all, days)
  const [focusedId, setFocusedId] = React.useState<string>()
  const refs = React.useRef(new Map<string, HTMLButtonElement>())
  // One stop for the Tab key. The arrow keys go from action to action.
  const tabStop = [focusedId, pickedId].find((id) => sorted.some((entry) => entry.action.id === id)) ?? sorted[0]?.action.id
  const y = (row: number, lane: number) => `calc(${row} * var(--cell) + ${lane} * (var(--head) + 2 * var(--pad) + 0.375rem))`

  const pickNearest = (event: React.MouseEvent) => {
    let best: { id: string; distance: number } | undefined
    for (const [id, element] of refs.current) {
      const box = element.getBoundingClientRect()
      const distance = Math.hypot(event.clientX - box.x - box.width / 2, event.clientY - box.y - box.height / 2)
      if (distance < 24 && (!best || distance < best.distance)) best = { id, distance }
    }
    if (best) onPick(best.id)
  }

  return (
    <div className="[--cell:0.9375rem] [--gutter:0px] [--head:1.75rem] [--pad:0.5rem] @2xl:[--cell:1.25rem] @2xl:[--gutter:9.5rem] @2xl:[--head:0px] @2xl:[--pad:0.875rem]">
      <div aria-hidden className="mb-1.5 grid pl-(--gutter) text-xs/4 text-muted-foreground" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
        {days.map((day) => (
          <span key={day} className="truncate pl-2">{dayName(day, "short")}</span>
        ))}
      </div>
      <div
        role="group"
        aria-label={label}
        // Marks are small on a phone, so a tap next to one counts too.
        onClick={(event) => !(event.target as Element).closest("button") && pickNearest(event)}
        className="relative"
        style={{ height: `calc(${rows} * var(--cell) + ${boxes.length} * (var(--head) + 2 * var(--pad)) + ${boxes.length - 1} * 0.375rem)` }}
      >
        {boxes.map((box, lane) => (
          <div
            key={box.id}
            data-lane={box.id}
            className={cn("absolute inset-x-0 rounded-xl", box.box)}
            style={{ top: y(box.before, lane), height: `calc(${box.rows} * var(--cell) + var(--head) + 2 * var(--pad))` }}
          >
            <div className="flex h-7 items-center gap-x-2 px-3 text-[0.8125rem]/5 @2xl:absolute @2xl:inset-y-0 @2xl:left-0 @2xl:h-auto @2xl:w-(--gutter) @2xl:flex-col @2xl:items-start @2xl:justify-center @2xl:leading-4.5">
              <span className={cn("font-medium", box.id === "unknown" && "text-attention")}>{box.label}</span>
              <span className="text-muted-foreground tabular-nums">
                {was && was[box.id] !== now[box.id] && (
                  <>
                    {was[box.id]} <ArrowRight aria-label="becomes" className="mb-0.5 inline size-3" />{" "}
                  </>
                )}
                <span className="font-medium text-foreground">{now[box.id]}</span>
              </span>
            </div>
          </div>
        ))}
        {sorted.map(({ action, result }, index) => {
          const { lane, row, column, day } = marks[index]!
          const from = before?.[index]?.result
          const against = result === "allow" && wasRefused(action)
          return (
            <button
              key={action.id}
              ref={(element) => {
                if (element) refs.current.set(action.id, element)
                else refs.current.delete(action.id)
              }}
              type="button"
              data-result={result}
              tabIndex={action.id === tabStop ? 0 : -1}
              aria-pressed={action.id === pickedId}
              aria-label={[
                action.title,
                dayName(action.day, "long"),
                laneOf(result).label,
                from && from !== result && `currently: ${laneOf(from).label}`,
                wasRefused(action) && "a person said no",
              ].filter(Boolean).join(", ")}
              title={action.title}
              onClick={() => onPick(action.id === pickedId ? null : action.id)}
              onFocus={() => setFocusedId(action.id)}
              onKeyDown={(event) => {
                const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key]
                const next = step && sorted[index + step]
                if (!step) return
                event.preventDefault()
                if (next) refs.current.get(next.action.id)?.focus()
              }}
              className={cn(
                "absolute grid size-[calc(var(--cell)-0.25rem)] cursor-pointer place-items-center rounded-[3px] border-[1.5px] transition-[top,left,background-color,border-color] duration-500 ease-spring after:absolute after:-inset-1 hover:z-10 hover:outline-2 hover:outline-foreground/30 motion-reduce:transition-none @2xl:rounded-[4px]",
                focusRing,
                against ? "border-transparent bg-attention text-attention-foreground" : laneOf(result).mark,
                action.id === pickedId && "z-10 outline-2 outline-offset-2 outline-foreground hover:outline-foreground"
              )}
              style={{
                top: `calc(${y(row, lane)} + var(--head) + var(--pad) + 0.125rem)`,
                left: `calc(var(--gutter) + (100% - var(--gutter)) * ${day / days.length} + 0.5rem + ${column} * var(--cell))`,
                transitionDelay: `${day * 25}ms`,
              }}
            >
              {wasRefused(action) && (
                <svg aria-hidden viewBox="0 0 10 10" className="size-full p-px" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                  <path d="M2.5 2.5l5 5M7.5 2.5l-5 5" />
                </svg>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Detail({ entry, from }: { entry: SortedAction; from?: AutonomyResult }) {
  const { action, result, why } = entry
  return (
    <div data-slot="autonomy-detail" className="animate-agent-in motion-reduce:animate-none">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h3 className="font-semibold wrap-anywhere">{action.title}</h3>
        <span className="text-xs/5 text-muted-foreground">{[dayName(action.day, "long"), action.time].filter(Boolean).join(", ")}</span>
      </div>
      <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[0.8125rem]/5">
        {from && from !== result && (
          <span className="flex items-center gap-1.5 text-muted-foreground">
            {laneOf(from).label} <ArrowRight aria-label="becomes" className="size-3.5" />
          </span>
        )}
        <span className={cn("font-medium", result === "unknown" && "text-attention")}>{laneOf(result).label}</span>
      </p>
      <p className="text-[0.8125rem]/5 text-muted-foreground">{why} {whatHappened(action)}</p>
    </div>
  )
}

type LookListProps = { title: string; entries: SortedAction[]; text: (entry: SortedAction) => string; pickedId: string | null; onPick: (id: string) => void }

function LookList({ title, entries, text, pickedId, onPick }: LookListProps) {
  const id = React.useId()
  if (entries.length === 0) return null
  return (
    <section aria-labelledby={id}>
      <h3 id={id} className="border-b pb-2 text-[0.8125rem]/5 font-medium text-attention">{title}</h3>
      <ul className="pt-1">
        {entries.map((entry) => (
          <li key={entry.action.id}>
            <button
              type="button"
              aria-pressed={entry.action.id === pickedId}
              onClick={() => onPick(entry.action.id)}
              className={cn("-mx-3 block w-[calc(100%+1.5rem)] rounded-xl px-3 py-2 text-left text-sm/5 transition-colors hover:bg-muted", focusRing, entry.action.id === pickedId && "bg-muted")}
            >
              <span className="block font-medium wrap-anywhere">{entry.action.title}</span>
              <span className="block text-[0.8125rem]/5 text-muted-foreground">{text(entry)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Sets how much an agent may do alone, and shows what that would have meant for the actions of last week. */
export function AutonomySetting({
  levels,
  value,
  onValueChange,
  saved,
  onSave,
  kinds,
  exceptions,
  actions,
  days,
  period = "Last week",
  disabled,
  className,
  ...props
}: AutonomySettingProps) {
  const id = React.useId()
  const [pickedId, setPickedId] = React.useState<string | null>(null)
  const [status, setStatus] = React.useState<"idle" | "saving" | "saved" | "failed">("idle")
  // An unknown id falls back to the least freedom.
  const index = Math.max(0, levels.findIndex((level) => level.id === value))
  const savedIndex = levels.findIndex((level) => level.id === saved)
  const level = levels[index]

  const all = React.useMemo(() => levels.map((entry) => sortActions(actions, kinds, rulesFor(entry, exceptions))), [levels, actions, kinds, exceptions])
  // An action on a day that is not listed still has to show.
  const allDays = React.useMemo(() => [...new Set([...days, ...actions.map((action) => action.day)])].sort(), [days, actions])

  React.useEffect(() => {
    if (status !== "saved") return
    const timer = setTimeout(() => setStatus("idle"), 2500)
    return () => clearTimeout(timer)
  }, [status])

  if (!level) return null

  const sorted = all[index]!
  const before = all[savedIndex] ?? null
  const now = summarize(sorted)
  const was = before && summarize(before)
  const changed = index !== savedIndex
  const moves = changed && before ? findMoves(before, sorted, kinds) : []
  const pickedIndex = sorted.findIndex((entry) => entry.action.id === pickedId)
  const fixed = kinds.filter((kind) => exceptions?.[kind.id])
  const saving = status === "saving"

  const choose = (next: number) => {
    const target = levels[next]
    if (!target || saving) return
    setStatus("idle")
    if (next !== index) onValueChange(target.id)
  }

  const save = async () => {
    setStatus("saving")
    try {
      await onSave(level.id)
      setStatus("saved")
    } catch {
      setStatus("failed")
    }
  }

  return (
    <section data-slot="autonomy-setting" aria-labelledby={id} className={cn("@container text-sm", className)} {...props}>
      <h2 id={id} className="text-[0.8125rem]/5 text-muted-foreground">How much it may do alone</h2>
      <p className="mt-1 text-xl/7 font-semibold tracking-tight">{level.label}</p>
      <p className="min-h-10 max-w-prose text-sm/5 text-muted-foreground @2xl:min-h-5">{level.description}</p>

      <div className="mt-3">
        <LevelSlider levels={levels} index={index} savedIndex={savedIndex} disabled={disabled || saving} labelledBy={id} onIndexChange={choose} />
      </div>

      {actions.length === 0 ? (
        <p className="mt-6 rounded-xl bg-attention-soft px-4 py-3 text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden">
          No actions on record for this period, so there is no way to show what this level would have done.
        </p>
      ) : (
        <>
          {/* Keeps room for the comparison, so the marks don't jump while someone drags the slider. */}
          <p role="status" className="mt-6 mb-4 min-h-17 text-base/6 font-medium text-pretty @2xl:min-h-11">
            {period}, it would have asked you {asked(now)}.
            {changed && was && <span className="block text-sm/5 font-normal text-muted-foreground">With the setting you have now: {asked(was)}.</span>}
          </p>
          <Week
            sorted={sorted}
            all={all}
            before={changed ? before : null}
            now={now}
            was={changed ? was : null}
            days={allDays}
            label={`${period}, ${actions.length} actions`}
            pickedId={pickedId}
            onPick={setPickedId}
          />
          <div className="mt-3 min-h-16">
            {pickedIndex >= 0 ? (
              <Detail key={pickedId} entry={sorted[pickedIndex]!} from={changed ? before?.[pickedIndex]?.result : undefined} />
            ) : (
              <p className="max-w-prose text-[0.8125rem]/5 text-muted-foreground">
                Each mark is one action. Pick one to see what it was. A cross means a person said no or undid it. With other rules the
                agent may have acted differently, and that can’t be shown.
              </p>
            )}
          </div>

          <div className="mt-6 grid gap-x-8 gap-y-6 @2xl:grid-cols-2">
            <div className="space-y-6">
              <LookList
                title={`${now.against.length} it would do alone, though a person said no`}
                entries={now.against}
                text={(entry) => whatHappened(entry.action)}
                pickedId={pickedId}
                onPick={setPickedId}
              />
              <LookList title={`${now.unknown} that can’t be sorted`} entries={now.unsorted} text={(entry) => entry.why} pickedId={pickedId} onPick={setPickedId} />
              {now.against.length + now.unknown === 0 && (
                <p className="text-[0.8125rem]/5 text-muted-foreground">Nothing it would do alone was refused by a person that week.</p>
              )}
            </div>
            <div className="space-y-6">
              {moves.length > 0 && (
                <section aria-labelledby={`${id}-moves`}>
                  <h3 id={`${id}-moves`} className="border-b pb-2 text-[0.8125rem]/5 font-medium text-muted-foreground">What would be different</h3>
                  <ul className="space-y-2 pt-3">
                    {moves.map((move) => (
                      <li key={move.id} className="grid grid-cols-[1.75rem_minmax(0,1fr)] text-sm/5">
                        <span className="font-medium tabular-nums">{move.count}</span>
                        <span>
                          <span className="font-medium">{move.label}</span>
                          <span className="flex flex-wrap items-center gap-x-1.5 text-[0.8125rem]/5 text-muted-foreground">
                            {laneOf(move.from).label} <ArrowRight aria-label="becomes" className="size-3.5" />
                            <span className={move.to === "unknown" ? "text-attention" : "text-foreground"}>{laneOf(move.to).label}</span>
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {fixed.length > 0 && (
                <section aria-labelledby={`${id}-fixed`}>
                  <h3 id={`${id}-fixed`} className="border-b pb-2 text-[0.8125rem]/5 font-medium text-muted-foreground">The same at every level</h3>
                  <ul className="space-y-2 pt-3">
                    {fixed.map((kind) => (
                      <li key={kind.id} className="text-sm/5">
                        <span className="font-medium">{kind.label}</span>
                        <span className="block text-[0.8125rem]/5 text-muted-foreground">
                          {describeRule(kind, exceptions![kind.id])}. {kind.locked ?? "Set by hand in permissions"}.
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          </div>
        </>
      )}

      <div role="status" className="sr-only">{status === "saved" ? "Saved" : status === "failed" ? "Not saved" : ""}</div>
      {(changed || status === "saved") && (
        <div
          data-slot="autonomy-save"
          className="sticky bottom-3 z-20 mt-6 flex animate-agent-rise items-center gap-2 rounded-2xl border bg-card p-3.5 pl-4.5 text-card-foreground shadow-lift motion-reduce:animate-none"
        >
          {!changed ? (
            <span className="flex h-9 items-center gap-2 font-medium">
              <Check aria-hidden className="size-4 stroke-[2.5] text-success" /> Saved
            </span>
          ) : (
            <>
              <div className="mr-auto min-w-0 text-pretty">
                <div className="font-semibold tracking-tight">{level.label}</div>
                {status === "failed" ? (
                  <div className="flex items-center gap-1.5 text-[0.8125rem]/5 text-attention">
                    <TriangleAlert aria-hidden className="size-3.5" /> Not saved. Try again.
                  </div>
                ) : now.against.length > 0 ? (
                  <div className="text-[0.8125rem]/5 text-attention">{now.against.length} would go against a person’s no</div>
                ) : (
                  <div className="text-[0.8125rem]/5 text-muted-foreground">Not saved yet</div>
                )}
              </div>
              {savedIndex >= 0 && (
                <button type="button" disabled={saving || disabled} onClick={() => choose(savedIndex)} aria-label={`Go back to “${levels[savedIndex]!.label}”`} className={cn(button, "shrink-0 hover:bg-muted")}>
                  Go back
                </button>
              )}
              <button type="button" disabled={saving || disabled} onClick={save} className={cn(button, "shrink-0 bg-primary text-primary-foreground shadow-xs hover:opacity-90")}>
                {saving && <LoaderCircle aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />}
                Save
              </button>
            </>
          )}
        </div>
      )}
    </section>
  )
}
