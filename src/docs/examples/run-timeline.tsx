// docs: working | Run timeline
import { useState } from "react"

import { RunTimeline } from "@/registry/default/components/run-timeline"
import type { TimelineStep } from "@/registry/default/lib/run-timeline"

export default function Example() {
  const [start] = useState(() => Date.now() - 95_000)
  const at = (second: number) => start + second * 1000

  const steps: TimelineStep[] = [
    { id: "1", label: "Read the request", lane: "Lead", status: "done", startedAt: at(0), endedAt: at(12), cost: 0.04 },
    { id: "2", label: "Compare trains", lane: "Travel", status: "done", startedAt: at(12), endedAt: at(40), usualSeconds: 30, cost: 0.11, after: ["1"] },
    { id: "3", label: "Find hotel rooms", lane: "Travel", status: "running", startedAt: at(14), retriedAt: [at(58)], usualSeconds: 45, after: ["1"] },
    { id: "4", label: "Book van parking", lane: "Stand", detail: "The fair office did not answer.", status: "failed", startedAt: at(20), endedAt: at(50), cost: 0.03, after: ["1"] },
    // It finished, but nobody reported when, or what it cost.
    { id: "5", label: "Check the fire rules", lane: "Stand", status: "done", startedAt: at(52), after: ["1"] },
  ]

  return <RunTimeline steps={steps} state="running" startedAt={start} currency="EUR" />
}
