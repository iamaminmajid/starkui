import { useEffect, useMemo, useState } from "react"
import { Mail, Package, Truck } from "lucide-react"

import { AgentQuestion, type AgentAnswer, type AgentQuestionOption } from "@/registry/default/components/agent-question"
import { AgentSteps } from "@/registry/default/components/agent-steps"
import { ApprovalBar } from "@/registry/default/components/approval-bar"
import { SourceList, SourcesProvider, SourceTag, type Source } from "@/registry/default/components/sources"
import { StreamingAnswer } from "@/registry/default/components/streaming-answer"
import type { DemoRun } from "@/demo/runs"
import { useDemoRun } from "@/demo/use-demo-run"

type Playable = Pick<DemoRun, "steps" | "sources" | "answer">

export const questionRun = {
  id: "address",
  title: "Send a parcel to Graz",
  detail: "Support, 12 min ago",
}

const from = "Hanna Moser by email"
const message =
  "I’m away from the 28th. Please send my order to my sister Ilse in Graz instead. It’s her birthday present, so it should be there by the 31st."

const start: Playable = {
  steps: [
    { id: "1", label: "Read the email", seconds: 7, source: "email" },
    { id: "2", label: "Found the order", detail: "#20904, €129.00", seconds: 11, source: "order" },
    { id: "3", label: "Looked up delivery times to Graz", seconds: 14, source: "carrier" },
    { id: "4", label: "Asked the depot to hold the parcel", detail: "no answer yet", seconds: 40, failed: true, source: "depot" },
  ],
  answer:
    "Hanna’s parcel left the warehouse this morning, addressed to Vienna. [[order]] It can still get to her sister either on time or for free, but not both. [[carrier]]",
  sources: [
    { id: "email", title: "Email", meta: "Today", icon: <Mail />, excerpt: <>“It should be there <strong>by the 31st</strong>.”</> },
    { id: "order", title: "Order #20904", meta: "Today", icon: <Package />, excerpt: <><strong>Picked up at 07:40.</strong> One storage set, €129.00, to Vienna.</> },
    { id: "carrier", title: "Delivery times", meta: "Austria", icon: <Truck />, excerpt: <>A changed address adds <strong>3 working days</strong>. A new parcel takes 2 and costs €6.90.</> },
    { id: "depot", title: "Depot in Linz", icon: <Package />, checked: false, excerpt: <><strong>No answer yet.</strong> They may not be able to pull the first parcel out.</> },
  ],
}

const options: AgentQuestionOption[] = [
  {
    id: "new",
    label: "Send a second parcel to Graz",
    outcome: "Arrives 30 December. Costs us €6.90.",
    steps: [
      { label: "Send a new storage set to Ilse in Graz" },
      { label: "Ask the depot to return the first parcel" },
      { label: "Tell Hanna the new date" },
    ],
    unchecked: "if the first parcel can still be stopped. If not, both arrive.",
    suggestedBecause: "it is the only way to be there by the 31st.",
  },
  {
    id: "redirect",
    label: "Redirect the parcel",
    outcome: "Arrives 4 January, after the birthday. Free.",
    steps: [{ label: "Change the address to Graz" }, { label: "Tell Hanna it will be late" }],
  },
  {
    id: "cancel",
    label: "Cancel the order",
    outcome: "Hanna gets €129.00 back and buys a present somewhere else.",
    steps: [
      { label: "Ask the depot to return the parcel" },
      { label: "Tell Hanna the order is canceled" },
      { label: "Refund €129.00", asksFirst: true },
    ],
  },
]

type FollowUp = Playable & { refund?: boolean }

const stopParcel = { id: "stop", label: "Asked the depot to return the parcel", detail: "no answer yet", seconds: 31, failed: true, source: "return" }
const stopSource: Source = {
  id: "return",
  title: "Return of the parcel",
  icon: <Package />,
  checked: false,
  excerpt: <><strong>The depot has not confirmed it.</strong> Call them if there is no answer by tomorrow.</>,
}

const followUps: Record<string, FollowUp> = {
  new: {
    steps: [
      { id: "send", label: "Sent a new storage set to Graz", detail: "#20911", seconds: 9, source: "second" },
      stopParcel,
      { id: "tell", label: "Told Hanna the new date", seconds: 6 },
    ],
    answer:
      "The new parcel reaches Ilse on **30 December**. [[second]]\n\nThe first one may still arrive in Vienna, because the depot has not confirmed the return. [[return]]",
    sources: [
      { id: "second", title: "Order #20911", meta: "Now", icon: <Truck />, excerpt: <>To Graz, <strong>arrives 30 December</strong>.</> },
      stopSource,
    ],
  },
  redirect: {
    steps: [
      { id: "change", label: "Changed the address to Graz", seconds: 8, source: "changed" },
      { id: "tell", label: "Told Hanna it will be late", seconds: 6 },
    ],
    answer: "The parcel is on its way to Graz and arrives on **4 January**. Hanna knows that it misses the birthday. [[changed]]",
    sources: [
      { id: "changed", title: "Address change", meta: "Now", icon: <Truck />, excerpt: <>Confirmed by the carrier. <strong>Arrives 4 January.</strong></> },
    ],
  },
  cancel: {
    steps: [stopParcel, { id: "tell", label: "Told Hanna the order is canceled", seconds: 6 }],
    answer: "Hanna knows that the order is canceled. The depot has not confirmed that the parcel is coming back. [[return]]",
    sources: [stopSource],
    refund: true,
  },
}

