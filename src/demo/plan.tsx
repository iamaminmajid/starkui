import { useEffect, useRef, useState } from "react"

import { AgentSteps, type AgentStep } from "@/registry/default/components/agent-steps"
import { ApprovalBar } from "@/registry/default/components/approval-bar"
import { PlanReview } from "@/registry/default/components/plan-review"
import { StreamingAnswer } from "@/registry/default/components/streaming-answer"
import {
  blockedSteps,
  finalPlan,
  noEdits,
  planCounts,
  type FinalStep,
  type PlanEdits,
  type PlanStep,
} from "@/registry/default/lib/plan-review"
import { useDemoRun } from "@/demo/use-demo-run"

export const planRun = { id: "plan", title: "Sort out late parcels", detail: "Operations, 2 min ago" }

const look = {
  steps: [
    { id: "1", label: "Read the carrier’s notice", seconds: 6 },
    { id: "2", label: "Counted the late parcels", detail: "38 so far", seconds: 12 },
    { id: "3", label: "Asked the carrier for exact dates", detail: "only an estimate", seconds: 31, failed: true },
  ],
  sources: [],
  answer: "38 parcels are late. I haven’t changed or sent anything yet. This is what I would do:",
}

const steps: PlanStep[] = [
  { id: "list", label: "List everyone whose parcel is late", changes: null },
  {
    id: "skip",
    label: "Leave out people who already got their shipping back",
    changes: null,
    needs: ["list"],
    unchecked: "refunds promised by phone. They aren’t in the system.",
    ifRemoved: "Some people could then be refunded twice.",
  },
  {
    id: "mail",
    label: "Email everyone the new delivery date",
    changes: "Sends 38 emails from the support address.",
    canUndo: false,
    needs: ["list"],
    unchecked: "if 29 December holds. The carrier only gave an estimate.",
  },
  {
    id: "pay",
    label: "Refund the shipping",
    changes: "Pays back €6.90 each, €262.20 at most.",
    canUndo: false,
    asksFirst: true,
    needs: ["skip"],
  },
  { id: "page", label: "Put a notice about delays on the help page", changes: "Everyone who opens the help page sees it.", canUndo: true },
]

export type PlanDemoState = {
  edits: PlanEdits
  started: boolean
  /** Ids of steps that are over, in order. */
  over: string[]
  /** Ids of steps the person said no to when the agent asked. */
  refused: string[]
}
export const planStart: PlanDemoState = { edits: noEdits, started: false, over: [], refused: [] }

/** Started, and not waiting for a person right now. */
export const isPlanWorking = ({ edits, started, over }: PlanDemoState) => started && !finalPlan(steps, edits)[over.length]?.asksFirst

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const seconds: Record<string, number> = { list: 9, skip: 7, mail: 21, pay: 16, page: 5 }

/** Three people already had their shipping back. Without that check, everyone is refunded. */
const refund = (step: FinalStep) => (step.without.includes("skip") ? { people: 38, amount: "€262.20" } : { people: 35, amount: "€241.50" })

function result(step: FinalStep) {
  if (step.changed) return "in your words"
  if (step.id === "pay") return `${refund(step).amount} to ${refund(step).people} people`
  return { list: "38 people", skip: "3 left out", mail: "38 sent", page: "online" }[step.id]
}

/** What nobody could check, for the steps that really ran. */
function leftOpen(ran: FinalStep[]) {
  return ran.flatMap((step) => [
    ...(step.changed ? [`What “${step.label}” really changed. This demo has no real agent behind it.`] : []),
    ...(!step.changed && step.id === "mail" ? ["If the parcels really arrive on 29 December."] : []),
    ...(!step.changed && step.id === "skip" ? ["If someone was promised a refund by phone."] : []),
    ...(!step.changed && step.id === "pay" && step.without.includes("skip") ? ["If someone was refunded twice."] : []),
  ])
}

export type PlanDemoProps = {
  /** Shows the plan right away, for a run the person has already seen. */
  instant?: boolean
  state: PlanDemoState
  onStateChange: (change: Partial<PlanDemoState>) => void
  outcome?: "done" | "rejected"
  onOutcome: (outcome: "done" | "rejected") => void
}

