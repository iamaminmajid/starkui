// docs: overview | Agent board
import { useEffect, useState } from "react"

import { AgentBoard } from "@/registry/default/components/agent-board"
import type { BoardAgent } from "@/registry/default/lib/agent-board"

const secondsAgo = (seconds: number) => new Date(Date.now() - seconds * 1000)

const start: BoardAgent[] = [
  {
    id: "match",
    task: "Match payments to invoices",
    agent: "Billing",
    startedAt: secondsAgo(190),
    step: "Matching payments from 18 December",
    signals: [secondsAgo(95), secondsAgo(40), secondsAgo(12), secondsAgo(3)],
    unchecked: ["3 payments have no invoice number"],
  },
  { id: "close", task: "Close the books", agent: "Billing", waitsFor: "match" },
  {
    id: "stock",
    task: "Count the lids",
    agent: "Operations",
    startedAt: secondsAgo(900),
    step: "Opening the warehouse list",
    signals: [secondsAgo(410)],
  },
  { id: "refund", task: "Refund Mira Osei", agent: "Support", asks: { question: "May I refund €84.00?", action: "Review" } },
]

export default function Example() {
  const [agents, setAgents] = useState(start)
  const [updatedAt, setUpdatedAt] = useState(() => new Date())

  // Stands in for messages from your server. Only the first agent reports real activity.
  useEffect(() => {
    const timer = setInterval(() => {
      setUpdatedAt(new Date())
      setAgents((all) =>
        all.map((agent) => (agent.id === "match" ? { ...agent, signals: [...(agent.signals ?? []), new Date()].slice(-20) } : agent))
      )
    }, 4000)
    return () => clearInterval(timer)
  }, [])

  return (
    <AgentBoard
      agents={agents}
      updatedAt={updatedAt}
      onAnswer={() => {}}
      onGiveTime={(agent, until) =>
        setAgents((all) => all.map((item) => (item.id === agent.id ? { ...item, givenUntil: until } : item)))
      }
    />
  )
}
