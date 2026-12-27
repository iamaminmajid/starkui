import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { BedDouble, CalendarDays, CookingPot, TrainFront } from "lucide-react"

import { AgentSteps } from "@/registry/default/components/agent-steps"
import { ApprovalBar } from "@/registry/default/components/approval-bar"
import { LiveLanes } from "@/registry/default/components/live-lanes"
import { PromptBox } from "@/registry/default/components/prompt-box"
import { RunGroup, RunItem, RunList } from "@/registry/default/components/run-list"
import { SourceList, SourcesProvider, type Source } from "@/registry/default/components/sources"
import { StreamingAnswer } from "@/registry/default/components/streaming-answer"
import { newDraft } from "@/registry/default/lib/prompt-draft"
import { momentAt, prompt, type SourceId } from "@/site/story"
import { cn } from "@/lib/utils"

const sources: (Source & { id: SourceId })[] = [
  { id: "calendar", title: "Team calendar", meta: "April", icon: <CalendarDays />, excerpt: <><strong>21 to 23 April:</strong> no meetings and no holidays for all 12 people.</> },
  { id: "trains", title: "Train times", meta: "21 April", icon: <TrainFront />, excerpt: <>Hamburg 9:05, arrives 11:45. <strong>One change.</strong></> },
  { id: "hotel", title: "Seehaus Wieden", meta: "Offer", icon: <BedDouble />, excerpt: <>12 single rooms and one workshop room, <strong>€3,480 for two nights</strong>.</> },
  { id: "kitchen", title: "Kitchen", icon: <CookingPot />, checked: false, excerpt: <><strong>No reply yet.</strong> The menu online lists no vegan dishes.</> },
]

export type Box = { x: number; y: number; w: number; h: number }
/** Where a part goes when the product comes apart: sideways, down and towards you. */
export type Lift = { x: number; y: number; z: number }
export type PartName = "run-list" | "agent-steps" | "streaming-answer" | "approval-bar" | "prompt-box" | "live-lanes" | "sources"
type Layout = { w: number; h: number; lines: number[]; parts: Partial<Record<PartName, { box: Box; lift: Lift }>> }

export const layouts: Record<"wide" | "small", Layout> = {
  wide: {
    w: 1240,
    h: 728,
    lines: [216, 796],
    parts: {
      "run-list": { box: { x: 10, y: 14, w: 196, h: 330 }, lift: { x: -150, y: 0, z: 130 } },
      "agent-steps": { box: { x: 244, y: 92, w: 520, h: 128 }, lift: { x: -20, y: -170, z: 300 } },
      "streaming-answer": { box: { x: 244, y: 236, w: 520, h: 214 }, lift: { x: 0, y: -40, z: 190 } },
      "approval-bar": { box: { x: 236, y: 490, w: 540, h: 72 }, lift: { x: 10, y: 60, z: 380 } },
      "prompt-box": { box: { x: 236, y: 602, w: 540, h: 108 }, lift: { x: -30, y: 190, z: 90 } },
      "live-lanes": { box: { x: 812, y: 10, w: 412, h: 498 }, lift: { x: 190, y: -70, z: 250 } },
      sources: { box: { x: 812, y: 517, w: 412, h: 187 }, lift: { x: 210, y: 130, z: 130 } },
    },
  },
  small: {
    w: 360,
    h: 716,
    lines: [],
    parts: {
      "agent-steps": { box: { x: 16, y: 84, w: 328, h: 124 }, lift: { x: 10, y: -50, z: 210 } },
      "streaming-answer": { box: { x: 16, y: 218, w: 328, h: 262 }, lift: { x: 0, y: -14, z: 80 } },
      "approval-bar": { box: { x: 10, y: 494, w: 340, h: 92 }, lift: { x: 0, y: 34, z: 170 } },
      "prompt-box": { box: { x: 10, y: 598, w: 340, h: 106 }, lift: { x: 0, y: 110, z: 60 } },
    },
  },
}

export type ProductState = {
  second: number
  /** What the visitor wrote instead of the example. */
  asked: string
  approved: boolean
  rejected: boolean
  stopped: boolean
}
type Actions = {
  onSend: (text: string) => void
  onStop: () => void
  onType: () => void
  onDecide: (approved: boolean) => void
}

/** These already look like a card. */
const ownCard: PartName[] = ["approval-bar", "prompt-box", "live-lanes"]

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** One part lands in its place. The dashed frame below it stays, with its name, for when it leaves again. */
function Part({ name, box, there, lifted, partRef, children }: { name: PartName; box: Box; there: boolean; lifted: boolean; partRef: (element: HTMLElement | null) => void; children: ReactNode }) {
  return (
    <div ref={partRef} data-moves data-part={name} className="absolute transition-[top] duration-700 ease-spring motion-reduce:transition-none" style={{ left: box.x, top: box.y, width: box.w, height: box.h }}>
      {/* In the product, the parts share one background. On its own, each one gets a sheet to stand on. */}
      <div aria-hidden className={cn("absolute -inset-2.5 rounded-[1.25rem] border bg-background opacity-0 shadow-lift transition-opacity duration-200", lifted && !ownCard.includes(name) && "opacity-100")} />
      {there && <div className="site-land relative">{children}</div>}
    </div>
  )
}

