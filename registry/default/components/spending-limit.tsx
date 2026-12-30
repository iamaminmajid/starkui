"use client"

import * as React from "react"
import { Check, ChevronRight, CircleStop, LoaderCircle, Pause, TriangleAlert } from "lucide-react"

import {
  checkNextStep,
  findNextPause,
  isUnlimited,
  isUnreported,
  limitToFinish,
  roundAmount,
  summarizeSpending,
  type StepCost,
} from "@/registry/default/lib/spending-limit"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

const button =
  "inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg px-3.5 text-sm font-medium transition-[transform,background-color,opacity] active:scale-97 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none [&_svg]:size-3.5"
const primary = "bg-primary text-primary-foreground shadow-xs hover:opacity-90"
const outline = "border bg-background shadow-xs hover:bg-muted"
const link =
  "rounded-sm font-medium text-foreground underline decoration-muted-foreground/50 underline-offset-3 hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50"
const actions = "flex flex-wrap justify-end gap-2 @max-md:flex-col-reverse"
const stripes = "bg-[repeating-linear-gradient(135deg,currentColor_0_2px,transparent_2px_5px)]"

function moneyFormat(currency: string) {
  const format = new Intl.NumberFormat("en", { style: "currency", currency })
  const digits = format.resolvedOptions().maximumFractionDigits ?? 2
  const smallest = 1 / 10 ** digits
  return {
    digits,
    symbol: format.formatToParts(0).find((part) => part.type === "currency")?.value ?? currency,
    // Less than a cent is not free, so it doesn't show as $0.00.
    show: (amount: number) => (amount > 0 && amount < smallest ? `<${format.format(smallest)}` : format.format(amount)),
    /** For a maximum. Never shows less than it can be. */
    up: (amount: number) => format.format(roundAmount(amount, digits, "up")),
    /** For what is left. Never shows more than there is. */
    down: (amount: number) => format.format(roundAmount(amount, digits, "down")),
  }
}
type Money = ReturnType<typeof moneyFormat>

const names = (steps: StepCost[]) => {
  const labels = steps.slice(0, 2).map((step) => `“${step.label}”`)
  if (steps.length > 2) labels.push(`${steps.length - 2} more`)
  return new Intl.ListFormat("en").format(labels)
}

type LimitFormProps = {
  money: Money
  limit: number
  /** The lowest limit that lets the next step start, if the run is waiting for that. */
  needed?: number
  toFinish: number | null
  maxLimit?: number
  sending: boolean
  onSubmit: (limit: number) => void
  onCancel?: () => void
  /** The button to stop the run, if there is one. */
  stop?: React.ReactNode
}

function LimitForm({ money, limit, needed, toFinish, maxLimit, sending, onSubmit, onCancel, stop }: LimitFormProps) {
  const id = React.useId()
  const input = React.useRef<HTMLInputElement>(null)
  // Starts with the smallest amount that helps, never with a larger one.
  const [text, setText] = React.useState(() => (needed ?? limit).toFixed(money.digits))
  const value = text.trim() === "" ? NaN : Number(text)
  const lowest = needed ?? 0
  const problem = !Number.isFinite(value) || value < 0
    ? "Enter an amount"
    : maxLimit !== undefined && value > maxLimit
      ? `You can allow up to ${money.down(maxLimit)}`
      : value < lowest
        ? `This step needs ${money.up(lowest)}`
        : null

  React.useEffect(() => {
    // Only when the person asked for this field. A run that pauses by itself must not take the focus.
    if (onCancel) input.current?.select()
  }, [])

  const choices = [
    needed !== undefined && { label: "Next step", amount: needed },
    toFinish !== null && toFinish > limit && toFinish !== needed && { label: "All steps", amount: toFinish },
  ].filter((choice) => choice !== false)

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (!problem && !sending) onSubmit(value)
      }}
      onKeyDown={(event) => event.key === "Escape" && !sending && onCancel?.()}
      className="flex flex-wrap items-center gap-x-3 gap-y-3"
    >
      <label htmlFor={id} className="text-[0.8125rem] text-muted-foreground">
        New limit
      </label>
      <span
        className={cn(
          "inline-flex h-9 items-center gap-0.5 rounded-lg border bg-background px-2.5 has-focus-visible:outline-2 has-focus-visible:outline-ring",
          problem && "border-attention"
        )}
      >
        {money.symbol}
        <input
          ref={input}
          id={id}
          type="number"
          inputMode="decimal"
          step="any"
          min={0}
          value={text}
          disabled={sending}
          aria-invalid={problem !== null}
          aria-describedby={`${id}-problem`}
          onChange={(event) => setText(event.target.value)}
          // Scrolling the page over a focused number field would change the limit unnoticed.
          onWheel={(event) => event.currentTarget.blur()}
          className="field-sizing-content min-w-9 bg-transparent tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
        />
      </span>
      <span id={`${id}-problem`} role="status" className={cn("text-[0.8125rem] empty:hidden", flagged)}>
        {problem}
      </span>
      {!problem && choices.length > 1 && (
        <span className="flex flex-wrap gap-x-3 text-[0.8125rem] text-muted-foreground tabular-nums">
          {choices.map((choice) => (
            <button
              key={choice.label}
              type="button"
              disabled={sending}
              aria-pressed={value === choice.amount}
              onClick={() => setText(choice.amount.toFixed(money.digits))}
              className={cn(link, value === choice.amount && "decoration-foreground")}
            >
              {choice.label} {money.up(choice.amount)}
            </button>
          ))}
        </span>
      )}
      <div className={cn(actions, "basis-full")}>
        {stop}
        {onCancel && (
          <button type="button" disabled={sending} onClick={onCancel} className={cn(button, "hover:bg-muted")}>
            Cancel
          </button>
        )}
        <button type="submit" disabled={problem !== null || sending} className={cn(button, primary)}>
          {sending && <LoaderCircle aria-hidden className="animate-spin" />}
          {needed !== undefined ? "Raise and go on" : "Change limit"}
        </button>
      </div>
    </form>
  )
}

