// docs: answers | Change of mind
import { ChangeOfMind } from "@/registry/default/components/change-of-mind"

export default function Example() {
  return (
    <ChangeOfMind
      question="Why is the refund missing?"
      answers={[
        { id: "bank", text: "Stuck at the bank" },
        { id: "never", text: "Never sent" },
      ]}
      sources={[
        { id: "email", title: "Customer’s email", meta: "Today", excerpt: "“Still no money after 8 days.”" },
        { id: "payments", title: "Payment list", meta: "December", excerpt: <>No refund for order #20871. <strong>1 attempt failed.</strong></> },
      ]}
      moments={[
        { id: "1", at: "after 5s", answerId: "bank", sureness: "fairly", evidence: [{ sourceId: "email", pointsTo: "bank" }] },
        { id: "2", at: "after 20s", answerId: "never", sureness: "fairly", evidence: [{ sourceId: "payments", pointsTo: "never" }] },
        // Nothing was read before this one, so it shows as not backed up.
        { id: "3", at: "after 30s", answerId: "never", sureness: "sure" },
      ]}
    />
  )
}
