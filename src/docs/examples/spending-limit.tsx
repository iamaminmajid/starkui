// docs: working | Spending limit
import { useState } from "react"

import { SpendingLimit, type SpendingState } from "@/registry/default/components/spending-limit"
import type { StepCost } from "@/registry/default/lib/spending-limit"

const costs: StepCost[] = [
  { id: "1", label: "Read the price lists", status: "done", cost: 1.31, maxCost: 1.5 },
  { id: "2", label: "Read the reviews", status: "waiting", maxCost: 0.8 },
  { id: "3", label: "Write the comparison", status: "waiting", maxCost: 0.4 },
]

export default function Example() {
  const [limit, setLimit] = useState(2)
  const [state, setState] = useState<SpendingState>("running")

  return (
    <SpendingLimit
      limit={limit}
      maxLimit={10}
      state={state}
      costs={costs}
      onLimitChange={setLimit}
      onStop={() => setState("stopped")}
    />
  )
}
