import { useEffect, type Dispatch, type SetStateAction } from "react"
import { RotateCcw } from "lucide-react"

import { RunControls } from "@/registry/default/components/run-controls"
import {
  applyRetry,
  type RetryRequest,
  type RunControlStep,
  type RunEffect,
  type RunState,
} from "@/registry/default/lib/run-controls"

const people = 212

const start: RunControlStep[] = [
  { id: "notice", label: "Read the carrier notice", status: "waiting" },
  { id: "orders", label: "Find the affected orders", status: "waiting" },
  { id: "dates", label: "Change the delivery dates", status: "waiting" },
  { id: "refund", label: "Pay back express shipping", status: "waiting" },
  { id: "email", label: "Email the customers", status: "waiting" },
  { id: "tickets", label: "Close the open questions", status: "waiting" },
]

export type ControlledRun = {
  state: RunState
  steps: RunControlStep[]
  /** How often it was retried. Gives repeated effects a new id. */
  attempt: number
  /** Effects the person left out. */
  leaveOut: string[]
}

export const startControlledRun: ControlledRun = { state: "running", steps: start, attempt: 0, leaveOut: [] }
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** What a step looks like once it is through, or after one more tick for the emails. */
function work(run: ControlledRun, step: RunControlStep): RunControlStep {
  const id = (name: string) => `${name}-${run.attempt}`
  const before = step.effects ?? []
  const skip = (name: string) => before.some((effect) => effect.id.startsWith(name) && run.leaveOut.includes(effect.id))
  const done = (detail: string, seconds: number, effect?: RunEffect): RunControlStep => ({
    ...step,
    status: "done",
    detail,
    seconds,
    effects: effect ? [...before, effect] : before,
  })

  switch (step.id) {
    case "notice":
      return done("Hamburg depot closed", 6)
    case "orders":
      return done("221 in Hamburg", 38)
    case "dates":
      return {
        ...done("to 29 December", 21),
        effects: [{ id: "dates", label: "New delivery date on 221 orders", undo: "yes", safeToRepeat: true, happened: "yes" }],
      }
    case "refund":
      if (skip("refund")) return done("left out", 1)
      return done("3 orders", 9, {
        id: id("refund"),
        label: "€14.70 paid back on 3 orders",
        undo: "no",
        note: run.attempt > 0 && before.length > 0 ? "For the second time." : undefined,
      })
    case "email": {
      // People who already got it are left out, unless the person wants to send it again.
      const got = before.filter((effect) => run.leaveOut.includes(effect.id)).reduce((sum, effect) => sum + parseInt(effect.label.replace(/\D+/, "")), 0)
      const older = before.filter((effect) => effect.id !== id("email") && effect.id !== id("moving"))
      const sentNow = before.find((effect) => effect.id === id("email"))
      const goal = people - got
      const sent = Math.min(goal, (sentNow ? parseInt(sentNow.label.replace(/\D+/, "")) : 0) + 4)
      if (goal <= 0) return done("everyone already has it", 1)
      const finished = sent >= goal
      return {
        ...step,
        status: finished ? "done" : "running",
        detail: `${sent} of ${goal}`,
        seconds: finished ? 34 : undefined,
        effects: [
          ...older,
          { id: id("email"), label: `Emailed ${sent} customers`, undo: "no", happened: "yes" },
          ...(finished
            ? []
            : [{ id: id("moving"), label: `Email to ${Math.min(4, goal - sent)} more customers`, undo: "no" as const, note: "Handed to the mail server, which has not answered." }]),
        ],
      }
    }
    default:
      if (skip("tickets")) return done("left out", 1)
      // The help desk doesn't answer the first time, so there is something to retry.
      if (run.attempt === 0) {
        return {
          ...step,
          status: "failed",
          detail: "no answer from the help desk",
          seconds: 30,
          effects: [{ id: id("tickets"), label: "Closed 9 support questions", undo: "yes", note: "The request went out, but nothing came back." }],
        }
      }
      return done("9 people", 15, { id: id("tickets"), label: "Closed 9 support questions", undo: "yes" })
  }
}

/** One moment of work: starts the next step, or moves the running one along. */
function tick(run: ControlledRun): ControlledRun {
  const running = run.steps.find((step) => step.status === "running")
  if (running) {
    const next = work(run, running)
    const steps = run.steps.map((step) => (step === running ? next : step))
    if (next.status === "failed") return { ...run, steps, state: "failed" }
    return { ...run, steps, state: run.state === "pausing" && next.status === "done" ? "paused" : run.state }
  }
  const waiting = run.steps.find((step) => step.status === "waiting")
  if (!waiting) return { ...run, state: "done" }
  if (run.state === "pausing") return { ...run, state: "paused" }
  return { ...run, steps: run.steps.map((step) => (step === waiting ? { ...step, status: "running" } : step)) }
}

type RunControlsDemoProps = {
  run: ControlledRun
  onRunChange: Dispatch<SetStateAction<ControlledRun>>
  className?: string
}

/** Plays a run like a real agent would, while this screen is open. Swap this for your own server. */
export function RunControlsDemo({ run, onRunChange: setRun, className }: RunControlsDemoProps) {
  const busy = run.state === "running" || run.state === "pausing"

  useEffect(() => {
    if (!busy) return
    const running = run.steps.find((step) => step.status === "running")
    const timer = setTimeout(() => setRun(tick), !running ? 250 : running.id === "email" ? 180 : 1600)
    return () => clearTimeout(timer)
  }, [run, busy, setRun])

  const retry = async ({ fromStepId, leaveOut }: RetryRequest) => {
    await wait(500)
    setRun((now) => ({
      state: "running",
      steps: applyRetry(now.steps, fromStepId),
      attempt: now.attempt + 1,
      leaveOut: [...now.leaveOut, ...leaveOut],
    }))
  }

  return (
    <div className={className}>
      <div className="mb-1.5 text-xs text-muted-foreground">Carrier notice</div>
      <p className="mb-6.5 w-fit max-w-[88%] rounded-2xl rounded-bl-md bg-muted px-4 py-2.5 text-sm/5.5">
        Hamburg depot closed. All parcels move to 29 December.
      </p>
      <RunControls
        state={run.state}
        steps={run.steps}
        onPause={async () => {
          await wait(200)
          setRun((now) => (now.state === "running" ? { ...now, state: "pausing" } : now))
        }}
        onResume={async () => {
          await wait(300)
          setRun((now) => (now.state === "paused" ? { ...now, state: "running" } : now))
        }}
        onStop={async () => {
          await wait(500)
          setRun((now) =>
            now.state === "done" || now.state === "failed"
              ? now
              : {
                  ...now,
                  state: "stopped",
                  steps: now.steps.map((step) => (step.status === "running" ? { ...step, status: "interrupted" } : step)),
                }
          )
        }}
        onRetry={retry}
      />
      {(run.state === "done" || run.state === "failed" || run.state === "stopped") && (
        <button
          type="button"
          onClick={() => setRun(startControlledRun)}
          className="mt-4 ml-1.5 flex h-8 items-center gap-1.5 rounded-lg px-3 text-[0.8125rem] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <RotateCcw aria-hidden className="size-3.5" /> Start the demo over
        </button>
      )}
    </div>
  )
}
