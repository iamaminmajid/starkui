// docs: overview | Fleet overview
import { useEffect, useState } from "react"

import { FleetOverview } from "@/registry/default/components/fleet-overview"
import { YOU, type FleetAgent } from "@/registry/default/lib/fleet-overview"

const start = (): FleetAgent[] => {
  const now = new Date()
  const working = { status: "working" as const, lastSeenAt: now, startedAt: now }
  return [
    { id: "returns", name: "Returns", now: "Sorting 212 returns", cost: 1.2, ...working },
    { id: "photos", name: "Photo check", startedBy: "returns", now: "38 photos", cost: 0.6, ...working },
    { id: "damage", name: "Damage check", startedBy: "photos", now: "Photo 11 of 38", cost: 0.3, ...working },
    { id: "blur", name: "Blur check", startedBy: "photos", status: "failed", problem: "It can’t open 24 of the 38 photos.", cost: 0.1 },
    { id: "replies", name: "Replies", startedBy: "returns", now: "Reply 96 of 212", cost: 0.7, ...working },

    { id: "stock", name: "Stock count", status: "done", now: "7,100 items counted", cost: 0.5 },
    { id: "hamburg", name: "Hamburg", startedBy: "stock", status: "done", checkedBy: "stock", cost: 0.3 },
    { id: "leipzig", name: "Leipzig", startedBy: "stock", status: "done", cost: 0.3 },

    { id: "prices", name: "Prices", now: "Comparing 1,180 prices", cost: 0.9, ...working },
    { id: "lamps", name: "Lamps", startedBy: "prices", now: "184 lamps", cost: 0.4, ...working },
    { id: "rugs", name: "Rugs", startedBy: "prices", status: "working", lastSeenAt: new Date(now.getTime() - 180_000) },
  ]
}

export default function Example() {
  const [agents, setAgents] = useState(start)

  const change = (ids: string[], next: Partial<FleetAgent>) =>
    setAgents((all) => all.map((agent) => (ids.includes(agent.id) ? { ...agent, ...next } : agent)))

  // Stands in for messages from your server. Every second one agent reports. Rugs went quiet and never does.
  useEffect(() => {
    let turn = 0
    const timer = setInterval(() => {
      const reporting = ["returns", "photos", "damage", "replies", "prices", "lamps"]
      change([reporting[turn++ % reporting.length]!], { lastSeenAt: new Date() })
    }, 1000)
    return () => clearInterval(timer)
  }, [])

  return (
    <FleetOverview
      title="This morning"
      agents={agents}
      onRetry={(id) => change([id], { status: "working", lastSeenAt: new Date(), problem: undefined })}
      onStop={(_, ids) => change(ids, { status: "stopped", problem: "You stopped it." })}
      onCheck={(id) => change([id], { checkedBy: YOU })}
    />
  )
}
