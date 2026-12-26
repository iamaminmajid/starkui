import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import { TwoPersonApproval, type TwoPersonApprovalProps } from "@/registry/default/components/two-person-approval"
import {
  canRun,
  possibleApprovers,
  requestVersion,
  reviewApprovals,
  uncheckedPoints,
  whyCannotApprove,
  type PersonDecision,
  type PointChecks,
  type TwoPersonRequest,
} from "@/registry/default/lib/two-person-approval"

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const ann = { id: "a", name: "Ann" }
const ben = { id: "b", name: "Ben" }
const cem = { id: "c", name: "Cem" }

const request: TwoPersonRequest = {
  id: "pay",
  title: "Pay €900",
  approveLabel: "Pay",
  undoable: false,
  details: [{ label: "Account", before: "Old", value: "New" }],
  points: [
    { id: "amount", text: "The amount is right.", source: { title: "Orders", excerpt: "9 at €100" } },
    { id: "account", text: "The account is theirs.", source: { title: "Email", checked: false } },
  ],
  requestedBy: cem,
}

const approval = (person: typeof ann, checks: PointChecks = {}, extra: Partial<PersonDecision> = {}): PersonDecision => ({
  person,
  at: "2026-12-26T10:00:00Z",
  version: requestVersion(request),
  checks,
  ...extra,
})

const setup = (props: Partial<TwoPersonApprovalProps> = {}) => {
  const calls = { onApprove: vi.fn(), onReject: vi.fn(), onWithdraw: vi.fn() }
  const all: TwoPersonApprovalProps = { request, me: ben, approvals: [], ...calls, ...props }
  const view = render(<TwoPersonApproval {...all} />)
  return { ...calls, update: (next: Partial<TwoPersonApprovalProps>) => view.rerender(<TwoPersonApproval {...all} {...next} />) }
}
const button = (name: string | RegExp) => screen.getByRole("button", { name })
const missing = (name: string | RegExp) => expect(screen.queryByRole("button", { name })).toBeNull()
const press = (name: string | RegExp) => act(async () => void fireEvent.click(button(name)))
const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
const shows = (text: string | RegExp) => expect(document.body.textContent).toMatch(text)

test("only two different people make it run", () => {
  expect(canRun(request, [])).toBe(false)
  expect(canRun(request, [approval(ann)])).toBe(false)
  expect(canRun(request, [approval(ann), approval(ann)])).toBe(false)
  expect(canRun(request, [approval(ann), approval(ben)])).toBe(true)
  expect(canRun(request, [approval(ann), approval(ben)], approval(cem))).toBe(false)
})

test("the person who asked, and people who may not approve, never count", () => {
  expect(canRun(request, [approval(ann), approval(cem)])).toBe(false)
  expect(canRun({ ...request, approvers: [ann] }, [approval(ann), approval(ben)])).toBe(false)
  expect(whyCannotApprove(request, [], cem)).toMatch("You asked for this")
  expect(whyCannotApprove({ ...request, approvers: [ann] }, [], ben)).toMatch("not on the list")
  expect(possibleApprovers({ ...request, approvers: [ann, ben, cem] }, [approval(ann)])).toEqual([ben])
})

test("an approval only counts for the request the person saw", () => {
  const changed = { ...request, details: [{ label: "Account", before: "Old", value: "Other" }] }
  const { stage, outdated } = reviewApprovals(changed, [approval(ann), approval(ben)])
  expect(stage).toBe("first")
  expect(outdated).toHaveLength(2)
  const again = approval(ann, {}, { version: requestVersion(changed) })
  expect(reviewApprovals(changed, [approval(ann), again]).outdated).toHaveLength(0)
})

test("an approval with a problem in it does not count", () => {
  expect(canRun(request, [approval(ann), approval(ben, { amount: { result: "wrong" } })])).toBe(false)
})

test("a point stays unchecked until a person says it is right", () => {
  const ids = (...checks: PointChecks[]) => uncheckedPoints(request, checks).map((point) => point.id)
  expect(ids()).toEqual(["account"])
  expect(ids({ account: { result: "wrong" } })).toEqual(["account"])
  expect(ids({}, { account: { result: "right" } })).toEqual([])
  expect(uncheckedPoints({ ...request, points: [{ id: "constructor", text: "No source" }] }, [{}])).toHaveLength(1)
})

