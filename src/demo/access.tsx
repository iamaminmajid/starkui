import { useEffect, useMemo, useState } from "react"
import { CreditCard, Mail, Package } from "lucide-react"

import { AccessRequest } from "@/registry/default/components/access-request"
import { AgentSteps } from "@/registry/default/components/agent-steps"
import { SourceList, SourcesProvider, SourceTag, type Source } from "@/registry/default/components/sources"
import { StreamingAnswer } from "@/registry/default/components/streaming-answer"
import {
  accessState,
  createGrant,
  isAllowed,
  type AccessEnd,
  type AccessGrant,
  type AccessRequest as AccessRequestData,
  type AccessUse,
} from "@/registry/default/lib/access-request"
import type { DemoRun } from "@/demo/runs"
import { useDemoRun } from "@/demo/use-demo-run"

type Playable = Pick<DemoRun, "steps" | "sources" | "answer">

export const accessRun = {
  id: "access",
  title: "Check Emil’s payments",
  detail: "Support, 9 min ago",
}

const start: Playable = {
  steps: [
    { id: "1", label: "Read the email", seconds: 6, source: "email" },
    { id: "2", label: "Found the order", detail: "#20933, €58.00", seconds: 9, source: "order" },
    { id: "3", label: "Looked for his payments", detail: "no access", seconds: 4, failed: true, source: "payments" },
  ],
  answer:
    "Emil says he paid twice. [[email]] The shop has only one order from him, for **€58.00**. [[order]]\n\nI can’t see payments, so I don’t know yet if he is right. [[payments]]",
  sources: [
    { id: "email", title: "Email", meta: "Today", icon: <Mail />, excerpt: <>“There are <strong>two charges of €58</strong> on my card, but I only ordered once.”</> },
    { id: "order", title: "Order #20933", meta: "Yesterday", icon: <Package />, excerpt: <><strong>One order</strong>, €58.00, paid by card.</> },
    { id: "payments", title: "Payment records", icon: <CreditCard />, checked: false, excerpt: <><strong>Not opened.</strong> The agent has no access to payments.</> },
  ],
}

const request: AccessRequestData = {
  id: "payments-emil",
  title: "Open Emil’s payment records",
  agent: "Support",
  minutes: 60,
  parts: [
    {
      id: "payments",
      label: "See his payments",
      detail: "Amount, date and status",
      kind: "read",
      without: "I can’t tell if he paid twice.",
      unchecked: "if this opens only Emil’s payments. It may open those of every customer.",
    },
    {
      id: "card",
      label: "See which card he used",
      detail: "Bank and last 4 digits",
      kind: "read",
      without: "I can’t tell him which card to look at.",
    },
    {
      id: "cancel",
      label: "Cancel a second charge",
      kind: "change",
      optional: true,
      without: "if there is one, I ask you before it is canceled.",
    },
  ],
}

const ifDenied = "I ask finance to look. That usually takes a day."

const work: { partId: string; label: string }[] = [
  { partId: "payments", label: "Searched for charges of €58.00" },
  { partId: "payments", label: "Opened payment 7741" },
  { partId: "payments", label: "Opened payment 7742" },
  { partId: "card", label: "Looked up the card of both payments" },
]

export type AccessDemoState = { grant?: AccessGrant; denied?: boolean; uses: AccessUse[] }
export const accessStart: AccessDemoState = { uses: [] }

const records: Source = {
  id: "records",
  title: "Payments 7741 and 7742",
  meta: "Now",
  icon: <CreditCard />,
  excerpt: <>7741: €58.00, <strong>paid</strong>. 7742: €58.00, <strong>reserved, not charged</strong>. Ends 29 December.</>,
}
const bank: Source = {
  id: "bank",
  title: "Emil’s bank",
  icon: <CreditCard />,
  checked: false,
  excerpt: <><strong>Not asked.</strong> Some banks take longer to show that a reservation is gone.</>,
}

const partlyRead = <><strong>Only partly read.</strong> The access was closed before the agent was finished.</>

