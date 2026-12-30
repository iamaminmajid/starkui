"use client"

import * as React from "react"
import { ArrowRight, Check, LoaderCircle, TriangleAlert } from "lucide-react"

import {
  collisionKey,
  findProblem,
  planSteps,
  type Collision,
  type CollisionDecision,
  type CollisionProgress,
  type CollisionStep,
  type PlannedChange,
} from "@/registry/default/lib/agent-collision"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

export type CollisionStatus = "waiting" | "sending" | "decided" | "failed"

export type CollisionWarningProps = Omit<React.ComponentProps<"form">, "children" | "onSubmit"> & {
  collision: Collision
  /** Return a promise to show progress. If it rejects, the choice stays and the person can try again. */
  onDecide: (decision: CollisionDecision) => void | Promise<unknown>
  /** Lets the person leave out the second change. */
  allowSkip?: boolean
  /** How far each agent is after the decision. */
  progress?: CollisionProgress
  /** The earlier decision, for showing a collision that was already handled. */
  defaultDecision?: CollisionDecision
  onStatusChange?: (status: CollisionStatus) => void
}

const shine =
  "animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none"
const small = "text-[0.8125rem]/5"

function Warning({ title, children }: { title?: string; children?: React.ReactNode }) {
  return (
    <span className={cn(small, "flex gap-1.5 text-foreground [&>svg]:text-attention")}>
      <TriangleAlert aria-hidden className="mt-[3px] size-3.5 shrink-0 stroke-[1.75]" />
      <span className="min-w-0 wrap-anywhere">
        {title && <span className="font-medium text-attention">{title}</span>} {children}
      </span>
    </span>
  )
}

type LaneProps = { name: string; change: PlannedChange; picked: boolean; onPick: () => void }

/** One agent and its plan. The result of going first is always visible, so both orders can be compared before picking. */
function Lane({ name, change, picked, onPick }: LaneProps) {
  const id = React.useId()
  const { ifFirst } = change
  return (
    <label
      data-picked={picked || undefined}
      className={cn(
        "row-span-2 grid cursor-pointer grid-rows-subgrid gap-y-3 rounded-xl border p-3.5 transition-[background-color,border-color,box-shadow] duration-200 has-focus-visible:outline-2 has-focus-visible:outline-ring in-disabled:cursor-default motion-reduce:transition-none",
        picked ? "border-foreground bg-background shadow-lift dark:bg-foreground/5" : "hover:bg-muted"
      )}
    >
      <span className="block">
        <span className="flex items-center gap-2.5">
          <input
            type="radio"
            name={name}
            checked={picked}
            onChange={onPick}
            aria-labelledby={`${id}-agent ${id}-first`}
            aria-describedby={`${id}-plan ${id}-result`}
            className="grid size-4 shrink-0 cursor-[inherit] appearance-none place-items-center rounded-full border border-muted-foreground/60 outline-none transition-colors before:size-1.5 before:scale-0 before:rounded-full before:bg-primary-foreground before:transition-transform before:duration-250 before:ease-spring checked:border-primary checked:bg-primary checked:before:scale-100 motion-reduce:before:transition-none"
          />
          <span id={`${id}-agent`} className="min-w-0 font-semibold wrap-anywhere">
            {change.agent}
          </span>
          <span id={`${id}-first`} className="sr-only">
            goes first
          </span>
        </span>
        <span id={`${id}-plan`} className="mt-2 block space-y-1">
          <span className="block wrap-anywhere">{change.action}</span>
          {change.reason && <span className={cn(small, "block text-pretty text-muted-foreground")}>{change.reason}</span>}
          {change.unchecked && <Warning title="Not checked:">{change.unchecked}</Warning>}
          {!change.held && <Warning title="Not stopped.">It may change this before you decide.</Warning>}
        </span>
      </span>
      <span id={`${id}-result`} className="block space-y-1 border-t pt-3">
        <span className={cn(small, "block text-muted-foreground")}>If it goes first, it ends at</span>
        {ifFirst ? (
          <>
            <span className="block text-base/6 font-semibold tracking-tight wrap-anywhere">{ifFirst.end}</span>
            {ifFirst.note && <span className={cn(small, "block text-pretty text-muted-foreground")}>{ifFirst.note}</span>}
            {ifFirst.unchecked && <Warning title="Not checked:">{ifFirst.unchecked}</Warning>}
          </>
        ) : (
          <Warning title="Not known.">The result of this order could not be worked out.</Warning>
        )}
      </span>
    </label>
  )
}

