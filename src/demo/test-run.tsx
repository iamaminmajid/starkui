import { useEffect, useState } from "react"

import { ApprovalBar } from "@/registry/default/components/approval-bar"
import { TestResults, type TestCase } from "@/registry/default/components/test-results"
import { compareVersions, type Grades } from "@/registry/default/lib/test-results"
import { testCases } from "@/demo/test-cases"

const before = { name: "Prompt 11" }
const after = { name: "Prompt 12" }

const formatCost = (cost: number) => `€${cost.toFixed(4)}`
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Kept by the demo, so it is still there when you come back to this screen. */
export type TestRunState = { finished: boolean; grades: Grades; decision?: "done" | "rejected" }

export type TestRunProps = {
  state: TestRunState
  onStateChange: (change: Partial<TestRunState>) => void
}

/** A test of a new support prompt: runs case by case, then asks whether to switch. */
export function TestRun({ state, onStateChange }: TestRunProps) {
  const [done, setDone] = useState(state.finished ? testCases.length : 0)
  const { grades } = state
  const running = done < testCases.length

  useEffect(() => {
    if (!running) return
    const timer = setTimeout(() => {
      setDone(done + 1)
      if (done + 1 === testCases.length) onStateChange({ finished: true })
    }, 120)
    return () => clearTimeout(timer)
  }, [done, running, onStateChange])

  const cases = testCases.map((item, index): TestCase => (index < done ? item : { ...item, before: {}, after: {} }))
  const { counts } = compareVersions(cases, grades)
  const warnings = [
    counts.worse > 0 && `${counts.worse} ${counts.worse === 1 ? "case" : "cases"} got worse.`,
    counts.unchecked > 0 && `${counts.unchecked} not checked.`,
  ].filter(Boolean)

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 overflow-auto px-4 py-7 md:px-6">
        <TestResults
          before={before}
          after={after}
          cases={cases}
          grades={grades}
          onGradesChange={(next) => onStateChange({ grades: next })}
          formatCost={formatCost}
          className="mx-auto max-w-200"
        />
      </div>
      {!running && (
        <div className="px-2.5 pb-3 md:px-6 md:pb-5">
          <ApprovalBar
            title="Switch to Prompt 12"
            description="For all support emails. You can switch back."
            warning={warnings.length > 0 ? warnings.join(" ") : undefined}
            approveLabel="Switch"
            runningTitle="Switching to Prompt 12"
            doneTitle="Prompt 12 is live"
            defaultStatus={state.decision}
            rejectedText="Prompt 11 stays live."
            onReject={() => {}}
            onApprove={() => wait(1000)}
            onStatusChange={(status) => (status === "done" || status === "rejected") && onStateChange({ decision: status })}
            className="mx-auto max-w-206"
          />
        </div>
      )}
    </main>
  )
}