function CostRow({ step, money }: { step: StepCost; money: Money }) {
  const unknown = isUnreported(step) || isUnlimited(step)
  const most = step.maxCost !== undefined && !isUnlimited(step) ? `up to ${money.up(step.maxCost)}` : null
  return (
    <li className="flex items-baseline gap-4 py-1.5">
      <span className={cn("min-w-0 flex-1", step.status === "waiting" && "text-muted-foreground")}>
        {step.label}
        {step.detail && <span className="ml-1.5 text-muted-foreground">{step.detail}</span>}
      </span>
      <span className={cn("shrink-0 text-right tabular-nums", unknown ? "text-attention" : step.status !== "done" && "text-muted-foreground")}>
        {isUnreported(step) ? (
          <>Not reported{most && `, ${most}`}</>
        ) : step.status === "done" ? (
          money.show(step.cost!)
        ) : (
          (most ?? "No known maximum")
        )}
      </span>
    </li>
  )
}

export type SpendingState = "running" | "done" | "stopped" | "failed"

export type SpendingLimitProps = Omit<React.ComponentProps<"div">, "children" | "title"> & {
  /** The most this run may cost. */
  limit: number
  /** Every step in order, including the ones that have not started yet. */
  costs: StepCost[]
  /** What the server says. The buttons never change it by themselves. */
  state?: SpendingState
  /** The highest limit this person may set. */
  maxLimit?: number
  /** A currency code such as "EUR". US dollars if left out. */
  currency?: string
  /**
   * Each of these sends the request. Return a promise, and reject it if the request failed.
   * Leave one out to hide its button, for example if this person may not change the limit.
   */
  onLimitChange?: (limit: number) => void | Promise<unknown>
  /** Goes on although nobody knows what these steps cost. Set `allowedUnknown` on them. */
  onAllowUnknown?: (stepIds: string[]) => void | Promise<unknown>
  onStop?: () => void | Promise<unknown>
}

type RequestType = "limit" | "allow" | "stop"

const notConfirmed: Record<RequestType, string> = {
  limit: "The new limit was not confirmed. It may still have been saved.",
  allow: "This was not confirmed. The run may still go on.",
  stop: "Stopping was not confirmed. The run may still be able to spend.",
}

