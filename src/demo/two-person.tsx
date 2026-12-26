import { useState, type Dispatch, type SetStateAction } from "react"
import { RotateCcw } from "lucide-react"

import { TwoPersonApproval, type TwoPersonAnswer, type TwoPersonApprovalProps } from "@/registry/default/components/two-person-approval"
import { requestVersion, type Person, type PersonDecision, type TwoPersonRequest } from "@/registry/default/lib/two-person-approval"
import { cn } from "@/lib/utils"

// Made-up people and a made-up payment.
const jonas: Person = { id: "jonas", name: "Jonas Keller" }
const lea: Person = { id: "lea", name: "Lea Brandt" }
const priya: Person = { id: "priya", name: "Priya Nair" }
const people = [jonas, lea, priya]

const request: TwoPersonRequest = {
  id: "pay-nordfracht",
  title: "Pay €18,400.00 to Nordfracht",
  approveLabel: "Pay",
  reason: "The bank account is new.",
  undoable: false,
  details: [
    { label: "Amount", value: "€18,400.00" },
    { label: "Invoice", value: "NF-1187, December freight" },
    { label: "Account", before: "DE•• 4410, Hamburg", value: "LT•• 7302, Vilnius" },
  ],
  points: [
    {
      id: "amount",
      text: "The amount matches the 46 deliveries in December.",
      source: { title: "Orders", meta: "1 to 23 December", excerpt: "46 deliveries at €400.00 each. Total €18,400.00." },
    },
    {
      id: "unpaid",
      text: "This invoice was not paid before.",
      source: { title: "Payments", meta: "Today", excerpt: "No payment found for NF-1187." },
    },
    {
      id: "account",
      text: "The new bank account belongs to Nordfracht.",
      source: { title: "Email from Nordfracht", meta: "22 December", excerpt: "The new account is only named in this email. The agent can’t call them to ask.", checked: false },
    },
  ],
  requestedBy: priya,
  approvers: [lea, jonas],
}

export type TwoPersonState = {
  me: string
  request: TwoPersonRequest
  approvals: PersonDecision[]
  rejection?: PersonDecision
  result?: TwoPersonApprovalProps["result"]
}

/** Lea approved, but skipped the one thing the agent could not check. */
export const startTwoPerson = (): TwoPersonState => ({
  me: jonas.id,
  request,
  approvals: [
    {
      person: lea,
      at: new Date(Date.now() - 34 * 60_000).toISOString(),
      version: requestVersion(request),
      checks: { amount: { result: "right", note: "Counted the deliveries in our own list." }, unpaid: { result: "right" } },
      note: "Amount is fine. I didn’t look into the new account.",
    },
  ],
})

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const tool =
  "flex h-8 items-center gap-1.5 rounded-lg px-3 text-[0.8125rem] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"

type TwoPersonDemoProps = { state: TwoPersonState; onStateChange: Dispatch<SetStateAction<TwoPersonState>>; className?: string }

/** Plays the server and all three people. In your app, each person sees this on their own screen. */
export function TwoPersonDemo({ state, onStateChange: setState, className }: TwoPersonDemoProps) {
  const [busy, setBusy] = useState(false)
  const me = people.find((person) => person.id === state.me) ?? jonas
  const decide = ({ version, checks, note }: TwoPersonAnswer): PersonDecision => ({ person: me, at: new Date().toISOString(), version, checks, note })

  const approve = async (answer: TwoPersonAnswer) => {
    setBusy(true)
    await wait(answer.place === "first" ? 500 : 1400)
    setBusy(false)
    setState((now) => ({
      ...now,
      approvals: [...now.approvals, decide(answer)],
      result: answer.place === "second" ? { status: "done", text: "The bank confirmed the payment." } : undefined,
    }))
  }

  const changed = state.request !== request
  const open = !state.rejection && !state.result

  return (
    <div className={className}>
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2">
        <span id="two-person-view" className="text-[0.8125rem] text-muted-foreground">
          See it as
        </span>
        <div role="group" aria-labelledby="two-person-view" className="flex rounded-lg bg-muted p-0.5">
          {people.map((person) => (
            <button
              key={person.id}
              type="button"
              disabled={busy}
              aria-pressed={person.id === me.id}
              onClick={() => setState((now) => ({ ...now, me: person.id }))}
              className={cn(
                "h-7 rounded-md px-2.5 text-[0.8125rem] font-medium text-muted-foreground transition-colors focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50",
                person.id === me.id && "bg-background text-foreground shadow-xs"
              )}
            >
              {person.name.split(" ")[0]}
            </button>
          ))}
        </div>
      </div>
      <TwoPersonApproval
        request={state.request}
        me={me}
        approvals={state.approvals}
        rejection={state.rejection}
        result={state.result}
        onApprove={approve}
        onReject={async (answer) => {
          await wait(400)
          setState((now) => ({ ...now, rejection: decide(answer) }))
        }}
        onWithdraw={async () => {
          await wait(400)
          setState((now) => ({ ...now, approvals: now.approvals.filter(({ person }) => person.id !== me.id) }))
        }}
      />
      <div className="mt-4 flex flex-wrap gap-1">
        {open && !changed && (
          <button
            type="button"
            disabled={busy}
            className={tool}
            onClick={() =>
              setState((now) => ({
                ...now,
                request: {
                  ...request,
                  title: "Pay €19,200.00 to Nordfracht",
                  details: request.details.map((detail) => (detail.label === "Amount" ? { ...detail, value: "€19,200.00" } : detail)),
                  points: request.points.map((point) =>
                    point.id === "amount"
                      ? {
                          ...point,
                          text: "The amount matches the 48 deliveries in December.",
                          source: { title: "Orders", meta: "1 to 24 December", excerpt: "48 deliveries at €400.00 each. Total €19,200.00." },
                        }
                      : point
                  ),
                },
              }))
            }
          >
            Let the agent change the amount
          </button>
        )}
        <button type="button" disabled={busy} className={tool} onClick={() => setState(startTwoPerson())}>
          <RotateCcw aria-hidden className="size-3.5" /> Start the demo over
        </button>
      </div>
    </div>
  )
}
