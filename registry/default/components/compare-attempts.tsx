"use client"

import * as React from "react"
import { Check, ChevronDown, TriangleAlert, X } from "lucide-react"

import {
  bestOn,
  breaksLimit,
  scaleOf,
  tradeOffs,
  uncheckedIn,
  type Attempt,
  type Difference,
  type Measure,
} from "@/registry/default/lib/attempts"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

/** `preview` is a small picture of the result: a map, an image, a chart. `detail` is the whole result. */
export type ComparedAttempt = Attempt & { preview?: React.ReactNode; detail?: React.ReactNode }

export type CompareAttemptsProps = Omit<React.ComponentProps<"section">, "children"> & {
  /** The task that every attempt got. */
  task: string
  /** Works best with two to four. */
  attempts: ComparedAttempt[]
  measures: Measure[]
  pickedId: string | null
  /** Picking while others still work means they are no longer needed, so stop them here. `null` undoes the pick. */
  onPick: (id: string | null) => void
  /** Adds a stop button to each attempt that is still working. */
  onStop?: (id: string) => void
  /** Stops changes, for example once the result was used. */
  locked?: boolean
}

const button =
  "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3.5 text-[0.8125rem] font-medium transition-[transform,background-color,color,opacity] active:scale-97 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
const quiet = "text-muted-foreground hover:bg-muted hover:text-foreground dark:hover:bg-foreground/5"
const shine =
  "animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none"

