// docs: working | Tool calls
import { useState } from "react"

import { ToolCall } from "@/registry/default/components/tool-call"

export default function Example() {
  const [checkedBy, setCheckedBy] = useState<string>()

  return (
    <ToolCall
      defaultOpen
      call={{
        id: "refund",
        title: "Refund €84.00",
        tool: "payments.refund",
        status: "done",
        seconds: 2,
        input: { payment_id: "pay_7Qd21", amount: 8400 },
        output: { status: "succeeded" },
        // No `confirmed`: the agent only trusted the answer, so this shows as not checked.
        effect: { type: "changed", changes: [{ label: "Payment status", before: "Paid", after: "Refunded" }] },
        checkedBy,
      }}
      labels={{ amount: "Amount in cents" }}
      onCheckedChange={(checked) => setCheckedBy(checked ? "Lea Brandt" : undefined)}
    />
  )
}
