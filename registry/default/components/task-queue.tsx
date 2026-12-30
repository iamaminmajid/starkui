"use client"

import * as React from "react"
import { ArrowDown, ArrowUp, ArrowUpToLine, GripVertical, Hourglass, LoaderCircle, TriangleAlert } from "lucide-react"

import {
  applyOrder,
  moveLimits,
  moveTo,
  sortQueue,
  type BlockReason,
  type QueueTask,
} from "@/registry/default/lib/task-queue"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

const button =
  "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 text-[0.8125rem] font-medium transition-[transform,background-color,opacity] active:scale-97 aria-disabled:pointer-events-none aria-disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"

const sameOrder = (a: string[], b: string[]) => a.length === b.length && a.every((id, index) => id === b[index])

/** The closest parent that scrolls, for dragging past the edge of the screen. */
function scrollParent(element: HTMLElement): HTMLElement {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(parent).overflowY) && parent.scrollHeight > parent.clientHeight) return parent
  }
  return (document.scrollingElement as HTMLElement | null) ?? document.documentElement
}

type RowProps = {
  id: string
  icon: React.ReactNode
  title: string
  /** Lines below the title. */
  children?: React.ReactNode
  /** Buttons at the end of the row. */
  end?: React.ReactNode
  /** A second row, shown while the task is being moved. */
  controls?: React.ReactNode
  lifted?: boolean
  register: (id: string, element: HTMLElement) => () => void
} & Pick<React.ComponentProps<"li">, "style" | "className" | "onKeyDown">

function Row({ id, icon, title, children, end, controls, lifted, register, className, ...props }: RowProps) {
  return (
    <li
      ref={(element) => (element ? register(id, element) : undefined)}
      data-slot="task-queue-item"
      data-task={id}
      className={cn(
        "relative rounded-xl border border-transparent",
        lifted && "z-10 border-border bg-card text-card-foreground shadow-lift",
        className
      )}
      {...props}
    >
      <div className="grid grid-cols-[1rem_minmax(0,1fr)_auto] items-start gap-x-3 py-2.5 pr-1.5 pl-3">
        <span className="flex h-5 items-center justify-center text-[0.8125rem] text-muted-foreground tabular-nums [&_svg]:size-4 [&_svg]:stroke-2">
          {icon}
        </span>
        <div className="min-w-0">
          <div className="font-medium text-pretty wrap-anywhere">{title}</div>
          <div className="text-xs/5 text-muted-foreground">{children}</div>
        </div>
        {end}
      </div>
      {controls}
    </li>
  )
}

function Unchecked({ task }: { task: QueueTask }) {
  if (!task.unchecked) return null
  return (
    <div className="text-foreground">
      <span className="font-medium text-attention">Not checked:</span> {task.unchecked}
    </div>
  )
}

function Why({ reason }: { reason: BlockReason }) {
  if (reason.type === "person")
    return (
      <div className="text-foreground">
        <span className="font-medium text-attention">Needs you:</span> {reason.label}
      </div>
    )
  if (reason.type === "outside") return <div>Waiting for {reason.label}</div>
  if (reason.type === "task") return <div>Waiting for “{reason.task.title}”, which is blocked too</div>
  return (
    <div className={flagged}>
      {reason.type === "missing"
        ? "It needs a task that is not in this list. Nobody knows if that one is finished."
        : "It is in a circle of tasks that need each other, so it can never start."}
    </div>
  )
}

export type TaskQueueProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** All tasks. Their order is the order of the queue. */
  tasks: QueueTask[]
  /**
   * Gets the ids under "Next" in their new order. Store it and pass the new `tasks` before the promise resolves.
   * If it rejects, the queue goes back to the order in `tasks`. Leave this out to show the queue without moving.
   */
  onReorder?: (order: string[], moved: QueueTask) => void | Promise<unknown>
  /** Adds a button to tasks that need a person. Open the question or the approval there. */
  onResolve?: (task: QueueTask) => void
  /** How many tasks may run at once. */
  limit?: number
}

type Drag = { id: string; dy: number; to: number; height: number; stop?: string }
type Moving = { id: string; order: string[] }

