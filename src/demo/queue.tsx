import { useEffect, useRef, useState } from "react"

import { AgentQuestion } from "@/registry/default/components/agent-question"
import { TaskQueue } from "@/registry/default/components/task-queue"
import { applyOrder, nextToStart, type QueueTask } from "@/registry/default/lib/task-queue"

const limit = 2

// Made-up tasks. Nothing here talks to a real agent.
const start: QueueTask[] = [
  { id: "complaints", title: "Sort 48 complaints about cracked lids", agent: "Support", state: "running", detail: "Reading message 31 of 48" },
  { id: "stock", title: "Count the large lids in stock", agent: "Operations", state: "running", detail: "Comparing two warehouse lists" },
  { id: "replace", title: "Send new lids to 12 customers", agent: "Operations", state: "waiting", detail: "Promised for today", needs: ["stock"] },
  {
    id: "invoices",
    title: "Remind 9 customers about open invoices",
    agent: "Billing",
    state: "waiting",
    detail: "Due today",
    unchecked: "if two of them paid this morning. The bank did not answer.",
  },
  { id: "refunds", title: "Prepare 3 refunds", agent: "Billing", state: "waiting", detail: "Asks you before any money moves" },
  { id: "supplier", title: "Write to the supplier about the cracks", agent: "Operations", state: "waiting", needs: ["complaints"] },
  { id: "report", title: "Sum up the week for the team", state: "waiting", detail: "Due Friday", needs: ["supplier"] },
  { id: "customs", title: "Correct the customs form for Zurich", agent: "Operations", state: "waiting", blockedBy: { type: "outside", label: "a reply from the carrier, asked at 09:10" } },
  {
    id: "discount",
    title: "Offer a discount to 212 customers",
    agent: "Support",
    state: "waiting",
    blockedBy: { type: "person", label: "how much the discount may be", action: "Answer" },
  },
  { id: "banner", title: "Put the discount on the website", agent: "Support", state: "waiting", needs: ["discount"] },
]

const activity: Record<string, string> = {
  replace: "Checking the addresses",
  invoices: "Looking up open invoices",
  refunds: "Reading the order history",
  supplier: "Collecting photos of the cracks",
  report: "Reading this week’s tasks",
  discount: "Picking the customers",
  banner: "Opening the website",
}

/** Fills free places the way a server would. */
function fill(tasks: QueueTask[]): QueueTask[] {
  let list = tasks
  while (list.filter((task) => task.state === "running").length < limit) {
    const next = nextToStart(list)
    if (!next) break
    list = list.map((task) => (task.id === next.id ? { ...task, state: "running", detail: activity[task.id] } : task))
  }
  return list
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function QueueDemo({ className }: { className?: string }) {
  const [tasks, setTasks] = useState(start)
  const [asking, setAsking] = useState(false)
  const question = useRef<HTMLDivElement>(null)

  // Two tasks finish while you look, so you can see the next ones start.
  useEffect(() => {
    const finish = (id: string) => () => setTasks((all) => fill(all.map((task) => (task.id === id ? { ...task, state: "done" } : task))))
    const timers = [setTimeout(finish("stock"), 9_000), setTimeout(finish("complaints"), 24_000)]
    return () => timers.forEach(clearTimeout)
  }, [])

  useEffect(() => {
    if (!asking) return
    question.current?.scrollIntoView({ block: "nearest" })
    question.current?.querySelector("form")?.focus({ preventScroll: true })
  }, [asking])

  return (
    <div className={className}>
      {asking && (
        <div ref={question} className="mb-7">
          <AgentQuestion
            question="How much discount may I offer?"
            reason="The rules only cover single customers, not 212 at once."
            options={[
              { id: "10", label: "10%", outcome: "Costs up to €1,900 if everyone uses it." },
              { id: "5", label: "5%", outcome: "Costs up to €950 if everyone uses it.", unchecked: "if 5% is enough to bring anyone back." },
            ]}
            untilAnswered="Until you answer, two tasks stay blocked."
            onAnswer={async ({ text }) => {
              await wait(600)
              setTasks((all) => fill(all.map((task) => (task.id === "discount" ? { ...task, blockedBy: undefined, detail: `You said: ${text}` } : task))))
              await wait(900)
              setAsking(false)
            }}
          />
        </div>
      )}
      <TaskQueue
        tasks={tasks}
        limit={limit}
        onResolve={() => setAsking(true)}
        onReorder={async (order) => {
          await wait(500)
          setTasks((all) => applyOrder(all, order))
        }}
      />
    </div>
  )
}
