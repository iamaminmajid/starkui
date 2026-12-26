// docs: together | Agent team
import { useState } from "react"

import { AgentTeam } from "@/registry/default/components/agent-team"
import { YOU } from "@/registry/default/lib/agent-team"

export default function Example() {
  const [checked, setChecked] = useState<string[]>([])
  const byYou = (partId: string) => (checked.includes(partId) ? [{ by: YOU }] : [])

  return (
    <AgentTeam
      lead={{
        id: "lead",
        name: "Lead",
        task: "Recommend one carrier",
        status: "done",
        parts: [{ id: "pick", title: "Take Nordfracht", content: "It is the cheapest.", uses: ["cost", "delays"], checks: byYou("pick") }],
      }}
      agents={[
        {
          id: "prices",
          name: "Prices",
          task: "Work out the cost per parcel",
          status: "done",
          steps: [{ id: "1", label: "Read 3 price lists", status: "done", seconds: 21 }],
          parts: [
            {
              id: "cost",
              title: "Cost per parcel",
              content: "€4.10",
              checks: [{ by: "lead", how: "Worked it out again from the price list." }],
            },
          ],
        },
        {
          id: "service",
          name: "Service",
          task: "Find out how often parcels are late",
          status: "done",
          steps: [{ id: "1", label: "Read 40 reviews", status: "done", seconds: 48 }],
          parts: [{ id: "delays", title: "Late parcels", content: "About 1 in 30.", checks: byYou("delays") }],
        },
      ]}
      onCheckedChange={(partId, isChecked) =>
        setChecked((all) => (isChecked ? [...all, partId] : all.filter((id) => id !== partId)))
      }
    />
  )
}
