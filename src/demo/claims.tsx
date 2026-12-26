import { useEffect, useState } from "react"
import { BookOpen, Mail, ScrollText, Truck } from "lucide-react"

import { AgentSteps, type AgentStep } from "@/registry/default/components/agent-steps"
import { ApprovalBar } from "@/registry/default/components/approval-bar"
import { ClaimCheck } from "@/registry/default/components/claim-check"
import { SourceList, SourcesProvider, type Source } from "@/registry/default/components/sources"
import { readClaims, type CheckedText, type Claim } from "@/registry/default/lib/claims"

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export const claimsRun = { id: "claims", title: "Write a help page", detail: "Support, 18 min ago" }

const steps: (AgentStep & { status: "done" | "failed" })[] = [
  { id: "1", label: "Read the refund policy", detail: "section 3", seconds: 9, status: "done" },
  { id: "2", label: "Read the carrier’s terms", seconds: 12, status: "done" },
  { id: "3", label: "Asked finance how long refunds take", detail: "no answer yet", seconds: 31, status: "failed" },
  { id: "4", label: "Wrote the page", seconds: 24, status: "done" },
]

const text = `## If your order arrives damaged

You get the full price back, including shipping. [[policy]] Tell us within **30 days** of delivery and add a photo of the damage. [[policy]]

You don’t have to send the broken item back. [[policy]] We never ask for the original box.

### What happens next

- We answer every email within one working day. [[promise]]
- The money goes back to the card you paid with. [[policy]]
- It arrives within 5 working days. [[finance]]

### Parcels that were left outside

| Left with | Who is responsible |
|---|---|
| A neighbor | The carrier |
| At your door, as you asked | You |

The carrier decides on these cases within 3 weeks. [[carrier]]

If anything is unclear, just write to us.`

/** Full texts, so every quote from the checker is looked up. */
const sourceTexts = {
  policy:
    "3. Damaged goods are refunded in full, including shipping, if reported within 14 days of delivery. The customer sends a photo of the damage. Damaged goods do not have to be returned. Refunds go to the original means of payment.",
  promise: "1. We answer every email within one working day.",
  carrier:
    "7. The carrier is liable for parcels handed to a neighbor. If the recipient asked for the parcel to be left at the door, the risk passes to the recipient. Claims are decided within 30 days.",
}

const sources: Source[] = [
  { id: "policy", title: "Refund policy", meta: "Section 3", icon: <ScrollText />, excerpt: <>Refunded in full, including shipping, if <strong>reported within 14 days</strong> of delivery.</> },
  { id: "promise", title: "Service promise", meta: "Section 1", icon: <BookOpen />, excerpt: <>We answer every email <strong>within one working day</strong>.</> },
  { id: "carrier", title: "Carrier terms", meta: "Section 7", icon: <Truck />, excerpt: <>Liable for parcels <strong>handed to a neighbor</strong>, not for parcels left at the door on request.</> },
  { id: "finance", title: "Finance team", icon: <Mail />, checked: false, excerpt: <><strong>No answer yet.</strong> Priya in finance knows how long refunds take.</> },
]

const claims: Claim[] = [
  { id: "full", text: "You get the full price back, including shipping.", verdict: "supported", evidence: [{ sourceId: "policy", quote: "refunded in full, including shipping" }] },
  {
    id: "days",
    text: "Tell us within 30 days of delivery and add a photo of the damage.",
    verdict: "contradicted",
    evidence: [{ sourceId: "policy", quote: "if reported within 14 days of delivery" }],
    correction: { from: "30 days", to: "14 days" },
  },
  { id: "return", text: "You don’t have to send the broken item back.", verdict: "supported", evidence: [{ sourceId: "policy", quote: "Damaged goods do not have to be returned." }] },
  { id: "answer", text: "We answer every email within one working day.", verdict: "supported", evidence: [{ sourceId: "promise", quote: "We answer every email within one working day." }] },
  { id: "card", text: "The money goes back to the card you paid with.", verdict: "supported", evidence: [{ sourceId: "policy", quote: "Refunds go to the original means of payment." }] },
  { id: "arrives", text: "It arrives within 5 working days.", verdict: "unchecked", note: "Finance has not answered, and the policy gives no time.", evidence: [{ sourceId: "finance" }] },
  { id: "neighbor", text: "| A neighbor | The carrier |", verdict: "supported", evidence: [{ sourceId: "carrier", quote: "The carrier is liable for parcels handed to a neighbor." }] },
  { id: "door", text: "| At your door, as you asked | You |", verdict: "supported", evidence: [{ sourceId: "carrier", quote: "the risk passes to the recipient" }] },
  // The checker made this quote up. The component looks it up in the carrier's terms and doesn't find it.
  { id: "weeks", text: "The carrier decides on these cases within 3 weeks.", verdict: "supported", evidence: [{ sourceId: "carrier", quote: "Claims are decided within 3 weeks." }] },
  { id: "bye", text: "If anything is unclear, just write to us.", verdict: "no-claim" },
]

