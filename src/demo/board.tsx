import { useEffect, useRef, useState } from "react"

import { AgentBoard } from "@/registry/default/components/agent-board"
import { AgentSteps, type AgentStep } from "@/registry/default/components/agent-steps"
import type { BoardAgent } from "@/registry/default/lib/agent-board"

// Made-up agents. Times count back from when the page opens.
const ago = (seconds: number) => new Date(Date.now() - seconds * 1000)
const every = (step: number, from: number, to: number) => {
  const times: Date[] = []
  // Uneven on purpose. Real work does not tick like a clock.
  for (let at = from, i = 0; at > to; at -= step * (0.6 + ((i * 7) % 5) * 0.2), i++) times.push(ago(at))
  return times
}

/** The runs from the sidebar that wait for a person. */
const waitingRuns: Record<string, () => BoardAgent> = {
  refund: () => ({
    id: "refund",
    task: "Refund Mira Osei",
    agent: "Support",
    signals: every(9, 300, 240),
    asks: { question: "May I refund €84.00?", since: ago(240), action: "Review" },
    unchecked: ["if someone already sent a replacement"],
  }),
  email: () => ({
    id: "email",
    task: "Email 212 customers",
    agent: "Operations",
    asks: { question: "Is this email about the delay right?", since: ago(26 * 60), action: "Review" },
    unchecked: ["the last day to change an address"],
  }),
}

type Worker = BoardAgent & { script: string[]; done: AgentStep[]; pace: number }

const startWorkers = (): Worker[] => [
  {
    id: "prices",
    task: "Compare carrier prices",
    agent: "Operations",
    startedAt: ago(11 * 60),
    signals: every(38, 230, 8),
    step: "Open the price page of the third carrier",
    attempts: 5,
    problem: "The page now asks for a login.",
    script: [],
    done: [],
    pace: 0,
  },
  {
    id: "payments",
    task: "Match 1,240 payments to invoices",
    agent: "Billing",
    startedAt: ago(9 * 60),
    signals: every(7, 298, 2),
    step: "Matching payments from 18 December",
    script: ["Matching payments from 19 December", "Matching payments from 20 December", "Looking up 3 payments without a number"],
    done: [
      { id: "1", label: "Read the bank export", detail: "1,240 payments", status: "done", seconds: 21 },
      { id: "2", label: "Matched payments up to 17 December", detail: "871 of 874", status: "done", seconds: 402 },
    ],
    unchecked: ["3 payments have no invoice number"],
    pace: 6,
  },
  {
    id: "questions",
    task: "Answer 18 delivery questions",
    agent: "Support",
    startedAt: ago(4 * 60),
    signals: every(11, 240, 3),
    step: "Writing answer 7 of 18",
    script: ["Looking up order #20911", "Writing answer 8 of 18", "Looking up order #20915", "Writing answer 9 of 18"],
    done: [
      { id: "1", label: "Sorted the questions", detail: "18 about delivery", status: "done", seconds: 14 },
      { id: "2", label: "Wrote 6 answers", status: "done", seconds: 176 },
    ],
    pace: 5,
  },
  {
    // Goes quiet, so it moves up while you watch.
    id: "translate",
    task: "Translate the return policy",
    agent: "Content",
    startedAt: ago(3 * 60),
    signals: every(8, 180, 44),
    quietLimit: 60,
    step: "Translating section 4 into Polish",
    script: [],
    done: [{ id: "1", label: "Translated sections 1 to 3", status: "done", seconds: 120 }],
    pace: 0,
  },
  {
    id: "pickup",
    task: "Book the pickup for the late parcels",
    agent: "Operations",
    startedAt: ago(20 * 60),
    signals: every(20, 290, 270),
    step: "Asking the carrier for a time",
    waitsFor: "email",
    script: ["Comparing 2 free times", "Asking the carrier for a time"],
    done: [{ id: "1", label: "Counted the parcels", detail: "221", status: "done", seconds: 9 }],
    pace: 6,
  },
  {
    id: "month",
    task: "Close the books for December",
    agent: "Billing",
    startedAt: ago(6 * 60),
    waitsFor: "payments",
    script: [],
    done: [],
    pace: 0,
  },
]

export type BoardDemoProps = {
  /** Ids of the runs in the sidebar that still wait for a person. */
  openRuns: string[]
  onOpenRun: (id: string) => void
  className?: string
}

export function BoardDemo({ openRuns, onOpenRun, className }: BoardDemoProps) {
  const [asking] = useState(() => Object.values(waitingRuns).map((create) => create()))
  const [workers, setWorkers] = useState(startWorkers)
  const [updatedAt, setUpdatedAt] = useState(() => new Date())
  const [connected, setConnected] = useState(true)
  const ticks = useRef(0)

  const waiting = asking.filter((agent) => openRuns.includes(agent.id))
  const open = waiting.map((agent) => agent.id).join()

  useEffect(() => {
    if (!connected) return
    const timer = setInterval(() => {
      const tick = ++ticks.current
      const now = new Date()
      setUpdatedAt(now)
      setWorkers((all) =>
        all.map((worker) => {
          // Once the email is decided, the pickup can go on.
          const released = worker.waitsFor === "email" && !open.split(",").includes("email")
          const next: Worker = released ? { ...worker, waitsFor: undefined, signals: [now] } : worker
          if (!next.pace || next.waitsFor || tick % next.pace !== 0) return next
          const signals = [...(next.signals ?? []), now].slice(-80)
          const [step, ...rest] = next.script
          if (!step || tick % (next.pace * 3) !== 0) return { ...next, signals }
          return { ...next, signals, step, script: [...rest, step] }
        })
      )
    }, 1000)
    return () => clearInterval(timer)
  }, [connected, open])

  return (
    <div className={className}>
      <AgentBoard
        agents={[...waiting, ...workers]}
        updatedAt={updatedAt}
        staleAfter={5}
        onAnswer={(agent) => onOpenRun(agent.id)}
        onGiveTime={async (agent, until) => {
          await new Promise((resolve) => setTimeout(resolve, 500))
          setWorkers((all) => all.map((worker) => (worker.id === agent.id ? { ...worker, givenUntil: until } : worker)))
        }}
        renderDetails={(agent) => {
          const worker = workers.find((entry) => entry.id === agent.id)
          if (!worker?.done.length) return null
          const active = !worker.waitsFor && !worker.givenUntil && connected
          return (
            <AgentSteps
              working
              workingLabel="Steps so far"
              steps={active ? [...worker.done, { id: "now", label: worker.step!, status: "running" }] : worker.done}
            />
          )
        }}
      />
      <p className="mt-8 px-3.5 text-[0.8125rem]/5 text-muted-foreground">
        Only in this demo:{" "}
        <button
          type="button"
          onClick={() => setConnected(!connected)}
          className="font-medium text-foreground underline decoration-muted-foreground/50 underline-offset-3 hover:decoration-current"
        >
          {connected ? "Cut the connection" : "Connect again"}
        </button>
      </p>
    </div>
  )
}
