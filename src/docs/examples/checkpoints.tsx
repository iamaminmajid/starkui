// docs: history | Checkpoints
import { useState } from "react"

import { Checkpoints } from "@/registry/default/components/checkpoints"
import { applyRewind, type Checkpoint } from "@/registry/default/lib/checkpoints"

const start: Checkpoint[] = [
  {
    id: "start",
    label: "Run started",
    time: "09:02",
    steps: [
      { id: "1", label: "Matched open orders", status: "done", seconds: 12 },
      {
        id: "2",
        label: "Changed the delivery day",
        status: "done",
        seconds: 6,
        effects: [{ id: "day", label: "212 orders moved to 29 December", undo: "yes" }],
      },
    ],
  },
  {
    id: "approved",
    label: "You approved the email",
    time: "09:11",
    steps: [
      {
        id: "3",
        label: "Sent the email",
        status: "done",
        seconds: 40,
        effects: [{ id: "email", label: "Email to 212 customers", undo: "no", note: "You can only send a correction." }],
      },
    ],
  },
]

export default function Example() {
  const [checkpoints, setCheckpoints] = useState(start)

  return (
    <Checkpoints
      checkpoints={checkpoints}
      onRewind={async (plan) => {
        // Your server puts things back and says which ones really worked.
        await new Promise((resolve) => setTimeout(resolve, 900))
        const undone = plan.undoes.map((effect) => effect.id)
        setCheckpoints((all) => applyRewind(all, plan.to.id, { undone, time: "09:20" }))
      }}
    />
  )
}
