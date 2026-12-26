"use client"

import * as React from "react"
import { Lock, TriangleAlert, Undo2 } from "lucide-react"

import { AgentSteps } from "@/registry/default/components/agent-steps"
import { ApprovalBar, type ApprovalStatus } from "@/registry/default/components/approval-bar"
import {
  effectsOf,
  planRewind,
  type Checkpoint,
  type CheckpointEffect,
  type RewindPlan,
  type RewindRecord,
} from "@/registry/default/lib/checkpoints"
import { cn } from "@/lib/utils"

const small =
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-[transform,background-color,color] active:scale-97 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none [&_svg]:size-3.5 [&_svg]:stroke-[1.75]"

const count = (amount: number, one: string, many = `${one}s`) => `${amount} ${amount === 1 ? one : many}`

const looks = {
  no: { icon: Lock, tag: "Can’t be undone" },
  unknown: { icon: TriangleAlert, tag: "Not known if it can be undone" },
  yes: { icon: Undo2, tag: "Can be put back" },
}

type EffectListProps = {
  title?: string
  effects: CheckpointEffect[]
  /** Which look to use. Without it, each effect shows its own, with a tag. */
  as?: keyof typeof looks
}

function EffectList({ title, effects, as }: EffectListProps) {
  const titleId = React.useId()
  if (effects.length === 0) return null

  return (
    <div className="text-[0.8125rem]/5">
      {title && (
        <h4 id={titleId} className={cn("mb-1.5 font-medium", as === "unknown" ? "text-attention" : "text-muted-foreground")}>
          {title}
        </h4>
      )}
      <ul aria-labelledby={title ? titleId : undefined} aria-label={title ? undefined : "Changed outside the run"} className="space-y-1.5">
        {effects.map((effect) => {
          const kind = as ?? effect.undo
          const { icon: Icon, tag } = looks[kind]
          return (
            <li key={effect.id} className="flex gap-2.5">
              <Icon
                aria-hidden
                className={cn("mt-0.5 size-4 shrink-0 stroke-[1.75]", kind === "unknown" ? "text-attention" : "text-muted-foreground")}
              />
              <div className="min-w-0">
                <span className={cn(as && as !== "yes" && "font-medium")}>{effect.label}</span>{" "}
                {as ? (
                  effect.note && <span className="block text-muted-foreground">{effect.note}</span>
                ) : (
                  <span className={kind === "unknown" ? "text-attention" : "text-muted-foreground"}>{tag}</span>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function Review({ plan, working, onCancel }: { plan: RewindPlan; working: boolean; onCancel?: () => void }) {
  const { stays, unknown, undoes } = plan
  return (
    <div className="rounded-2xl border bg-card text-card-foreground shadow-xs">
      <div className="flex min-h-13 items-center gap-2 border-b py-2 pr-2.5 pl-4.5">
        <div className="mr-auto min-w-0">
          <h3 className="font-semibold">If you rewind</h3>
          <div className="text-xs/4.5 text-muted-foreground">
            {working && "The agent stops. "}
            {count(plan.steps, "step")} dropped.
          </div>
        </div>
        {onCancel && (
          <button type="button" className={cn(small, "text-muted-foreground hover:bg-muted hover:text-foreground")} onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
      <div className="space-y-4 px-4.5 py-4">
        <EffectList title="Stays as it is" effects={stays} as="no" />
        <EffectList title="Not known if it can be undone" effects={unknown} as="unknown" />
        <EffectList title="Gets put back" effects={undoes} as="yes" />
        {stays.length + unknown.length === 0 && (
          <p className="text-[0.8125rem]/5 text-muted-foreground">
            {undoes.length > 0
              ? "Everything the agent recorded can be put back."
              : "The agent recorded no changes outside this run."}
          </p>
        )}
      </div>
    </div>
  )
}

function Record({ record }: { record: RewindRecord }) {
  return (
    <div data-slot="rewind-record" className="mt-2 mb-3 animate-agent-in space-y-3 rounded-xl bg-muted px-4 py-3 motion-reduce:animate-none">
      <p className="text-[0.8125rem]/5">
        <span className="font-medium">Rewound to here{record.time && ` at ${record.time}`}.</span>{" "}
        <span className="text-muted-foreground">
          {count(record.steps, "step")} dropped, {count(record.undone.length, "change")} put back.
        </span>
      </p>
      <EffectList title="Not confirmed. Check these yourself" effects={record.unconfirmed} as="unknown" />
      <EffectList title="Can’t be undone" effects={record.stays} as="no" />
    </div>
  )
}

export type CheckpointsProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** Oldest first. */
  checkpoints: Checkpoint[]
  /** True while the agent is still working. */
  working?: boolean
  /**
   * Runs once the person approved and the countdown ended. Stop the agent, put things back, then pass in the new
   * checkpoints from `applyRewind`. If it rejects, the person can look again and retry.
   */
  onRewind: (plan: RewindPlan) => void | Promise<unknown>
  /** Seconds to stop the rewind after approving. */
  undoSeconds?: number
  /** Hides rewinding, for example for people who may only look. */
  readOnly?: boolean
}

/** Lets a person take a run back to an earlier point, after showing what rewinding can't undo. */
export function Checkpoints({
  checkpoints,
  working = false,
  onRewind,
  undoSeconds,
  readOnly = false,
  className,
  ...props
}: CheckpointsProps) {
  const root = React.useRef<HTMLDivElement>(null)
  const review = React.useRef<HTMLDivElement>(null)
  const triggers = React.useRef<{ [id: string]: HTMLButtonElement | null }>({})
  const [chosenId, setChosenId] = React.useState<string | null>(null)
  const [status, setStatus] = React.useState<ApprovalStatus>("waiting")
  // Once rewinding starts, keep showing what the person approved, even while the run changes underneath.
  const [approved, setApproved] = React.useState<RewindPlan | null>(null)
  const [moved, setMoved] = React.useState(false)
  const [message, setMessage] = React.useState("")

  const plan = approved ?? (chosenId && !readOnly ? planRewind(checkpoints, chosenId) : null)
  const chosenIndex = plan ? checkpoints.findIndex((checkpoint) => checkpoint.id === plan.to.id) : -1
  const running = approved !== null

  // The person approved a certain list. If the agent adds to it, the countdown has to start again.
  const signature = plan ? [plan.to.id, plan.steps, ...[...plan.stays, ...plan.unknown, ...plan.undoes].map((e) => e.id + e.undo)].join("\n") : ""
  const [seen, setSeen] = React.useState(signature)
  if (seen !== signature) {
    setSeen(signature)
    if (status === "countdown" && plan) setMoved(true)
    setStatus("waiting")
  }

  const choose = (id: string | null) => {
    if (id === null && chosenId) triggers.current[chosenId]?.focus()
    setChosenId(id)
    setStatus("waiting")
    setMoved(false)
    setMessage("")
  }

  React.useEffect(() => {
    if (chosenId) review.current?.focus()
  }, [chosenId])

  const rewind = async (approvedPlan: RewindPlan) => {
    setApproved(approvedPlan)
    try {
      await onRewind(approvedPlan)
      root.current?.focus({ preventScroll: true })
      setChosenId(null)
      setMessage(`Rewound to ${approvedPlan.to.label}`)
    } finally {
      setApproved(null)
    }
  }

  return (
    <div ref={root} tabIndex={-1} data-slot="checkpoints" className={cn("relative text-sm outline-none", className)} {...props}>
      <ol>
        {checkpoints.map((checkpoint, index) => {
          const last = index === checkpoints.length - 1
          const chosen = index === chosenIndex
          // Everything after the chosen point is what would be dropped.
          const dropped = chosenIndex >= 0 && index >= chosenIndex
          const canRewind = !readOnly && !(last && checkpoint.steps.length === 0)
          const fade = cn("transition-opacity duration-300 motion-reduce:transition-none", dropped && "opacity-50")
          return (
            <li
              key={checkpoint.id}
              aria-current={last ? "step" : undefined}
              className={cn(
                "relative pb-6 pl-7 last:pb-0",
                "not-last:before:absolute not-last:before:top-7 not-last:before:-bottom-1 not-last:before:left-[7.5px] not-last:before:border-l not-last:before:border-border",
                dropped && "not-last:before:border-dashed not-last:before:border-muted-foreground/50"
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "absolute top-2 left-0 grid size-4 place-items-center rounded-full border bg-background transition-colors",
                  (chosen || (last && chosenIndex < 0)) && "border-foreground"
                )}
              >
                {(chosen || (last && chosenIndex < 0)) && <span className="size-1.5 rounded-full bg-foreground" />}
              </span>
              <div className="flex min-h-8 items-start gap-2">
                <div className={cn("mr-auto min-w-0 py-1.5", !chosen && fade)}>
                  <span className="font-medium">{checkpoint.label}</span>
                  {checkpoint.time && <span className="ml-2 text-xs text-muted-foreground tabular-nums">{checkpoint.time}</span>}
                </div>
                {canRewind && (
                  <button
                    ref={(element) => void (triggers.current[checkpoint.id] = element)}
                    type="button"
                    aria-expanded={chosen}
                    aria-label={`Rewind to “${checkpoint.label}”`}
                    disabled={running}
                    className={cn(small, "text-muted-foreground hover:bg-muted hover:text-foreground", chosen && "bg-muted text-foreground")}
                    onClick={() => choose(chosen ? null : checkpoint.id)}
                  >
                    <Undo2 aria-hidden />
                    <span>
                      Rewind<span className="max-sm:hidden"> to here</span>
                    </span>
                  </button>
                )}
              </div>
              {checkpoint.rewound && <Record record={checkpoint.rewound} />}
              {chosen && plan && (
                <div
                  ref={review}
                  role="group"
                  tabIndex={-1}
                  aria-label={`What rewinding to “${checkpoint.label}” does`}
                  className="mt-2 mb-5 animate-agent-in scroll-my-4 space-y-2.5 outline-none motion-reduce:animate-none"
                >
                  <Review plan={plan} working={working} onCancel={running ? undefined : () => choose(null)} />
                  <ApprovalBar
                    // A new key stops a countdown that was started for another list.
                    key={signature}
                    title={`Rewind to “${checkpoint.label}”`}
                    description={plan.stays.length > 0 ? `${count(plan.stays.length, "thing")} can’t be undone.` : undefined}
                    warning={
                      moved
                        ? "The agent did more in the meantime. Look at the list again."
                        : plan.unknown.length > 0 && `${count(plan.unknown.length, "thing")} may not be undone. Check afterwards.`
                    }
                    approveLabel="Rewind"
                    runningTitle="Rewinding"
                    doneTitle="Rewound"
                    undoSeconds={undoSeconds}
                    onApprove={() => rewind(plan)}
                    onStatusChange={(next) => {
                      setStatus(next)
                      if (next === "countdown") setMoved(false)
                    }}
                  />
                </div>
              )}
              {checkpoint.steps.length > 0 && (
                <div className={cn("space-y-2.5 pt-0.5", fade)}>
                  <AgentSteps steps={checkpoint.steps} working={working && last} />
                  <EffectList effects={checkpoint.steps.flatMap(effectsOf)} />
                </div>
              )}
            </li>
          )
        })}
      </ol>
      <div role="status" className="sr-only">
        {message}
      </div>
    </div>
  )
}
