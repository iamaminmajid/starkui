// docs: working | Plan and reality
import { useEffect, useState } from "react"

import { PlanAndReality } from "@/registry/default/components/plan-and-reality"
import type { PlannedStep, RealStep } from "@/registry/default/lib/plan-and-reality"

const plan: PlannedStep[] = [
  { id: "read", label: "Read the price list" },
  { id: "prices", label: "Update 40 prices" },
  { id: "check", label: "Compare 5 prices in the shop" },
  { id: "note", label: "Write to the sales team" },
]

const run: RealStep[] = [
  { id: "1", planned: "read", label: "Read the price list", status: "done" },
  {
    id: "2",
    planned: "prices",
    label: "Update 37 prices",
    matches: false,
    reason: "3 products are no longer sold",
    changes: "37 prices are live in the shop",
    canUndo: true,
    agreedBy: "Jonas",
    status: "done",
  },
  // Nobody planned this, and the agent gives no reason. The person is told.
  { id: "3", planned: null, label: "Hide 3 products", changes: "Customers can’t find them anymore", canUndo: true, status: "done" },
  { id: "4", planned: "note", label: "Write to the sales team", status: "done" },
]

export default function Example() {
  const [finished, setFinished] = useState(0)
  const [asked, setAsked] = useState<string[]>([])
  const working = finished < run.length

  useEffect(() => {
    if (!working) return
    const next = setTimeout(() => setFinished(finished + 1), 1500)
    return () => clearTimeout(next)
  }, [finished, working])

  const steps = run
    .slice(0, finished + 1)
    .map((step, index): RealStep => (index === finished ? { ...step, status: "running" } : step))

  return (
    <PlanAndReality
      plan={plan}
      steps={steps}
      state={working ? "running" : "done"}
      asked={asked}
      // Send the question to your agent, then add its answer as `reason`, with `reasonOnRequest`.
      onAskWhy={(id) => setAsked([...asked, id])}
    />
  )
}
