import { useEffect, useState } from "react"

import { AgentSteps, type AgentStep } from "@/registry/default/components/agent-steps"
import { CollisionWarning } from "@/registry/default/components/collision-warning"
import {
  planSteps,
  type Collision,
  type CollisionDecision,
  type CollisionProgress,
} from "@/registry/default/lib/agent-collision"

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export const collisionRun = { id: "collision", title: "Two agents, one price", detail: "Shop, 3 min ago" }

const collision: Collision = {
  thing: "Price of the oak storage set",
  now: "€129.00",
  changes: [
    {
      id: "sale",
      agent: "Winter sale",
      action: "Set the price to €99.00",
      reason: "The newsletter from Monday promises €99.00.",
      held: true,
      ifFirst: {
        value: "€99.00",
        end: "€109.00",
        note: "The €10.00 is added on top of the sale price. That is more than the newsletter says.",
      },
    },
    {
      id: "supplier",
      agent: "Supplier prices",
      action: "Raise the price by €10.00",
      reason: "The supplier charges more for oak.",
      unchecked: "when the increase starts. The supplier’s email has no date.",
      held: true,
      ifFirst: {
        value: "€139.00",
        end: "€99.00",
        lost: true,
        note: "The sale sets a fixed price, so the increase is lost.",
        unchecked: "if €99.00 still covers the new cost.",
      },
    },
  ],
}

const work: { agent: string; steps: (AgentStep & { status: "done" })[] }[] = [
  {
    agent: "Winter sale",
    steps: [
      { id: "1", label: "Read the newsletter", seconds: 5, status: "done" },
      { id: "2", label: "Found 14 products", seconds: 12, status: "done" },
      { id: "3", label: "Stopped before the storage set", seconds: 2, status: "done" },
    ],
  },
  {
    agent: "Supplier prices",
    steps: [
      { id: "1", label: "Read the supplier’s email", seconds: 7, status: "done" },
      { id: "2", label: "Matched 3 oak products", seconds: 16, status: "done" },
      { id: "3", label: "Stopped before the storage set", seconds: 2, status: "done" },
    ],
  },
]

export type CollisionDemoProps = {
  /** Skips the agents' work and shows the warning right away. */
  instant?: boolean
  /** The earlier decision, when the person comes back to this page. */
  decision?: CollisionDecision
  onDecision?: (decision: CollisionDecision) => void
  /** Every change the person allowed is made. */
  onDone?: () => void
}

export function CollisionDemo({ instant = false, decision: given, onDecision, onDone }: CollisionDemoProps) {
  // Only what was decided before this page opened. The page also passes new decisions back in while they still play.
  const [earlier] = useState(given)
  const [count, setCount] = useState(instant ? 3 : 0)
  const [decision, setDecision] = useState(earlier)
  const [progress, setProgress] = useState<CollisionProgress | undefined>(() => (earlier ? finishedProgress(earlier) : undefined))
  const working = count < 3
  const done = progress !== undefined && Object.values(progress).every((state) => state.status === "done")

  useEffect(() => {
    if (done) onDone?.()
    // Tells the page once. It passes a new function on every render.
  }, [done])

  useEffect(() => {
    if (count >= 3) return
    const timer = setTimeout(() => setCount(count + 1), 900)
    return () => clearTimeout(timer)
  }, [count])

  // Plays the two changes one after the other, as a real server would.
  useEffect(() => {
    if (!decision || earlier) return
    let stopped = false
    const play = async () => {
      const steps = planSteps(collision, decision).filter((step) => !step.skipped)
      const now: CollisionProgress = Object.fromEntries(steps.map((step) => [step.change.id, { status: "waiting" as const }]))
      const show = (id: string, state: CollisionProgress[string]) => {
        now[id] = state
        if (!stopped) setProgress({ ...now })
      }
      for (const step of steps) {
        show(step.change.id, { status: "working" })
        await wait(1500)
        show(step.change.id, { status: "done", value: step.value ?? undefined })
      }
    }
    void play()
    return () => {
      stopped = true
    }
  }, [decision, earlier])

  return (
    <main className="min-h-0 flex-1 overflow-auto px-4 py-7 md:px-6">
      <div className="relative mx-auto max-w-170">
        <div className="mb-6 grid gap-x-6 gap-y-4 sm:grid-cols-2">
          {work.map(({ agent, steps }) => (
            <section key={agent} aria-label={agent}>
              <h2 className="mb-1 text-xs text-muted-foreground">{agent}</h2>
              <AgentSteps
                working={working}
                steps={steps.slice(0, count + 1).map((step, index) => (index < count ? step : { ...step, status: "running" }))}
              />
            </section>
          ))}
        </div>
        {!working && (
          <CollisionWarning
            collision={collision}
            defaultDecision={earlier}
            progress={progress}
            onDecide={async (next) => {
              await wait(500)
              setDecision(next)
              onDecision?.(next)
            }}
          />
        )}
      </div>
    </main>
  )
}

function finishedProgress(decision: CollisionDecision): CollisionProgress {
  return Object.fromEntries(
    planSteps(collision, decision)
      .filter((step) => !step.skipped)
      .map((step) => [step.change.id, { status: "done", value: step.value ?? undefined }])
  )
}