const pastLimit = (measure: Measure) => (measure.better === "less" ? "over the limit" : "below the minimum")
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`

type LinesProps = { attempts: Attempt[]; activeId: string | null }

/** One line from the task to each attempt. It moves while the attempt works. */
function Fork({ attempts, activeId }: LinesProps) {
  // The active line is drawn last, so it lies on top where the lines share a start.
  const lines = attempts
    .map((attempt, index) => ({ attempt, x: ((index + 0.5) / attempts.length) * 100 }))
    .sort((a, b) => Number(a.attempt.id === activeId) - Number(b.attempt.id === activeId))
  return (
    <svg aria-hidden viewBox="0 0 100 40" preserveAspectRatio="none" className="block h-10 w-full overflow-visible" fill="none">
      {lines.map(({ attempt, x }) => {
        const d = `M50 0C50 26 ${x} 12 ${x} 40`
        const working = attempt.status === "working"
        const ended = attempt.status === "failed" || attempt.status === "stopped"
        return (
          <g key={attempt.id} vectorEffect="non-scaling-stroke">
            <path
              d={d}
              vectorEffect="non-scaling-stroke"
              strokeDasharray={ended ? "2 4" : undefined}
              className={cn("transition-[stroke]", attempt.id === activeId ? "stroke-foreground stroke-[1.5]" : "stroke-foreground/20")}
            />
            {working && (
              <path
                d={d}
                vectorEffect="non-scaling-stroke"
                strokeDasharray="10 30"
                strokeLinecap="round"
                className="animate-agent-fork stroke-foreground/70 stroke-[1.5] motion-reduce:hidden"
              />
            )}
          </g>
        )
      })}
    </svg>
  )
}

type CellProps = { measure: Measure; attempt: Attempt; scale: number; best: boolean; passed: boolean }

/** A bar on a baseline that all attempts share, so heights can be compared across the row. */
function ValueCell({ measure, attempt, scale, best, passed }: CellProps) {
  const entry = attempt.values[measure.id]
  const working = attempt.status === "working"
  const usable = working || attempt.status === "done"
  const estimate = entry?.checked === false
  const over = entry !== undefined && breaksLimit(measure, entry.value)
  const height = entry ? (entry.value / scale) * 100 : 0
  const limit = measure.limit === undefined ? null : (measure.limit / scale) * 100

  return (
    <div className={cn("transition-opacity duration-300", (passed || !usable) && "opacity-55")}>
      <div className="flex flex-wrap items-baseline gap-x-1.5 px-2 pb-1 @xl:px-3">
        {entry ? (
          <>
            <span className={cn("text-[0.9375rem]/5 tracking-tight", best ? "font-semibold" : "font-medium", working && "text-muted-foreground")}>
              {measure.format(entry.value)}
            </span>
            {(estimate || over || best || working) && (
              <span className={cn("text-xs/4.5 text-muted-foreground", estimate ? "text-attention" : over && "text-foreground")}>
                {estimate ? "Not checked" : over ? <span className="inline-block first-letter:uppercase">{pastLimit(measure)}</span> : best ? "Best" : "So far"}
                {estimate && over && `, ${pastLimit(measure)}`}
              </span>
            )}
          </>
        ) : (
          <span className="text-xs/5 text-muted-foreground">{working ? "Not yet" : "No value"}</span>
        )}
      </div>
      <div aria-hidden className="relative h-9 border-b">
        <div
          className={cn(
            "absolute inset-x-2 bottom-0 border-t-2 transition-[height,background-color,border-color] duration-500 ease-out motion-reduce:transition-none @xl:inset-x-3",
            estimate
              ? "border-dashed border-attention bg-attention-soft"
              : best
                ? "border-foreground bg-foreground/12"
                : working
                  ? "border-foreground/25 bg-foreground/4"
                  : "border-foreground/35 bg-foreground/6"
          )}
          style={{ height: `${height}%` }}
        />
        {limit !== null && <div className="absolute inset-x-0 border-t border-dashed border-foreground/60" style={{ bottom: `${limit}%` }} />}
      </div>
    </div>
  )
}

function Differences({ title, items }: { title: string; items: Difference[] }) {
  if (items.length === 0) return null
  return (
    <div className="min-w-0">
      <h4 className="mb-1 text-xs/5 font-medium text-muted-foreground">{title}</h4>
      <ul className="space-y-1">
        {items.map(({ measure, by, direction, than, estimate }) => (
          <li key={measure.id} className="text-pretty">
            <span className="font-medium">{measure.label}:</span> {measure.format(by)} {direction} than {than.name}
            {estimate && <span className="text-attention"> (estimate)</span>}
          </li>
        ))}
      </ul>
    </div>
  )
}

type VerdictProps = Pick<CompareAttemptsProps, "attempts" | "measures" | "onPick"> & {
  attempt: ComparedAttempt
  picked: boolean
  locked: boolean
}

/** What picking this attempt means, right above the button that does it. */
function Verdict({ attempt, attempts, measures, picked, locked, onPick }: VerdictProps) {
  const id = React.useId()
  const [open, setOpen] = React.useState(false)
  const action = React.useRef<HTMLButtonElement>(null)
  const moveFocus = React.useRef(false)
  const { gains, losses } = tradeOffs(attempt, attempts, measures)
  const unchecked = uncheckedIn(attempt, measures)
  const broken = measures.filter((measure) => {
    const entry = attempt.values[measure.id]
    return entry && breaksLimit(measure, entry.value)
  })
  const done = attempt.status === "done"
  const working = attempts.filter((other) => other.id !== attempt.id && other.status === "working")
  const rivals = attempts.some((other) => other.id !== attempt.id && other.status === "done")

  // "Use this" and "Undo" replace each other. Focus stays on whichever is there.
  React.useLayoutEffect(() => {
    if (moveFocus.current) action.current?.focus()
    moveFocus.current = false
  }, [picked])

  const pick = (next: string | null) => {
    moveFocus.current = true
    onPick(next)
  }

  return (
    <div role="group" aria-labelledby={id} className="animate-agent-in rounded-xl border bg-background p-4 shadow-lift motion-reduce:animate-none dark:bg-muted">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <div className="min-w-40 flex-1">
          <h3 id={id} className="flex items-center gap-1.5 text-[0.9375rem]/6 font-semibold tracking-tight">
            {picked && <Check aria-hidden className="size-4 shrink-0 stroke-[2.5] text-success" />}
            {attempt.name}
          </h3>
          {attempt.approach && <p className="text-[0.8125rem]/5 text-pretty text-muted-foreground">{attempt.approach}</p>}
        </div>
        {done && !locked && (
          <button
            ref={action}
            type="button"
            onClick={() => pick(picked ? null : attempt.id)}
            className={cn(button, picked ? quiet : "bg-primary text-primary-foreground hover:opacity-88 @max-md:w-full")}
          >
            {picked ? "Undo" : working.length > 0 ? `Use this, stop the other${working.length > 1 ? ` ${working.length}` : ""}` : "Use this one"}
          </button>
        )}
      </div>

      <div className="mt-3 space-y-3 text-[0.8125rem]/5">
        {!done && (
          <p className="text-muted-foreground">
            {attempt.status === "working" ? "Still working. You can use it when it finishes." : "It did not finish, so it can’t be used."}
          </p>
        )}
        {broken.map((measure) => (
          <p key={measure.id} className="flex gap-1.5">
            <X aria-hidden className="mt-[3px] size-3.5 shrink-0 stroke-[2.25]" />
            <span>
              <span className="font-medium">{measure.label} is {pastLimit(measure)}:</span> {measure.format(attempt.values[measure.id]!.value)} instead of{" "}
              {measure.format(measure.limit!)}
            </span>
          </p>
        ))}
        {done && (gains.length > 0 || losses.length > 0) && (
          <div className="grid gap-x-6 gap-y-3 @lg:grid-cols-2">
            <Differences title="You gain" items={gains} />
            <Differences title="You give up" items={losses} />
          </div>
        )}
        {done && gains.length === 0 && losses.length > 0 && <p className="text-muted-foreground">It is not ahead on anything that was measured.</p>}
        {done && rivals && gains.length + losses.length === 0 && <p className="text-muted-foreground">It measures the same as the others.</p>}
        {done && !rivals && <p className="text-muted-foreground">No other attempt has finished, so there is nothing to compare it with{working.length > 0 && " yet"}.</p>}
        {done && rivals && working.length > 0 && !picked && (
          <p className="text-muted-foreground">
            {working.length === 1 ? `${working[0]!.name} is` : `${working.length} attempts are`} still working, so this can change.
          </p>
        )}
        {unchecked.length > 0 && (
          <p className="flex gap-1.5 text-foreground [&>svg]:text-attention">
            <TriangleAlert aria-hidden className="mt-[3px] size-3.5 shrink-0 stroke-[1.75]" />
            <span className="min-w-0">
              <span className="font-medium text-attention">Not checked:</span> {unchecked.join(". ")}
            </span>
          </p>
        )}
        {attempt.detail && (
          <div>
            <button
              type="button"
              aria-expanded={open}
              aria-controls={`${id}-detail`}
              onClick={() => setOpen(!open)}
              className="flex items-center gap-1 rounded-md font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Whole result
              <ChevronDown aria-hidden className={cn("size-3.5 transition-transform duration-250 motion-reduce:transition-none", open && "rotate-180")} />
            </button>
            <div
              id={`${id}-detail`}
              inert={!open}
              className={cn(
                "grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none",
                open ? "grid-rows-[1fr]" : "grid-rows-[0fr] opacity-0"
              )}
            >
              <div className="min-h-0 overflow-hidden">
                <div className="pt-2">{attempt.detail}</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

/** One task, tried several ways at once. Shows the results side by side and what picking each one costs. */
export function CompareAttempts({
  task,
  attempts,
  measures,
  pickedId,
  onPick,
  onStop,
  locked = false,
  className,
  ...props
}: CompareAttemptsProps) {
  const id = React.useId()
  const [selectedId, setSelectedId] = React.useState<string | null>(null)
  const names = React.useRef(new Map<string, HTMLButtonElement>())
  const activeId = pickedId ?? selectedId
  const activeIndex = attempts.findIndex((attempt) => attempt.id === activeId)
  const active = attempts[activeIndex]
  const picked = attempts.find((attempt) => attempt.id === pickedId)
  const working = attempts.filter((attempt) => attempt.status === "working")
  const done = attempts.filter((attempt) => attempt.status === "done")
  const status = picked ? "picked" : working.length > 0 ? "working" : done.length > 0 ? "ready" : "failed"
  const hasPreview = attempts.some((attempt) => attempt.preview)
  const hasUnchecked = attempts.some((attempt) => attempt.status === "done")
  const columns = attempts.length
  const activeX = ((activeIndex + 0.5) / columns) * 100

  return (
    <section
      aria-labelledby={id}
      data-slot="compare-attempts"
      data-status={status}
      className={cn(
        "@container relative animate-agent-in rounded-2xl border bg-card text-sm text-card-foreground shadow-xs motion-reduce:animate-none",
        className
      )}
      {...props}
    >
      <header className="px-4.5 pt-4 text-center">
        <div role="status" className="mb-1 text-xs/5 font-medium">
          {status === "picked" ? (
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <Check aria-hidden className="size-3.5 stroke-[2.5] text-success" />
              Using {picked!.name}
            </span>
          ) : status === "working" ? (
            <span className={shine}>
              Trying {plural(columns, "way")}, {done.length} finished
            </span>
          ) : (
            <span className="inline-flex items-center gap-2 text-attention">
              <span aria-hidden className="size-1.5 rounded-full bg-attention" />
              {status === "ready" ? `Pick from ${plural(done.length, "result")}` : "No attempt finished"}
            </span>
          )}
        </div>
        <h2 id={id} className="text-base/6 font-semibold tracking-tight text-balance">
          {task}
        </h2>
      </header>

      <div className="relative overflow-x-auto px-2 pt-1.5 @xl:px-3">
        <div className="relative" style={{ minWidth: `${columns * 5.5}rem` }}>
          {/* Slides to the attempt that is being looked at. */}
          <div
            aria-hidden
            className={cn(
              "absolute top-10 bottom-6 left-0 rounded-xl bg-muted transition-[transform,opacity] duration-400 ease-spring motion-reduce:transition-none dark:bg-foreground/5",
              !active && "opacity-0"
            )}
            style={{ width: `${100 / columns}%`, transform: `translateX(${Math.max(activeIndex, 0) * 100}%)` }}
          />
          <Fork attempts={attempts} activeId={activeId} />
          <table className="relative w-full table-fixed border-collapse text-left">
            <caption className="sr-only">Attempts side by side</caption>
            <thead>
              <tr>
                {attempts.map((attempt) => {
                  const passed = pickedId !== null && attempt.id !== pickedId
                  const ended = attempt.status === "failed" || attempt.status === "stopped"
                  return (
                    <th key={attempt.id} scope="col" className="relative p-2 align-top font-normal @xl:p-3">
                      {hasPreview && (
                        <div
                          className={cn(
                            "relative mb-2 aspect-4/3 overflow-hidden rounded-lg border bg-background transition-opacity duration-300 dark:bg-card",
                            (passed || ended) && "opacity-50"
                          )}
                        >
                          {attempt.preview}
                        </div>
                      )}
                      <button
                        ref={(element) => {
                          if (element) names.current.set(attempt.id, element)
                          else names.current.delete(attempt.id)
                        }}
                        type="button"
                        aria-pressed={attempt.id === activeId}
                        disabled={pickedId !== null}
                        onClick={() => setSelectedId(attempt.id === selectedId ? null : attempt.id)}
                        className="block text-left text-[0.8125rem]/4.5 font-medium text-balance after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ring"
                      >
                        {attempt.name}
                      </button>
                      <div className={cn("mt-0.5 text-xs/4.5 text-pretty text-muted-foreground", attempt.status === "failed" && flagged)}>
                        {attempt.status === "working" ? (
                          <span className={shine}>{attempt.now ?? "Working"}</span>
                        ) : attempt.status === "failed" ? (
                          <>Did not finish. {attempt.reason}</>
                        ) : attempt.status === "stopped" ? (
                          "Stopped"
                        ) : (
                          "Finished"
                        )}
                      </div>
                      {onStop && attempt.status === "working" && !locked && (
                        <button
                          type="button"
                          aria-label={`Stop ${attempt.name}`}
                          onClick={() => {
                            // The button goes away, so focus moves to the attempt it belonged to.
                            names.current.get(attempt.id)?.focus()
                            onStop(attempt.id)
                          }}
                          className={cn(button, quiet, "relative z-1 mt-1 -ml-2 h-7 px-2 hover:bg-foreground/7")}
                        >
                          Stop
                        </button>
                      )}
                    </th>
                  )
                })}
              </tr>
            </thead>
            {measures.map((measure) => {
              const scale = scaleOf(measure, attempts)
              const best = bestOn(measure, attempts)
              return (
                <tbody key={measure.id}>
                  <tr>
                    <th scope="rowgroup" colSpan={columns} className="px-2 pt-3 pb-0.5 font-normal @xl:px-3">
                      <span className="flex gap-2 text-xs/5 text-muted-foreground">
                        <span className="font-medium text-foreground">{measure.label}</span>
                        {measure.limit === undefined ? (
                          <span>{measure.better === "less" ? "Lower is better" : "Higher is better"}</span>
                        ) : (
                          <span>
                            {measure.better === "less" ? "Limit" : "At least"} {measure.format(measure.limit)}
                          </span>
                        )}
                      </span>
                    </th>
                  </tr>
                  <tr>
                    {attempts.map((attempt) => (
                      <td key={attempt.id} className="p-0 align-bottom">
                        <ValueCell
                          measure={measure}
                          attempt={attempt}
                          scale={scale}
                          best={best.includes(attempt.id)}
                          passed={pickedId !== null && attempt.id !== pickedId}
                        />
                      </td>
                    ))}
                  </tr>
                </tbody>
              )
            })}
            {hasUnchecked && (
              <tbody>
                <tr>
                  <th scope="rowgroup" colSpan={columns} className="px-2 pt-3.5 text-xs/5 font-medium @xl:px-3">
                    Not checked
                  </th>
                </tr>
                <tr>
                  {attempts.map((attempt) => {
                    const items = uncheckedIn(attempt, measures)
                    return (
                      <td key={attempt.id} className="px-2 pt-0.5 pb-3 align-top text-xs/4.5 @xl:px-3">
                        {attempt.status !== "done" ? (
                          <span className="text-muted-foreground">{attempt.status === "working" ? "Not known yet" : "Not finished"}</span>
                        ) : items.length === 0 ? (
                          <span className="text-muted-foreground">Nothing reported</span>
                        ) : (
                          <ul className="space-y-1">
                            {items.map((item) => (
                              <li key={item} className={cn("wrap-anywhere", flagged)}>
                                {item}
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>
                    )
                  })}
                </tr>
              </tbody>
            )}
          </table>
          <svg aria-hidden viewBox="0 0 100 24" preserveAspectRatio="none" className="relative block h-6 w-full overflow-visible" fill="none">
            {active && (
              <path
                d={`M${activeX} 0C${activeX} 16 50 8 50 24`}
                vectorEffect="non-scaling-stroke"
                className="stroke-foreground stroke-[1.5] transition-[d] duration-400 ease-out motion-reduce:transition-none"
              />
            )}
          </svg>
        </div>
      </div>

      <div className="px-2 pb-2 @xl:px-3 @xl:pb-3">
        {active ? (
          <Verdict
            key={active.id}
            attempt={active}
            attempts={attempts}
            measures={measures}
            picked={active.id === pickedId}
            locked={locked}
            onPick={(next) => {
              // Undoing goes back to looking at the same attempt.
              setSelectedId(active.id)
              onPick(next)
            }}
          />
        ) : (
          <p className="pb-3 text-center text-[0.8125rem]/5 text-muted-foreground">Select an attempt to see what you gain and give up with it.</p>
        )}
      </div>
    </section>
  )
}