type MergeProps = { first: 0 | 1 | null; skipSecond: boolean }

/** The two plans run into the same thing. The line of the agent that goes first is drawn through. */
function Merge({ first, skipSecond }: MergeProps) {
  const paths = ["M25 0 C25 26 50 14 50 40", "M75 0 C75 26 50 14 50 40"]
  return (
    <div aria-hidden className="relative h-2 @lg:h-10">
      {paths.map((path, index) => {
        const isFirst = first === index
        return (
          <React.Fragment key={path}>
            <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="absolute inset-0 hidden size-full @lg:block">
              <path
                d={path}
                fill="none"
                vectorEffect="non-scaling-stroke"
                strokeDasharray="3 4"
                className={cn(
                  "stroke-muted-foreground/60 transition-opacity duration-300 motion-reduce:transition-none",
                  first !== null && !isFirst && skipSecond && "opacity-25"
                )}
              />
            </svg>
            <svg
              viewBox="0 0 100 40"
              preserveAspectRatio="none"
              className={cn(
                "absolute inset-0 z-1 hidden size-full transition-[clip-path] duration-400 ease-out motion-reduce:transition-none @lg:block",
                isFirst ? "[clip-path:inset(0_0_0_0)]" : "[clip-path:inset(0_0_100%_0)]"
              )}
            >
              <path d={path} fill="none" strokeWidth={1.5} vectorEffect="non-scaling-stroke" className="stroke-foreground" />
            </svg>
          </React.Fragment>
        )
      })}
    </div>
  )
}

type CellProps = {
  label: string
  agent?: string
  value: React.ReactNode
  /** The value everything ends at. */
  strong?: boolean
  struck?: boolean
  arrow?: boolean
  children?: React.ReactNode
}

function Cell({ label, agent, value, strong = false, struck = false, arrow = true, children }: CellProps) {
  return (
    <li className="relative min-w-0 py-2.5 not-first:border-t @lg:px-4 @lg:py-0 @lg:not-first:border-t-0 @lg:first:pl-0">
      {arrow && (
        <ArrowRight
          aria-hidden
          className="absolute top-6 -left-2 hidden size-4 stroke-[1.75] text-muted-foreground @lg:block"
        />
      )}
      <div className="flex items-baseline justify-between gap-3 @lg:block">
        <div className={cn(small, "min-w-0 text-muted-foreground @lg:truncate")} title={agent}>
          {label}
          {agent && (
            <>
              {" "}
              <span className="text-foreground">{agent}</span>
            </>
          )}
        </div>
        <div
          className={cn(
            "text-base/7 wrap-anywhere max-@lg:text-right",
            strong ? "font-semibold tracking-tight" : "text-muted-foreground",
            struck && "line-through decoration-muted-foreground/70"
          )}
        >
          {value}
        </div>
      </div>
      <div className={cn(small, "text-muted-foreground max-@lg:empty:hidden @lg:min-h-5")}>{children}</div>
    </li>
  )
}

/** What a step says below its value: how far it is, and what doesn't match. */
function StepNote({ step, progress }: { step: CollisionStep; progress?: CollisionProgress }) {
  const now = progress?.[step.change.id]
  const problem = findProblem(step, progress)
  if (problem === "failed") return <Warning title="Didn’t work." />
  if (problem === "unconfirmed") return <Warning title="Not checked.">The new value was not read back.</Warning>
  if (problem === "different") return <Warning title={`Expected ${step.value}.`} />
  if (now?.status === "working") return <span className={shine}>Changing it now</span>
  if (now?.status === "done")
    return (
      <span className="inline-flex items-center gap-1.5">
        <Check aria-hidden className="size-3.5 stroke-[2.5] text-success" />
        {step.lost ? "Done, then overwritten" : "Done"}
      </span>
    )
  if (step.lost) return "Will be overwritten"
  return now?.status === "waiting" ? "Waiting" : null
}

