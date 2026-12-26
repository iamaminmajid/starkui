// docs: overview | Agent map
import { useEffect, useState } from "react"

import { AgentMap } from "@/registry/default/components/agent-map"
import { YOU, type MapAgent, type MapHop, type MapWork } from "@/registry/default/lib/agent-map"

const agents: MapAgent[] = [
  { id: "photos", name: "Photos" },
  { id: "refunds", name: "Refunds" },
  { id: YOU, name: "You", person: true },
]
const routes = [
  { from: "photos", to: "refunds" },
  { from: "refunds", to: YOU },
]

const received = (to: string, from?: string): MapHop => ({ from, to, sentAt: new Date(), arrivedAt: new Date() })

const start = (): MapWork[] => [
  {
    id: "shelf",
    title: "Broken shelf, Anke Vogt",
    hops: [{ ...received("photos"), startedAt: new Date() }],
    unchecked: ["if the photo shows this shelf or an older one"],
  },
  { id: "table", title: "Scratched table, Ida Sommer", hops: [received("photos")] },
]

export default function Example() {
  const [work, setWork] = useState(start)

  // Stands in for messages from your server. Every few seconds the first piece of work moves on, until it reaches you.
  useEffect(() => {
    const add = (hop: MapHop) =>
      setWork((all) => all.map((item) => (item.id === "shelf" ? { ...item, hops: [...item.hops, hop] } : item)))
    const timers = [
      setTimeout(() => add({ ...received("refunds", "photos"), startedAt: new Date() }), 2000),
      setTimeout(() => add(received(YOU, "refunds")), 5000),
    ]
    return () => timers.forEach(clearTimeout)
  }, [])

  return (
    <AgentMap
      agents={agents}
      routes={routes}
      work={work}
      action={({ reason }) => (reason.type === "needs-you" ? { label: "Review", onClick: () => {} } : undefined)}
    />
  )
}
