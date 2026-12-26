// docs: approving | Dry run
import { useState } from "react"

import { DryRun } from "@/registry/default/components/dry-run"
import type { DryRunCheck, DryRunRun, DryRunStep } from "@/registry/default/lib/dry-run"

const version = "v1"

const steps: DryRunStep[] = [
  {
    id: "refund",
    label: "Refund the unused days",
    status: "worked",
    standIn: "Test mode of the payment provider",
    effects: [{ type: "change", label: "Refund", before: null, after: "€4.80", permanent: true }],
    differences: ["Test mode makes up the bank’s answer. A real bank can still refuse."],
  },
  {
    id: "email",
    label: "Tell the customer",
    status: "worked",
    standIn: "Caught before sending",
    effects: [{ type: "message", to: "test@example.com", subject: "Your account is closed", text: "We refunded €4.80." }],
  },
]

export default function Example() {
  const [run, setRun] = useState<DryRunRun>()
  const [checks, setChecks] = useState<DryRunCheck[]>([])

  return (
    <DryRun
      title="Close 14 inactive accounts"
      description="For real: 14 customers. Here: one made-up customer."
      version={version}
      cases={[{ id: "expired", label: "Expired card", run }]}
      checks={checks}
      onRun={async () => {
        // Your server runs the steps against test data. Pass a new run whenever one ends.
        const id = `run-${Date.now()}`
        setRun({ id, version, steps: steps.map((step) => ({ id: step.id, label: step.label, status: "running" })) })
        await new Promise((resolve) => setTimeout(resolve, 1400))
        setRun({ id, version, steps })
      }}
      onCheckedChange={(gap, checked) =>
        setChecks((all) =>
          checked ? [...all, { key: gap.key, version, by: "Lea Brandt" }] : all.filter((check) => check.key !== gap.key)
        )
      }
    />
  )
}
