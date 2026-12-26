// docs: approving | Good to know
import { ApprovalBar } from "@/registry/default/components/approval-bar"

/** Stands in for a request to your server. */
const refund = () => new Promise((resolve) => setTimeout(resolve, 1200))

export default function Example() {
  return (
    <ApprovalBar
      title="Refund €84.00"
      description="To Mira Osei. Can’t be undone."
      warning="I could not check if a new lid is already on its way."
      approveLabel="Refund"
      onApprove={refund}
      onReject={() => {}}
    />
  )
}
