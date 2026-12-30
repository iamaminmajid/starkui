import { useMemo, useState } from "react"
import { RotateCcw } from "lucide-react"

import { SelfBuildingDashboard } from "@/registry/pro/self-building-dashboard/self-building-dashboard"
import { asks, datasets, trainAgent } from "./night-trains"

export const title = "Self-Building Dashboard"
export const summary = "An agent builds a dashboard from your data, piece by piece. What you move or pin stays put."
export const useWhen = "people ask your analytics or admin product a question and want a dashboard they can arrange and keep."

export default function SelfBuildingDashboardDemo() {
  const [round, setRound] = useState(0)
  const build = useMemo(() => trainAgent(), [])
  return (
    <SelfBuildingDashboard
      key={round}
      className="h-[calc(100dvh-3.5rem)]"
      title="Night trains"
      about={
        <>
          <p>A made-up train company, and no AI model. The agent looks for words in your question. The numbers are really calculated.</p>
          <button type="button" onClick={() => setRound(round + 1)} className="mt-2.5 flex h-8 items-center gap-1.5 rounded-lg border bg-background px-2.5 font-medium text-foreground shadow-xs transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
            <RotateCcw aria-hidden className="size-3.5 stroke-[1.75]" /> Start over
          </button>
        </>
      }
      datasets={datasets}
      build={build}
      startWith={asks[0]}
      asks={asks}
    />
  )
}