/** What agents are doing, what comes next and what can't start. "Next" can be put in another order. */
export function TaskQueue({ tasks, onReorder, onResolve, limit, className, ...props }: TaskQueueProps) {
  const baseId = React.useId()
  const root = React.useRef<HTMLDivElement>(null)
  const elements = React.useRef(new Map<string, HTMLElement>())
  const positions = React.useRef({ width: 0, tops: new Map<string, number>() })
  // The order the person just chose, until the new tasks arrive.
  const [pending, setPending] = React.useState<string[] | null>(null)
  const [save, setSave] = React.useState<"idle" | "saving" | "failed">("idle")
  const lastSave = React.useRef<Promise<void> | null>(null)
  // Picked up with a click or a key. Nothing is saved before "Done".
  const [moving, setMoving] = React.useState<Moving | null>(null)
  const [drag, setDrag] = React.useState<Drag | null>(null)
  const grab = React.useRef<{ id: string; pointer: number; startY: number; y: number; offset: number; active: boolean } | null>(null)
  const wasDragged = React.useRef(false)
  const focusNext = React.useRef<HTMLElement | null>(null)
  const [message, setMessage] = React.useState("")

  const { running, next, blocked } = sortQueue(tasks)
  const titles = new Map(tasks.map((task) => [task.id, task]))
  const shown = applyOrder(next, moving?.order ?? pending ?? [])
  const ids = shown.map((task) => task.id)
  const dragFrom = drag ? ids.indexOf(drag.id) : -1
  // Things that need a person come first. The rest keeps its order.
  const held = [...blocked].sort((a, b) => Number(b.reason.type === "person") - Number(a.reason.type === "person"))
  const needPerson = blocked.filter(({ reason }) => reason.type === "person").length

  const register = React.useCallback((id: string, element: HTMLElement) => {
    elements.current.set(id, element)
    return () => {
      if (elements.current.get(id) === element) elements.current.delete(id)
    }
  }, [])

  const grip = (id: string) => elements.current.get(id)?.querySelector<HTMLElement>("[data-grip]") ?? null

  const commit = async (order: string[], id: string) => {
    if (sameOrder(order, applyOrder(next, pending ?? []).map((task) => task.id))) return
    setPending(order)
    setSave("saving")
    // One save at a time, so an older order can never arrive last.
    const before = lastSave.current
    const work = (async () => {
      await before?.catch(() => {})
      await onReorder?.(order, titles.get(id)!)
    })()
    lastSave.current = work
    let result: "idle" | "failed" = "idle"
    try {
      await work
    } catch {
      result = "failed"
    }
    if (lastSave.current !== work) return
    lastSave.current = null
    setPending(null)
    setSave(result)
  }

  const say = (id: string, order: string[]) => `${titles.get(id)?.title}: place ${order.indexOf(id) + 1} of ${order.length}.`

  const pickUp = (id: string) => {
    // Picking up another task keeps what was already moved.
    if (moving) void commit(ids, moving.id)
    // Safari doesn't focus a clicked button, and the arrow keys need the focus. This also scrolls the controls into view.
    focusNext.current = grip(id)
    setMoving({ id, order: ids })
    setSave((state) => (state === "failed" ? "idle" : state))
    setMessage(`Picked up. ${say(id, ids)} Move it with the arrow keys, Enter to finish, Escape to cancel.`)
  }

  const finish = (keep: boolean) => {
    if (!moving) return
    focusNext.current = grip(moving.id)
    if (keep) void commit(ids, moving.id)
    setMoving(null)
    setMessage(keep ? `Dropped. ${say(moving.id, ids)}` : "Canceled. The order did not change.")
  }

  const step = (to: "up" | "down" | "top" | "bottom") => {
    if (!moving) return
    const from = ids.indexOf(moving.id)
    const limits = moveLimits(shown, moving.id)
    const wanted = to === "up" ? from - 1 : to === "down" ? from + 1 : to === "top" ? 0 : ids.length - 1
    const index = Math.min(Math.max(wanted, limits.min), limits.max)
    const stop =
      wanted < limits.min && limits.above
        ? `Needs “${limits.above.title}” first`
        : wanted > limits.max && limits.below
          ? `Needed by “${limits.below.title}”`
          : undefined
    const order = moveTo(ids, moving.id, index)
    // Moving an element in the page can drop its focus.
    focusNext.current = document.activeElement as HTMLElement | null
    setMoving({ id: moving.id, order })
    setMessage(`${say(moving.id, order)}${stop ? ` ${stop}.` : ""}`)
  }

  /** Places the dragged row under the pointer and finds where it would land. */
  const track = (): Drag | null => {
    const held = grab.current
    const row = held && elements.current.get(held.id)
    const from = held ? ids.indexOf(held.id) : -1
    if (!held?.active || !row || !root.current || from < 0) return null
    const rows = ids.map((id) => elements.current.get(id)!)
    const limits = moveLimits(shown, held.id)
    const first = rows[limits.min]!
    const last = rows[limits.max]!
    const wanted = held.y - root.current.getBoundingClientRect().top - held.offset - row.offsetTop
    const top = first.offsetTop - row.offsetTop
    const bottom = last.offsetTop + last.offsetHeight - row.offsetTop - row.offsetHeight
    // Past its limit the row only gives a little, so it feels stopped.
    const dy = wanted < top ? top + (wanted - top) * 0.12 : wanted > bottom ? bottom + (wanted - bottom) * 0.12 : wanted
    let to = from
    rows.forEach((other, index) => {
      const middle = other.offsetTop + other.offsetHeight / 2
      if (index >= limits.min && index < to && row.offsetTop + dy < middle) to = index
      if (index <= limits.max && index > to && row.offsetTop + row.offsetHeight + dy > middle) to = index
    })
    const stop =
      wanted < top - 10 && limits.above
        ? `Needs “${limits.above.title}” first`
        : wanted > bottom + 10 && limits.below
          ? `Needed by “${limits.below.title}”`
          : undefined
    const now = { id: held.id, dy, to, height: row.offsetHeight, stop }
    setDrag(now)
    return now
  }

  const endDrag = (keep: boolean) => {
    // Measured again, because the last pointer move may not be on the screen yet.
    const last = track()
    const wasActive = grab.current?.active
    grab.current = null
    if (!wasActive) return
    // The browser still sends a click after a drag. It must not pick the task up again.
    wasDragged.current = true
    // Rows settle from where they are on the screen now.
    if (root.current) {
      const start = root.current.getBoundingClientRect().top
      for (const [id, element] of elements.current) positions.current.tops.set(id, element.getBoundingClientRect().top - start)
    }
    setDrag(null)
    if (!keep || !last) {
      setMessage("Canceled. The order did not change.")
      return
    }
    const order = moveTo(ids, last.id, last.to)
    setMoving(null)
    setMessage(`Dropped. ${say(last.id, order)}`)
    void commit(order, last.id)
  }

  // The window listeners below live longer than one render, so they always call the newest version.
  const latest = React.useRef({ track, endDrag })
  React.useLayoutEffect(() => {
    latest.current = { track, endDrag }
  })

  const stopListening = React.useRef<(() => void) | null>(null)
  React.useEffect(() => () => stopListening.current?.(), [])

  const startGrab = (event: React.PointerEvent<HTMLElement>, id: string) => {
    if (event.button !== 0 || grab.current || !root.current) return
    const row = elements.current.get(id)
    if (!row) return
    wasDragged.current = false
    grab.current = {
      id,
      pointer: event.pointerId,
      startY: event.clientY,
      y: event.clientY,
      offset: event.clientY - root.current.getBoundingClientRect().top - row.offsetTop,
      active: false,
    }
    let frame = 0
    const scroller = scrollParent(root.current)
    const scroll = () => {
      frame = requestAnimationFrame(scroll)
      const y = grab.current?.y ?? 0
      const box = scroller.getBoundingClientRect()
      const isPage = scroller === document.scrollingElement
      const top = isPage ? 0 : Math.max(box.top, 0)
      const bottom = isPage ? window.innerHeight : Math.min(box.bottom, window.innerHeight)
      const speed = y < top + 56 ? (y - top - 56) / 5 : y > bottom - 56 ? (y - bottom + 56) / 5 : 0
      if (speed) scroller.scrollTop += Math.max(-14, Math.min(14, speed))
    }
    const move = (event: PointerEvent) => {
      const held = grab.current
      if (!held || event.pointerId !== held.pointer) return
      held.y = event.clientY
      if (!held.active && Math.abs(held.y - held.startY) > 4) {
        held.active = true
        setSave((state) => (state === "failed" ? "idle" : state))
        frame = requestAnimationFrame(scroll)
      }
      latest.current.track()
    }
    const end = (keep: boolean) => {
      stopListening.current?.()
      latest.current.endDrag(keep)
    }
    const up = (event: PointerEvent) => event.pointerId === grab.current?.pointer && end(true)
    const cancel = (event: PointerEvent) => event.pointerId === grab.current?.pointer && end(false)
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !grab.current?.active) return
      event.preventDefault()
      event.stopPropagation()
      end(false)
    }
    const onScroll = () => void latest.current.track()
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", up)
    window.addEventListener("pointercancel", cancel)
    window.addEventListener("keydown", key, true)
    window.addEventListener("scroll", onScroll, true)
    stopListening.current = () => {
      cancelAnimationFrame(frame)
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", up)
      window.removeEventListener("pointercancel", cancel)
      window.removeEventListener("keydown", key, true)
      window.removeEventListener("scroll", onScroll, true)
      stopListening.current = null
    }
  }

  // Agents keep working while a person moves things. A task that just started or got blocked can't be moved any more.
  const active = drag?.id ?? moving?.id
  const lost = active !== undefined && !ids.includes(active)
  const lostText = lost
    ? `“${titles.get(active)?.title ?? "This task"}” ${running.some((task) => task.id === active) ? "just started" : "is no longer next"}, so it can’t be moved.`
    : null
  React.useLayoutEffect(() => {
    if (!lostText) return
    stopListening.current?.()
    grab.current = null
    setDrag(null)
    setMoving(null)
    setMessage(lostText)
    // The focused button went away with the task.
    if (document.activeElement === document.body) root.current?.focus({ preventScroll: true })
  }, [lostText])

  // If the list changes during a drag, the row stays under the pointer.
  const key = ids.join("\n")
  React.useLayoutEffect(() => {
    latest.current.track()
  }, [key])

  // Rows and headings slide to their new place, also from one group to another.
  React.useLayoutEffect(() => {
    const target = focusNext.current
    focusNext.current = null
    if (target?.isConnected && document.activeElement !== target) target.focus({ preventScroll: true })
    if (target) target.closest("li")?.scrollIntoView?.({ block: "nearest" })

    const width = root.current?.offsetWidth ?? 0
    const before = positions.current
    const tops = new Map([...elements.current].map(([id, element]) => [id, element.offsetTop]))
    positions.current = { width, tops }
    // Hidden, resized or shown for the first time: nothing moved.
    if (width === 0 || width !== before.width || drag) return
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return
    for (const [id, element] of elements.current) {
      const from = before.tops.get(id)
      const by = from === undefined ? 0 : from - tops.get(id)!
      if (from === undefined) element.animate?.([{ opacity: 0 }, {}], { duration: 300, easing: "ease-out" })
      else if (Math.abs(by) > 0.5)
        element.animate?.([{ transform: `translateY(${by}px)` }, { transform: "none" }], {
          duration: 380,
          easing: "cubic-bezier(0.2, 0.9, 0.25, 1)",
        })
    }
  })

  const heading = (name: string, label: string, count: React.ReactNode, extra?: React.ReactNode) => (
    <div
      ref={(element) => (element ? register(`heading:${name}`, element) : undefined)}
      className="mb-1 flex min-h-7 flex-wrap items-baseline gap-x-2 border-b px-3 pb-2 text-[0.8125rem]/5"
    >
      <h3 id={`${baseId}-${name}`} className="font-medium">
        {label}
      </h3>
      <span className="text-muted-foreground tabular-nums">{count}</span>
      {extra}
    </div>
  )

  const line = (task: QueueTask, fallback?: string) => [task.agent ?? fallback, task.detail].filter(Boolean).join(" · ")

  const nextRow = (task: QueueTask, index: number) => {
    const dragged = drag?.id === task.id
    const picked = moving?.id === task.id
    const limits = moveLimits(shown, task.id)
    let place = index
    if (drag && dragFrom >= 0) {
      if (dragged) place = drag.to
      else if (index > dragFrom && index <= drag.to) place = index - 1
      else if (index < dragFrom && index >= drag.to) place = index + 1
    }
    const shift = dragged ? drag.dy : drag ? (place - index) * drag.height : 0
    const waitsFor = (task.needs ?? []).map((id) => titles.get(id)!).filter((other) => other.state !== "done")
    const wrongWay = waitsFor.filter((other) => ids.indexOf(other.id) > index)
    return (
      <Row
        key={task.id}
        id={task.id}
        icon={
          <>
            <span className="sr-only">Place </span>
            {place + 1}
          </>
        }
        title={task.title}
        lifted={dragged || picked}
        register={register}
        style={shift ? { transform: `translateY(${shift}px)` } : undefined}
        className={cn(
          drag && !dragged && "transition-transform duration-250 ease-out motion-reduce:transition-none",
          !drag && "transition-[background-color,border-color,box-shadow] duration-200 motion-reduce:transition-none"
        )}
        onKeyDown={(event) => {
          if (!picked || event.metaKey || event.ctrlKey || event.altKey) return
          const to = ({ ArrowUp: "up", ArrowDown: "down", Home: "top", End: "bottom" } as const)[event.key]
          if (to) step(to)
          else if (event.key === "Escape") finish(false)
          else return
          event.preventDefault()
          event.stopPropagation()
        }}
        end={
          onReorder && (
            <button
              type="button"
              data-grip
              aria-label={`Move ${task.title}`}
              aria-pressed={picked}
              aria-describedby={`${baseId}-help`}
              onPointerDown={(event) => startGrab(event, task.id)}
              onClick={(event) => {
                // A key press has no click count, so it always counts.
                if (wasDragged.current && event.detail > 0) return void (wasDragged.current = false)
                if (picked) finish(true)
                else pickUp(task.id)
              }}
              className={cn(
                "-my-1.5 grid size-8 touch-none place-items-center rounded-lg text-muted-foreground transition-colors select-none hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring pointer-coarse:-my-3 pointer-coarse:size-11",
                dragged ? "cursor-grabbing text-foreground" : "cursor-grab",
                picked && "text-foreground"
              )}
            >
              <GripVertical aria-hidden className="size-4" />
            </button>
          )
        }
        controls={
          picked && (
            <div role="group" aria-label={`Move ${task.title}`} className="flex flex-wrap items-center gap-1.5 border-t py-2 pr-2 pl-3">
              <span className="mr-auto min-w-0 flex-1 basis-40 text-[0.8125rem]/5 text-muted-foreground">
                {`Place ${index + 1} of ${ids.length}. `}
                {index <= limits.min && limits.above
                  ? `Needs “${limits.above.title}” first.`
                  : index >= limits.max && limits.below
                    ? `Needed by “${limits.below.title}”.`
                    : "Not saved yet."}
              </span>
              <div className="flex items-center gap-1 max-sm:w-full">
                {(
                  [
                    ["top", "To the top", ArrowUpToLine, index <= limits.min],
                    ["up", "Up", ArrowUp, index <= limits.min],
                    ["down", "Down", ArrowDown, index >= limits.max],
                  ] as const
                ).map(([to, label, Icon, end]) => (
                  <button
                    key={to}
                    type="button"
                    aria-label={label}
                    title={label}
                    // Not `disabled`: that would drop keyboard focus at the end of the list.
                    aria-disabled={end}
                    onClick={() => step(to)}
                    className={cn(button, "w-8 px-0 hover:bg-muted pointer-coarse:size-10")}
                  >
                    <Icon aria-hidden className="size-4" />
                  </button>
                ))}
                <button type="button" onClick={() => finish(false)} className={cn(button, "ml-auto hover:bg-muted")}>
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => finish(true)}
                  className={cn(button, "bg-primary text-primary-foreground shadow-xs hover:opacity-90")}
                >
                  Done
                </button>
              </div>
            </div>
          )
        }
      >
        {dragged && drag.stop ? (
          <div className="truncate font-medium text-foreground">{drag.stop}</div>
        ) : (
          <div>{line(task, "Any agent")}</div>
        )}
        {waitsFor.length > 0 && (
          <div>
            {wrongWay.length > 0
              ? `Can’t start before “${wrongWay[0]!.title}”, which is further down`
              : `Starts after ${waitsFor.map((other) => `“${other.title}”`).join(" and ")}`}
          </div>
        )}
        <Unchecked task={task} />
      </Row>
    )
  }

  return (
    <div
      ref={root}
      tabIndex={-1}
      data-slot="task-queue"
      className={cn("relative space-y-7 text-sm outline-none", drag && "cursor-grabbing select-none", className)}
      {...props}
    >
      <section aria-labelledby={`${baseId}-running`}>
        {heading("running", "Running", limit === undefined ? running.length : `${running.length} of ${limit} at once`)}
        {running.length === 0 ? (
          <p className="px-3 py-2.5 text-muted-foreground">No agent is working right now.</p>
        ) : (
          <ul>
            {running.map((task) => (
              <Row
                key={task.id}
                id={task.id}
                icon={<LoaderCircle aria-hidden className="animate-spin" />}
                title={task.title}
                register={register}
              >
                {task.agent && <span>{task.agent}</span>}
                {task.agent && task.detail && " · "}
                {task.detail && (
                  <span
                    key={task.detail}
                    className="animate-agent-shine bg-[linear-gradient(100deg,var(--muted-foreground)_40%,var(--foreground)_50%,var(--muted-foreground)_60%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none motion-reduce:bg-none motion-reduce:text-muted-foreground"
                  >
                    {task.detail}
                  </span>
                )}
                <Unchecked task={task} />
              </Row>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby={`${baseId}-next`}>
        {heading(
          "next",
          "Next",
          next.length,
          <span className={cn("ml-auto", save === "failed" ? flagged : "text-muted-foreground")}>
            {save === "saving" && "Saving the order"}
            {save === "failed" && "The new order was not confirmed. This is the last one we know."}
          </span>
        )}
        {next.length === 0 ? (
          <p className="px-3 py-2.5 text-muted-foreground">
            {blocked.length > 0 ? "Nothing can start. Everything that waits is blocked." : "Nothing is waiting."}
          </p>
        ) : (
          <ol>{shown.map(nextRow)}</ol>
        )}
      </section>

      {held.length > 0 && (
        <section aria-labelledby={`${baseId}-blocked`}>
          {heading(
            "blocked",
            "Blocked",
            held.length,
            needPerson > 0 && (
              <span className="text-attention">
                {needPerson} {needPerson === 1 ? "needs" : "need"} you
              </span>
            )
          )}
          <ul>
            {held.map(({ task, reason, holdsUp }) => (
              <Row
                key={task.id}
                id={task.id}
                icon={
                  reason.type === "person" ? (
                    <span className="size-2 rounded-full bg-attention" />
                  ) : reason.type === "outside" || reason.type === "task" ? (
                    <Hourglass aria-hidden />
                  ) : (
                    <TriangleAlert aria-hidden className="text-attention" />
                  )
                }
                title={task.title}
                register={register}
                end={
                  onResolve &&
                  reason.type === "person" && (
                    <button
                      type="button"
                      aria-label={`${reason.action ?? "Open"}: ${task.title}`}
                      onClick={() => onResolve(task)}
                      className={cn(button, "mr-1.5 border bg-background shadow-xs hover:bg-muted")}
                    >
                      {reason.action ?? "Open"}
                    </button>
                  )
                }
              >
                <Why reason={reason} />
                <div>
                  {[line(task), holdsUp > 0 && `Holds up ${holdsUp} other ${holdsUp === 1 ? "task" : "tasks"}`].filter(Boolean).join(" · ")}
                </div>
                <Unchecked task={task} />
              </Row>
            ))}
          </ul>
        </section>
      )}

      <p id={`${baseId}-help`} hidden>
        Drag it, or press Enter and use the arrow keys.
      </p>
      <div role="status" className="sr-only">
        {message}
        {save === "failed" && " The new order was not confirmed. This is the last one we know."}
      </div>
    </div>
  )
}
