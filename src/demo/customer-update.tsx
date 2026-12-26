import { useState } from "react"
import { FileText, Mail, ScrollText } from "lucide-react"

import { AgentSteps } from "@/registry/default/components/agent-steps"
import { ApprovalBar, type ApprovalStatus } from "@/registry/default/components/approval-bar"
import { RecordChanges, type RecordChange } from "@/registry/default/components/record-changes"
import { SourceList, SourcesProvider } from "@/registry/default/components/sources"
import { StreamingAnswer } from "@/registry/default/components/streaming-answer"
import {
  acceptedChanges,
  countDecisions,
  decide,
  realChanges,
  type AcceptedChange,
  type ChangedRecord,
  type RecordDecisions,
} from "@/registry/default/lib/record-changes"
import type { DemoRun } from "@/demo/runs"
import { useDemoRun } from "@/demo/use-demo-run"

/** A run that wants to change records. The approval bar depends on what the person accepts, so it is not in here. */
export const customerUpdate: Omit<DemoRun, "approval"> = {
  id: "customers",
  title: "Update 3 customers",
  detail: "Billing, 2 hr ago",
  from: "Weekly task, billing inbox",
  message: "Read this week’s emails about billing details and update the customer records.",
  steps: [
    { id: "1", label: "Read the emails", detail: "3 with new details", seconds: 11, source: "emails" },
    { id: "2", label: "Found the customers", detail: "3 of 3", seconds: 6 },
    { id: "3", label: "Read the payment rules", detail: "section 2", seconds: 8, source: "rules" },
    { id: "4", label: "Checked the new VAT number", detail: "the EU service did not answer", seconds: 41, failed: true, source: "vat" },
  ],
  answer:
    "Three customers sent new billing details. [[emails]] I prepared the changes below, and nothing is saved yet.\n\nNordwind asked for 60 days to pay. Our rules allow that from €50,000 a year, and they are above it. [[rules]]\n\nI could not check Halden’s new VAT number. [[vat]]",
  sources: [
    { id: "emails", title: "Emails", meta: "3 this week", icon: <Mail />, excerpt: <>From <strong>Halden Logistics</strong>, <strong>Nordwind Energie</strong> and <strong>Atelier Roux</strong>.</> },
    { id: "rules", title: "Payment rules", meta: "Section 2", icon: <ScrollText />, excerpt: <>60 days are possible for customers with <strong>more than €50,000 a year</strong>.</> },
    { id: "vat", title: "VAT number", icon: <FileText />, checked: false, excerpt: <><strong>The EU service did not answer.</strong> Try again later, or ask Halden for the certificate.</> },
  ],
  permission: { id: "records" },
}

const records: ChangedRecord<RecordChange>[] = [
  {
    id: "c-1042",
    title: "Halden Logistics",
    detail: "Customer 1042",
    changes: [
      { id: "1", field: "address", label: "Address", before: "Lindenweg 14, 20095 Hamburg", after: "Lindenweg 41, 20095 Hamburg", reason: "Email from Anke Vogt, Monday" },
      { id: "2", field: "vat_number", label: "VAT number", before: "DE 811 204 337", after: "DE 811 204 373", reason: "Email from Anke Vogt, Monday", unchecked: "The EU service did not answer after 3 tries." },
    ],
  },
  {
    id: "c-1187",
    title: "Nordwind Energie",
    detail: "Customer 1187",
    changes: [
      { id: "3", field: "payment_days", label: "Time to pay", before: 30, after: 60, reason: "Email from T. Lindqvist, Tuesday" },
      { id: "4", field: "invoice_email", label: "Invoices go to", before: "office@nordwind.example", after: "billing@nordwind.example", current: "finance@nordwind.example", reason: "Email from T. Lindqvist, Tuesday" },
    ],
  },
  {
    id: "c-1203",
    title: "Atelier Roux",
    detail: "Customer 1203",
    changes: [
      { id: "5", field: "order_number", label: "Order number", before: null, after: "PO-7718", reason: "Email from Camille Roux, Wednesday" },
      { id: "6", field: "phone", label: "Phone", before: "+33 1 55 50 12 08", after: null, reason: "“Please remove my phone number.” Camille Roux, Wednesday" },
    ],
  },
]

