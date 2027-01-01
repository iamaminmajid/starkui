// docs: settings
import { useState } from "react"

import { FlowStudio } from "@/registry/default/components/flow-studio"
import type { Flow, PastWork, StepKind } from "@/registry/default/lib/flow-studio/flow"

const euros = (value: number) => `€${value.toFixed(2)}`

// The steps people can use. They run on every edit, so they only say what they would do.
const kinds: StepKind[] = [
  {
    id: "amount",
    label: "Check the amount",
    about: "Goes one of two ways.",
    start: { limit: 20 },
    settings: [{ id: "limit", label: "Yes if it is at most", type: "number", range: () => ({ min: 0, max: 100, step: 5 }), format: euros, reads: (data) => Number(data.amount) }],
    ways: () => [
      { id: "yes", label: "Yes" },
      { id: "no", label: "No" },
    ],
    summary: (settings) => `At most ${euros(Number(settings.limit))}`,
    run: (data, settings) => ({ way: Number(data.amount) <= Number(settings.limit) ? "yes" : "no" }),
  },
  {
    id: "refund",
    label: "Refund",
    about: "Pays the money back.",
    run: (data) => ({ does: [{ label: "Refund", text: `Refund ${euros(Number(data.amount))} to ${data.customer}` }] }),
  },
  {
    id: "person",
    label: "Ask a person",
    about: "Waits until somebody decides.",
    ways: () => [
      { id: "approve", label: "Approved" },
      { id: "decline", label: "Declined" },
    ],
    unknown: "Nobody was asked about this one yesterday.",
  },
]

const published: Flow = {
  name: "Refunds",
  trigger: "Request comes in",
  first: "small",
  steps: [
    { id: "small", kind: "amount", name: "Small amount?", settings: { limit: 20 }, next: { yes: "refund", no: "person" } },
    { id: "refund", kind: "refund", name: "Refund", settings: {}, next: {} },
    { id: "person", kind: "person", name: "Ask a person", settings: {}, next: { approve: "refund" } },
  ],
}
// The edit that is open: refund up to €50 without asking.
const draft: Flow = { ...published, steps: published.steps.map((step) => (step.id === "small" ? { ...step, settings: { limit: 50 } } : step)) }

const requests: [string, number, ("approve" | "decline")?][] = [
  ["Mara Lind", 62, "approve"],
  ["Priya Nair", 14],
  ["Tom Askew", 34, "decline"],
  ["Elif Kaya", 18],
  ["Noah Berg", 89, "decline"],
  ["Ines Costa", 45, "approve"],
]
const work: PastWork[] = requests.map(([customer, amount, decided]) => ({
  id: customer,
  label: customer,
  detail: euros(amount),
  data: { customer, amount },
  // What the person said yesterday, by step. The test uses it again.
  past: { answers: decided && { person: { way: decided } } },
}))

export default function Example() {
  const [live, setLive] = useState(published)

  return (
    <FlowStudio
      published={live}
      defaultDraft={draft}
      kinds={kinds}
      work={work}
      workLabel="6 requests from yesterday"
      onPublish={({ flow }) => setLive(flow)}
      className="h-160"
    />
  )
}
