// docs: approving | Record changes
import { useState } from "react"

import { RecordChanges } from "@/registry/default/components/record-changes"
import type { RecordDecisions } from "@/registry/default/lib/record-changes"

export default function Example() {
  const [decisions, setDecisions] = useState<RecordDecisions>({})

  return (
    <RecordChanges
      title="Customer records"
      records={[
        {
          id: "c-1042",
          title: "Halden Logistics",
          detail: "Customer since 2021",
          changes: [
            { id: "1", field: "city", label: "City", before: "Hamburg", after: "Bremen", reason: "Email from Anke, Monday" },
            {
              id: "2",
              field: "vat",
              label: "VAT number",
              before: "DE 337",
              after: "DE 373",
              unchecked: "The EU service did not answer.",
            },
          ],
        },
        {
          id: "c-1077",
          title: "Alder Studio",
          changes: [{ id: "3", field: "seats", label: "Seats", before: 4, after: 5, reason: "Order #3318" }],
        },
      ]}
      decisions={decisions}
      onDecisionsChange={setDecisions}
    />
  )
}
