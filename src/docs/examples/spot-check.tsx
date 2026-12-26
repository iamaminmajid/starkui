// docs: settings | Spot check
import { useState } from "react"

import { SpotCheck } from "@/registry/default/components/spot-check"
import type { SpotChecks } from "@/registry/default/lib/spot-check"

const items = [
  {
    id: "e1",
    title: "Marek Horak",
    input: "The parcel shop says it never got my package.",
    output: "Put it in Delivery",
    evidence: "Delivery is for parcels that are late, lost or on the way.",
  },
  {
    id: "e2",
    title: "Ines Duarte",
    input: "You charged me twice for the same lamp.",
    output: "Put it in Orders",
    evidence: "Payments is for charges, refunds and invoices.",
  },
  {
    id: "e3",
    title: "Tomas Lind",
    input: "Do you also have the shelf in black?",
    output: "Put it in Products",
    evidence: "Products is for questions before buying.",
  },
]

export default function Example() {
  const [checks, setChecks] = useState<SpotChecks>({})

  return (
    <SpotCheck
      items={items}
      total={1240}
      noun={["email", "emails"]}
      limit={0.1}
      checks={checks}
      onChecksChange={setChecks}
    />
  )
}