const formatValue = (value: string | number | boolean, change: RecordChange) =>
  change.field === "payment_days" ? `${value} days` : String(value)

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`

export type CustomerUpdateProps = {
  /** Shows the finished run without playing it. */
  instant?: boolean
  outcome?: "done" | "rejected"
  onOutcome?: (outcome: "done" | "rejected") => void
  /** Kept outside, so the decisions are still there after looking at another run. */
  decisions: RecordDecisions
  onDecisionsChange: (decisions: RecordDecisions) => void
  onSave: (changes: AcceptedChange[]) => Promise<unknown>
}

export function CustomerUpdate({ instant = false, outcome, onOutcome, decisions, onDecisionsChange, onSave }: CustomerUpdateProps) {
  const { steps, sourceIds, text, phase } = useDemoRun(customerUpdate as DemoRun, instant)
  const [picked, setPicked] = useState<string | null>()
  const [status, setStatus] = useState<ApprovalStatus>(outcome ?? "waiting")
  const count = countDecisions(records, decisions)
  const changes = acceptedChanges(records, decisions)
  const what = plural(changes.length, "change")

  return (
    <SourcesProvider
      sources={customerUpdate.sources.filter((source) => sourceIds.includes(source.id))}
      activeId={picked === undefined ? (phase === "ready" ? "vat" : null) : picked}
      onActiveIdChange={setPicked}
    >
      <div className="min-h-0 flex-1 lg:grid lg:grid-cols-[minmax(0,1fr)_19.75rem]">
        <main className="flex min-h-0 flex-col">
          <div className="flex-1 overflow-auto px-4 pt-7 pb-5 md:px-6">
            <div className="mx-auto max-w-170">
              <div className="mb-1.5 text-xs text-muted-foreground">{customerUpdate.from}</div>
              <p className="mb-6.5 w-fit max-w-[88%] rounded-2xl rounded-bl-md bg-muted px-4 py-2.5 text-sm/5.5">{customerUpdate.message}</p>
              <AgentSteps steps={steps} working={phase === "working"} className="mb-4.5" />
              <StreamingAnswer text={text} streaming={phase !== "ready"} />
              {phase === "ready" && (
                <RecordChanges
                  title="Customer records"
                  records={records}
                  decisions={decisions}
                  onDecisionsChange={onDecisionsChange}
                  formatValue={formatValue}
                  locked={status !== "waiting"}
                  className="mt-6"
                />
              )}
            </div>
          </div>
          {phase === "ready" && count.open === 0 && (
            <div className="px-2.5 pb-3 md:px-6 md:pb-5">
              {changes.length > 0 ? (
                <ApprovalBar
                  title={`Save ${what}`}
                  description={count.rejected > 0 ? `${count.rejected} rejected. Those values stay as they are.` : "You accepted every change."}
                  approveLabel="Save"
                  runningTitle={`Saving ${what}`}
                  doneTitle={`${what} saved`}
                  shortcut
                  defaultStatus={outcome}
                  onApprove={() => onSave(changes)}
                  onReject={() => {
                    // The rows should not say "Accepted" when nothing is saved.
                    onDecisionsChange(Object.fromEntries(realChanges(records).map((change) => [change.id, decide(change, false)])))
                    onOutcome?.("rejected")
                  }}
                  onStatusChange={(next) => {
                    setStatus(next)
                    if (next === "done") onOutcome?.("done")
                  }}
                  className="mx-auto max-w-176"
                />
              ) : (
                <div className="mx-auto flex min-h-13 max-w-176 items-center gap-3 px-4.5 text-sm text-muted-foreground">
                  <p role="status" className="mr-auto">You rejected every change. Nothing is saved.</p>
                  {status !== "rejected" && (
                    <button
                      type="button"
                      className="h-9 rounded-lg border px-3.5 font-medium text-foreground transition-colors hover:bg-muted"
                      onClick={() => {
                        setStatus("rejected")
                        onOutcome?.("rejected")
                      }}
                    >
                      Finish
                    </button>
                  )}
                </div>
              )}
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