export function Product({
  size,
  state,
  still,
  refs,
  plate,
  ...actions
}: Actions & {
  size: "wide" | "small"
  state: ProductState
  /** True while it is taken apart. Nothing can be used then. */
  still: boolean
  refs: Map<PartName, HTMLElement>
  plate: React.Ref<HTMLDivElement>
}) {
  const layout = layouts[size]
  const { second, asked, approved, rejected, stopped } = state
  const moment = useMemo(() => momentAt(second), [second])
  const [picked, setPicked] = useState<string | null>()
  const [draft, setDraft] = useState("")
  const box = useRef<HTMLDivElement>(null)
  const shown = sources.filter(({ id }) => moment.sources.includes(id))

  // A longer answer must not push the approval away on a small screen, so the answer scrolls in its place.
  const writing = useRef<HTMLDivElement>(null)
  useEffect(() => void (writing.current && moment.streaming && (writing.current.scrollTop = writing.current.scrollHeight)), [moment])

  const title = asked ? (asked.length > 26 ? `${asked.slice(0, 25).trimEnd()}…` : asked) : "Find a place to meet"
  const needsYou = moment.asks && !approved && !rejected && !stopped

  // The lanes measure themselves whenever they render. Keeping the element keeps them from doing it while they are tilted.
  const lanes = useMemo(
    () => <LiveLanes title="Three agents" lanes={moment.lanes} handoffs={moment.handoffs} now={moment.now} seconds={26} quietLimit={600} className="h-full" />,
    [moment.lanes, moment.handoffs, moment.now]
  )

  const parts: Record<PartName, [boolean, ReactNode]> = {
    "run-list": [
      true,
      <RunList>
        <RunGroup label={needsYou ? "Needs you" : moment.sent && !approved && !rejected && !stopped ? "Running" : "Now"}>
          <RunItem
            active
            title={moment.sent ? title : "New task"}
            detail={needsYou ? "Wants to hold 12 rooms" : approved ? "Rooms on hold" : rejected || stopped ? "Stopped by you" : moment.sent ? "Working" : "Not sent yet"}
            status={needsYou ? "attention" : approved ? "done" : moment.sent && !rejected && !stopped ? "working" : "stopped"}
          />
        </RunGroup>
        <RunGroup label="Earlier">
          <RunItem title="Answer 14 reviews" detail="Done" status="done" />
          <RunItem title="Plan the March stock" detail="Done" status="done" />
          <RunItem title="Translate the menu" detail="Stopped by you" status="stopped" />
        </RunGroup>
      </RunList>,
    ],
    "agent-steps": [moment.steps.length > 0, <AgentSteps steps={moment.steps} working={moment.working && !stopped} defaultOpen />],
    "streaming-answer": [moment.text !== "", <div ref={writing} className="max-h-[inherit] overflow-auto"><StreamingAnswer text={moment.text} streaming={moment.streaming && !stopped} /></div>],
    "approval-bar": [
      moment.asks,
      <ApprovalBar
        title="Hold 12 rooms"
        description="Free to cancel until 1 April."
        approveLabel="Hold rooms"
        runningTitle="Holding 12 rooms"
        doneTitle="12 rooms are on hold"
        undoSeconds={4}
        onApprove={() => wait(1100).then(() => actions.onDecide(true))}
        onReject={() => actions.onDecide(false)}
      />,
    ],
    "prompt-box": [
      true,
      <PromptBox
        label="Write to the agent"
        placeholder="Now you. Ask for anything"
        draft={newDraft(moment.sent ? draft : moment.typed)}
        onDraftChange={(next) => {
          if (!moment.sent) actions.onType()
          setDraft(next.text)
        }}
        answering={moment.sent && !moment.asks && !stopped}
        canQueue={false}
        onStop={actions.onStop}
        onSend={(message) => {
          setDraft("")
          actions.onSend(message.text)
        }}
        hint="The answer is always the same"
      />,
    ],
    "live-lanes": [moment.lanes.length > 0, lanes],
    sources: [
      shown.length > 0,
      <>
        <h3 className="px-2.5 pt-1 pb-1.5 text-[0.8125rem] font-semibold">Sources</h3>
        <SourceList />
      </>,
    ],
  }

  return (
    <SourcesProvider sources={shown} activeId={picked === undefined ? null : picked} onActiveIdChange={setPicked}>
      <div ref={box} inert={still} className="absolute inset-0 transform-3d">
        <div ref={plate} data-moves className="absolute inset-0 rounded-[1.25rem] border bg-background shadow-lift">
          {layout.lines.map((x) => (
            <span key={x} aria-hidden className="absolute inset-y-0 border-l" style={{ left: x }} />
          ))}
          {(Object.keys(layout.parts) as PartName[]).map((name) => {
            const { box: slot } = layout.parts[name]!
            return (
              <span
                key={name}
                aria-hidden
                data-empty={(moment.sent || name === "live-lanes" || name === "sources") && (still || !parts[name][0]) || undefined}
                className="absolute rounded-xl border border-dashed border-foreground/15 p-2.5 font-mono text-[0.6875rem] text-muted-foreground/70 opacity-0 transition-opacity duration-300 data-empty:opacity-100"
                style={{ left: slot.x, top: slot.y, width: slot.w, height: slot.h }}
              >
                {name}
              </span>
            )
          })}
          {moment.sent && (
            <div className="site-land absolute" style={size === "wide" ? { left: 244, top: 22, width: 520 } : { left: 16, top: 14, width: 328 }}>
              <p className="text-xs text-muted-foreground">{asked ? "You" : "Nadia Brenner"}</p>
              <p className="mt-0.5 line-clamp-2 text-sm/5.5">{asked || prompt}</p>
            </div>
          )}
        </div>
        {(Object.keys(layout.parts) as PartName[]).map((name) => (
          <Part key={name} name={name} box={name === "prompt-box" && !moment.sent ? { ...layout.parts[name]!.box, y: layout.h * 0.34 } : layout.parts[name]!.box} lifted={still} there={parts[name][0]} partRef={(element) => void (element ? refs.set(name, element) : refs.delete(name))}>
            {parts[name][1]}
          </Part>
        ))}
      </div>
    </SourcesProvider>
  )
}
