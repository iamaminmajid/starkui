// docs: working | Run controls
import { useState } from "react"

import { RunControls } from "@/registry/default/components/run-controls"
import { applyRetry, type RunControlStep, type RunState } from "@/registry/default/lib/run-controls"

const start: RunControlStep[] = [
  { id: "orders", label: "Find the orders", status: "done", detail: "221 in Hamburg", seconds: 14 },
  {
    id: "email",
    label: "Email the customers",
    status: "interrupted",
    effects: [
      { id: "sent", label: "Emailed 84 customers", undo: "no", happened: "yes" },
      { id: "moving", label: "Email to 4 more customers", undo: "no" },
    ],
  },
  { id: "close", label: "Close the questions", status: "waiting" },
]

export default function Example() {
  const [state, setState] = useState<RunState>("stopped")
  const [steps, setSteps] = useState(start)

  return (
    <RunControls
      state={state}
      steps={steps}
      // Your server pauses, stops and retries. Pass the new state when it really happened.
      onPause={() => setState("paused")}
      onResume={() => setState("running")}
      onStop={() => {
        setState("stopped")
        setSteps((all) => all.map((step) => (step.status === "running" ? { ...step, status: "interrupted" } : step)))
      }}
      onRetry={({ fromStepId }) => {
        const next = applyRetry(steps, fromStepId)
        setSteps(next.map((step) => (step.id === fromStepId ? { ...step, status: "running" } : step)))
        setState("running")
      }}
    />
  )
}
