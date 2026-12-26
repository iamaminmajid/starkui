import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"

import { ApprovalInbox } from "@/registry/default/components/approval-inbox"
import { describeDeadline, sortRequests, whyAlone, type ApprovalRequest } from "@/registry/default/lib/approval-inbox"

const now = new Date("2026-12-26T10:00:00Z").getTime()
const inMinutes = (minutes: number) => now + minutes * 60_000

const request = (id: string, change: Partial<ApprovalRequest> = {}): ApprovalRequest => ({
  id,
  title: `Request ${id}`,
  risk: "low",
  undoable: true,
  unchecked: [],
  ...change,
})

describe("rules", () => {
  test("only low risk, undoable, fully checked requests are safe together", () => {
    expect(whyAlone(request("a"), now)).toBeNull()
    expect(whyAlone(request("a", { risk: "medium" }), now)).toBe("Not low risk.")
    expect(whyAlone(request("a", { undoable: false }), now)).toBe("Can’t be undone.")
    expect(whyAlone(request("a", { unchecked: ["The stock"] }), now)).toBe("Something was not checked.")
    expect(whyAlone(request("a", { deadline: inMinutes(-1) }), now)).toBe("The deadline has passed.")
  })

  test("missing or unreadable facts are not safe", () => {
    expect(whyAlone(request("a", { unchecked: undefined as never }), now)).not.toBeNull()
    expect(whyAlone(request("a", { undoable: undefined as never }), now)).not.toBeNull()
    expect(whyAlone(request("a", { risk: undefined as never }), now)).not.toBeNull()
    expect(whyAlone(request("a", { deadline: "soon" }), now)).not.toBeNull()
  })

  test("sorts urgent first, then by risk, then by deadline", () => {
    const sorted = sortRequests(
      [
        request("low-none"),
        request("high-late", { risk: "high", deadline: inMinutes(900) }),
        request("medium", { risk: "medium", deadline: inMinutes(120) }),
        request("low-soon", { deadline: inMinutes(20) }),
        request("high-early", { risk: "high", deadline: inMinutes(300) }),
        request("low-late", { deadline: inMinutes(300) }),
        request("overdue", { risk: "medium", deadline: inMinutes(-5) }),
      ],
      now
    )
    expect(sorted.map((entry) => entry.id)).toEqual(["overdue", "low-soon", "high-early", "high-late", "medium", "low-late", "low-none"])
  })

  test("describes deadlines", () => {
    expect(describeDeadline(request("a"), now)).toBeNull()
    expect(describeDeadline(request("a", { deadline: inMinutes(12) }), now)).toBe("Due in 12 min")
    expect(describeDeadline(request("a", { deadline: new Date(inMinutes(-90)).toISOString() }), now)).toBe("Overdue by 2 hr")
    expect(describeDeadline(request("a", { deadline: "soon" }), now)).toBe("Deadline not clear")
  })
})

