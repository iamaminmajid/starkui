import { useState } from "react"

import { ApprovalBar, type ApprovalStatus } from "@/registry/default/components/approval-bar"
import { SpotCheck } from "@/registry/default/components/spot-check"
import { spotCheckResult, type SpotChecks } from "@/registry/default/lib/spot-check"
import { sortedEmails, startChecks } from "@/demo/sorted-emails"

const total = 1240
const limit = 0.1
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Kept by the demo, so it is still there when you come back to this screen. */
export type SpotCheckState = { checks: SpotChecks; used: boolean }
export const startSpotCheck: SpotCheckState = { checks: startChecks, used: false }

export type SpotCheckDemoProps = { state: SpotCheckState; onStateChange: (change: Partial<SpotCheckState>) => void }

/** Emails the agent sorted. A person checks a sample before the agent may do it without anyone looking. */
export function SpotCheckDemo({ state, onStateChange }: SpotCheckDemoProps) {
  const { checks, used } = state
  const [status, setStatus] = useState<ApprovalStatus>(used ? "done" : "waiting")
  const { open, verdict } = spotCheckResult(sortedEmails.map((item) => item.id), total, checks, limit)

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 overflow-auto px-4 py-7 md:px-6">
        <SpotCheck
          items={sortedEmails}
          total={total}
          checks={checks}
          onChecksChange={(next) => onStateChange({ checks: next })}
          limit={limit}
          noun={["email", "emails"]}
          locked={status !== "waiting"}
          className="mx-auto max-w-170"
        />
      </div>
      {open === 0 && (
        <div className="px-2.5 pb-3 md:px-6 md:pb-5">
          <ApprovalBar
            title="Let the agent sort emails alone"
            description="Nobody would look at them first. You can switch this off again."
            warning={
              verdict === "below"
                ? undefined
                : verdict === "above"
                  ? "More than 10% are wrong, which is over your limit."
                  : "The sample can’t show that fewer than 10% are wrong."
            }
            approveLabel="Allow"
            runningTitle="Changing the permission"
            doneTitle="The agent sorts emails alone"
            defaultStatus={used ? "done" : "waiting"}
            onApprove={() => wait(1000)}
            onStatusChange={(next) => {
              setStatus(next)
              if (next === "done") onStateChange({ used: true })
            }}
            className="mx-auto max-w-176"
          />
        </div>
      )}
    </main>
  )
}
