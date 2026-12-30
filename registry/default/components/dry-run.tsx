"use client"

import * as React from "react"
import { ArrowRight, Check, CircleDashed, LoaderCircle, Minus, TriangleAlert, X } from "lucide-react"

import {
  findCheck,
  findGaps,
  leftBehind,
  reviewDryRun,
  statusOf,
  type DryRunCase,
  type DryRunCheck,
  type DryRunEffect,
  type DryRunGap,
  type DryRunRun,
  type DryRunStatus,
  type DryRunStep,
  type DryRunStepStatus,
} from "@/registry/default/lib/dry-run"
import { cn } from "@/lib/utils"

const small =
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-[transform,background-color,color,opacity] active:scale-97 aria-disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"

const link =
  "rounded-sm font-medium text-foreground underline decoration-muted-foreground/50 underline-offset-3 hover:decoration-current focus-visible:outline-2 focus-visible:outline-ring aria-disabled:opacity-50"

const shine =
  "animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none"

const statusText: Record<DryRunStatus, string> = {
  "not-tried": "Not tried yet",
  running: "Trying it now",
  outdated: "Tried before the action changed",
  stopped: "Did not finish",
  incomplete: "Partly tried",
  finished: "Worked",
}

const stepIcons: Record<DryRunStepStatus, { icon: React.ReactNode; label: string; className: string }> = {
  waiting: { icon: <CircleDashed />, label: "Waiting", className: "text-muted-foreground/60" },
  running: { icon: <LoaderCircle className="animate-spin" />, label: "Running", className: "text-muted-foreground" },
  worked: { icon: <Check />, label: "Worked", className: "text-success" },
  // Failing is not blue. Blue only marks what a person still has to check.
  failed: { icon: <X />, label: "Failed", className: "text-foreground" },
  "not-tried": { icon: <Minus />, label: "Not tried", className: "text-muted-foreground" },
}

function Effect({ effect }: { effect: DryRunEffect }) {
  const [open, setOpen] = React.useState(false)
  const id = React.useId()

  if (effect.type === "message") {
    return (
      <li>
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="min-w-0 wrap-anywhere">
            Would send to <span className="font-medium">{effect.to}</span>
          </span>
          <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className={link}>
            {open ? "Hide message" : "Show message"}
          </button>
        </div>
        <div id={id} hidden={!open} className="mt-1.5 rounded-lg border bg-background px-3 py-2 wrap-anywhere whitespace-pre-wrap">
          {effect.subject && <div className="mb-1 font-medium">{effect.subject}</div>}
          {effect.text}
        </div>
      </li>
    )
  }

  const { label, before, after, permanent } = effect
  return (
    <li className="flex min-w-0 flex-wrap items-center gap-x-2 wrap-anywhere">
      <span className="text-muted-foreground">{label}</span>
      {before === undefined && <span className="text-muted-foreground">(earlier value not recorded)</span>}
      {typeof before === "string" && (
        <del className="text-muted-foreground decoration-muted-foreground/60">
          <span className="sr-only">Before: </span>
          {before || "Empty"}
        </del>
      )}
      {before !== null && <ArrowRight aria-hidden className="size-3.5 shrink-0 stroke-[1.75] text-muted-foreground" />}
      {after === null ? (
        <span className="font-medium">Removed</span>
      ) : (
        <ins className="font-medium no-underline">
          <span className="sr-only">{before === null ? "New: " : "After: "}</span>
          {after || "Empty"}
        </ins>
      )}
      {before === null && after !== null && <span className="text-muted-foreground">New</span>}
      {permanent && <span className="text-muted-foreground">Can’t be undone</span>}
    </li>
  )
}

type GapProps = {
  gap: DryRunGap
  check?: DryRunCheck
  /** Gray while the run is going, and for a run that no longer counts. */
  quiet: boolean
  onCheckedChange?: (checked: boolean) => void | Promise<unknown>
}

