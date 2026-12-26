// docs: working
import { useEffect, useState } from "react"

import { AgentSteps, type AgentStep } from "@/registry/default/components/agent-steps"

const run: AgentStep[] = [
  { id: "email", label: "Read the email", status: "done", seconds: 4 },
  { id: "order", label: "Found the order", detail: "#20871", status: "done", seconds: 9 },
  { id: "stock", label: "Asked the warehouse", detail: "no answer after 3 tries", status: "failed", seconds: 31 },
  { id: "reply", label: "Wrote a reply", status: "done", seconds: 12 },
]

export default function Example() {
  const [finished, setFinished] = useState(0)
  const working = finished < run.length

  useEffect(() => {
    if (!working) return
    const next = setTimeout(() => setFinished(finished + 1), 1500)
    return () => clearTimeout(next)
  }, [finished, working])

  const steps = run
    .slice(0, finished + 1)
    .map((step, index): AgentStep => (index === finished ? { ...step, status: "running" } : step))

  return <AgentSteps steps={steps} working={working} />
}
