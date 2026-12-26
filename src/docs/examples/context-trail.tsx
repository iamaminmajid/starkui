// docs: together | Context trail
import { useState } from "react"

import { ContextTrail } from "@/registry/default/components/context-trail"
import { startRerun, type Trail } from "@/registry/default/lib/context-trail"

const start: Trail = {
  agents: [
    { id: "read", name: "Reading", status: "done" },
    { id: "plan", name: "Planning", status: "done", message: "2 pallets for Café Lindgren on Thursday." },
    { id: "book", name: "Booking", status: "done", message: "Book a van for Thursday, 8:00. 2 pallets." },
  ],
  facts: [
    {
      id: "pallets",
      text: "It is 2 pallets.",
      foundBy: "read",
      source: { title: "Order #3310" },
      received: { plan: { text: "It is 2 pallets." }, book: { text: "It is 2 pallets." } },
    },
    {
      id: "door",
      text: "The back entrance is closed until 10:00.",
      foundBy: "read",
      source: { title: "Email", meta: "4 January" },
      received: { plan: null, book: null },
      effect: "The van is planned for 8:00.",
    },
  ],
}

export default function Example() {
  const [trail, setTrail] = useState(start)

  return (
    <ContextTrail
      trail={trail}
      onAcceptedChange={(factId, agentId, accepted) =>
        setTrail((now) => ({
          ...now,
          facts: now.facts.map((fact) => {
            if (fact.id !== factId) return fact
            const { [agentId]: _, ...others } = fact.accepted ?? {}
            return { ...fact, accepted: accepted ? { ...others, [agentId]: "Lea Brandt" } : others }
          }),
        }))
      }
      onRunAgain={(rerun) => setTrail((now) => startRerun(now, rerun, "Lea Brandt"))}
    />
  )
}
