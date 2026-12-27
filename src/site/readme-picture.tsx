// Only for scripts/readme-picture.mjs. Not part of the website.
import type { ReactNode } from "react"
import { createRoot } from "react-dom/client"

import { cn } from "@/lib/utils"
import { AgentMap } from "@/registry/default/components/agent-map"
import { AgentSteps } from "@/registry/default/components/agent-steps"
import { ApprovalBar } from "@/registry/default/components/approval-bar"
import { PromptBox } from "@/registry/default/components/prompt-box"
import { SourcesProvider, SourceTag } from "@/registry/default/components/sources"
import { VoiceButton, VoiceLevel, type VoiceController } from "@/registry/default/components/voice-input"
import type { MapHop } from "@/registry/default/lib/agent-map"
import type { VoiceBar } from "@/registry/default/lib/voice-input"
import { site } from "@/docs/site"
import "../index.css"

document.documentElement.classList.toggle("dark", new URLSearchParams(location.search).get("theme") === "dark")
// The corners are round, and GitHub's own background shows behind them.
document.body.style.background = "transparent"

const nothing = () => {}

/** A few spoken words, always the same ones. */
const bars = Array.from({ length: 80 }, (_, index): VoiceBar => {
  const word = Math.abs(Math.sin((index - 3) / 4.6))
  return { kind: "voice", level: 0.12 + 0.8 * word * (0.72 + 0.28 * Math.sin(index * 2.4)) }
})
const voice = { stage: "listening", microphone: "on", held: false, seconds: 4, meter: { bars, level: 0.5, count: bars.length } } as unknown as VoiceController

const now = new Date()
const hop = (to: string, from?: string): MapHop => ({ from, to, sentAt: now, arrivedAt: now, startedAt: now })

function Cell({ size = 1, raised, className, children }: { size?: number; raised?: boolean; className?: string; children: ReactNode }) {
  return (
    <div className={cn("flex min-w-0 items-center justify-center overflow-hidden", raised ? "bg-sidebar" : "bg-background", className)}>
      <div style={{ zoom: size }} className="min-w-0">
        {children}
      </div>
    </div>
  )
}

createRoot(document.getElementById("root")!).render(
  <div className="flex h-160 w-7xl overflow-hidden rounded-[1.75rem] border bg-background">
    <div className="flex w-[31rem] shrink-0 flex-col justify-between border-r p-14">
      <h1 className="-mt-4 -ml-1.5 text-[6.5rem]/[1.1] font-semibold tracking-[-0.055em]">{site.name}</h1>
      <p className="text-[2.375rem]/[1.18] font-medium tracking-[-0.035em] text-muted-foreground">
        React components <br /> for AI products.
      </p>
    </div>
    <div className="grid min-w-0 flex-1 grid-rows-[11.75rem_minmax(0,1fr)_11rem] divide-y">
      <div className="grid grid-cols-[minmax(0,1fr)_17rem] divide-x">
        <Cell raised size={1.5}>
          <PromptBox className="w-73" placeholder="Ask for anything" draft={{ text: "Plan our team trip", mentions: [], pastes: [], attachments: [] }} onSend={nothing} hint={null} />
        </Cell>
        <Cell size={1.6}>
          <div className="flex items-center gap-3">
            <VoiceLevel voice={voice} className="h-9 w-17" />
            <VoiceButton voice={voice} />
          </div>
        </Cell>
      </div>
      <div className="grid grid-cols-[21rem_minmax(0,1fr)] divide-x">
        <Cell size={1.75}>
          <AgentSteps
            working
            steps={[
              { id: "dates", label: "Checked dates", status: "done" },
              { id: "trains", label: "Compared trains", status: "done" },
              { id: "rooms", label: "Finding rooms", status: "running" },
            ]}
          />
        </Cell>
        <Cell raised size={1.3}>
          {/* Only the map itself, without its heading and the details below. */}
          <AgentMap
            className="w-68 border-0 bg-transparent shadow-none [&_[data-slot=agent-map-details]]:hidden [&>div]:p-0 [&>header]:hidden"
            agents={[
              { id: "lead", name: "Lead", now: "Planning" },
              { id: "travel", name: "Travel" },
              { id: "food", name: "Food" },
            ]}
            routes={[
              { from: "lead", to: "travel" },
              { from: "lead", to: "food" },
            ]}
            work={[
              { id: "trains", title: "Trains", hops: [hop("lead"), hop("travel", "lead")] },
              { id: "menu", title: "Menu", hops: [hop("lead"), hop("food", "lead")] },
            ]}
          />
        </Cell>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_17rem] divide-x">
        <Cell raised size={1.5}>
          <ApprovalBar className="w-73" title="Book the hotel" description="€3,460" approveLabel="Book" onApprove={nothing} onReject={nothing} />
        </Cell>
        <Cell size={1.9}>
          <SourcesProvider
            sources={[
              { id: "calendar", title: "Calendar", excerpt: "" },
              { id: "kitchen", title: "Kitchen", excerpt: "", checked: false },
            ]}
          >
            <div className="flex flex-col items-start gap-2.5">
              <SourceTag sourceId="calendar" />
              <SourceTag sourceId="kitchen" />
            </div>
          </SourcesProvider>
        </Cell>
      </div>
    </div>
  </div>
)
