import { useState } from "react"
import { FileText, MessagesSquare, Users } from "lucide-react"

import { AffectedList } from "@/registry/default/components/affected-list"
import { AgentSteps } from "@/registry/default/components/agent-steps"
import { ApprovalBar, type ApprovalStatus } from "@/registry/default/components/approval-bar"
import { SourceList, SourcesProvider } from "@/registry/default/components/sources"
import { StreamingAnswer } from "@/registry/default/components/streaming-answer"
import {
  affectedIds,
  countAffected,
  stateOf,
  type AffectedCheck,
  type AffectedDecisions,
  type AffectedGroup,
  type AffectedItem,
} from "@/registry/default/lib/affected"
import type { DemoRun } from "@/demo/runs"
import { useDemoRun } from "@/demo/use-demo-run"

/** A run that touches many customers at once. The approval bar depends on who is left out, so it is not in here. */
export const priceRun: Omit<DemoRun, "approval" | "permission"> = {
  id: "team-price",
  title: "Raise the Team price",
  detail: "Billing, 3 hr ago",
  from: "Lena, 3 hr ago",
  message: "Raise the Team plan by €2 per seat from 1 February, and email everyone who pays for it.",
  steps: [
    { id: "1", label: "Found who pays for the Team plan", detail: "186 customers", seconds: 9, source: "customers" },
    { id: "2", label: "Read their contracts", detail: "183 of 186", seconds: 64, failed: true, source: "contracts" },
    { id: "3", label: "Looked for price complaints", detail: "the support inbox did not answer", seconds: 30, failed: true, source: "support" },
  ],
  answer:
    "The new price would reach 186 customers. [[customers]] Nothing has changed yet, and no email has gone out.\n\nSome of them are not like the rest, so I put them first. Three contracts would not open. [[contracts]] I also don’t know who complained about the price lately. [[support]]",
  sources: [
    { id: "customers", title: "Customers", meta: "Team plan", icon: <Users />, excerpt: <><strong>186 customers</strong> pay for the Team plan today.</> },
    { id: "contracts", title: "Contracts", meta: "183 of 186", icon: <FileText />, checked: false, excerpt: <><strong>3 files did not open.</strong> They may promise a fixed price.</> },
    { id: "support", title: "Support inbox", icon: <MessagesSquare />, checked: false, excerpt: <><strong>No answer after 3 tries.</strong></> },
  ],
}

const first = ["Alder", "Birk", "Corvin", "Dahl", "Elmet", "Fenn", "Garrow", "Hollis", "Isen", "Juniper", "Keld", "Lomas", "Marlow", "Norrin", "Orrel", "Pell"]
const second = ["Studio", "Dental", "Bikes", "Foods", "Legal", "Travel", "Print", "Homes", "Labs", "Freight", "Energy", "Books"]

const usual: AffectedItem[] = Array.from({ length: 178 }, (_, index) => {
  const seats = 2 + ((index * 7) % 11)
  return {
    id: `c-${2000 + index}`,
    name: `${first[index % 16]} ${second[(index + Math.floor(index / 16)) % 12]}`,
    detail: `${seats} seats`,
    effect: `+€${seats * 2} a month`,
  }
})

const fixed = "Their contract fixes the price until June."
const unread = "The contract did not open, so it may fix the price."

const groups: AffectedGroup[] = [
  {
    id: "customers",
    label: "Customers",
    effect: "Pay €2 more per seat from 1 February, and get an email today",
    items: [
      { id: "c-1310", name: "Brightwater Clinics", detail: "240 seats", effect: "+€480 a month", unusual: "Far bigger than the rest. Nobody else has more than 12 seats." },
      { id: "c-1127", name: "Osterby Schools", detail: "9 seats", effect: "+€18 a month", unusual: fixed },
      { id: "c-1254", name: "Tamsin & Roe", detail: "4 seats", effect: "+€8 a month", unusual: fixed },
      { id: "c-1402", name: "Kestrel Yoga", detail: "3 seats", effect: "+€6 a month", unusual: "Already canceled. Their plan ends on 31 January." },
      { id: "c-1511", name: "Halvard Marine", detail: "11 seats", effect: "+€22 a month", unchecked: unread },
      { id: "c-1518", name: "Quill Archive", detail: "5 seats", effect: "+€10 a month", unchecked: unread },
      { id: "c-1533", name: "Verity Labs", detail: "8 seats", effect: "+€16 a month", unchecked: unread },
      ...usual,
      { id: "c-1999", name: "Zeller Ceramics", detail: "6 seats", effect: "+€12 a month" },
    ],
  },
  {
    id: "lists",
    label: "Price lists",
    effect: "Show the new price to everyone who opens them",
    allOrNothing: true,
    items: [
      { id: "l-web", name: "Website" },
      { id: "l-app", name: "In the app" },
      { id: "l-partner", name: "Partner price list", unusual: "Two resellers copy their prices from this list." },
    ],
  },
  {
    id: "resellers",
    label: "Customers of the resellers",
    effect: "May get a higher price too",
    items: [],
    total: null,
  },
]

