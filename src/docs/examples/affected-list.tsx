// docs: approving | Who is affected
import { useState } from "react"

import { AffectedList } from "@/registry/default/components/affected-list"
import type { AffectedDecisions, AffectedGroup } from "@/registry/default/lib/affected"

const groups: AffectedGroup[] = [
  {
    id: "customers",
    label: "Customers",
    effect: "Pay €2 more per seat from 1 February",
    items: [
      { id: "c-1", name: "Alder Studio", detail: "5 seats", effect: "+€10 a month" },
      { id: "c-2", name: "Osterby Schools", detail: "40 seats", unusual: "Their contract fixes the price until June." },
      { id: "c-3", name: "Quill Archive", detail: "3 seats", unchecked: "The contract did not open." },
    ],
  },
  { id: "resellers", label: "Customers of resellers", effect: "May pay more too", items: [], total: null },
]

export default function Example() {
  const [decisions, setDecisions] = useState<AffectedDecisions>({})

  return (
    <AffectedList
      groups={groups}
      checks={[{ label: "fixed prices" }, { label: "Recent complaints", unchecked: "the inbox did not answer." }]}
      decisions={decisions}
      onDecisionsChange={setDecisions}
    />
  )
}