/** Two agents are about to change the same thing. Shows where each order ends and lets a person pick who goes first. */
export function CollisionWarning({
  collision: latest,
  onDecide,
  allowSkip = true,
  progress,
  defaultDecision,
  onStatusChange,
  className,
  ...props
}: CollisionWarningProps) {
  const id = React.useId()
  const root = React.useRef<HTMLFormElement>(null)
  const [status, setStatus] = React.useState<CollisionStatus>(defaultDecision ? "decided" : "waiting")
  const [pick, setPick] = React.useState<CollisionDecision | null>(defaultDecision ?? null)
  // Once decided, the thing itself starts to change. Keep showing what the person decided about.
  const [decidedOn, setDecidedOn] = React.useState<Collision | null>(null)

  const collision = decidedOn ?? latest
  const decided = status === "decided"
  const sending = status === "sending"
  const seen = collisionKey(collision)
  // An agent may change its plan while the person is reading. A choice never counts for a plan they did not see.
  const outdated = !decided && !sending && pick !== null && pick.seen !== seen
  const choice = outdated ? null : pick
  const steps = choice ? planSteps(collision, choice) : []
  const [first, second] = steps
  const firstIndex = first ? (collision.changes[0].id === first.change.id ? 0 : 1) : null
  const loose = collision.changes.filter((change) => !change.held)

  const change = (next: CollisionStatus) => {
    setStatus(next)
    onStatusChange?.(next)
  }

  const choose = (firstId: string, skipSecond: boolean) => {
    setPick({ firstId, skipSecond, seen })
    if (status === "failed") change("waiting")
  }

  const send = async () => {
    if (!choice || !first || sending || decided) return
    // The pressed button is about to be disabled or removed. Keep focus here instead of losing it.
    if (root.current?.contains(document.activeElement)) root.current.focus({ preventScroll: true })
    change("sending")
    try {
      await onDecide(choice)
      setDecidedOn(collision)
      change("decided")
    } catch {
      change("failed")
    }
  }

  const running = steps.filter((step) => !step.skipped)
  const problems = decided ? running.filter((step) => findProblem(step, progress)).length : 0
  const working = decided && running.find((step) => progress?.[step.change.id]?.status === "working")
  const finished = decided && running.length > 0 && running.every((step) => progress?.[step.change.id]?.status === "done")
  const headline = !decided
    ? "Two agents want to change this"
    : problems > 0
      ? "Needs a look"
      : working
        ? `${working.change.agent} is changing it`
        : finished
          ? "Done in the order you picked"
          : first && `You let ${second?.skipped ? "only " : ""}${first.change.agent} go${second?.skipped ? "" : " first"}`
  const attention = !decided || problems > 0

  /** Before the decision, the expected value. Afterwards, only what was really read back. */
  const valueOf = (step: CollisionStep) => {
    if (step.skipped) return "No change"
    const now = progress?.[step.change.id]
    if (decided && now?.status === "done") return now.value ?? "Not known"
    if (decided && now?.status === "failed") return "Not known"
    return step.value ?? "Not known"
  }

  return (
    <form
      ref={root}
      tabIndex={-1}
      aria-labelledby={`${id}-thing`}
      data-slot="collision-warning"
      data-status={status}
      onSubmit={(event) => {
        event.preventDefault()
        void send()
      }}
      className={cn(
        "@container relative animate-agent-in rounded-2xl border bg-card text-sm text-card-foreground shadow-xs outline-none motion-reduce:animate-none",
        className
      )}
      {...props}
    >
      <header className="px-4.5 pt-4 pb-3.5">
        <div
          className={cn(
            "mb-1.5 flex items-center gap-2 text-xs/5 font-medium",
            attention ? "text-attention" : "text-muted-foreground"
          )}
        >
          {attention ? (
            <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-attention" />
          ) : (
            !working && <Check aria-hidden className="size-3.5 shrink-0 stroke-[2.5] text-success" />
          )}
          <span className={cn("min-w-0 wrap-anywhere", working && !attention && shine)}>{headline}</span>
        </div>
        <h2 id={`${id}-thing`} className="text-base/6 font-semibold tracking-tight text-pretty wrap-anywhere">
          {collision.thing}
        </h2>
      </header>

      <div className="px-3 pb-3">
        {!decided && (
          <>
            <fieldset disabled={sending} className="min-w-0 transition-opacity disabled:opacity-60">
              <legend className="sr-only">Who goes first?</legend>
              {/* Both lanes share their rows, so the two results sit next to each other. */}
              <div className="grid gap-2 @lg:grid-cols-2">
                {collision.changes.map((item) => (
                  <Lane
                    key={item.id}
                    name={id}
                    change={item}
                    picked={choice?.firstId === item.id}
                    onPick={() => choose(item.id, false)}
                  />
                ))}
              </div>
            </fieldset>
            <Merge first={firstIndex} skipSecond={choice?.skipSecond ?? false} />
          </>
        )}
        <ol
          aria-label={decided ? "Order" : "Order and expected values"}
          className="rounded-xl bg-muted px-3.5 py-1 @lg:grid @lg:grid-cols-3 @lg:py-3 dark:bg-foreground/5"
        >
          <Cell label={decided ? "Before" : "Now"} value={collision.now} arrow={false} strong={!first} />
          {first && second ? (
            <>
              <Cell
                key={first.change.id}
                label="First"
                agent={first.change.agent}
                value={valueOf(first)}
                strong={second.skipped}
                struck={first.lost}
              >
                <StepNote step={first} progress={decided ? progress : undefined} />
              </Cell>
              <Cell label="Then" agent={second.change.agent} value={valueOf(second)} strong={!second.skipped}>
                {!decided && allowSkip ? (
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => choose(first.change.id, !second.skipped)}
                    className="-mx-1.5 rounded-md px-1.5 font-medium underline decoration-muted-foreground/50 underline-offset-3 transition-colors hover:text-foreground hover:decoration-current disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-ring max-@lg:py-1"
                  >
                    {second.skipped ? "Let it go too" : "Skip this one"}
                    <span className="sr-only">: {second.change.agent}</span>
                  </button>
                ) : (
                  <StepNote step={second} progress={decided ? progress : undefined} />
                )}
              </Cell>
            </>
          ) : (
            <>
              <Cell label="First" value="?" />
              <Cell label="Then" value="?" />
            </>
          )}
        </ol>
      </div>

      {!decided && (
        <footer className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t py-3 pr-3.5 pl-4.5">
          <div className={cn(small, "mr-auto min-w-0 flex-1 basis-48 text-pretty text-muted-foreground")}>
            {status === "failed" ? (
              <span className={flagged}>Your choice may not have arrived. Try again.</span>
            ) : outdated ? (
              <span className={flagged}>Something changed while you were deciding. Pick again.</span>
            ) : loose.length === 0 ? (
              "Both agents wait until you decide."
            ) : (
              <span className={flagged}>
                {loose.length === 2 ? "Neither agent could be stopped." : `${loose[0]!.agent} could not be stopped.`}
              </span>
            )}
          </div>
          <button
            type="submit"
            disabled={!first || sending}
            className="inline-flex h-9 max-w-full items-center justify-center gap-2 rounded-lg bg-primary px-3.5 text-sm font-medium text-primary-foreground shadow-xs transition-[transform,opacity] hover:opacity-90 active:scale-97 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring max-sm:w-full motion-reduce:transition-none"
          >
            {sending && <LoaderCircle aria-hidden className="size-4 shrink-0 animate-spin" />}
            <span className="truncate">
              {!first ? "Pick who goes first" : second?.skipped ? `Only ${first.change.agent}` : `${first.change.agent} first`}
            </span>
          </button>
        </footer>
      )}
      <div role="status" className="sr-only">
        {sending && "Sending your choice"}
        {status === "failed" && "Your choice may not have arrived"}
        {outdated && "Something changed while you were deciding. Pick again."}
        {decided && !(defaultDecision && !progress) && headline}
      </div>
    </form>
  )
}
