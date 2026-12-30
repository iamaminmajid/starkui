"use client"

import * as React from "react"
import { Check, Circle, CircleStop, LoaderCircle, Lock, Pause, Play, RotateCcw, Square, TriangleAlert, Undo2 } from "lucide-react"

import {
  canRetryFrom,
  defaultChoice,
  effectsSoFar,
  planRetry,
  summarizeEffects,
  type KnownEffect,
  type RetryChoice,
  type RetryPlan,
  type RetryRequest,
  type RunControlStep,
  type RunState,
} from "@/registry/default/lib/run-controls"
import { cn } from "@/lib/utils"

const button =
  "inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg px-3.5 text-sm font-medium transition-[transform,background-color,opacity] active:scale-97 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none [&_svg]:size-3.5"
const primary = "bg-primary text-primary-foreground shadow-xs hover:opacity-90"
const outline = "border bg-background shadow-xs hover:bg-muted"

const count = (amount: number, one: string, many = `${one}s`) => `${amount} ${amount === 1 ? one : many}`

const stepIcons: Record<RunControlStep["status"], React.ReactNode> = {
  waiting: <Circle className="scale-50" />,
  running: <LoaderCircle className="animate-spin" />,
  done: <Check />,
  failed: <TriangleAlert />,
  interrupted: <CircleStop />,
}

const stepStatus: Record<RunControlStep["status"], string> = {
  waiting: "not run yet",
  running: "running",
  done: "done",
  failed: "failed",
  interrupted: "cut off",
}

const undoText = { yes: "Can be undone", no: "Can’t be undone", unknown: "Not known if it can be undone" }

function EffectText({ effect }: { effect: KnownEffect }) {
  const unsure = effect.happened === "unknown" && !effect.underway
  return (
    <span className="min-w-0">
      <span className={cn(unsure ? "text-attention" : effect.underway ? "text-muted-foreground" : "text-foreground")}>{effect.label}</span>
      <span className={cn("block", unsure || (effect.undo === "unknown" && !effect.underway) ? "text-attention" : "text-muted-foreground")}>
        {effect.underway ? "Under way" : unsure ? "Not known if this happened" : undoText[effect.undo]}
      </span>
      {effect.note && <span className="block text-muted-foreground">{effect.note}</span>}
    </span>
  )
}

function EffectIcon({ effect }: { effect: KnownEffect }) {
  if (effect.underway) return <LoaderCircle aria-hidden className="mt-0.75 size-3.5 shrink-0 animate-spin stroke-[1.75] text-muted-foreground" />
  const unsure = effect.happened === "unknown" || effect.undo === "unknown"
  const Icon = unsure ? TriangleAlert : effect.undo === "no" ? Lock : Undo2
  return <Icon aria-hidden className={cn("mt-0.75 size-3.5 shrink-0 stroke-[1.75]", unsure ? "text-attention" : "text-muted-foreground")} />
}

type RetryPanelProps = {
  plan: RetryPlan
  sending: boolean
  onRetry: (request: RetryRequest) => void
  onCancel: () => void
}