test("the first approval is saved at once and starts nothing", async () => {
  const { onApprove } = setup()
  shows("Nothing happens until a second person approves too.")
  shows("1 thing was not checked by anyone.")
  await press("I checked this: The account is theirs.")
  fireEvent.change(screen.getByLabelText("How you checked: The account is theirs."), { target: { value: "Called them" } })
  expect(document.body.textContent).not.toMatch("not checked by anyone")
  await press("Approve")
  expect(onApprove).toHaveBeenCalledExactlyOnceWith({
    version: requestVersion(request),
    checks: { account: { result: "right", note: "Called them" } },
    note: undefined,
    place: "first",
  })
})

test("the second person sees what the first one checked, what they skipped, and their note", () => {
  setup({ approvals: [approval(ann, { amount: { result: "right", note: "Counted them" } }, { note: "Account not checked" })] })
  shows("Ann checked this: Counted them")
  shows("Account not checked")
  shows("Checked 1 of 2")
  const skipped = screen.getByRole("region", { name: "Ann did not check" })
  expect(skipped.textContent).toMatch("The account is theirs.")
  expect(skipped.textContent).not.toMatch("The amount is right.")
  shows("1 thing was not checked by anyone, also not by Ann.")
})

test("the second approval can be stopped, and nothing can be edited during the countdown", async () => {
  const { onApprove } = setup({ approvals: [approval(ann)] })
  await press("Pay")
  await press("I checked this: The account is theirs.")
  missing(/^Undo/)
  await press("Stop")
  await pass(10_000)
  expect(onApprove).not.toHaveBeenCalled()
  await press("Pay")
  await pass(6000)
  expect(onApprove).toHaveBeenCalledOnce()
  expect(onApprove.mock.calls[0]![0].place).toBe("second")
})

test("nothing runs if the first approval is taken back or the request changes during the countdown", async () => {
  const { onApprove, update } = setup({ approvals: [approval(ann)] })
  await press("Pay")
  update({ approvals: [] })
  await pass(10_000)
  expect(onApprove).not.toHaveBeenCalled()
  update({ approvals: [approval(ann)] })
  await press("Pay")
  update({ approvals: [approval(ann)], request: { ...request, title: "Pay €9,000" } })
  await pass(10_000)
  expect(onApprove).not.toHaveBeenCalled()
  shows("The request changed after Ann approved it.")
})

test("a person who found a problem can only reject", async () => {
  const { onApprove, onReject } = setup({ approvals: [approval(ann)] })
  await press("Something is wrong: The account is theirs.")
  expect((button("Pay") as HTMLButtonElement).disabled).toBe(true)
  fireEvent.change(screen.getByLabelText(/^Note for Ann/), { target: { value: "Not their account" } })
  await press("Reject")
  expect(onReject.mock.calls[0]![0]).toMatchObject({ note: "Not their account", checks: { account: { result: "wrong" } } })
  expect(onApprove).not.toHaveBeenCalled()
})

test("a rejection that was not saved can be tried again", async () => {
  setup({ onReject: () => Promise.reject(new Error("offline")) })
  await press("Reject")
  shows("Your rejection was not saved.")
  button("Reject")
})

test("the first person can't approve twice, but can take it back", async () => {
  const { onWithdraw } = setup({ me: ann, approvals: [approval(ann, { amount: { result: "right" } })] })
  shows("You checked this, but didn’t say how")
  missing("Pay")
  missing(/^I checked/)
  shows("The second approval has to come from someone else.")
  await press("Take back my approval")
  expect(onWithdraw).toHaveBeenCalledOnce()
})

test("the person who asked can only watch", () => {
  setup({ me: cem })
  missing("Approve")
  missing("Reject")
  shows("Waiting for two people")
})

test("two approvals alone don't claim that it was carried out", () => {
  const approvals = [approval(ann), approval(ben)]
  const { update } = setup({ approvals })
  shows("Not confirmed that it was carried out.")
  update({ approvals, result: { status: "done", text: "Paid." } })
  shows("Approved by two people and done")
  shows("1 thing still not checked by anyone.")
})
