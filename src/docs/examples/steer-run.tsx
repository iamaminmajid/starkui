// docs: working | Steering a run
import { useState } from "react"

import { SteerBar, SteerNotes, type SteerNote } from "@/registry/default/components/steer-run"

const start: SteerNote[] = [
  {
    id: "n1",
    text: "Order 40, not 60. And don’t contact Nordbox.",
    when: "sent during step 4",
    read: true,
    points: [
      { id: "amount", text: "Order 40 sets", status: "followed", proof: "The order says 40 sets." },
      { id: "nordbox", text: "Don’t contact Nordbox", status: "not-followed", detail: "the email had already gone out." },
    ],
  },
]

export default function Example() {
  const [notes, setNotes] = useState(start)

  return (
    <div className="space-y-4">
      <SteerNotes
        working
        notes={notes}
        onTakeBack={(note) => setNotes((all) => all.filter((item) => item.id !== note.id))}
        onSettle={(note, point) =>
          setNotes((all) =>
            all.map((item) => {
              if (item.id !== note.id) return item
              if (!point) return { ...item, settledBy: "Lea Brandt" }
              return {
                ...item,
                points: item.points?.map((entry) => (entry.id === point.id ? { ...entry, settledBy: "Lea Brandt" } : entry)),
              }
            })
          )
        }
      />
      <SteerBar
        working
        // `read` turns true once the agent has the note. Until then it can be taken back.
        onSend={(text) => setNotes((all) => [...all, { id: `n${Date.now()}`, text, when: "just now", read: false }])}
      />
    </div>
  )
}
