// docs: approving | Plan review
import { useState } from "react"

import { ApprovalBar, type ApprovalStatus } from "@/registry/default/components/approval-bar"
import { PlanReview } from "@/registry/default/components/plan-review"
import { canStart, noEdits, type PlanStep } from "@/registry/default/lib/plan-review"

const steps: PlanStep[] = [
  { id: "list", label: "List the late parcels", changes: null },
  {
    id: "skip",
    label: "Leave out people already refunded",
    changes: null,
    needs: ["list"],
    unchecked: "refunds promised by phone.",
    ifRemoved: "Some people could then be refunded twice.",
  },
  {
    id: "pay",
    label: "Refund the shipping",
    changes: "Pays back €6.90 each.",
    canUndo: false,
    asksFirst: true,
    needs: ["skip"],
  },
]

/** Stands in for a request to your server. Send only `edits`, and build the plan there. */
const start = () => new Promise((resolve) => setTimeout(resolve, 900))

export default function Example() {
  const [edits, setEdits] = useState(noEdits)
  const [status, setStatus] = useState<ApprovalStatus>("waiting")

  return (
    <div className="space-y-5">
      <PlanReview
        title="Refund the shipping for late parcels"
        goal="I understood “late” as past the promised date."
        steps={steps}
        edits={edits}
        onEditsChange={setEdits}
        locked={status !== "waiting"}
      />
      <ApprovalBar
        title="Start the plan"
        approveLabel="Start"
        disabled={!canStart(steps, edits)}
        onStatusChange={setStatus}
        onApprove={start}
      />
    </div>
  )
}