/** The agent has only looked around so far. Nothing happens before the person starts the plan. */
export function PlanDemo({ instant = false, state, onStateChange, outcome, onOutcome }: PlanDemoProps) {
  const { edits, started, over, refused } = state
  const looking = useDemoRun(look, instant)
  const [count, setCount] = useState(instant ? steps.length : 0)
  const [planning, setPlanning] = useState(!instant)
  const [starting, setStarting] = useState(false)
  const progress = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (looking.phase !== "ready" || !planning) return
    const timer = setTimeout(() => (count < steps.length ? setCount(count + 1) : setPlanning(false)), 480)
    return () => clearTimeout(timer)
  }, [looking.phase, planning, count])

  const plan = finalPlan(steps, edits)
  const blocked = blockedSteps(steps, edits).length
  const { permanent, unclear } = planCounts(plan)
  const current = started ? plan[over.length] : undefined
  const finished = started && !current
  // Saying yes runs the step inside the approval bar, so only the other steps run by themselves.
  const asking = current?.asksFirst ? current : undefined

  const latest = useRef({ onStateChange, onOutcome })
  useEffect(() => {
    latest.current = { onStateChange, onOutcome }
  })

  useEffect(() => {
    if (!current || asking) return
    const timer = setTimeout(() => latest.current.onStateChange({ over: [...over, current.id] }), 1300)
    return () => clearTimeout(timer)
  }, [current?.id, asking, over])

  useEffect(() => {
    if (finished && !outcome) latest.current.onOutcome("done")
  }, [finished, outcome])

  useEffect(() => {
    if (started) progress.current?.scrollIntoView({ block: "nearest", behavior: "smooth" })
  }, [started, finished, over.length])

  const shown: AgentStep[] = plan
    .slice(0, over.length + (current && !asking ? 1 : 0))
    .map((step, index) =>
      index >= over.length
        ? { id: step.id, label: step.label, status: "running" }
        : refused.includes(step.id)
          ? { id: step.id, label: step.label, detail: "skipped, you said no", status: "done" }
          : { id: step.id, label: step.label, detail: result(step), seconds: seconds[step.id], status: "done" }
    )

  const ran = plan.filter((step) => !refused.includes(step.id))
  const open = leftOpen(ran)
  const skipped = steps.length - ran.length
  const ending = [
    `${ran.length} of ${steps.length} steps are done.${skipped > 0 ? ` ${skipped === 1 ? "One" : skipped} did not run, because you said so.` : ""}`,
    open.length > 0 && `I could not check:\n\n${open.map((line) => `- ${line}`).join("\n")}`,
  ]
    .filter(Boolean)
    .join("\n\n")

  const askTitle = asking && !asking.changed && asking.id === "pay" ? `Refund ${refund(asking).amount}` : asking?.label

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 px-4 pt-7 pb-5 md:overflow-auto md:px-6">
        <div className="relative mx-auto max-w-155">
          <div className="mb-1.5 text-xs text-muted-foreground">Jonas in the warehouse</div>
          <p className="mb-6.5 w-fit max-w-[88%] rounded-2xl rounded-bl-md bg-muted px-4 py-2.5 text-sm/5.5">
            The carrier is running late. Can you tell everyone who is waiting and give them their shipping back?
          </p>
          <AgentSteps steps={looking.steps} working={looking.phase === "working"} className="mb-4.5" />
          <StreamingAnswer text={looking.text} streaming={looking.phase !== "ready"} />
          {looking.phase === "ready" && (
            <PlanReview
              title="Tell customers about late parcels and refund the shipping"
              goal="I understood “everyone who is waiting” as people whose parcel is already late, not everyone with an open order."
              steps={steps.slice(0, count)}
              edits={edits}
              onEditsChange={(next) => onStateChange({ edits: next })}
              planning={planning}
              locked={starting || started || outcome === "rejected"}
              className="mt-5"
            />
          )}
          {started && (
            <div ref={progress} className="mt-6 scroll-mb-5 max-md:scroll-mb-48">
              <AgentSteps steps={shown} working={!finished} workingLabel={asking ? "Waiting for you" : "Working"} />
              {finished && <StreamingAnswer text={ending} streaming={false} className="mt-4.5" />}
            </div>
          )}
        </div>
      </div>
      {!planning && (!started || asking) && (
        <div className="px-2.5 pb-3 max-md:sticky max-md:bottom-0 md:px-6 md:pb-5">
          {!started ? (
            <ApprovalBar
              key="start"
              title={plan.length === 0 ? "Nothing left to do" : `Start with ${plan.length} ${plan.length === 1 ? "step" : "steps"}`}
              description={
                blocked > 0
                  ? `Decide about ${blocked} ${blocked === 1 ? "step" : "steps"} first.`
                  : plan.length === 0
                    ? "Put a step back, or reject the plan."
                    : [
                        permanent > 0 && `${permanent} can’t be undone.`,
                        unclear > 0 && `${unclear} unclear, because you changed the text.`,
                      ]
                        .filter(Boolean)
                        .join(" ") || "Nothing has happened yet."
              }
              approveLabel="Start"
              disabled={blocked > 0 || plan.length === 0}
              rejectedText="The agent didn’t start. Nothing was changed."
              defaultStatus={outcome === "rejected" ? "rejected" : "waiting"}
              shortcut
              onApprove={() => {}}
              onReject={() => onOutcome("rejected")}
              onStatusChange={(status) => {
                setStarting(status !== "waiting")
                if (status === "done") onStateChange({ started: true })
              }}
              className="mx-auto max-w-161"
            />
          ) : (
            asking && (
              <ApprovalBar
                key={asking.id}
                title={askTitle!}
                description={
                  asking.changed
                    ? "You changed this step."
                    : asking.id === "pay"
                      ? `€6.90 each to ${refund(asking).people} people. Can’t be undone.`
                      : asking.canUndo === false ? `${asking.changes} Can’t be undone.` : asking.changes
                }
                warning={asking.id === "pay" && asking.without.includes("skip") ? "Some people may already have their money back." : undefined}
                approveLabel="Continue"
                rejectedText="This step is skipped."
                shortcut
                onApprove={() => wait(1000)}
                onReject={() => onStateChange({ refused: [...refused, asking.id], over: [...over, asking.id] })}
                onStatusChange={(status) => status === "done" && onStateChange({ over: [...over, asking.id] })}
                className="mx-auto max-w-161"
              />
            )
          )}
        </div>
      )}
    </main>
  )
}
