// docs: overview | Run history
import { useState } from "react"

import { RunHistory } from "@/registry/default/components/run-history"
import type { PastRun } from "@/registry/default/lib/run-history"

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 60 * 60 * 1000)

const start: PastRun[] = [
  {
    id: "r1",
    title: "Refund Mira Osei",
    agent: "Support",
    startedAt: hoursAgo(3),
    seconds: 80,
    outcome: "done",
    result: "€84.00 went back to the original card.",
    cost: 0.11,
    approval: { type: "person", name: "Lea Brandt", at: hoursAgo(2.9) },
    openPoints: [{ id: "1", label: "If a replacement was already sent", detail: "The warehouse did not answer." }],
  },
  {
    id: "r2",
    title: "Compare carrier prices",
    agent: "Operations",
    startedAt: hoursAgo(26),
    seconds: 340,
    outcome: "failed",
    result: "One price list did not open.",
    cost: 0.42,
    approval: { type: "none", reason: "Only read data" },
  },
  {
    id: "r3",
    title: "Sort 64 emails",
    agent: "Support",
    startedAt: hoursAgo(28),
    seconds: 95,
    outcome: "done",
    approval: { type: "rule", rule: "Sorting emails" },
  },
]

export default function Example() {
  const [runs, setRuns] = useState(start)

  return (
    <RunHistory
      runs={runs}
      onCheckedChange={(run, point, checked) =>
        setRuns((all) =>
          all.map((item) =>
            item.id === run.id
              ? {
                  ...item,
                  openPoints: item.openPoints?.map((entry) =>
                    entry.id === point.id ? { ...entry, checkedBy: checked ? "Lea Brandt" : undefined } : entry
                  ),
                }
              : item
          )
        )
      }
    />
  )
}
