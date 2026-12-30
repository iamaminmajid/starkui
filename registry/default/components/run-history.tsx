"use client"

import * as React from "react"
import { Ban, Check, ChevronDown, CircleHelp, CircleStop, LoaderCircle, Search, X } from "lucide-react"

import {
  groupByDay,
  inView,
  openPointsLeft,
  searchRuns,
  summarizeRuns,
  whyUnchecked,
  type OpenPoint,
  type PastRun,
  type RunOutcome,
  type RunView,
} from "@/registry/default/lib/run-history"
import { cn } from "@/lib/utils"

const outcomes: Record<RunOutcome, { label: string; icon: React.ReactNode; className: string }> = {
  done: { label: "Done", icon: <Check />, className: "text-success" },
  // Failing is not blue. Blue only marks what a person still has to check.
  failed: { label: "Failed", icon: <X />, className: "text-foreground" },
  rejected: { label: "Rejected", icon: <Ban />, className: "text-muted-foreground" },
  stopped: { label: "Stopped", icon: <CircleStop />, className: "text-muted-foreground" },
  unconfirmed: { label: "Not confirmed", icon: <CircleHelp />, className: "text-attention" },
}

const dollars = new Intl.NumberFormat("en", { style: "currency", currency: "USD" })
// Less than a cent is not free, so it doesn't show as $0.00.
const defaultFormatCost = (cost: number) => (cost > 0 && cost < 0.01 ? `<${dollars.format(0.01)}` : dollars.format(cost))

function formatSeconds(seconds: number) {
  if (seconds < 120) return `${Math.round(seconds)}s`
  return `${Math.round(seconds / 60)} min`
}

function formatTime(date: string | Date, timeZone?: string) {
  const value = new Date(date)
  if (Number.isNaN(value.getTime())) return null
  return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit" }).format(value)
}

function formatMoment(date: string | Date, timeZone?: string) {
  const value = new Date(date)
  if (Number.isNaN(value.getTime())) return null
  return new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(value)
}

/** Short text for the row. */
function decidedBy(run: PastRun) {
  if (!run.approval) return "No approval recorded"
  if (run.approval.type === "person") return `${run.outcome === "rejected" ? "Rejected" : "Approved"} by ${run.approval.name}`
  return run.approval.type === "rule" ? "Acted alone, by rule" : "No approval needed"
}

const button =
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[0.8125rem] font-medium transition-[transform,background-color,opacity] active:scale-97 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"

type PointProps = {
  point: OpenPoint
  onCheckedChange?: (checked: boolean) => void | Promise<unknown>
}

function Point({ point, onCheckedChange }: PointProps) {
  const [status, setStatus] = React.useState<"idle" | "saving" | "failed">("idle")
  const checked = Boolean(point.checkedBy)

  const change = async () => {
    setStatus("saving")
    try {
      await onCheckedChange?.(!checked)
      setStatus("idle")
    } catch {
      setStatus("failed")
    }
  }

  return (
    <li className="flex flex-wrap items-start gap-x-4 gap-y-2 py-2.5 @lg:flex-nowrap">
      <div className="min-w-0 flex-1 basis-full @lg:basis-auto">
        <div className={cn("font-medium", !checked && "text-attention")}>{point.label}</div>
        {point.detail && <div className="text-muted-foreground">{point.detail}</div>}
        <div role="status" className={status === "failed" ? "text-attention" : "text-muted-foreground"}>
          {status === "failed" ? "Not saved. Try again." : checked && `Checked by ${point.checkedBy}`}
        </div>
      </div>
      {onCheckedChange && (
        <button
          type="button"
          // Not `disabled`: that would drop keyboard focus while saving.
          aria-disabled={status === "saving"}
          aria-label={checked ? `Undo check: ${point.label}` : `Mark as checked: ${point.label}`}
          onClick={() => status !== "saving" && void change()}
          className={cn(
            button,
            "aria-disabled:opacity-50",
            checked ? "text-muted-foreground hover:bg-muted hover:text-foreground" : "border bg-background shadow-xs hover:bg-muted"
          )}
        >
          {status === "saving" && <LoaderCircle aria-hidden className="size-3.5 animate-spin" />}
          {checked ? "Undo" : "Mark as checked"}
        </button>
      )}
    </li>
  )
}

