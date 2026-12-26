import { useState } from "react"
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import { TaskQueue } from "@/registry/default/components/task-queue"
import { applyOrder, moveLimits, nextToStart, sortQueue, type QueueTask } from "@/registry/default/lib/task-queue"

const task = (id: string, extra: Partial<QueueTask> = {}): QueueTask => ({ id, title: `Task ${id}`, state: "waiting", ...extra })
const ids = (tasks: QueueTask[]) => tasks.map((item) => item.id).join("")
const abc = [task("a"), task("b"), task("c")]

const grip = (id: string) => screen.getByRole("button", { name: `Move Task ${id}` })
const nextOrder = () =>
  [...screen.getByRole("region", { name: "Next" }).querySelectorAll("[data-task]")].map((row) => row.getAttribute("data-task")).join("")
const press = (key: string) => fireEvent.keyDown(document.activeElement!, { key })
const click = (element: HTMLElement) => fireEvent.click(element)

// jsdom has no layout, so every row gets a height of 50 here.
beforeEach(() => {
  const index = (element: HTMLElement) => (element.tagName === "LI" ? [...document.querySelectorAll("li")].indexOf(element as HTMLLIElement) : 0)
  vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(function (this: HTMLElement) {
    return index(this) * 50
  })
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(50)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const pointer = (type: string, clientY: number) =>
  act(async () => {
    window.dispatchEvent(Object.assign(new MouseEvent(type, { clientY, bubbles: true }), { pointerId: 1 }))
  })
const grab = (id: string, clientY: number) =>
  act(async () => {
    grip(id).dispatchEvent(Object.assign(new MouseEvent("pointerdown", { clientY, button: 0, bubbles: true }), { pointerId: 1 }))
  })

function Live({ start, save }: { start: QueueTask[]; save?: (order: string[]) => void }) {
  const [tasks, setTasks] = useState(start)
  return (
    <TaskQueue
      tasks={tasks}
      onReorder={async (order) => {
        save?.(order)
        setTasks((all) => applyOrder(all, order))
      }}
    />
  )
}

test("sorts into running, next and blocked, and says why", () => {
  const { running, next, blocked } = sortQueue([
    task("a", { state: "running" }),
    task("b", { needs: ["a"] }),
    task("c", { needs: ["b", "old"] }),
    task("d", { blockedBy: { type: "person", label: "a price" } }),
    task("e", { needs: ["d"] }),
    task("f", { needs: ["e"] }),
    task("g", { needs: ["h"] }),
    task("h", { needs: ["g"] }),
    task("i", { needs: ["done"] }),
    task("done", { state: "done" }),
  ])
  expect([ids(running), ids(next)]).toEqual(["a", "bi"])
  expect(blocked.map(({ task, reason, holdsUp }) => [task.id, reason.type, holdsUp])).toEqual([
    ["c", "missing", 0],
    ["d", "person", 2],
    ["e", "task", 1],
    ["f", "task", 0],
    ["g", "loop", 1],
    ["h", "loop", 1],
  ])
})

test("a new order leaves blocked and unknown tasks where they are", () => {
  const all = [task("a"), task("x"), task("b"), task("c"), task("new")]
  expect(ids(applyOrder(all, ["c", "gone", "a", "b"]))).toBe("cxabnew")
})

test("limits a move to after what it needs and before what needs it", () => {
  const list = [task("a"), task("b", { needs: ["a"] }), task("c"), task("d", { needs: ["b"] })]
  expect(moveLimits(list, "b")).toMatchObject({ min: 1, max: 2, above: { id: "a" }, below: { id: "d" } })
  // An order that is already wrong must not trap the task.
  expect(moveLimits([list[1]!, list[0]!], "b")).toMatchObject({ min: 0, max: 1 })
})

test("only starts a task when everything it needs is done", () => {
  const list = [task("a", { state: "running" }), task("b", { needs: ["a"] }), task("c", { agent: "Billing" })]
  expect(nextToStart(list)?.id).toBe("c")
  expect(nextToStart(list, "Support")).toBeUndefined()
  expect(nextToStart([{ ...list[0]!, state: "done" }, list[1]!, list[2]!])?.id).toBe("b")
})

test("moves with the keyboard, keeps focus and saves once", async () => {
  const save = vi.fn()
  render(<Live start={abc} save={save} />)
  click(grip("c"))
  press("ArrowUp")
  press("ArrowUp")
  press("ArrowUp")
  expect(nextOrder()).toBe("cab")
  expect(document.activeElement).toBe(grip("c"))
  expect(save).not.toHaveBeenCalled()
  await act(async () => click(grip("c")))
  expect(save.mock.calls).toEqual([[["c", "a", "b"]]])
  expect(nextOrder()).toBe("cab")
  expect(screen.getByRole("status").textContent).toContain("Task c: place 1 of 3")
})

test("Escape puts the old order back", () => {
  const save = vi.fn()
  render(<Live start={abc} save={save} />)
  click(grip("a"))
  press("End")
  expect(nextOrder()).toBe("bca")
  press("Escape")
  expect(nextOrder()).toBe("abc")
  expect(save).not.toHaveBeenCalled()
})

test("can be moved with buttons alone, and stops at a task it needs", async () => {
  const save = vi.fn()
  render(<Live start={[task("a"), task("b"), task("c", { needs: ["a"] })]} save={save} />)
  click(grip("c"))
  click(screen.getByRole("button", { name: "To the top" }))
  expect(nextOrder()).toBe("acb")
  expect(screen.getByText(/Place 2 of 3\. Needs “Task a” first/)).toBeTruthy()
  await act(async () => click(screen.getByRole("button", { name: "Done" })))
  expect(save).toHaveBeenCalledWith(["a", "c", "b"])
  expect(document.activeElement).toBe(grip("c"))
})

test("drags a task to a new place", async () => {
  const save = vi.fn()
  render(<Live start={abc} save={save} />)
  await grab("a", 25)
  await pointer("pointermove", 90)
  await pointer("pointerup", 90)
  // The click that follows a drag must not pick the task up.
  fireEvent.click(grip("a"), { detail: 1 })
  expect(save.mock.calls).toEqual([[["b", "a", "c"]]])
  expect(nextOrder()).toBe("bac")
  expect(screen.queryByRole("button", { name: "Done" })).toBeNull()
})

test("a drag can’t go above a task it needs, and Escape cancels it", async () => {
  const save = vi.fn()
  render(<Live start={[task("a"), task("b", { needs: ["a"] }), task("c")]} save={save} />)
  await grab("b", 75)
  await pointer("pointermove", 5)
  expect(screen.getByText("Needs “Task a” first")).toBeTruthy()
  await pointer("pointerup", 5)
  expect(nextOrder()).toBe("abc")
  await grab("c", 125)
  await pointer("pointermove", 5)
  await act(async () => void fireEvent.keyDown(window, { key: "Escape" }))
  await pointer("pointerup", 5)
  expect(nextOrder()).toBe("abc")
  expect(save).not.toHaveBeenCalled()
})

test("goes back to the known order and says so when saving fails", async () => {
  render(<TaskQueue tasks={abc} onReorder={() => Promise.reject(new Error("offline"))} />)
  click(grip("a"))
  press("ArrowDown")
  await act(async () => click(grip("a")))
  expect(nextOrder()).toBe("abc")
  expect(within(screen.getByRole("region", { name: "Next" })).getByText(/was not confirmed/)).toBeTruthy()
})

test("sends one order at a time, and the last one wins", async () => {
  const done: (() => void)[] = []
  const onReorder = vi.fn(() => new Promise<void>((resolve) => done.push(resolve)))
  render(<TaskQueue tasks={abc} onReorder={onReorder} />)
  const down = async (id: string) => {
    click(grip(id))
    press("ArrowDown")
    await act(async () => click(grip(id)))
  }
  await down("a")
  await down("a")
  expect(nextOrder()).toBe("bca")
  expect(onReorder).toHaveBeenCalledTimes(1)
  await act(async () => done[0]!())
  expect(onReorder.mock.calls.map(([order]: any) => order.join(""))).toEqual(["bac", "bca"])
})

test("stops moving a task that an agent just started", () => {
  const onReorder = vi.fn()
  const { rerender } = render(<TaskQueue tasks={abc} onReorder={onReorder} />)
  click(grip("a"))
  press("ArrowDown")
  rerender(<TaskQueue tasks={[task("a", { state: "running" }), abc[1]!, abc[2]!]} onReorder={onReorder} />)
  expect(screen.getByRole("status").textContent).toContain("“Task a” just started")
  expect(screen.queryByRole("button", { name: "Done" })).toBeNull()
  expect(nextOrder()).toBe("bc")
  expect(onReorder).not.toHaveBeenCalled()
})

test("puts tasks that need a person first and offers a button only for those", () => {
  const onResolve = vi.fn()
  render(
    <TaskQueue
      tasks={[
        task("a", { blockedBy: { type: "outside", label: "the carrier" } }),
        task("b", { blockedBy: { type: "person", label: "a price", action: "Answer" }, unchecked: "the stock" }),
        task("c", { needs: ["b"] }),
      ]}
      onResolve={onResolve}
    />
  )
  const blocked = within(screen.getByRole("region", { name: "Blocked" }))
  expect(blocked.getAllByRole("listitem").map((row) => row.dataset.task)).toEqual(["b", "a", "c"])
  expect(blocked.getByText("1 needs you")).toBeTruthy()
  expect(blocked.getByText("Holds up 1 other task")).toBeTruthy()
  expect(blocked.getByText("Not checked:")).toBeTruthy()
  fireEvent.click(blocked.getByRole("button"))
  expect(onResolve.mock.calls[0]![0].id).toBe("b")
  expect(screen.getByText(/Nothing can start/)).toBeTruthy()
})

test("shows no way to move tasks without onReorder", () => {
  render(<TaskQueue tasks={abc} />)
  expect(screen.queryAllByRole("button")).toEqual([])
})
