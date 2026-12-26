import { useEffect, type Dispatch, type SetStateAction } from "react"
import { RotateCcw } from "lucide-react"

import { RunTimeline } from "@/registry/default/components/run-timeline"
import type { TimelineStep } from "@/registry/default/lib/run-timeline"

type DemoStep = Omit<TimelineStep, "status" | "startedAt" | "endedAt" | "retriedAt"> & {
  /** Seconds since the start of the run. */
  from: number
  /** Leave it out for a step that never says when it ended. */
  to?: number
  retries?: number[]
  failed?: boolean
}

const plan: DemoStep[] = [
  { id: "guide", label: "Read the fair guide", lane: "Lead", detail: "Stand B14, 4 to 6 March", from: 0, to: 14, usualSeconds: 15, cost: 0.05 },
  { id: "split", label: "Split up the work", lane: "Lead", from: 14, to: 20, usualSeconds: 6, cost: 0.02, after: ["guide"] },
  { id: "trains", label: "Compare trains", lane: "Travel", detail: "€312 for four people", from: 20, to: 58, usualSeconds: 40, cost: 0.11, after: ["split"] },
  { id: "hotel", label: "Find hotel rooms", lane: "Travel", detail: "The booking site was slow and had to be asked three times.", from: 21, to: 142, retries: [63, 104], usualSeconds: 45, cost: 0.34, after: ["split"] },
  { id: "builders", label: "Ask 3 stand builders", lane: "Stand", detail: "Two answered", from: 20, to: 95, usualSeconds: 80, cost: 0.21, after: ["split"] },
  { id: "fire", label: "Check the fire rules", lane: "Stand", detail: "The organizer’s site closed the connection. No result came back.", from: 24, after: ["split"] },
  // The drawing tool answered, but never said what it cost.
  { id: "floor", label: "Draw the floor plan", lane: "Stand", detail: "3 by 4 meters", from: 95, to: 128, usualSeconds: 30, after: ["builders"] },
  { id: "parking", label: "Book van parking", lane: "Lead", detail: "The fair office did not answer.", from: 62, to: 92, failed: true, cost: 0.04, after: ["split"] },
  { id: "budget", label: "Add up the budget", lane: "Lead", detail: "€4,870", from: 142, to: 164, usualSeconds: 20, cost: 0.08, after: ["trains", "hotel", "floor"] },
  { id: "write", label: "Write the plan", lane: "Lead", from: 164, to: 192, usualSeconds: 25, cost: 0.16, after: ["budget"] },
]
const total = 192
const startedAt = Date.parse("2026-12-26T14:02:10Z")
const at = (second: number) => startedAt + second * 1000

export const timelineStart = 0

/** What a server would have sent after this many seconds. */
const stepsAt = (elapsed: number): TimelineStep[] =>
  plan
    .filter((step) => step.from <= elapsed)
    .map(({ from, to, retries, failed, cost, ...step }) => {
      const over = to !== undefined ? to <= elapsed : elapsed >= total
      return {
        ...step,
        startedAt: at(from),
        endedAt: over && to !== undefined ? at(to) : undefined,
        retriedAt: retries?.filter((time) => time <= elapsed).map(at),
        status: !over ? "running" : failed ? "failed" : "done",
        cost: over ? cost : undefined,
        detail: over ? step.detail : undefined,
      }
    })

type TimelineDemoProps = {
  /** Seconds of the run that have been played. */
  elapsed: number
  onElapsedChange: Dispatch<SetStateAction<number>>
  className?: string
}

/** Plays a run of about three minutes, eight times as fast. Swap this for your own event stream. */
export function TimelineDemo({ elapsed, onElapsedChange, className }: TimelineDemoProps) {
  const running = elapsed < total

  useEffect(() => {
    if (!running) return
    let last = performance.now()
    const timer = setInterval(() => {
      const now = performance.now()
      // Read before the update runs, which can be after the next tick.
      const passed = Math.min((now - last) / 1000, 0.5) * 8
      last = now
      onElapsedChange((seconds) => Math.min(total, seconds + passed))
    }, 100)
    return () => clearInterval(timer)
  }, [running, onElapsedChange])

  return (
    <div className={className}>
      <div className="mb-1.5 text-xs text-muted-foreground">Lea in marketing</div>
      <p className="mb-6.5 w-fit max-w-[88%] rounded-2xl rounded-bl-md bg-muted px-4 py-2.5 text-sm/5.5">
        We are at the spring fair again. Please plan the stand and the trip for four of us, and tell me what it costs.
      </p>
      <RunTimeline
        steps={stepsAt(elapsed)}
        state={running ? "running" : "done"}
        startedAt={startedAt}
        endedAt={running ? undefined : at(total)}
        now={at(elapsed)}
        currency="EUR"
        timeZone="Europe/Berlin"
      />
      {!running && (
        <button
          type="button"
          onClick={() => onElapsedChange(timelineStart)}
          className="mt-4 ml-1.5 flex h-8 items-center gap-1.5 rounded-lg px-3 text-[0.8125rem] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <RotateCcw aria-hidden className="size-3.5" /> Play it again
        </button>
      )}
    </div>
  )
}