/** What the agent can say depends on what it was allowed to see, and if it got to finish. */
function getFollowUp({ grant, denied }: AccessDemoState): Playable | null {
  if (denied) return { steps: [{ id: "ask", label: "Asked finance to look", seconds: 5 }], sources: [], answer: `I asked finance to check Emil’s payments. **It is still open if he paid twice.** [[payments]]` }
  if (!grant?.ended) return null
  if (grant.ended.reason !== "task") return { steps: [], sources: [], answer: "I had to stop before I was finished. **It is still open if Emil paid twice.** [[payments]]" }
  if (!grant.parts.includes("payments")) return { steps: [], sources: [], answer: "Without his payments I can’t tell if Emil paid twice. **That is still open.** [[payments]]" }
  const card = grant.parts.includes("card") ? "Both are on his Visa card ending in 4410." : "I can’t say on which card, because I was not allowed to see it."
  return {
    steps: [],
    sources: [records, bank],
    answer: `Emil paid **once**. The second €58.00 is only reserved and ends on 29 December. [[records]] ${card}\n\nI could not check when his bank stops showing it. [[bank]]`,
  }
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

type AccessDemoProps = {
  /** Shows everything at once, for a run the person has already seen. */
  instant: boolean
  state: AccessDemoState
  onStateChange: (change: (state: AccessDemoState) => AccessDemoState) => void
  outcome?: "done" | "rejected"
  onOutcome: (outcome: "done" | "rejected") => void
}

export function AccessDemo({ instant, state, onStateChange, outcome, onOutcome }: AccessDemoProps) {
  const { steps, sourceIds, text, phase } = useDemoRun(start, instant)
  const [picked, setPicked] = useState<string | null>()
  const { grant, denied, uses } = state
  const followUp = useMemo(() => getFollowUp({ grant, denied, uses: [] }), [grant, denied])
  const answered = followUp?.sources.includes(records)
  const stoppedEarly = grant?.ended !== undefined && grant.ended.reason !== "task" && uses.length > 0

  // Plays the agent and the server. Every action is checked first, and the access is closed when the work or the time is over.
  useEffect(() => {
    if (!grant || grant.ended) return
    const end = (reason: AccessEnd["reason"]) =>
      onStateChange((all) => ({
        ...all,
        uses: all.uses.map((use) => ({ ...use, running: false })),
        grant: all.grant && !all.grant.ended ? { ...all.grant, ended: { at: new Date().toISOString(), reason } } : all.grant,
      }))
    const todo = work.filter((item) => grant.parts.includes(item.partId))
    const next = todo[uses.length]
    const timer = setTimeout(
      () => {
        if (accessState(grant) !== "active") return end("time")
        if (!next || !isAllowed(grant, next.partId)) return end("task")
        onStateChange((all) => ({
          ...all,
          uses: [
            ...all.uses.map((use) => ({ ...use, running: false })),
            { id: String(all.uses.length), at: new Date().toISOString(), running: true, ...next },
          ],
        }))
      },
      uses.length === 0 ? 1200 : 3500
    )
    return () => clearTimeout(timer)
  }, [grant, uses.length, onStateChange])

  const sources = useMemo(
    () => [
      ...start.sources
        .filter((source) => sourceIds.includes(source.id) && !(answered && source.id === "payments"))
        .map((source) => (source.id === "payments" && stoppedEarly ? { ...source, excerpt: partlyRead } : source)),
      ...(followUp?.sources ?? []),
    ],
    [sourceIds, followUp, answered, stoppedEarly]
  )
  // Open what the agent could not check, unless the person picked something.
  const unchecked = phase === "ready" ? (sources.findLast((source) => source.checked === false)?.id ?? null) : null

  return (
    <SourcesProvider sources={sources} activeId={picked === undefined ? unchecked : picked} onActiveIdChange={setPicked}>
      <div className="min-h-0 flex-1 lg:grid lg:grid-cols-[minmax(0,1fr)_19.75rem]">
        <main className="min-h-0 overflow-auto px-4 pt-7 pb-5 md:px-6">
          <div className="relative mx-auto max-w-155">
            <div className="mb-1.5 text-xs text-muted-foreground">Emil Sand by email</div>
            <p className="mb-6.5 w-fit max-w-[88%] rounded-2xl rounded-bl-md bg-muted px-4 py-2.5 text-sm/5.5">
              There are two charges of €58 on my card, but I only ordered once. Can you check?
            </p>
            <AgentSteps steps={steps} working={phase === "working"} className="mb-4.5" />
            <StreamingAnswer text={text} streaming={phase !== "ready"} />
            {phase === "ready" && (
              <AccessRequest
                request={request}
                reason={
                  <>
                    I need to see if the second charge is real. <SourceTag sourceId="email" />
                  </>
                }
                ifDenied={ifDenied}
                endsWithTask
                grant={grant}
                denied={denied}
                uses={uses}
                onAllow={async (choice) => {
                  await wait(700)
                  onStateChange((all) => ({ ...all, grant: createGrant(request, choice, Date.now(), "you") ?? undefined }))
                }}
                onDeny={async () => {
                  await wait(400)
                  onStateChange((all) => ({ ...all, denied: true }))
                }}
                onTakeBack={async () => {
                  await wait(500)
                  onStateChange((all) => ({
                    ...all,
                    uses: all.uses.map((use) => ({ ...use, running: false })),
                    grant: all.grant && !all.grant.ended ? { ...all.grant, ended: { at: new Date().toISOString(), reason: "person", by: "you" } } : all.grant,
                  }))
                }}
                className="mt-6"
              />
            )}
            {followUp && (
              <FollowUp followUp={followUp} instant={outcome !== undefined} onFinished={() => onOutcome(denied ? "rejected" : "done")} />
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

function FollowUp({ followUp, instant, onFinished }: { followUp: Playable; instant: boolean; onFinished: () => void }) {
  // Keeps playing to the end, even though the run counts as handled before that.
  const [skip] = useState(instant)
  const { steps, text, phase } = useDemoRun(followUp, skip)
  const finished = phase === "ready" && !instant

  useEffect(() => {
    if (finished) onFinished()
  }, [finished, onFinished])

  return (
    <div className="mt-6">
      {steps.length > 0 && <AgentSteps steps={steps} working={phase === "working"} className="mb-4.5" />}
      <StreamingAnswer text={text} streaming={phase !== "ready"} />
    </div>
  )
}