function Gap({ gap, check, quiet, onCheckedChange }: GapProps) {
  const [saving, setSaving] = React.useState<"idle" | "saving" | "failed">("idle")
  const attention = !check && !quiet

  const save = async () => {
    setSaving("saving")
    try {
      await onCheckedChange?.(!check)
      setSaving("idle")
    } catch {
      setSaving("failed")
    }
  }

  return (
    <li data-open={attention || undefined}>
      <div className={cn("flex gap-1.5 text-pretty", attention ? "text-foreground [&>svg]:text-attention" : "text-muted-foreground")}>
        {check ? (
          <Check aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75]" />
        ) : (
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75]" />
        )}
        <span className="min-w-0 wrap-anywhere">{gap.text}</span>
      </div>
      {!quiet && (check || onCheckedChange) && (
        <div className="flex flex-wrap gap-x-2 pl-5.5 text-muted-foreground">
          {check && <span>Checked by {check.by}</span>}
          {onCheckedChange && (
            <button
              type="button"
              // Not `disabled`: that would drop keyboard focus while saving.
              aria-disabled={saving === "saving"}
              aria-label={`${check ? "Undo check" : "Mark as checked"}: ${gap.text}`}
              onClick={() => saving !== "saving" && void save()}
              className={link}
            >
              {check ? "Undo" : "Mark as checked"}
            </button>
          )}
          <span role="status" className="text-foreground">
            {saving === "failed" && "Not saved. Try again."}
          </span>
        </div>
      )}
    </li>
  )
}

type StepProps = {
  run: DryRunRun
  step: DryRunStep
  notReached: boolean
  quiet: boolean
  checks: DryRunCheck[]
  version?: string
  onCheckedChange?: (gap: DryRunGap, checked: boolean) => void | Promise<unknown>
}

