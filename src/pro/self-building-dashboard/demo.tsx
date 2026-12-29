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
    <div className="mx-auto w-full max-w-[90rem] px-4 py-6 sm:px-6 sm:py-9">
      <SelfBuildingDashboard key={round} title="Night trains" datasets={datasets} build={build} startWith={asks[0]} asks={asks} />
      <footer className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs/5 text-muted-foreground">
        <p className="mr-auto max-w-prose">
          The train company and its trips are made up, and no AI model is running. The agent only looks for words in your question. Every number is really calculated from the trips and reviews, except the one marked as the agent’s own.
        </p>
        <button type="button" onClick={() => setRound(round + 1)} className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
          <RotateCcw aria-hidden className="size-4 stroke-[1.75]" /> Start over
        </button>
      </footer>
    </div>
  )
}
