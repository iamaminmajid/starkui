"use client"

import * as React from "react"
import { TriangleAlert, X } from "lucide-react"

import {
  comparePlan,
  type ComparedRow,
  type Difference,
  type Gap,
  type PlannedStep,
  type RealStep,
  type RunState,
  type SkippedStep,
  type Visit,
} from "@/registry/default/lib/plan-and-reality"
import { cn } from "@/lib/utils"

export type PlanAndRealityProps = Omit<React.ComponentProps<"section">, "title" | "children"> & {
  title?: string
  /** The plan as it was at the start. Don't update it during the run, or differences disappear. */
  plan: PlannedStep[]
  /** What the agent did so far, in the order it happened. */
  steps: RealStep[]
  /** Planned steps the agent says it leaves out. */
  skipped?: SkippedStep[]
  state: RunState
  /** Adds a button to differences without a reason. You get the id of the step, or of the planned step if it was skipped. */
  onAskWhy?: (id: string) => void
  /** Ids the person already asked about, while there is no answer. */
  asked?: string[]
}

// Where things are in the middle column, in pixels from its left edge.
const lane = { back: 6, plan: 26, off: 46, far: 65 }
const gutter = 76
const bendLength = 34

const shine =
  "animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none"

const link =
  "rounded-sm font-medium underline decoration-current/40 underline-offset-3 hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"

