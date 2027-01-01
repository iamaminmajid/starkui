// docs: settings
import { useState } from "react"

import { CrowdTest } from "@/registry/default/components/crowd-test"
import type { CrowdCustomer } from "@/registry/default/lib/crowd-test/crowd"

const steps = [
  { id: "hello", name: "Say hello" },
  { id: "find", name: "Find the order" },
  { id: "solve", name: "Solve it" },
]

// The results of your test run. Here every fifth customer doesn't know the order number.
const results = Array.from({ length: 90 }, (_, index): CrowdCustomer => {
  const lost = index % 5 === 0
  return {
    id: `c${index}`,
    name: `Customer ${index + 1}`,
    kind: lost ? "No order number" : "Has the number",
    goal: "Return a lamp",
    visits: (lost ? ["hello", "find"] : ["hello", "find", "solve"]).map((step) => ({ step, seconds: 8 + (index % 7) })),
    turns: [
      { speaker: "customer", step: "hello", text: "I want to return my lamp." },
      { speaker: "agent", step: "find", text: "What is your order number?" },
      lost
        ? { speaker: "customer", step: "find", text: "I don’t have it, only my email.", problem: "The agent asked for the number again." }
        : { speaker: "agent", step: "solve", text: "Done. The label is in your inbox." },
    ],
    result: lost ? "stuck" : "helped",
    reason: lost ? "Can’t find an order by email" : undefined,
    // Without this, "helped" counts as not checked.
    checkedBy: !lost && index % 3 > 0 ? "Order record" : undefined,
  }
})

export default function Example() {
  const [customers, setCustomers] = useState(results)

  return (
    <CrowdTest
      title="Order support, version 12"
      steps={steps}
      customers={customers}
      openAtEnd
      onJudge={(id, result) => setCustomers(customers.map((customer) => (customer.id === id ? { ...customer, result, checkedBy: "You" } : customer)))}
      className="h-160"
    />
  )
}
