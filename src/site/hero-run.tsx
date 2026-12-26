import { useState } from "react"
import { BedDouble, CalendarDays, CookingPot, RotateCcw, TrainFront } from "lucide-react"

import { AgentSteps } from "@/registry/default/components/agent-steps"
import { ApprovalBar } from "@/registry/default/components/approval-bar"
import { SourceList, SourcesProvider } from "@/registry/default/components/sources"
import { StreamingAnswer } from "@/registry/default/components/streaming-answer"
import { useDemoRun } from "@/demo/use-demo-run"

/** Made up for the front page: an everyday task with everything a run has. */
const run = {
  message: "Find a place for our spring offsite. Twelve people, two nights, and not more than three hours by train.",
  steps: [
    { id: "1", label: "Read the team calendar", detail: "3 weeks are free", seconds: 6, source: "calendar" },
    { id: "2", label: "Searched for places", detail: "14 found", seconds: 21 },
    { id: "3", label: "Compared rooms and prices", detail: "3 fit the budget", seconds: 34, source: "hotel" },
    { id: "4", label: "Looked up the trains", detail: "from Berlin and Hamburg", seconds: 12, source: "trains" },
    { id: "5", label: "Read the menu", detail: "2 vegans in the team", seconds: 9, source: "kitchen" },
  ],
  answer:
    "I suggest **Seehaus Wieden** from 21 to 23 April. Everyone is free that week. [[calendar]] It has 12 single rooms and a workshop room for **€3,480** in total. [[hotel]]\n\nThe longest train ride is 2 hours 40 minutes. [[trains]] The kitchen didn’t say yet if it can cook vegan. [[kitchen]]",
  sources: [
    { id: "calendar", title: "Team calendar", meta: "April", icon: <CalendarDays />, excerpt: <><strong>21 to 23 April:</strong> no meetings and no holidays for all 12 people.</> },
    { id: "hotel", title: "Seehaus Wieden", meta: "Offer", icon: <BedDouble />, excerpt: <>12 single rooms and one workshop room, <strong>€3,480 for two nights</strong>.</> },
    { id: "trains", title: "Train times", meta: "21 April", icon: <TrainFront />, excerpt: <>Hamburg 9:05, arrives 11:45. <strong>One change.</strong></> },
    { id: "kitchen", title: "Kitchen", icon: <CookingPot />, checked: false, excerpt: <><strong>No reply yet.</strong> The menu online lists no vegan dishes.</> },
  ],
  approval: {
    title: "Hold 12 rooms",
    description: "21 to 23 April. Free to cancel until 1 April.",
    approveLabel: "Hold rooms",
    runningTitle: "Holding 12 rooms",
    doneTitle: "12 rooms are on hold",
  },
}
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function Playing() {
  const { steps, sourceIds, text, phase } = useDemoRun(run, false)
  const [picked, setPicked] = useState<string | null>()
  const ready = phase === "ready"
  const sources = run.sources.filter((source) => sourceIds.includes(source.id))

  return (
    <SourcesProvider sources={sources} activeId={picked === undefined ? (ready ? "hotel" : null) : picked} onActiveIdChange={setPicked}>
      <div className="grid lg:h-132 lg:grid-cols-[minmax(0,1fr)_19.75rem]">
        <div className="flex min-h-0 flex-col">
          <div className="flex-1 px-4 pt-6 pb-5 max-lg:min-h-120 sm:px-6 lg:overflow-auto">
            <div className="mx-auto max-w-155">
              <p className="text-xs text-muted-foreground">Nadia Brenner</p>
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

/** One agent on one task: four components working together. */
export function HeroRun() {
  const [plays, setPlays] = useState(0)
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setPlays(plays + 1)}
        aria-label="Play it again"
        title="Play it again"
        className="absolute top-3 right-3 z-1 grid size-8 place-items-center rounded-lg bg-background text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
      >
        <RotateCcw aria-hidden className="size-4 stroke-[1.75]" />
      </button>
      <Playing key={plays} />
    </div>
  )
}