describe("inbox", () => {
  beforeEach(() => void vi.useFakeTimers({ now }))
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
  const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }))
  const box = (id: string) => screen.queryByRole<HTMLInputElement>("checkbox", { name: `Select: Request ${id}` })
  const setup = (requests: ApprovalRequest[], props = {}) => {
    const onApprove = vi.fn<(request: ApprovalRequest) => void | Promise<unknown>>()
    const view = render(<ApprovalInbox requests={requests} onApprove={onApprove} {...props} />)
    const update = (next: ApprovalRequest[]) => view.rerender(<ApprovalInbox requests={next} onApprove={onApprove} {...props} />)
    return { onApprove, update, ids: () => onApprove.mock.calls.map(([entry]) => entry.id) }
  }

  test("only safe requests can be selected, and nothing is selected at first", () => {
    setup([request("a"), request("b", { risk: "high" }), request("c", { unchecked: ["The stock"] })])
    expect(box("a")!.checked).toBe(false)
    expect(box("b")).toBeNull()
    expect(box("c")).toBeNull()
    expect(screen.getByText("1 not checked")).toBeTruthy()
  })

  test("approves the selected requests once, after the countdown", async () => {
    const { ids } = setup([request("a"), request("b"), request("c"), request("d", { risk: "high" })])
    press("Select all")
    fireEvent.click(box("b")!)
    press("Approve 2")
    await pass(5900)
    expect(ids()).toEqual([])
    await pass(200)
    expect(ids()).toEqual(["a", "c"])
    expect(screen.getByRole("status").textContent).toBe("2 approved.")
    expect(screen.getAllByText("Approved by you")).toHaveLength(2)
    await pass(20000)
    expect(ids()).toHaveLength(2)
  })

  test("Stop approves nothing and keeps the selection", async () => {
    const { ids } = setup([request("a"), request("b")])
    press("Select all")
    press("Approve 2")
    await pass(3000)
    press("Stop")
    await pass(20000)
    expect(ids()).toEqual([])
    expect(box("a")!.checked).toBe(true)
  })

  test("leaves out requests that changed or left during the countdown", async () => {
    const { ids, update } = setup([request("a"), request("b"), request("c"), request("d")])
    press("Select all")
    press("Approve 4")
    await pass(2000)
    update([request("a"), request("b", { title: "Refund €9000" }), request("d", { unchecked: ["The stock"] })])
    await pass(5000)
    expect(ids()).toEqual(["a"])
    expect(screen.getByText("1 approved. 3 changed in the meantime and were left out.")).toBeTruthy()
  })

  test("a request that arrives during the countdown is not approved with the others", async () => {
    const { ids, update } = setup([request("a")])
    press("Select all")
    press("Approve 1")
    update([request("a"), request("b")])
    await pass(7000)
    expect(ids()).toEqual(["a"])
  })

  test("a failure in a group is named, and that request has to be looked at alone", async () => {
    const onApprove = vi.fn((entry: ApprovalRequest) => (entry.id === "b" ? Promise.reject(new Error("offline")) : Promise.resolve()))
    setup([request("a"), request("b")], { onApprove })
    press("Select all")
    press("Approve 2")
    await pass(7000)
    expect(screen.getByText("1 approved. 1 not confirmed. Check before you try again.")).toBeTruthy()
    expect(screen.getByText("Not confirmed")).toBeTruthy()
    expect(box("b")).toBeNull()
  })

  test("a single approval can't be closed or approved again with the group while it counts down", async () => {
    const { ids } = setup([request("a"), request("b")])
    press("Select all")
    press(/^Request a/)
    press("Approve")
    expect(screen.getByRole<HTMLButtonElement>("button", { name: /^Request a/ }).disabled).toBe(true)
    expect(box("a")!.checked).toBe(false)
    press("Approve 1")
    await pass(7000)
    expect(ids().sort()).toEqual(["a", "b"])
  })

  test("a deadline that passes during the countdown does not cancel a single approval", async () => {
    const { ids } = setup([request("a", { deadline: now + 16_000 })])
    await pass(14_000)
    press(/^Request a/)
    press("Approve")
    await pass(7000)
    expect(ids()).toEqual(["a"])
  })

  test("a request that changes during its countdown has to be approved again", async () => {
    const { ids, update } = setup([request("a")])
    press(/^Request a/)
    press("Approve")
    await pass(2000)
    update([request("a", { detail: "Someone else" })])
    await pass(20000)
    expect(ids()).toEqual([])
    press("Approve")
    await pass(7000)
    expect(ids()).toEqual(["a"])
  })

  test("works when the app takes the request out before the promise is done", async () => {
    let done = () => {}
    const onApprove = vi.fn(() => new Promise<void>((resolve) => (done = resolve)))
    const { update } = setup([request("a"), request("b")], { onApprove })
    press(/^Request a/)
    press("Approve")
    await pass(6100)
    update([request("b")])
    done()
    await pass(0)
    expect(screen.getByText("Approved by you")).toBeTruthy()
    expect(onApprove).toHaveBeenCalledTimes(1)
  })

  test("only links to a run when there is one", () => {
    setup([request("a", { runId: "run-1" }), request("b")], { onOpenRun: vi.fn() })
    press(/^Request b/)
    expect(screen.queryByText("See what the agent did")).toBeNull()
    press(/^Request a/)
    expect(screen.getByText("See what the agent did")).toBeTruthy()
  })

  test("rejecting handles the request without approving it", async () => {
    const onReject = vi.fn()
    const { ids } = setup([request("a", { risk: "high" })], { onReject })
    press(/^Request a/)
    press("Reject")
    await pass(20000)
    expect(onReject).toHaveBeenCalledTimes(1)
    expect(ids()).toEqual([])
    expect(screen.getByText("Nothing is waiting for you")).toBeTruthy()
  })

  test("shows what was not checked, and what happens if nobody answers", () => {
    setup([request("a", { risk: "high", unchecked: ["The stock"], ifMissed: "The parcel leaves." })])
    press(/^Request a/)
    expect(screen.getByText("The stock")).toBeTruthy()
    expect(screen.getByText("The parcel leaves.")).toBeTruthy()
  })
})
