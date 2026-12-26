// docs: approving | Approval inbox
import { ApprovalInbox } from "@/registry/default/components/approval-inbox"
import type { ApprovalRequest } from "@/registry/default/lib/approval-inbox"

const hours = (count: number) => new Date(Date.now() + count * 60 * 60 * 1000)

const requests: ApprovalRequest[] = [
  {
    id: "r-81",
    title: "Refund €84.00",
    detail: "Support, for Mira Osei",
    approveLabel: "Refund",
    risk: "medium",
    undoable: false,
    unchecked: ["If a replacement is already on its way."],
    reason: "€84 is over the limit of €50.",
    deadline: hours(0.6),
    ifMissed: "The customer waits another day.",
  },
  { id: "r-82", title: "Tag 14 emails as “Delivery”", detail: "Support", risk: "low", undoable: true, unchecked: [] },
  { id: "r-83", title: "Move a call to Thursday", detail: "Sales, with Halden", risk: "low", undoable: true, unchecked: [], deadline: hours(20) },
]

/** Stands in for a request to your server. */
const approve = () => new Promise((resolve) => setTimeout(resolve, 900))

export default function Example() {
  return <ApprovalInbox requests={requests} onApprove={approve} onReject={() => {}} />
}
