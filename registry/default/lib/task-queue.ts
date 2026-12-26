export type QueueBlocker =
  /** A person has to do something first. The only kind that shows in orange. */
  | { type: "person"; label: string; /** Text of the button, such as "Answer". */ action?: string }
  /** Something outside, such as a reply from a carrier. */
  | { type: "outside"; label: string }

export type QueueTask = {
  id: string
  title: string
  /** Keep finished tasks in the list while others need them. They are not shown. */
  state: "running" | "waiting" | "done"
  /** Who does it. Leave it out if any agent can take it. */
  agent?: string
  /** One short line: what a running agent does right now, or why a waiting task is here. */
  detail?: string
  /** Ids of tasks that have to finish first. */
  needs?: string[]
  /** Set this while something other than a task holds it up. */
  blockedBy?: QueueBlocker
  /** What the agent could not check about this task. */
  unchecked?: string
}

export type BlockReason =
  | QueueBlocker
  /** It needs a task that is blocked itself. */
  | { type: "task"; task: QueueTask }
  /** It needs a task that is not in the list, so nobody knows if that one is finished. */
  | { type: "missing" }
  /** Tasks that need each other. None of them can ever start. */
  | { type: "loop" }

export type BlockedTask = { task: QueueTask; reason: BlockReason; /** How many other tasks can't start before this one. */ holdsUp: number }

export type SortedQueue = { running: QueueTask[]; next: QueueTask[]; blocked: BlockedTask[] }

/** Splits the list into what runs, what comes next and what can't start. The order of `tasks` is the order of the queue. */
export function sortQueue(tasks: QueueTask[]): SortedQueue {
  const byId = new Map(tasks.map((task) => [task.id, task]))

  /** All waiting tasks that this one needs, also through others. */
  const waitsFor = (task: QueueTask) => {
    const found = new Set<string>()
    const open = [...(task.needs ?? [])]
    while (open.length > 0) {
      const id = open.pop()!
      const other = byId.get(id)
      if (found.has(id) || other?.state !== "waiting") continue
      found.add(id)
      open.push(...(other.needs ?? []))
    }
    return found
  }
  const waiting = tasks.filter((task) => task.state === "waiting")
  const chains = new Map(waiting.map((task) => [task.id, waitsFor(task)]))

  const reasonFor = (task: QueueTask): BlockReason | null => {
    if (task.blockedBy) return task.blockedBy
    if (task.needs?.some((id) => !byId.has(id))) return { type: "missing" }
    if (chains.get(task.id)!.has(task.id)) return { type: "loop" }
    for (const id of task.needs ?? []) {
      const other = byId.get(id)!
      if (other.state === "waiting" && reasonFor(other)) return { type: "task", task: other }
    }
    return null
  }

  const next: QueueTask[] = []
  const blocked: BlockedTask[] = []
  for (const task of waiting) {
    const reason = reasonFor(task)
    if (!reason) next.push(task)
    else blocked.push({ task, reason, holdsUp: waiting.filter((other) => other !== task && chains.get(other.id)!.has(task.id)).length })
  }
  return { running: tasks.filter((task) => task.state === "running"), next, blocked }
}

/** Puts the tasks named in `order` into that order. All others, such as blocked or new ones, keep their place. */
export function applyOrder(tasks: QueueTask[], order: string[]): QueueTask[] {
  const place = new Map(order.map((id, index) => [id, index]))
  const sorted = tasks.filter((task) => place.has(task.id)).sort((a, b) => place.get(a.id)! - place.get(b.id)!)
  let index = 0
  return tasks.map((task) => (place.has(task.id) ? sorted[index++]! : task))
}

export function moveTo(ids: string[], id: string, index: number): string[] {
  const rest = ids.filter((other) => other !== id)
  rest.splice(index, 0, id)
  return rest
}

export type MoveLimits = {
  min: number
  max: number
  /** The task that keeps it from going higher. */
  above?: QueueTask
  /** The task that keeps it from going lower. */
  below?: QueueTask
}

/** How far a task can move without starting before something it needs. `next` comes from `sortQueue`. */
export function moveLimits(next: QueueTask[], id: string): MoveLimits {
  const from = next.findIndex((task) => task.id === id)
  const needs = next[from]?.needs ?? []
  const limits: MoveLimits = { min: 0, max: next.length - 1 }
  next.forEach((other, index) => {
    if (index < from && needs.includes(other.id)) {
      limits.min = index + 1
      limits.above = other
    }
    if (index > from && !limits.below && other.needs?.includes(id)) {
      limits.max = index - 1
      limits.below = other
    }
  })
  return limits
}

/** The first task an agent can start right now, or undefined. Use this on the server, so the queue and the screen agree. */
export function nextToStart(tasks: QueueTask[], agent?: string): QueueTask | undefined {
  const done = new Set(tasks.filter((task) => task.state === "done").map((task) => task.id))
  return sortQueue(tasks).next.find(
    (task) => (task.needs ?? []).every((id) => done.has(id)) && (!agent || !task.agent || task.agent === agent)
  )
}