const plural = (count: number, one: string) => `${count} ${one}${count === 1 ? "" : "s"}`
const sentence = (text: string) => (/[.!?…]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`)

function describe(difference: Difference, row: ComparedRow) {
  switch (difference) {
    case "added":
      return row.gaps.includes("link") ? "No match in the plan" : "Not in the plan"
    case "changed":
      return "Did this instead"
    case "early":
      return `Earlier than planned, before step ${row.movedPast}`
    case "late":
      return `Later than planned, after step ${row.movedPast}`
    case "again":
      return `Came back to it as number ${new Intl.ListFormat("en").format(row.visits.slice(1).map((visit) => `${visit.order}`))}`
    case "failed":
      return "Failed"
    case "skipped":
      return "Skipped"
  }
}

/** What the agent left out, as a sentence of its own. */
function explainGap(gap: Gap, running: boolean) {
  switch (gap) {
    case "reason":
      return running ? "The agent hasn’t said why." : "The agent never said why."
    case "link":
      return "It didn’t say if this belongs to a planned step."
    case "agreed":
      return "No record that anyone agreed to it."
    case "result":
      return "The run is over, but this never reported a result."
  }
}

/** The ends of "Not checked: …". */
const uncheckedGaps: Partial<Record<Gap, string>> = {
  match: "if this is what was planned",
  changes: "if this changed anything",
  undo: "if it can be undone",
}

type Point = { x: number; y: number }

/** One piece of the way, from stop to stop. It swings out past steps it leaves out, and returns on the other side. */
function drawWay(from: Point, to: Point, passed: Point[]) {
  if (to.y < from.y) {
    const bend = Math.min(16, (from.y - to.y) / 2)
    return `M${from.x} ${from.y}C${lane.back} ${from.y} ${lane.back} ${from.y} ${lane.back} ${from.y - bend}V${to.y + bend}C${lane.back} ${to.y} ${lane.back} ${to.y} ${to.x} ${to.y}`
  }
  // Changes lanes close to a stop and runs straight in between, so it is clear where it left the plan.
  const change = (y: number, end: number, x: number, next: number) => `V${y}C${x} ${(y + end) / 2} ${next} ${(y + end) / 2} ${next} ${end}`
  const out = passed.length === 0 ? to.x : passed.some((point) => point.x === lane.off) ? lane.far : lane.off
  const room = Math.min(bendLength, (to.y - from.y) / 2)
  let way = `M${from.x} ${from.y}`
  // Onto the plan's line right away, but away from it only just before the next stop.
  if (from.x !== out) way += passed.length > 0 || out === lane.plan ? change(from.y, from.y + room, from.x, out) : change(to.y - room, to.y, from.x, out)
  if (out !== to.x) way += change(to.y - room, to.y, out, to.x)
  return `${way}V${to.y}`
}

/** The height of each stop, measured, because every row is as tall as its text. */
function useHeights(list: React.RefObject<HTMLElement | null>) {
  const [heights, setHeights] = React.useState<Record<string, number>>({})
  const measure = React.useCallback(() => {
    const next: Record<string, number> = {}
    for (const stop of list.current?.querySelectorAll<HTMLElement>("[data-stop]") ?? []) {
      next[stop.dataset.stop!] = stop.offsetTop + stop.offsetHeight / 2
    }
    setHeights((now) => {
      const keys = Object.keys(next)
      return keys.length === Object.keys(now).length && keys.every((key) => now[key] === next[key]) ? now : next
    })
  }, [list])
  // New steps and longer texts move everything below them.
  React.useLayoutEffect(measure)
  React.useEffect(() => {
    if (typeof ResizeObserver === "undefined" || !list.current) return
    const observer = new ResizeObserver(measure)
    observer.observe(list.current)
    return () => observer.disconnect()
  }, [list, measure])
  return heights
}

function Way({ rows, visits, heights }: { rows: ComparedRow[]; visits: Visit[]; heights: Record<string, number> }) {
  const points = rows.map((row) => ({ x: row.planned ? lane.plan : lane.off, y: heights[row.key] }))
  if (points.some((point) => point.y === undefined)) return null
  const known = points as Point[]
  const planned = known.filter((_, index) => rows[index]!.planned)
  const at = (visit: Visit) => rows.findIndex((row) => row.key === visit.row)

  return (
    <svg
      aria-hidden
      width={gutter}
      className="pointer-events-none absolute inset-y-0 left-0 h-full overflow-visible @xl:left-[calc(50%-38px)]"
      fill="none"
    >
      {planned.length > 1 && (
        <path d={`M${lane.plan} ${planned[0]!.y}V${planned.at(-1)!.y}`} className="stroke-muted-foreground/60" strokeWidth={1.5} strokeDasharray="2 4" />
      )}
      {visits.slice(1).map((visit, index) => {
        const [from, to] = [at(visits[index]!), at(visit)]
        return (
          // The length counts as 24, which is what the drawing animation expects.
          <path
            key={visit.order}
            data-slot="plan-and-reality-way"
            d={drawWay(known[from]!, known[to]!, known.slice(Math.min(from, to) + 1, Math.max(from, to)))}
            pathLength={24}
            strokeDasharray={24}
            strokeWidth={2}
            className="animate-agent-check stroke-foreground motion-reduce:animate-none"
          />
        )
      })}
    </svg>
  )
}

function Stop({ row }: { row: ComparedRow }) {
  const visit = row.visits[0]
  const open = row.gaps.length > 0 || row.unchecked.length > 0
  return (
    <span
      aria-hidden
      data-stop={row.key}
      style={{ marginLeft: (row.planned ? lane.plan : lane.off) - 10 }}
      className="relative z-1 grid size-5 place-items-center"
    >
      {!visit ? (
        // Nothing happened here, so there is only the place where it should have.
        <span
          className={cn(
            "size-3 rounded-full border-[1.5px] border-dashed bg-card",
            row.status === "skipped" ? (open ? "border-attention" : "border-foreground") : "border-muted-foreground/70"
          )}
        />
      ) : (
        <span
          key={row.status}
          className={cn(
            "relative grid size-5 animate-agent-in place-items-center rounded-full text-[0.6875rem]/none font-semibold tabular-nums motion-reduce:animate-none",
            row.status === "running" ? "bg-card text-foreground" : "bg-foreground text-background",
            open && row.status !== "running" && "bg-attention text-attention-foreground"
          )}
        >
          {row.status === "running" && (
            <span className="absolute inset-0 animate-spin rounded-full border-2 border-foreground/20 border-t-foreground motion-reduce:animate-none" />
          )}
          {row.differences.includes("failed") ? <X className="size-3 stroke-3" /> : visit.order}
        </span>
      )}
    </span>
  )
}

/** What the agent did, for one row. */
function Reality({ row, running, asked, onAskWhy }: { row: ComparedRow; running: boolean; asked: boolean; onAskWhy?: () => void }) {
  const steps = row.visits.flatMap((visit) => visit.steps)
  const plain = row.differences.length === 0
  const active = row.status === "running"
  const unchecked = [...row.gaps.flatMap((gap) => uncheckedGaps[gap] ?? []), ...row.unchecked.map((text) => text.trim().replace(/\.$/, ""))]

  if (row.status === "waiting") return null
  if (row.status === "passed") return <p className="text-muted-foreground">Not done yet. The agent went on without it.</p>
  if (row.status === "not-reached") return <p className="text-muted-foreground">Not reached. The run stopped before.</p>

  const matches = plain && !row.gaps.includes("match")
  // The plan already says it, so the same words don't need to be there twice.
  const repeats = steps.length === 1 && row.planned && steps[0]!.label.trim().toLowerCase() === row.planned.label.trim().toLowerCase()

  return (
    <>
      {!plain && <p className="font-medium text-muted-foreground">{row.differences.map((difference) => describe(difference, row)).join(". ")}</p>}
      {repeats ? (
        active ? (
          <p className={cn("w-fit", shine)}>Doing this now</p>
        ) : (
          (steps[0]!.detail || (matches && !row.gaps.includes("result"))) && <p className="text-muted-foreground">{steps[0]!.detail ?? "As planned"}</p>
        )
      ) : (
        steps.map((step) => (
          <p key={step.id} className="wrap-anywhere">
            <span className={cn("text-sm/5", !matches && "font-medium", step.status === "running" && running && shine)}>{step.label}</span>
            {step.detail && step.status !== "running" && <span className="ml-1.5 text-muted-foreground">{step.detail}</span>}
            {steps.length > 1 && step.status === "failed" && <span className="ml-1.5 text-muted-foreground">(failed)</span>}
          </p>
        ))
      )}
      {!plain &&
        steps.map(
          (step) =>
            step.changes &&
            (!row.planned || step.matches === false) && (
              <p key={step.id} className="mt-0.5 text-muted-foreground">
                {sentence(step.changes)}
                {step.canUndo === false && <span className="font-medium text-foreground"> Can’t be undone.</span>}
              </p>
            )
        )}
      {row.reasons.map((reason) => (
        <p key={reason.text} className="mt-0.5 animate-agent-in motion-reduce:animate-none">
          <span className="text-muted-foreground">{reason.onRequest ? "Only when asked: " : "Why: "}</span>
          {sentence(reason.text)}
        </p>
      ))}
      {row.agreedBy.length > 0 && <p className="text-muted-foreground">Agreed by {row.agreedBy.join(", ")}.</p>}
      {(row.gaps.length > 0 || row.unchecked.length > 0) && !active && (
        <div className="mt-1 flex animate-agent-in gap-1.5 text-foreground [&>svg]:text-attention motion-reduce:animate-none">
          <TriangleAlert aria-hidden className="mt-[3px] size-3.5 shrink-0 stroke-[1.75]" />
          <p className="min-w-0">
            {unchecked.length > 0 && (
              <>
                <span className="font-medium text-attention">Not checked:</span> {sentence(unchecked.join("; "))}{" "}
              </>
            )}
            {row.gaps.flatMap((gap) => explainGap(gap, running) ?? []).join(" ")}
            {row.gaps.includes("reason") &&
              (asked ? (
                <span className="font-medium text-attention"> Asked, no answer yet.</span>
              ) : (
                onAskWhy && (
                  <>
                    {" "}
                    <button
                      type="button"
                      onClick={(event) => {
                        // The button goes away, so focus stays on its row instead of getting lost.
                        event.currentTarget.closest("li")?.focus({ preventScroll: true })
                        onAskWhy()
                      }}
                      className={cn(link, "relative before:absolute before:-inset-2")}
                    >
                      Ask why
                    </button>
                  </>
                )
              ))}
          </p>
        </div>
      )}
    </>
  )
}

/** Draws the way an agent really took over the plan it started with, and marks what nobody explained. */
export function PlanAndReality({
  title = "Plan and reality",
  plan,
  steps,
  skipped = [],
  state,
  onAskWhy,
  asked = [],
  className,
  ...props
}: PlanAndRealityProps) {
  const id = React.useId()
  const list = React.useRef<HTMLOListElement>(null)
  const heights = useHeights(list)
  const lastShown = React.useRef(-1)
  const { rows, visits, counts } = React.useMemo(() => comparePlan(plan, steps, skipped, state), [plan, steps, skipped, state])
  const running = state === "running"

  const isOpen = (row: ComparedRow) => row.status !== "running" && (row.gaps.length > 0 || row.unchecked.length > 0)
  const open = rows.filter(isOpen).length

  // Each press goes to the next one, and starts over after the last.
  const showNext = () => {
    const indexes = rows.flatMap((row, index) => (isOpen(row) ? [index] : []))
    const next = indexes.find((index) => index > lastShown.current) ?? indexes[0]
    if (next === undefined) return
    lastShown.current = next
    const item = list.current?.children[next] as HTMLElement | undefined
    item?.focus({ preventScroll: true })
    item?.scrollIntoView?.({ block: "center", behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })
  }

  const current = rows.find((row) => row.status === "running")
  const news = running
    ? current && `${current.visits.at(-1)!.steps.at(-1)!.label}${current.differences.map((difference) => `. ${describe(difference, current)}`).join("")}`
    : `${state === "done" ? "The run is done" : "The run was stopped"}. ${counts.asPlanned} as planned, ${counts.different} different, ${open} to check.`

  return (
    <section
      aria-labelledby={`${id}-title`}
      aria-busy={running}
      data-slot="plan-and-reality"
      className={cn(
        "@container relative animate-agent-in rounded-2xl border bg-card text-sm text-card-foreground shadow-xs motion-reduce:animate-none",
        className
      )}
      {...props}
    >
      <header className="border-b px-4.5 pt-4 pb-3.5">
        <h2 id={`${id}-title`} className="text-base/6 font-semibold tracking-tight text-pretty">
          {title}
        </h2>
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[0.8125rem]/5 text-muted-foreground tabular-nums">
          {running && <span className={cn("font-medium", shine)}>Working</span>}
          {state === "stopped" && <span className="font-medium text-foreground">Stopped</span>}
          <span>{counts.asPlanned} as planned</span>
          <span className={cn(counts.different > 0 && "font-medium text-foreground")}>{counts.different === 0 ? "No differences" : plural(counts.different, "difference")}</span>
          {open > 0 && (
            <button type="button" onClick={showNext} className={cn(link, "relative text-attention before:absolute before:-inset-2")}>
              {open} to check
            </button>
          )}
        </div>
      </header>

      <div className="px-4.5 pt-3.5 pb-3">
        <div aria-hidden className="mb-1.5 flex gap-x-5 text-xs/4 text-muted-foreground @xl:grid @xl:grid-cols-[minmax(0,1fr)_76px_minmax(0,1fr)] @xl:gap-x-0">
          <span className="flex items-center gap-2">
            <svg width="16" height="2" className="stroke-muted-foreground">
              <path d="M0 1H16" strokeWidth={1.5} strokeDasharray="2 3" />
            </svg>
            Plan
          </span>
          <span className="flex items-center gap-2 @xl:col-start-3">
            <span className="h-0.5 w-4 bg-foreground" />
            What it did, in this order
          </span>
        </div>
        <div className="relative">
          <Way rows={rows} visits={visits} heights={heights} />
          <ol ref={list}>
            {rows.map((row) => {
              const target = row.visits[0]?.steps[0]?.id ?? row.planned!.id
              return (
                <li
                  key={row.key}
                  tabIndex={-1}
                  data-status={row.status}
                  data-differences={row.differences.join(" ") || undefined}
                  className="group grid grid-cols-[76px_minmax(0,1fr)] rounded-lg py-2.5 text-[0.8125rem]/5 outline-none focus-visible:outline-2 focus-visible:outline-ring @xl:grid-cols-[minmax(0,1fr)_76px_minmax(0,1fr)]"
                >
                  {row.planned && (
                    <div
                      className={cn(
                        "col-start-2 row-start-1 flex min-w-0 gap-2 text-sm/5 transition-colors motion-reduce:transition-none @xl:col-start-1",
                        ["waiting", "passed", "skipped", "not-reached"].includes(row.status) || row.differences.includes("changed")
                          ? "text-muted-foreground"
                          : "font-medium"
                      )}
                    >
                      <span className="font-normal text-muted-foreground tabular-nums">
                        <span className="sr-only">Planned as step </span>
                        {row.planned.number}
                        <span className="sr-only">: </span>
                      </span>
                      <span className="min-w-0 wrap-anywhere">{row.planned.label}</span>
                    </div>
                  )}
                  <div className="col-start-1 row-span-2 row-start-1 @xl:col-start-2 @xl:row-span-1">
                    <Stop row={row} />
                  </div>
                  <div className={cn("col-start-2 min-w-0 animate-agent-in motion-reduce:animate-none @xl:col-start-3 @xl:row-start-1", row.planned ? "row-start-2" : "row-start-1")}>
                    {row.visits.length > 0 && <span className="sr-only">Happened {new Intl.ListFormat("en").format(row.visits.map((visit) => `as number ${visit.order}`))}. </span>}
                    <Reality
                      row={row}
                      running={running}
                      asked={asked.includes(target)}
                      onAskWhy={onAskWhy && (() => onAskWhy(target))}
                    />
                  </div>
                </li>
              )
            })}
          </ol>
        </div>
      </div>
      <div role="status" className="sr-only">
        {news}
      </div>
    </section>
  )
}