type Phase = "working" | "writing" | "checking" | "ready"

export type ClaimsDemoProps = {
  /** Skips the agent's work and shows the checked page right away. */
  instant?: boolean
  /** The page with what the person decided so far. */
  value?: CheckedText
  onChange?: (value: CheckedText) => void
  outcome?: "done" | "rejected"
  onOutcome?: (outcome: "done" | "rejected") => void
}

export function ClaimsDemo({ instant = false, value, onChange, outcome, onOutcome }: ClaimsDemoProps) {
  const [phase, setPhase] = useState<Phase>(instant ? "ready" : "working")
  const [shown, setShown] = useState<AgentStep[]>(instant ? steps : [])
  const [length, setLength] = useState(instant ? text.length : 0)
  const [found, setFound] = useState(instant ? claims.length : 0)
  const [locked, setLocked] = useState(outcome !== undefined)

  useEffect(() => {
    if (instant) return
    let stopped = false
    const play = async () => {
      for (let i = 0; i < steps.length; i++) {
        const step = steps[i]!
        setShown([...steps.slice(0, i), { ...step, status: "running" }])
        await wait(step.status === "failed" ? 1100 : 620)
        if (stopped) return
        setShown(steps.slice(0, i + 1))
      }
      setPhase("writing")
      for (let end = 0; end < text.length; end += 9) {
        setLength(end)
        await wait(24)
        if (stopped) return
      }
      setLength(text.length)
      setPhase("checking")
      for (let i = 1; i <= claims.length; i++) {
        await wait(380)
        if (stopped) return
        setFound(i)
      }
      await wait(500)
      if (!stopped) setPhase("ready")
    }
    void play()
    return () => {
      stopped = true
    }
  }, [instant])

  const current = (phase === "ready" && value) || { text: text.slice(0, length), claims: claims.slice(0, found) }
  const left = phase === "ready" ? readClaims(current, { sources, sourceTexts }).open.length : 0

  return (
    <SourcesProvider sources={sources}>
      <div className="min-h-0 flex-1 lg:grid lg:grid-cols-[minmax(0,1fr)_19.75rem]">
        <main className="flex min-h-0 flex-col">
          <div className="flex-1 overflow-auto px-4 pt-7 pb-5 md:px-6">
            <div className="mx-auto max-w-155">
              <div className="mb-1.5 text-xs text-muted-foreground">Lea Brandt</div>
              <p className="mb-6.5 w-fit max-w-[88%] rounded-2xl rounded-bl-md bg-muted px-4 py-2.5 text-sm/5.5">
                Please write a help page about damaged orders. It goes on our website.
              </p>
              <AgentSteps steps={shown} working={phase === "working"} className="mb-6" />
              <ClaimCheck
                {...current}
                streaming={phase === "writing"}
                checking={phase === "checking"}
                sourceTexts={sourceTexts}
                person="you"
                onChange={locked ? undefined : onChange}
              />
            </div>
          </div>
          {phase === "ready" && (
            <div className="px-2.5 pb-3 md:px-6 md:pb-5">
              <ApprovalBar
                title="Publish the help page"
                description="Everyone can read it right away."
                warning={left > 0 ? `${left} ${left === 1 ? "claim is" : "claims are"} still contradicted or not checked.` : undefined}
                approveLabel="Publish"
                runningTitle="Publishing"
                doneTitle="Help page published"
                rejectedText="The page was not published."
                shortcut
                disabled={left > 0}
                defaultStatus={outcome}
                onApprove={() => wait(1200)}
                onReject={() => onOutcome?.("rejected")}
                onStatusChange={(status) => {
                  setLocked(status !== "waiting")
                  if (status === "done") onOutcome?.("done")
                }}
                className="mx-auto max-w-161"
              />
            </div>
          )}
        </main>
        <aside aria-label="Sources" className="overflow-auto border-t px-3.5 py-5 lg:border-t-0 lg:border-l">
          <h2 className="mb-2.5 px-2.5 text-[0.8125rem] font-semibold">Sources</h2>
          <SourceList />
        </aside>
      </div>
    </SourcesProvider>
  )
}