function Fact({ label, unknown, children }: { label: string; unknown?: boolean; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 py-1">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn(unknown && "text-attention")}>{children}</dd>
    </div>
  )
}

type RowProps = {
  run: PastRun
  open: boolean
  onOpenChange: (open: boolean) => void
  onCheckedChange?: RunHistoryProps["onCheckedChange"]
  onOpenRun?: (run: PastRun) => void
  formatCost: (cost: number) => string
  timeZone?: string
}

function Row({ run, open, onOpenChange, onCheckedChange, onOpenRun, formatCost, timeZone }: RowProps) {
  const id = React.useId()
  const outcome = outcomes[run.outcome]
  // "Not confirmed" already says the first reason of an unconfirmed run.
  const notChecked = whyUnchecked(run).length - (run.outcome === "unconfirmed" ? 1 : 0)
  const time = formatTime(run.startedAt, timeZone)
  const cost = run.cost !== undefined && Number.isFinite(run.cost) ? formatCost(run.cost) : null
  const approval = run.approval
  const decidedAt = approval?.type === "person" && approval.at ? formatMoment(approval.at, timeZone) : null
  const points = run.openPoints ?? []

  return (
    <li
      data-slot="run-history-item"
      data-outcome={run.outcome}
      className={cn(
        "rounded-xl border border-transparent transition-[background-color,border-color,box-shadow] duration-200 motion-reduce:transition-none",
        open && "my-1 border-border bg-card text-card-foreground shadow-lift"
      )}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => onOpenChange(!open)}
        className={cn(
          "grid w-full grid-cols-[1rem_minmax(0,1fr)_auto_1rem] items-start gap-x-3 rounded-xl px-3 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-ring @2xl:grid-cols-[1rem_minmax(0,1fr)_13rem_4.5rem_1rem]",
          !open && "hover:bg-muted"
        )}
      >
        <span aria-hidden className={cn("flex h-5 items-center [&_svg]:size-4 [&_svg]:stroke-2", outcome.className)}>
          {outcome.icon}
        </span>
        <span className="min-w-0">
          <span className={cn("block font-medium", !open && "truncate")}>{run.title}</span>
          <span className="block text-xs/5 text-muted-foreground">
            <span className={cn(run.outcome === "failed" && "font-medium text-foreground", run.outcome === "unconfirmed" && "font-medium text-attention")}>
              {outcome.label}
            </span>
            {notChecked > 0 && (
              <>
                , <span className="font-medium text-attention">{notChecked} not checked</span>
              </>
            )}
            <span>
              {" · "}
              {run.agent}
              {time && `, ${time}`}
            </span>
          </span>
          <span className={cn("block truncate text-xs/5 @2xl:hidden", approval ? "text-muted-foreground" : "text-attention")}>
            {decidedBy(run)}
          </span>
        </span>
        <span className={cn("truncate text-[0.8125rem]/5 @max-2xl:hidden", approval?.type !== "person" && "text-muted-foreground", !approval && "text-attention")}>
          {decidedBy(run)}
        </span>
        <span className={cn("text-right text-[0.8125rem]/5 tabular-nums", cost === null && "text-muted-foreground")}>
          <span className="sr-only">AI cost: </span>
          {cost ?? "Unknown"}
        </span>
        <span aria-hidden className="flex h-5 items-center text-muted-foreground">
          <ChevronDown className={cn("size-4 transition-transform duration-250 motion-reduce:transition-none", open && "rotate-180")} />
        </span>
      </button>
      <div
        id={id}
        inert={!open}
        className={cn(
          "grid transition-[grid-template-rows] duration-400 ease-out motion-reduce:transition-none",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="space-y-3 pt-1 pr-4 pb-4 pl-10 text-[0.8125rem]/5">
            {run.result && <p className="max-w-prose text-pretty">{run.result}</p>}
            {run.outcome === "unconfirmed" && (
              <p className="max-w-prose text-pretty text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden">
                Nobody knows if this worked. Look it up before anyone runs it again.
              </p>
            )}
            {points.length > 0 && (
              <section aria-label="What the agent could not check" className="border-y">
                <h4 className="pt-2.5 text-xs font-medium text-muted-foreground">
                  {openPointsLeft(run).length > 0 ? "The agent could not check" : "Checked afterwards"}
                </h4>
                <ul className="divide-y">
                  {points.map((point) => (
                    <Point
                      key={point.id}
                      point={point}
                      onCheckedChange={onCheckedChange && ((checked) => onCheckedChange(run, point, checked))}
                    />
                  ))}
                </ul>
              </section>
            )}
            <dl>
              <Fact label={run.outcome === "rejected" ? "Rejected by" : "Approval"} unknown={!approval}>
                {!approval && "Not recorded"}
                {approval?.type === "person" && `${approval.name}${decidedAt ? `, ${decidedAt}` : ", time not recorded"}`}
                {approval?.type === "rule" && `The agent acted alone. ${approval.rule}`}
                {approval?.type === "none" && `Not needed. ${approval.reason}`}
              </Fact>
              <Fact label="AI cost">{cost ?? "Not recorded, so it is missing from the total"}</Fact>
              {run.seconds !== undefined && <Fact label="Time taken">{formatSeconds(run.seconds)}</Fact>}
            </dl>
            {onOpenRun && (
              <button type="button" onClick={() => onOpenRun(run)} className={cn(button, "-ml-3 hover:bg-muted")}>
                Open full run
              </button>
            )}
          </div>
        </div>
      </div>
    </li>
  )
}

const views: { value: RunView; label: string }[] = [
  { value: "all", label: "All" },
  { value: "unchecked", label: "Not checked" },
  { value: "failed", label: "Failed" },
]

export type RunHistoryProps = Omit<React.ComponentProps<"div">, "children"> & {
  runs: PastRun[]
  /** Called when a person marks an open point as checked, or takes that back. Store it, then pass the new runs. */
  onCheckedChange?: (run: PastRun, point: OpenPoint, checked: boolean) => void | Promise<unknown>
  /** Adds a button to each run, for example to show its steps and sources. */
  onOpenRun?: (run: PastRun) => void
  /** Set this while there are older runs on the server. Totals then say that they are not complete. */
  onLoadOlder?: () => void | Promise<unknown>
  defaultView?: RunView
  /** Defaults to US dollars. */
  formatCost?: (cost: number) => string
  /** Such as "Europe/Berlin". Defaults to the time zone of the person looking. */
  timeZone?: string
  /** What counts as today. Only needed for tests and demos. */
  now?: Date
}

/** Every past run: what happened, what it cost, who approved it, and what nobody has checked yet. */
export function RunHistory({
  runs,
  onCheckedChange,
  onOpenRun,
  onLoadOlder,
  defaultView = "all",
  formatCost = defaultFormatCost,
  timeZone,
  now,
  className,
  ...props
}: RunHistoryProps) {
  const baseId = React.useId()
  const [view, setView] = React.useState<RunView>(defaultView)
  const [query, setQuery] = React.useState("")
  const [openId, setOpenId] = React.useState<string | null>(null)
  const [loading, setLoading] = React.useState<"idle" | "loading" | "failed">("idle")

  const found = searchRuns(runs, query)
  const summary = summarizeRuns(found)
  // An open run stays, even if checking its last point means it no longer belongs in this view.
  const visible = found.filter((run) => inView(run, view) || run.id === openId)
  const days = groupByDay(visible, now ?? new Date(), timeZone)
  const counts: Record<RunView, number> = { all: summary.total, unchecked: summary.unchecked, failed: summary.failed }

  const loadOlder = async () => {
    setLoading("loading")
    try {
      await onLoadOlder?.()
      setLoading("idle")
    } catch {
      setLoading("failed")
    }
  }

  return (
    <div data-slot="run-history" className={cn("@container text-sm", className)} {...props}>
      <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-3">
        <div role="radiogroup" aria-label="Show runs" className="grid h-9 grid-cols-3 rounded-lg bg-muted p-0.5 @max-lg:w-full">
          {views.map(({ value, label }) => (
            <label
              key={value}
              className={cn(
                "flex cursor-pointer items-center justify-center gap-1.5 rounded-md border border-transparent px-3 text-[0.8125rem] font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground has-focus-visible:outline-2 has-focus-visible:outline-ring",
                view === value && "border-border bg-background text-foreground shadow-xs dark:bg-foreground/12"
              )}
            >
              <input
                type="radio"
                name={`${baseId}-view`}
                checked={view === value}
                onChange={() => {
                  setView(value)
                  setOpenId(null)
                }}
                className="sr-only"
              />
              {label}
              <span className={cn("text-xs font-normal tabular-nums", value === "unchecked" && counts.unchecked > 0 ? "text-attention" : "text-muted-foreground")}>
                {counts[value]}
              </span>
            </label>
          ))}
        </div>
        <label className="flex h-9 min-w-0 flex-1 basis-52 items-center gap-2 rounded-lg border bg-background px-3 has-focus-visible:outline-2 has-focus-visible:outline-ring">
          <Search aria-hidden className="size-4 shrink-0 stroke-[1.75] text-muted-foreground" />
          <input
            type="search"
            aria-label="Search runs"
            placeholder="Search by task, agent or person"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setOpenId(null)
            }}
            // 16px on phones, so iOS doesn't zoom in on focus.
            className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-[0.8125rem]"
          />
        </label>
      </div>

      <p role="status" className="mb-6 px-3 text-[0.8125rem]/5 text-muted-foreground">
        <span className="font-medium text-foreground">
          {summary.total} {summary.total === 1 ? "run" : "runs"}
          {onLoadOlder && " loaded so far"}
        </span>
        {summary.total > 0 && (
          <>
            {summary.unknownCost === summary.total ? ". No AI cost was recorded." : `, ${formatCost(summary.cost)} AI cost.`}
            {summary.unknownCost > 0 && summary.unknownCost < summary.total && (
              <> The cost of {summary.unknownCost} {summary.unknownCost === 1 ? "run is" : "runs is"} not known.</>
            )}
          </>
        )}
      </p>

      {visible.length === 0 && (
        <div className="border-y px-3 py-10 text-muted-foreground">
          {runs.length === 0
            ? "No runs yet."
            : found.length === 0
              ? `No run matches “${query.trim()}”.`
              : view === "unchecked"
                ? "Nothing left to check in these runs."
                : "None of these runs failed."}
        </div>
      )}

      <div className="space-y-6">
        {days.map((day) => (
          <section key={day.key} aria-labelledby={`${baseId}-${day.key}`}>
            <h3 id={`${baseId}-${day.key}`} className="mb-1 border-b px-3 pb-2 text-[0.8125rem] font-medium text-muted-foreground">
              {day.label}
            </h3>
            <ul>
              {day.runs.map((run) => (
                <Row
                  key={run.id}
                  run={run}
                  open={run.id === openId}
                  onOpenChange={(open) => setOpenId(open ? run.id : null)}
                  onCheckedChange={onCheckedChange}
                  onOpenRun={onOpenRun}
                  formatCost={formatCost}
                  timeZone={timeZone}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>

      {onLoadOlder && (
        <div className="mt-4 flex items-center gap-3 px-3">
          <button
            type="button"
            aria-disabled={loading === "loading"}
            onClick={() => loading !== "loading" && void loadOlder()}
            className={cn(button, "border bg-background shadow-xs hover:bg-muted aria-disabled:opacity-50")}
          >
            {loading === "loading" && <LoaderCircle aria-hidden className="size-3.5 animate-spin" />}
            Load older runs
          </button>
          <span role="status" className="text-[0.8125rem] text-attention">
            {loading === "failed" && "Could not load them. Try again."}
          </span>
        </div>
      )}
    </div>
  )
}
