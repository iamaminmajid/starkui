// docs: overview | Task queue
import { useState } from "react"

import { TaskQueue } from "@/registry/default/components/task-queue"
import { applyOrder, type QueueTask } from "@/registry/default/lib/task-queue"

const start: QueueTask[] = [
  { id: "stock", title: "Count the lids", agent: "Operations", state: "running", detail: "Comparing two lists" },
  { id: "send", title: "Send new lids", state: "waiting", needs: ["stock"] },
  { id: "remind", title: "Remind 9 customers", state: "waiting", unchecked: "if two of them already paid." },
  { id: "prices", title: "Compare carrier prices", state: "waiting" },
  {
    id: "offer",
    title: "Offer a discount",
    state: "waiting",
    blockedBy: { type: "person", label: "how much it may be", action: "Answer" },
  },
]

export default function Example() {
  const [tasks, setTasks] = useState(start)

  return (
    <TaskQueue
      limit={2}
      tasks={tasks}
      // Save the order on your server first, then pass the new tasks.
      onReorder={(order) => setTasks((all) => applyOrder(all, order))}
      onResolve={() => {}}
    />
  )
}
