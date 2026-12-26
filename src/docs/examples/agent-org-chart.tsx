// docs: overview | Agent org chart
import { useState } from "react"

import { AgentOrgChart } from "@/registry/default/components/agent-org-chart"
import type { OrgAgent, OrgMove, OrgPerson } from "@/registry/default/lib/agent-org"

const people: OrgPerson[] = [
  { id: "marta", name: "Marta Voss", role: "Operations", canCheck: 40 },
  { id: "jonas", name: "Jonas Adeyemi", role: "Customer service", managerId: "marta", canCheck: 20 },
  { id: "tomas", name: "Tomas Reuter", role: "Purchasing", managerId: "marta", canCheck: 25, away: {} },
  { id: "samir", name: "Samir Haddad", role: "Online shop", managerId: "marta", canCheck: 30 },
]

const start = (): OrgAgent[] => [
  { id: "refunds", name: "Refunds", ownerId: "jonas", checks: 14, now: "Checking a photo" },
  { id: "replies", name: "Email replies", ownerId: "jonas", checks: 11, now: "Reading 6 emails" },
  {
    id: "orders",
    name: "Reordering",
    ownerId: "tomas",
    checks: 7,
    questions: [{ id: "q1", text: "Order 400 beech lids at €2.10?", askedAt: new Date(Date.now() - 45 * 60_000) }],
  },
  { id: "prices", name: "Price watch", ownerId: "tomas", checks: 2, now: "Reading 40 prices" },
  { id: "texts", name: "Product texts", ownerId: "samir", checks: 6, now: "Writing about a lamp" },
  { id: "links", name: "Broken links", ownerId: "samir", checks: 1 },
  { id: "newsletter", name: "Newsletter", now: "Choosing 6 products" },
]

export default function Example() {
  const [agents, setAgents] = useState(start)

  // Stands in for your server. The new person still has to say yes, so `accepted` is false.
  const handOver = async (moves: OrgMove[]) => {
    await new Promise((resolve) => setTimeout(resolve, 800))
    setAgents((all) =>
      all.map((agent) => {
        const move = moves.find((entry) => entry.agentId === agent.id)
        return move ? { ...agent, ownerId: move.to, accepted: false } : agent
      })
    )
  }

  return <AgentOrgChart people={people} agents={agents} me="marta" onHandOver={handOver} />
}