const ownFollowUp: FollowUp = {
  steps: [{ id: "read", label: "Read your answer", seconds: 3 }],
  answer: "This demo has no real agent behind it, so it stops here. A real one would now come back with a new plan before it changes anything.",
  sources: [],
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

type QuestionViewProps = {
  /** Shows everything at once, for a run the person has already seen. */
  instant: boolean
  answer?: AgentAnswer
  onAnswered: (answer: AgentAnswer) => void
  outcome?: "done" | "rejected"
  onOutcome: (outcome: "done" | "rejected") => void
}

export function QuestionView({ instant, answer, onAnswered, outcome, onOutcome }: QuestionViewProps) {
  const { steps, sourceIds, text, phase } = useDemoRun(start, instant)
  const followUp = answer && (followUps[answer.optionId ?? ""] ?? ownFollowUp)
  const [laterIds, setLaterIds] = useState<string[]>([])
  const [picked, setPicked] = useState<string | null>()

  const sources = useMemo(
    () => [
      ...start.sources.filter((source) => sourceIds.includes(source.id)),
      ...(followUp?.sources.filter((source) => laterIds.includes(source.id)) ?? []),
    ],
    [sourceIds, laterIds, followUp]
  )
  // Open what the agent could not check, unless the person picked something.
  const unchecked = phase === "ready" ? (sources.findLast((source) => source.checked === false)?.id ?? null) : null

  return (
    <SourcesProvider sources={sources} activeId={picked === undefined ? unchecked : picked} onActiveIdChange={setPicked}>
      <div className="min-h-0 flex-1 lg:grid lg:grid-cols-[minmax(0,1fr)_19.75rem]">
        <main className="min-h-0 overflow-auto px-4 pt-7 pb-5 md:px-6">
          <div className="mx-auto max-w-155">
            <div className="mb-1.5 text-xs text-muted-foreground">{from}</div>
            <p className="mb-6.5 w-fit max-w-[88%] rounded-2xl rounded-bl-md bg-muted px-4 py-2.5 text-sm/5.5">{message}</p>
            <AgentSteps steps={steps} working={phase === "working"} className="mb-4.5" />
            <StreamingAnswer text={text} streaming={phase !== "ready"} />
            {phase === "ready" && (
              <AgentQuestion
                question="How should the present get to Graz?"
                reason={
                  <>
                    On time costs extra, and I have no rule for that. <SourceTag sourceId="carrier" />
                  </>
                }
                options={options}
                untilAnswered="Until you answer, the parcel keeps going to Vienna."
                defaultAnswer={answer}
                onAnswer={async (next) => {
                  await wait(700)
                  setPicked(undefined)
                  onAnswered(next)
                }}
                className="mt-6"
              />
            )}
            {followUp && (
              <FollowUpView followUp={followUp} instant={outcome !== undefined} outcome={outcome} onSources={setLaterIds} onOutcome={onOutcome} />
            )}
          </div>
        </main>
        <aside aria-label="Sources" className="overflow-auto border-t px-3.5 py-5 lg:border-t-0 lg:border-l">
          <h2 className="mb-2.5 px-2.5 text-[0.8125rem] font-semibold">Sources</h2>
          <SourceList />
        </aside>
      </div>
    </SourcesProvider>
  )
}

type FollowUpViewProps = Pick<QuestionViewProps, "instant" | "outcome" | "onOutcome"> & {
  followUp: FollowUp
  onSources: (ids: string[]) => void
}

function FollowUpView({ followUp, instant, outcome, onSources, onOutcome }: FollowUpViewProps) {
  // Keeps playing to the end, even though the run counts as handled before that.
  const [skip] = useState(instant)
  const { steps, sourceIds, text, phase } = useDemoRun(followUp, skip)
  const finished = phase === "ready" && !followUp.refund && outcome === undefined

  useEffect(() => onSources(sourceIds), [sourceIds, onSources])
  useEffect(() => {
    if (finished) onOutcome("done")
  }, [finished, onOutcome])

  return (
    <div className="mt-6">
      <AgentSteps steps={steps} working={phase === "working"} className="mb-4.5" />
      <StreamingAnswer text={text} streaming={phase !== "ready"} />
      {phase === "ready" && followUp.refund && (
        <ApprovalBar
          title="Refund €129.00"
          description="To the original card. Can’t be undone."
          warning="Check that the parcel is coming back."
          approveLabel="Refund"
          shortcut
          runningTitle="Refunding €129.00"
          doneTitle="€129.00 refunded"
          rejectedText="The order is still canceled, but Hanna did not get her money back."
          defaultStatus={outcome}
          onApprove={() => wait(1200)}
          onReject={() => onOutcome("rejected")}
          onStatusChange={(status) => status === "done" && onOutcome("done")}
          className="mt-6"
        />
      )}
    </div>
  )
}