/** What a run has cost so far, and a pause before the step that could take it over the limit. */
export function SpendingLimit({
  limit: givenLimit,
  costs,
  state = "running",
  maxLimit,
  currency = "USD",
  onLimitChange,
  onAllowUnknown,
  onStop,
  className,
  ...props
}: SpendingLimitProps) {
  const listId = React.useId()
  const root = React.useRef<HTMLDivElement>(null)
  const [open, setOpen] = React.useState(false)
  const [editing, setEditing] = React.useState(false)
  const [request, setRequest] = React.useState<{ type: RequestType; failed: boolean } | null>(null)
  const money = React.useMemo(() => moneyFormat(currency), [currency])

  // A limit that makes no sense lets nothing start, so it shows as zero.
  const limit = Number.isFinite(givenLimit) && givenLimit >= 0 ? givenLimit : 0
  const { spent, most, unreported, unlimited } = summarizeSpending(costs)
  const active = state === "running"
  const busy = costs.some((step) => step.status === "running")
  const next = checkNextStep(limit, costs)
  // A step that is still running may turn out cheaper than its maximum, so the run only pauses after it.
  const pause = active && !busy && !next.ok ? next : null
  const ahead = active && !pause ? findNextPause(limit, costs) : null
  const over = spent > limit
  const sending = request && !request.failed ? request.type : null

  // An error belongs to the moment it happened. It goes away once the run or the limit has moved on.
  const moment = `${state}:${limit}:${pause?.step.id ?? ""}:${pause?.reason ?? ""}`
  const [lastMoment, setLastMoment] = React.useState(moment)
  if (lastMoment !== moment) {
    setLastMoment(moment)
    if (request?.failed) setRequest(null)
    if (!active || pause) setEditing(false)
  }

  const send = async (type: RequestType, action: () => void | Promise<unknown>) => {
    // The pressed button may be about to disappear. Keep focus here, but not on a button,
    // so a held Enter key can't trigger the next one by accident.
    if (root.current?.contains(document.activeElement)) root.current.focus()
    setRequest({ type, failed: false })
    try {
      await action()
      setRequest(null)
      setEditing(false)
    } catch {
      setRequest({ type, failed: true })
    }
  }

  const needed = pause?.reason === "limit" ? roundAmount(pause.needed, money.digits, "up") : undefined
  const finish = limitToFinish(costs)
  const outOfReach = needed !== undefined && maxLimit !== undefined && needed > maxLimit
  const pending = most - spent
  const nextMost = pause && !isUnlimited(pause.step) ? pause.step.maxCost! : 0
  const left = Math.max(0, limit - most)

  const text = () => {
    if (pause?.reason === "limit") {
      if (over) return `It went ${money.up(spent - limit)} over the limit, so nothing else starts.`
      return `“${pause.step.label}” can cost up to ${money.up(nextMost)}, and only ${money.down(left)} is left.`
    }
    if (pause) {
      const onlyNext = pause.unknown.length === 1 && pause.unknown[0] === pause.step
      return onlyNext
        ? `Nobody knows what “${pause.step.label}” can cost, so the limit can’t be kept.`
        : `Nobody knows what ${names(pause.unknown)} cost, so the limit can’t be kept.`
    }
    if (over) return `${money.up(spent - limit)} over the limit.`
    if (!active) return unreported.length > 0 ? "Some of its cost was never reported." : `${money.down(limit - spent)} under the limit.`
    if (!ahead) return costs.some((step) => step.status === "waiting") ? "Enough for every step that is left." : "Nothing else is planned."
    return ahead.reason === "limit"
      ? `It may pause before “${ahead.step.label}”.`
      : `It will pause before “${ahead.step.label}”, because a cost is not known.`
  }

  const title = pause ? "Paused" : { running: "Spending", done: "Finished", stopped: "Stopped", failed: "Failed" }[state]
  const icon = pause ? (
    <Pause className="text-attention" />
  ) : active ? (
    <LoaderCircle className="animate-spin motion-reduce:animate-none" />
  ) : state === "done" ? (
    <Check />
  ) : state === "stopped" ? (
    <CircleStop />
  ) : (
    <TriangleAlert />
  )

  const cancelEdit = () => {
    setEditing(false)
    root.current?.focus()
  }

  const stop = pause && onStop && (
    <button type="button" disabled={sending !== null} onClick={() => void send("stop", onStop)} className={cn(button, outline, "mr-auto @max-md:mr-0")}>
      {sending === "stop" && <LoaderCircle aria-hidden className="animate-spin" />}
      Stop the run
    </button>
  )

  // The bar is as long as the limit, or longer if the next step would not fit.
  const length = Math.max(limit, most + nextMost, spent) || 1
  const percent = (amount: number) => `${(Math.max(0, amount) / length) * 100}%`
  const overflows = length > limit

  return (
    <div
      ref={root}
      role="group"
      aria-label="Spending limit"
      tabIndex={-1}
      data-slot="spending-limit"
      data-state={pause ? "paused" : state}
      className={cn("@container relative rounded-2xl border bg-card p-3.5 pl-4.5 text-sm text-card-foreground shadow-lift outline-none", className)}
      {...props}
    >
      <div className="flex flex-wrap items-start gap-x-4 gap-y-1">
        <div className="flex min-w-0 flex-1 basis-56 items-start gap-3">
          <span aria-hidden className="flex h-6 items-center text-muted-foreground [&_svg]:size-4">
            {icon}
          </span>
          <div className="min-w-0">
            <div className="text-base/6 font-semibold tracking-tight">{title}</div>
            <p className="text-[0.8125rem]/5 text-pretty text-muted-foreground tabular-nums">{text()}</p>
          </div>
        </div>
        <div className="text-right tabular-nums @max-md:pl-7 @max-md:text-left">
          <div className="text-base/6 font-semibold tracking-tight">
            {unlimited.length > 0 && "At least "}
            {money.show(spent)} <span className="font-normal text-muted-foreground">of {money.show(limit)}</span>
          </div>
          {active && !pause && onLimitChange && !editing && (
            <button type="button" onClick={() => setEditing(true)} className={cn(link, "text-[0.8125rem]/5")}>
              Change limit
            </button>
          )}
        </div>
      </div>

      <div aria-hidden className="relative mt-3 flex h-2 overflow-hidden rounded-full bg-foreground/8">
        <span
          className="bg-foreground transition-[width] duration-700 ease-out motion-reduce:transition-none"
          style={{ width: percent(spent) }}
        />
        <span
          className={cn(stripes, "text-muted-foreground transition-[width] duration-700 ease-out motion-reduce:transition-none", busy && active && "animate-pulse motion-reduce:animate-none")}
          style={{ width: percent(pending) }}
        />
        {nextMost > 0 && <span className={cn(stripes, "animate-agent-in text-attention motion-reduce:animate-none")} style={{ width: percent(nextMost) }} />}
        {overflows && <span className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-foreground ring-2 ring-card" style={{ left: percent(limit) }} />}
      </div>
      {(pending > 0 || nextMost > 0) && (
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-0.5 text-xs/5 text-muted-foreground tabular-nums">
          {pending > 0 && (
            <li className="flex items-center gap-1.5">
              <span aria-hidden className={cn(stripes, "h-2 w-3.5 rounded-xs")} />
              {active && busy ? "Up to" : "Not reported, up to"} {money.up(pending)} more
              {active && busy && unreported.some((step) => !isUnlimited(step)) && ", partly not reported"}
            </li>
          )}
          {nextMost > 0 && (
            <li className="flex items-center gap-1.5">
              <span aria-hidden className={cn(stripes, "h-2 w-3.5 rounded-xs text-attention")} />
              Next step, up to {money.up(nextMost)}
            </li>
          )}
        </ul>
      )}

      {(pause || editing) && (
        <div className="mt-3 border-t pt-3">
          {outOfReach && (
            <p className={cn("mb-2.5 text-[0.8125rem]/5", flagged)}>
              It needs a limit of {money.up(needed)}. You can allow up to {money.down(maxLimit!)}.
            </p>
          )}
          {onLimitChange && pause?.reason !== "unknown" && !outOfReach ? (
            <LimitForm
              // A new question starts with a new amount, so an old one can't be sent by accident.
              key={pause ? `${pause.step.id}:${needed}` : "edit"}
              money={money}
              limit={limit}
              needed={needed}
              toFinish={finish === null ? null : roundAmount(finish, money.digits, "up")}
              maxLimit={maxLimit}
              sending={sending !== null}
              onSubmit={(value) => void send("limit", () => onLimitChange(value))}
              onCancel={pause ? undefined : cancelEdit}
              stop={stop}
            />
          ) : (
            <div className={actions}>
              {stop}
              {pause?.reason === "unknown" && onAllowUnknown && (
                <button
                  type="button"
                  disabled={sending !== null}
                  onClick={() => void send("allow", () => onAllowUnknown(pause.unknown.map((step) => step.id)))}
                  className={cn(button, primary)}
                >
                  {sending === "allow" && <LoaderCircle aria-hidden className="animate-spin" />}
                  Go on anyway
                </button>
              )}
            </div>
          )}
        </div>
      )}
      <div role="alert" className={cn("mt-2 text-[0.8125rem]/5 empty:hidden", flagged)}>
        {request?.failed && notConfirmed[request.type]}
      </div>

      {costs.length > 0 && (
        <div className="mt-2.5 text-[0.8125rem]/5">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={listId}
            onClick={() => setOpen(!open)}
            className="-ml-0.5 flex items-center gap-1.5 rounded-md font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <ChevronRight aria-hidden className={cn("size-4 transition-transform duration-250 motion-reduce:transition-none", open && "rotate-90")} />
            Cost per step
            {unreported.length > 0 && <span className="text-attention">{unreported.length} not reported</span>}
          </button>
          <div
            id={listId}
            inert={!open}
            className={cn(
              "grid transition-[grid-template-rows] duration-400 ease-out motion-reduce:transition-none",
              open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
            )}
          >
            <div className="min-h-0 overflow-hidden">
              <ol className="mt-1.5 max-h-60 divide-y overflow-y-auto">
                {costs.map((step) => (
                  <CostRow key={step.id} step={step} money={money} />
                ))}
              </ol>
            </div>
          </div>
        </div>
      )}
      <div role="status" className="sr-only">
        {pause ? `Paused. ${text()}` : !active && `${title}. ${text()}`}
      </div>
    </div>
  )
}