function Step({ run, step, notReached, quiet, checks, version, onCheckedChange }: StepProps) {
  const look = stepIcons[step.status]
  const gaps = findGaps(run, step)
  const ended = step.status !== "waiting" && step.status !== "running"
  const tried = ended && step.status !== "not-tried"

  return (
    <li data-step={step.id} data-status={notReached ? "not-reached" : step.status} className="grid border-t @2xl:grid-cols-[minmax(0,1fr)_17rem]">
      <div className="grid grid-cols-[1rem_minmax(0,1fr)] gap-x-3 px-4.5 py-3">
        <span className={cn("flex h-5 items-center [&_svg]:size-4 [&_svg]:stroke-2", look.className)}>
          <span aria-hidden>{look.icon}</span>
          <span className="sr-only">{notReached ? "Not reached" : look.label}</span>
        </span>
        <div className="min-w-0">
          <h4
            className={cn(
              "w-fit max-w-full text-sm/5 font-medium wrap-anywhere",
              step.status === "waiting" && "text-muted-foreground",
              step.status === "running" && shine
            )}
          >
            {step.label}
          </h4>
          {notReached && <div className="text-muted-foreground">Not reached</div>}
          {tried && (
            <div className="animate-agent-in motion-reduce:animate-none">
              {step.standIn && <div className="text-xs/5 wrap-anywhere text-muted-foreground">{step.standIn}</div>}
              {step.status === "failed" && (
                <p className="mt-1.5 wrap-anywhere">
                  <span className="font-medium">Failed.</span> {step.reason ?? "No reason was recorded."}
                </p>
              )}
              {step.effects && (
                <ul className="mt-1.5 space-y-0.5">
                  {step.effects.length === 0 && <li className="text-muted-foreground">Would change nothing</li>}
                  {step.effects.map((effect, index) => (
                    <Effect key={index} effect={effect} />
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
      {/* The lane for the real world. On narrow screens it sits below the step. */}
      <div className={cn("bg-foreground/3 px-4.5 py-3 @max-2xl:pl-11.5 @2xl:border-l", !ended && "@max-2xl:hidden")}>
        {ended && (
          <div className="animate-agent-in motion-reduce:animate-none">
            <div className="mb-0.5 text-xs/5 text-muted-foreground @2xl:sr-only">For real</div>
            {gaps.length === 0 ? (
              <span className="text-muted-foreground">No known difference</span>
            ) : (
              <ul className="space-y-2">
                {gaps.map((gap) => (
                  <Gap
                    key={gap.key}
                    gap={gap}
                    check={findCheck(gap, checks, version)}
                    quiet={quiet}
                    onCheckedChange={onCheckedChange && ((checked) => onCheckedChange(gap, checked))}
                  />
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </li>
  )
}

/** The dangerous part of stopping halfway: what was already done by then. */
function Stopped({ run }: { run: DryRunRun }) {
  const left = leftBehind(run)
  if (!left) return null
  const done = left.effects.map((effect) =>
    effect.type === "message"
      ? `message to ${effect.to}`
      : `${effect.label}: ${effect.after === null ? "removed" : effect.after || "empty"}`
  )
  return (
    <p className="mt-1 text-pretty wrap-anywhere">
      It stopped at “{left.step.label}”.{" "}
      {done.length > 0 ? (
        <>
          For real, this would already be done: <span className="font-medium">{done.join(", ")}</span>.
        </>
      ) : (
        !left.unknown && "Nothing would have changed by then."
      )}
      {left.unknown && ` What ${done.length > 0 ? "else " : ""}would have changed by then is not known.`}
    </p>
  )
}

export type DryRunProps = Omit<React.ComponentProps<"section">, "title" | "children"> & {
  /** The action, such as "Close 14 inactive accounts". */
  title: string
  /** How the test compares with the real thing, such as "For real: 14 accounts. Here: 3 made-up ones." */
  description?: React.ReactNode
  /** Examples to try the action on. Include the awkward ones. */
  cases: DryRunCase[]
  /** Change it whenever the action changes. Older runs and checks then stop counting. */
  version?: string
  /** Start the run, and pass the case back with a new `run` as each step ends. */
  onRun: (caseId: string) => void | Promise<unknown>
  checks?: DryRunCheck[]
  /** Called when a person looked into a gap, or takes that back. Store its key with the version and their name. */
  onCheckedChange?: (gap: DryRunGap, checked: boolean) => void | Promise<unknown>
  /** Stops new runs and checks. Turn it on once the real thing starts. */
  locked?: boolean
}

/** Tries an agent's action on test data: what it would do step by step, next to where the real thing could differ. */
export function DryRun({
  title,
  description,
  cases,
  version,
  onRun,
  checks = [],
  onCheckedChange,
  locked = false,
  className,
  ...props
}: DryRunProps) {
  const id = React.useId()
  const [pickedId, setPickedId] = React.useState<string>()
  const [starting, setStarting] = React.useState<string[]>([])
  const [notStarted, setNotStarted] = React.useState<string[]>([])

  const current = cases.find((entry) => entry.id === pickedId) ?? cases[0]
  const run = current?.run
  const status = statusOf(run, version)
  const busy = status === "running" || (!!current && starting.includes(current.id))
  const openIn = (entry: DryRunCase) => reviewDryRun([entry], checks, version).openGaps.length
  const open = current ? openIn(current) : 0

  const start = async (caseId: string) => {
    setNotStarted((ids) => ids.filter((entry) => entry !== caseId))
    setStarting((ids) => [...ids, caseId])
    try {
      await onRun(caseId)
    } catch {
      setNotStarted((ids) => [...ids, caseId])
    } finally {
      setStarting((ids) => ids.filter((entry) => entry !== caseId))
    }
  }

  const headline: Record<DryRunStatus, string> = {
    "not-tried": "Not tried on this case yet",
    running: "Trying it on test data",
    outdated: "The action changed after this run",
    stopped: "It would not finish",
    incomplete: "It worked, as far as it could be tried",
    finished: "It worked on test data",
  }
  const failedToStart = !!current && notStarted.includes(current.id)

  return (
    <section
      aria-label={`Dry run: ${title}`}
      data-slot="dry-run"
      data-status={status}
      className={cn(
        "@container relative animate-agent-in overflow-hidden rounded-2xl border bg-card text-[0.8125rem]/5 text-card-foreground shadow-xs motion-reduce:animate-none",
        className
      )}
      {...props}
    >
      <header className="px-4.5 pt-3.5 pb-3">
        <div className="text-xs/5 text-muted-foreground">Dry run</div>
        <h3 className="text-sm/5 font-semibold wrap-anywhere">{title}</h3>
        {description && <div className="mt-0.5 text-pretty text-muted-foreground">{description}</div>}
      </header>

      <div role="group" aria-label="Try it on" className="grid gap-1.5 px-2.5 pb-3 @lg:grid-cols-[repeat(auto-fit,minmax(11rem,1fr))]">
        {cases.map((entry) => {
          const entryStatus = statusOf(entry.run, version)
          const count = openIn(entry)
          return (
            <button
              key={entry.id}
              type="button"
              aria-pressed={entry.id === current?.id}
              onClick={() => setPickedId(entry.id)}
              className={cn(
                "flex min-w-0 flex-col rounded-lg border border-transparent px-2.5 py-2 text-left transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none",
                entry.id === current?.id && "border-border bg-foreground/3"
              )}
            >
              <span className="font-medium wrap-anywhere">{entry.label}</span>
              {entry.detail && <span className="text-xs/5 wrap-anywhere text-muted-foreground">{entry.detail}</span>}
              <span className={cn("mt-auto text-xs/5 text-muted-foreground", entryStatus === "running" && shine, entryStatus === "running" && "w-fit")}>
                {statusText[entryStatus]}
                {count > 0 && <span className="text-attention">, {count} to check</span>}
              </span>
            </button>
          )
        })}
      </div>

      {!current ? (
        <p className="border-t px-4.5 py-4 text-muted-foreground">There is no test data to try this on.</p>
      ) : (
        <div role="region" aria-labelledby={`${id}-result`}>
          <div className="flex flex-wrap items-start gap-x-4 gap-y-2 border-t px-4.5 py-3">
            <div className="min-w-0 flex-1 basis-56">
              <h4 id={`${id}-result`} role="status" className="text-sm/5 font-medium">
                {headline[status]}
              </h4>
              {status === "not-tried" && <div className="text-muted-foreground">Run it to see each step before anything happens for real.</div>}
              {status === "outdated" && <div className="text-muted-foreground">What you see below may no longer be true. Run it again.</div>}
              {run && status === "stopped" && <Stopped run={run} />}
              {open > 0 && (
                <div className="text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden">
                  {open === 1 ? "1 thing" : `${open} things`} could still go differently for real.
                </div>
              )}
              <div role="alert">{failedToStart && "The dry run may not have started. Try again."}</div>
            </div>
            {!locked && (
              <button
                type="button"
                // Not `disabled`: that would drop keyboard focus when the run starts.
                aria-disabled={busy}
                onClick={() => !busy && void start(current.id)}
                className={cn(
                  small,
                  status === "not-tried" || status === "outdated" || (busy && !run)
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "border bg-background shadow-xs hover:bg-muted"
                )}
              >
                {busy && <LoaderCircle aria-hidden className="size-3.5 animate-spin" />}
                {busy ? "Running" : run ? "Run again" : "Run on test data"}
              </button>
            )}
          </div>

          {run && run.steps.length > 0 && (
            <>
              <div aria-hidden className="grid border-t text-xs/5 text-muted-foreground @max-2xl:hidden @2xl:grid-cols-[minmax(0,1fr)_17rem]">
                <div className="px-4.5 py-1.5">On test data</div>
                <div className="border-l bg-foreground/3 px-4.5 py-1.5">For real</div>
              </div>
              <ol key={run.id} className={cn("transition-opacity motion-reduce:transition-none", status === "outdated" && "opacity-75")}>
                {run.steps.map((step) => (
                  <Step
                    key={step.id}
                    run={run}
                    step={step}
                    notReached={step.status === "waiting" && status !== "running"}
                    quiet={status === "running" || status === "outdated"}
                    checks={checks}
                    version={version}
                    onCheckedChange={locked ? undefined : onCheckedChange}
                  />
                ))}
              </ol>
            </>
          )}
        </div>
      )}
    </section>
  )
}
