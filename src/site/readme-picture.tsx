// Only for scripts/readme-picture.mjs. Not part of the website.
import type { ReactNode } from "react"
import { createRoot } from "react-dom/client"

import { cn } from "@/lib/utils"
import { AgentVote } from "@/registry/default/components/agent-vote"
import { ApprovalBar } from "@/registry/default/components/approval-bar"
import { FleetOverview } from "@/registry/default/components/fleet-overview"
import { LiveLanes } from "@/registry/default/components/live-lanes"
import { site } from "@/docs/site"
import { Logo } from "@/site/logo"
import "../index.css"

document.documentElement.classList.toggle("dark", new URLSearchParams(location.search).get("theme") === "dark")
// The corners are round, and GitHub's own background shows behind them.
document.body.style.background = "transparent"

const nothing = () => {}

/** Always the same moment, so the picture comes out the same. */
const now = new Date("2026-12-27T12:00:00Z")
const ago = (seconds: number) => new Date(now.getTime() - seconds * 1000)
const working = { status: "working" as const, lastSeenAt: now, startedAt: ago(60), cost: 1 }

function Cell({ size = 1, raised, className, children }: { size?: number; raised?: boolean; className?: string; children: ReactNode }) {
  return (
    <div className={cn("flex min-w-0 items-center justify-center overflow-hidden", raised ? "bg-sidebar" : "bg-card", className)}>
      <div style={{ zoom: size }} className="min-w-0">
        {children}
      </div>
    </div>
  )
}

createRoot(document.getElementById("root")!).render(
  <div className="flex h-160 w-7xl overflow-hidden rounded-[1.75rem] border bg-card">
    <div className="flex w-[31rem] shrink-0 flex-col justify-between border-r p-14">
      <div>
        <Logo className="size-24" />
        <h1 className="mt-7 -ml-1.5 text-[6.5rem]/[1.1] font-semibold tracking-[-0.055em]">{site.name}</h1>
      </div>
      <p className="text-[2.375rem]/[1.18] font-medium tracking-[-0.035em] text-muted-foreground">
        React components <br /> for AI products.
      </p>
    </div>
    {/* Only the drawings of the larger components, without their headings, lists and controls. */}
    <div className="grid min-w-0 flex-1 grid-cols-[25.5rem_minmax(0,1fr)] divide-x">
      <div className="grid grid-rows-[minmax(0,1fr)_10rem] divide-y">
        <Cell size={1.2}>
          <FleetOverview
            className="w-80 border-0 bg-transparent shadow-none [&_ul[aria-label='Show_only']]:hidden [&_ul[aria-label='Show_only']~*]:hidden [&_header]:hidden"
            now={now}
            agents={[
              { id: "trip", name: "Trip", ...working },
              { id: "travel", name: "Travel", startedBy: "trip", ...working },
              { id: "trains", name: "Trains", startedBy: "travel", ...working },
              { id: "vans", name: "Vans", startedBy: "travel", status: "done", checkedBy: "travel", cost: 1 },
              { id: "ferry", name: "Ferry", startedBy: "travel", ...working },
              { id: "food", name: "Food", startedBy: "trip", ...working },
              { id: "costs", name: "Costs", startedBy: "trip", ...working },
              { id: "hotel", name: "Hotel", startedBy: "trip", ...working },
            ]}
          />
        </Cell>
        <Cell raised size={1.22}>
          <ApprovalBar className="w-74" title="Book the hotel" description="€3,460" approveLabel="Book" onApprove={nothing} onReject={nothing} />
        </Cell>
      </div>
      <div className="grid grid-rows-[19.5rem_minmax(0,1fr)] divide-y">
        <Cell raised size={1.18}>
          <AgentVote
            className="w-69 py-2.5 shadow-lift [&>*:not(:has([data-slot=agent-vote-tracks]))]:hidden"
            question="Where do we go?"
            expectedRounds={5}
            agents={[
              { id: "trains", name: "Trains" },
              { id: "costs", name: "Costs" },
              { id: "rooms", name: "Rooms" },
              { id: "weather", name: "Weather" },
            ]}
            answers={[
              { id: "porto", text: "Porto" },
              { id: "lisbon", text: "Lisbon" },
            ]}
            sources={[
              { id: "timetable", title: "Timetable", excerpt: "" },
              { id: "prices", title: "Prices", excerpt: "" },
              { id: "hotels", title: "Hotels", excerpt: "" },
              { id: "forecast", title: "Forecast", excerpt: "", checked: false },
            ]}
            rounds={[
              {
                id: "1",
                moves: [
                  { agentId: "trains", answerId: "porto", sourceIds: ["timetable"] },
                  { agentId: "weather", answerId: "porto", sourceIds: ["forecast"] },
                  { agentId: "costs", answerId: "lisbon", sourceIds: ["prices"] },
                  { agentId: "rooms", answerId: "lisbon", sourceIds: ["hotels"] },
                ],
              },
              { id: "2", moves: [] },
              {
                id: "3",
                moves: [
                  { agentId: "costs", answerId: "porto", sourceIds: ["prices"] },
                  { agentId: "weather", answerId: "lisbon", sourceIds: ["forecast"] },
                ],
              },
              { id: "4", moves: [] },
              { id: "5", moves: [] },
            ]}
          />
        </Cell>
        <Cell size={1.35}>
          <LiveLanes
            className="w-69 border-0 bg-transparent shadow-none [&>header]:hidden [&_[data-slot=live-lanes-lane]>div>:nth-child(4)]:hidden"
            now={now}
            seconds={120}
            lanes={[
              {
                id: "travel",
                name: "Travel",
                signals: [ago(8), ago(5), ago(1)],
                spans: [
                  { type: "step", id: "t1", label: "Dates", startedAt: ago(59), endedAt: ago(35), check: { by: "Lea" } },
                  { type: "step", id: "t2", label: "Compare trains", startedAt: ago(34) },
                ],
              },
              {
                id: "food",
                name: "Food",
                spans: [
                  { type: "step", id: "f1", label: "Menu", startedAt: ago(51), endedAt: ago(26), check: { by: "Lea" } },
                  { type: "wait", id: "f2", on: { agent: "travel" }, reason: "Waiting", startedAt: ago(25) },
                ],
              },
            ]}
          />
        </Cell>
      </div>
    </div>
  </div>
)
