// docs: together | Collision warning
import { useState } from "react"

import { CollisionWarning } from "@/registry/default/components/collision-warning"
import type { Collision, CollisionProgress } from "@/registry/default/lib/agent-collision"

const collision: Collision = {
  thing: "Price of the oak storage set",
  now: "€129.00",
  changes: [
    {
      id: "sale",
      agent: "Winter sale",
      action: "Set the price to €99.00",
      held: true,
      ifFirst: { value: "€99.00", end: "€109.00" },
    },
    {
      id: "supplier",
      agent: "Supplier prices",
      action: "Raise the price by €10.00",
      held: true,
      unchecked: "when the increase starts.",
      ifFirst: { value: "€139.00", end: "€99.00", lost: true },
    },
  ],
}

export default function Example() {
  const [progress, setProgress] = useState<CollisionProgress>()

  return (
    <CollisionWarning
      collision={collision}
      progress={progress}
      onDecide={({ firstId, skipSecond }) => {
        // Your server lets the agents go in this order, then reads the value back after each one.
        const first = collision.changes.find((change) => change.id === firstId)!
        const second = collision.changes.find((change) => change.id !== firstId)!
        setProgress({
          [first.id]: { status: "done", value: first.ifFirst?.value },
          ...(!skipSecond && { [second.id]: { status: "done", value: first.ifFirst?.end } }),
        })
      }}
    />
  )
}