const checks: AffectedCheck[] = [
  { label: "fixed prices in contracts" },
  { label: "canceled plans" },
  { label: "unusually large bills" },
  { label: "Recent complaints about the price", unchecked: "the support inbox did not answer." },
]

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`

export type AffectedDemoProps = {
  /** Shows the finished run without playing it. */
  instant?: boolean
  outcome?: "done" | "rejected"
  onOutcome?: (outcome: "done" | "rejected") => void
  /** Kept outside, so the decisions are still there after looking at another run. */
  decisions: AffectedDecisions
  onDecisionsChange: (decisions: AffectedDecisions) => void
  onApprove: (ids: string[]) => Promise<unknown>
}

export function AffectedDemo({ instant = false, outcome, onOutcome, decisions, onDecisionsChange, onApprove }: AffectedDemoProps) {
  const { steps, sourceIds, text, phase } = useDemoRun(priceRun as DemoRun, instant)
  const [picked, setPicked] = useState<string | null>()
  const [status, setStatus] = useState<ApprovalStatus>(outcome ?? "waiting")
  const count = countAffected(groups, decisions)
  const customers = groups[0]!.items.filter((item) => stateOf(groups[0]!, item, decisions) === "included").length

  return (
    <SourcesProvider
      sources={priceRun.sources.filter((source) => sourceIds.includes(source.id))}
      activeId={picked === undefined ? (phase === "ready" ? "contracts" : null) : picked}
      onActiveIdChange={setPicked}
    >
      <div className="min-h-0 flex-1 lg:grid lg:grid-cols-[minmax(0,1fr)_19.75rem]">
        <main className="flex min-h-0 flex-col">
          <div className="flex-1 overflow-auto px-4 pt-7 pb-5 md:px-6">
            <div className="mx-auto max-w-170">
              <div className="mb-1.5 text-xs text-muted-foreground">{priceRun.from}</div>
              <p className="mb-6.5 w-fit max-w-[88%] rounded-2xl rounded-bl-md bg-muted px-4 py-2.5 text-sm/5.5">{priceRun.message}</p>
              <AgentSteps steps={steps} working={phase === "working"} className="mb-4.5" />
              <StreamingAnswer text={text} streaming={phase !== "ready"} />
              {phase === "ready" && (
                <AffectedList
                  groups={groups}
                  checks={checks}
                  decisions={decisions}
                  onDecisionsChange={onDecisionsChange}
                  locked={status !== "waiting"}
                  className="mt-6"
                />
              )}
            </div>
          </div>
          {phase === "ready" && (
            <div className="px-2.5 pb-3 md:px-6 md:pb-5">
              <ApprovalBar
                title={count.open > 0 ? "Raise the price" : `Raise the price for ${plural(customers, "customer")}`}
                description={
                  count.open > 0
                    ? `${count.open} still to decide.`
                    : `${count.leftOut > 0 ? `${plural(count.leftOut, "customer")} left out. ` : ""}The emails can’t be taken back.`
                }
                warning={
                  count.open === 0 &&
                  `${count.includedUnchecked > 0 ? `You included ${plural(count.includedUnchecked, "customer")} the agent could not check. ` : ""}Nobody knows how many customers of the resellers will pay more.`
                }
                approveLabel="Raise the price"
                runningTitle="Raising the price"
                doneTitle={`New price set for ${plural(customers, "customer")}`}
                shortcut
                disabled={count.open > 0 || customers === 0}
                defaultStatus={outcome}
                onApprove={() => onApprove(affectedIds(groups, decisions))}
                onReject={() => onOutcome?.("rejected")}
                onStatusChange={(next) => {
                  setStatus(next)
                  if (next === "done") onOutcome?.("done")
                }}
                className="mx-auto max-w-176"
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