function RetryPanel({ plan, sending, onRetry, onCancel }: RetryPanelProps) {
  const id = React.useId()
  const title = React.useRef<HTMLHeadingElement>(null)
  // The answer belongs to what was known at that moment. If that changes, the question is asked again.
  const [choices, setChoices] = React.useState<Record<string, RetryChoice>>({})
  const keyOf = (effect: KnownEffect) => `${effect.id}:${effect.happened}`
  const choiceOf = (effect: KnownEffect) => choices[keyOf(effect)] ?? defaultChoice(effect)
  const undecided = plan.decide.filter((effect) => !choiceOf(effect)).length
  const picked = (choice: RetryChoice) => plan.decide.filter((effect) => choiceOf(effect) === choice).map((effect) => effect.id)

  React.useEffect(() => title.current?.focus(), [])

  return (
    <section
      aria-labelledby={`${id}-title`}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !sending) onCancel()
      }}
      className="my-2 animate-agent-in rounded-xl border bg-muted/60 p-3.5 text-[0.8125rem]/5 motion-reduce:animate-none"
    >
      <h4 ref={title} id={`${id}-title`} tabIndex={-1} className="text-sm font-semibold outline-none">
        Retry from “{plan.from.label}”
      </h4>
      <p className="text-pretty text-muted-foreground">
        {count(plan.repeated, "step runs", "steps run")} again
        {plan.upcoming > 0 && `, then ${plan.upcoming} that ${plan.upcoming === 1 ? "has" : "have"} not run yet`}.
        {plan.kept > 0 && ` ${count(plan.kept, "earlier step stays as it is", "earlier steps stay as they are")}.`} Retrying takes nothing back.
      </p>

      {plan.decide.length > 0 && (
        <div className="mt-3 border-t pt-2.5">
          <h5 className="font-medium">Should it do these again?</h5>
          <ul className="divide-y">
            {plan.decide.map((effect) => {
              const choice = choiceOf(effect)
              return (
                <li key={effect.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 py-2.5">
                  <div className="flex min-w-0 flex-1 basis-56 gap-2">
                    <EffectIcon effect={effect} />
                    <EffectText effect={effect} />
                  </div>
                  <div role="radiogroup" aria-label={effect.label} className="grid h-8 grid-cols-2 rounded-lg bg-foreground/6 p-0.5 @max-md:w-full">
                    {(["leave", "again"] as const).map((value) => (
                      <label
                        key={value}
                        className={cn(
                          "flex cursor-pointer items-center justify-center rounded-md border border-transparent px-2.5 font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground has-focus-visible:outline-2 has-focus-visible:outline-ring",
                          choice === value && "border-border bg-background text-foreground shadow-xs dark:bg-foreground/12"
                        )}
                      >
                        <input
                          type="radio"
                          name={`${id}-${effect.id}`}
                          checked={choice === value}
                          disabled={sending}
                          onChange={() => setChoices((all) => ({ ...all, [keyOf(effect)]: value }))}
                          className="sr-only"
                        />
                        {value === "leave" ? "Leave out" : "Do again"}
                      </label>
                    ))}
                  </div>
                  {choice === "again" && (
                    <p className="basis-full pl-5.5 font-medium">
                      {effect.happened === "yes" ? "This will happen a second time." : "This may happen a second time."}
                    </p>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {plan.safe.length > 0 && (
        <p className="mt-3 border-t pt-2.5 text-muted-foreground">
          Safe to repeat: {plan.safe.map((effect) => effect.label).join(", ")}.
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t pt-3">
        <span role="status" className="mr-auto text-attention empty:hidden @max-md:basis-full">
          {undecided > 0 && `Decide ${undecided} ${undecided === 1 ? "thing" : "things"} first`}
        </span>
        <button type="button" disabled={sending} onClick={onCancel} className={cn(button, "hover:bg-foreground/6")}>
          Cancel
        </button>
        <button
          type="button"
          disabled={undecided > 0 || sending}
          onClick={() => onRetry({ fromStepId: plan.from.id, leaveOut: picked("leave"), again: picked("again") })}
          className={cn(button, primary)}
        >
          {sending ? <LoaderCircle aria-hidden className="animate-spin" /> : <RotateCcw aria-hidden />} Retry
        </button>
      </div>
    </section>
  )
}

type RequestType = "pause" | "resume" | "stop" | "retry"

/** Whether a request still matters. It doesn't once the run has moved on. */
function isOpen(type: RequestType, state: RunState) {
  if (type === "pause") return state === "running" || state === "pausing"
  if (type === "resume") return state === "paused"
  if (type === "stop") return state === "running" || state === "pausing" || state === "paused" || state === "stopping"
  return state === "paused" || state === "stopped" || state === "failed" || state === "done"
}

const notConfirmed: Record<RequestType, string> = {
  pause: "Pausing was not confirmed. The agent may still be working.",
  resume: "Resuming was not confirmed. Check if the agent is working before you try again.",
  stop: "Stopping was not confirmed. The agent may still be working.",
  retry: "The retry was not confirmed. Check if the agent is working before you try again.",
}

export type RunControlsProps = Omit<React.ComponentProps<"div">, "children" | "title"> & {
  /** What the server says. The buttons never change it by themselves. */
  state: RunState
  /** Every step, including the ones that have not run yet. */
  steps: RunControlStep[]
  /**
   * Each of these sends the request. Return a promise, and reject it if the request failed.
   * Leave one out to hide its button, for example if this person may not stop runs.
   */
  onPause?: () => void | Promise<unknown>
  onResume?: () => void | Promise<unknown>
  onStop?: () => void | Promise<unknown>
  onRetry?: (request: RetryRequest) => void | Promise<unknown>
}

/** Pause, resume, stop or retry a run, next to what it has already done and what can't be undone. */
export function RunControls({ state, steps, onPause, onResume, onStop, onRetry, className, ...props }: RunControlsProps) {
  const root = React.useRef<HTMLDivElement>(null)
  const nextId = React.useRef(0)
  const [request, setRequest] = React.useState<{ id: number; type: RequestType; failed: boolean } | null>(null)
  const [retryId, setRetryId] = React.useState<string | null>(null)
  const [lastState, setLastState] = React.useState(state)
  if (lastState !== state) {
    setLastState(state)
    if (request && !isOpen(request.type, state)) setRequest(null)
    if (!isOpen("retry", state)) setRetryId(null)
  }

  const send = async (type: RequestType, action?: () => void | Promise<unknown>) => {
    // The pressed button is about to disappear. Keep focus here, but not on a button,
    // so a held Enter key can't trigger the next one by accident.
    if (root.current?.contains(document.activeElement)) root.current.focus()
    const id = ++nextId.current
    setRequest({ id, type, failed: false })
    try {
      await action?.()
      setRequest((current) => (current?.id === id ? null : current))
      if (type === "retry") setRetryId(null)
    } catch {
      // A newer request may have replaced this one, such as stopping while a pause was on its way.
      setRequest((current) => (current?.id === id ? { ...current, failed: true } : current))
    }
  }

  const sending = request && !request.failed ? request.type : null
  const shown: RunState | "starting" =
    sending === "stop" ? "stopping" : sending === "pause" ? "pausing" : sending === "resume" || sending === "retry" ? "starting" : state

  const finished = steps.filter((step) => step.status === "done").length
  const running = steps.findIndex((step) => step.status === "running")
  const current = steps[running]
  const upNext = steps.find((step) => step.status === "waiting")
  const failed = steps.findLast((step) => step.status === "failed")
  const effects = summarizeEffects(steps)
  const progress = `${finished} of ${count(steps.length, "step")} finished.`

  const views: Record<typeof shown, { title: string; text: string; icon: React.ReactNode }> = {
    running: { title: "Working", text: current ? `Step ${running + 1} of ${steps.length}` : progress, icon: <LoaderCircle className="animate-spin" /> },
    starting: { title: "Starting", text: "Waiting for the agent.", icon: <LoaderCircle className="animate-spin" /> },
    pausing: {
      title: "Pausing",
      text: current ? `It finishes “${current.label}” first.` : "Waiting for the agent.",
      icon: <LoaderCircle className="animate-spin" />,
    },
    paused: { title: "Paused", text: upNext ? `Next: ${upNext.label}` : progress, icon: <Pause /> },
    stopping: { title: "Stopping", text: "Not confirmed yet. The current step may still go through.", icon: <LoaderCircle className="animate-spin" /> },
    stopped: { title: "Stopped", text: `${progress} What it already did stays that way.`, icon: <CircleStop /> },
    failed: { title: "Failed", text: failed ? `Could not finish “${failed.label}”.` : progress, icon: <TriangleAlert className="text-attention" /> },
    // Green would say that everything is fine, so it waits until everything is confirmed.
    done: { title: "Finished", text: progress, icon: <Check className={cn(effects.unconfirmed === 0 && "text-success")} /> },
  }
  const view = views[shown]

  const canPause = onPause && shown === "running"
  // Stopping stays possible while pausing or resuming is on its way.
  const canStop = onStop && (shown === "running" || shown === "pausing" || shown === "paused" || sending === "resume")
  const canResume = onResume && shown === "paused"
  const retryFailed = onRetry && shown === "failed" && failed && canRetryFrom(state, failed) && retryId !== failed.id

  const cancelRetry = () => {
    root.current?.querySelector<HTMLElement>(`[data-retry="${CSS.escape(retryId ?? "")}"]`)?.focus()
    setRetryId(null)
  }

  return (
    <div
      ref={root}
      role="group"
      aria-label="Run controls"
      tabIndex={-1}
      data-slot="run-controls"
      data-state={shown}
      className={cn("@container relative rounded-2xl border bg-card text-sm text-card-foreground shadow-lift outline-none", className)}
      {...props}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-3 p-3.5 pl-4.5">
        <div className="mr-auto flex min-w-0 flex-1 basis-52 items-start gap-3">
          <span aria-hidden className="flex h-6 items-center text-muted-foreground [&_svg]:size-4">
            {view.icon}
          </span>
          <div className="min-w-0">
            <div className="text-base/6 font-semibold tracking-tight">
              {shown === "running" ? (
                <span className="animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none">
                  {view.title}
                </span>
              ) : (
                view.title
              )}
            </div>
            <div className="text-[0.8125rem]/5 text-pretty text-muted-foreground tabular-nums">{view.text}</div>
          </div>
        </div>
        {(canPause || canStop || canResume || retryFailed) && (
          <div className="flex gap-2 @max-md:w-full @max-md:[&>button]:flex-1">
            {canStop && (
              <button type="button" onClick={() => void send("stop", onStop)} className={cn(button, outline)}>
                <Square aria-hidden className="fill-current" /> Stop
              </button>
            )}
            {canPause && (
              <button type="button" onClick={() => void send("pause", onPause)} className={cn(button, outline)}>
                <Pause aria-hidden className="fill-current" /> Pause
              </button>
            )}
            {canResume && (
              <button type="button" onClick={() => void send("resume", onResume)} className={cn(button, primary)}>
                <Play aria-hidden className="fill-current" /> Resume
              </button>
            )}
            {retryFailed && (
              <button type="button" onClick={() => setRetryId(failed.id)} className={cn(button, primary)}>
                <RotateCcw aria-hidden /> Retry this step
              </button>
            )}
          </div>
        )}
        <div role="alert" className="basis-full text-[0.8125rem]/5 text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden empty:hidden">
          {request?.failed && notConfirmed[request.type]}
        </div>
      </div>
      <div role="status" className="sr-only">
        {view.title}
      </div>

      <div className="border-t px-4.5 pt-3 pb-3.5">
        {effects.happened + effects.unconfirmed > 0 && (
          <p className="mb-1.5 text-[0.8125rem]/5 text-muted-foreground">
            {effects.happened > 0 && (
              <>
                {count(effects.happened, "thing")} already done
                {effects.permanent > 0 && (
                  <>
                    , <span className="font-medium text-foreground">{effects.permanent} can’t be undone</span>
                  </>
                )}
                .{" "}
              </>
            )}
            {effects.unconfirmed > 0 && <span className="font-medium text-attention">{effects.unconfirmed} not confirmed.</span>}
          </p>
        )}
        <ol>
          {steps.map((step) => {
            const done = effectsSoFar(step)
            const retryable = onRetry && canRetryFrom(state, step)
            const plan = retryable && retryId === step.id ? planRetry(steps, step.id) : null
            return (
              <li key={step.id} data-status={step.status} className="group/step">
                <div className="grid min-h-8 grid-cols-[1rem_minmax(0,1fr)_auto] items-start gap-x-3 py-1.5">
                  <span
                    aria-hidden
                    className={cn("mt-0.5 [&_svg]:size-4 [&_svg]:stroke-[1.75]", step.status === "failed" ? "text-attention" : "text-muted-foreground")}
                  >
                    {stepIcons[step.status]}
                  </span>
                  <div className="min-w-0">
                    <span className={cn(step.status === "failed" && "text-attention", step.status === "waiting" && "text-muted-foreground")}>
                      {step.label}
                      <span className="sr-only"> ({stepStatus[step.status]})</span>
                    </span>
                    {step.detail && (
                      <span className={cn("ml-1.5 tabular-nums", step.status === "failed" ? "text-attention" : "text-muted-foreground")}>
                        {step.detail}
                      </span>
                    )}
                    {done.length > 0 && (
                      <ul aria-label={`What “${step.label}” did`} className="mt-1 space-y-1 text-[0.8125rem]/5">
                        {done.map((effect) => (
                          <li key={effect.id} className="flex gap-2">
                            <EffectIcon effect={effect} />
                            <EffectText effect={effect} />
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <span className="flex items-center gap-2">
                    {step.seconds !== undefined && step.status !== "running" && step.status !== "waiting" && (
                      <span className="text-xs/5 text-muted-foreground tabular-nums">{Math.round(step.seconds)}s</span>
                    )}
                    {retryable && (
                      <button
                        type="button"
                        data-retry={step.id}
                        aria-label={`Retry from “${step.label}”`}
                        aria-expanded={plan !== null}
                        disabled={sending !== null}
                        onClick={() => setRetryId(plan ? null : step.id)}
                        className={cn(
                          "-my-1 inline-flex h-7 items-center justify-center @max-md:-my-2 @max-md:-mr-2 @max-md:size-9 gap-1.5 rounded-md px-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50 [&_svg]:size-3.5",
                          plan && "bg-muted text-foreground"
                        )}
                      >
                        <RotateCcw aria-hidden />
                        <span className="@max-md:hidden">Retry from here</span>
                      </button>
                    )}
                  </span>
                </div>
                {plan && (
                  <RetryPanel
                    plan={plan}
                    sending={sending === "retry"}
                    onRetry={(choice) => void send("retry", () => onRetry?.(choice))}
                    onCancel={cancelRetry}
                  />
                )}
              </li>
            )
          })}
        </ol>
      </div>
    </div>
  )
}
