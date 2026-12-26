import { useState } from "react"
import { RotateCcw } from "lucide-react"

import { AgentSteps } from "@/registry/default/components/agent-steps"
import { ApprovalBar } from "@/registry/default/components/approval-bar"
import { SourceList, SourcesProvider } from "@/registry/default/components/sources"
import { StreamingAnswer } from "@/registry/default/components/streaming-answer"
import { runs } from "@/demo/runs"
import { useDemoRun } from "@/demo/use-demo-run"

const run = runs[0]!
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function Playing() {
  const { steps, sourceIds, text, phase } = useDemoRun(run, false)
  const [picked, setPicked] = useState<string | null>()
  const ready = phase === "ready"
  const sources = run.sources.filter((source) => sourceIds.includes(source.id))

  return (
    // Once the answer is there, what the agent could not check opens by itself.
    <SourcesProvider sources={sources} activeId={picked === undefined ? (ready ? "warehouse" : null) : picked} onActiveIdChange={setPicked}>
      <div className="grid lg:h-132 lg:grid-cols-[minmax(0,1fr)_19.75rem]">
        <div className="flex min-h-0 flex-col">
          <div className="flex-1 px-4 pt-6 pb-5 max-lg:min-h-120 sm:px-6 lg:overflow-auto">
            <div className="mx-auto max-w-155">
              <p className="text-xs text-muted-foreground">{run.from}</p>
              <p className="mt-1 mb-6 text-sm/5.5">{run.message}</p>
              <AgentSteps steps={steps} working={phase === "working"} className="mb-4.5" />
              <StreamingAnswer text={text} streaming={!ready} />
            </div>
          </div>
          <div className="min-h-34 px-2.5 pb-3 sm:px-6 sm:pb-5">
            {ready && <ApprovalBar {...run.approval} onApprove={() => wait(1200)} onReject={() => {}} className="mx-auto max-w-161" />}
          </div>
        </div>
        <div className="border-t px-3.5 py-5 max-lg:min-h-64 lg:overflow-auto lg:border-t-0 lg:border-l">
          <h3 className="mb-2.5 px-2.5 text-[0.8125rem] font-semibold">Sources</h3>
          <SourceList />
        </div>
      </div>
    </SourcesProvider>
  )
}

/** The first thing a visitor sees: four components working together on one made-up refund. */
export function HeroRun() {
  const [plays, setPlays] = useState(0)
  return (
    <section aria-label="Live example" className="overflow-hidden rounded-2xl border bg-background shadow-xs">
      <header className="flex h-13 items-center gap-2 border-b pr-3 pl-4 sm:pl-6">
        <h2 className="truncate text-sm font-semibold">{run.title}</h2>
        <span className="mr-auto shrink-0 text-[0.8125rem] text-muted-foreground">Made-up data</span>
        <button
          type="button"
          onClick={() => setPlays(plays + 1)}
          className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <RotateCcw aria-hidden className="size-4 stroke-[1.75]" /> Replay
        </button>
      </header>
      <Playing key={plays} />
    </section>
  )
}
