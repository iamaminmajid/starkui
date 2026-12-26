import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import { ApprovalBar } from "@/registry/default/components/approval-bar"

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }))
const setup = (props = {}) => {
  const onApprove = vi.fn()
  const view = render(<ApprovalBar title="Refund €84.00" approveLabel="Refund" onApprove={onApprove} {...props} />)
  return { onApprove, ...view }
}
const status = (container: HTMLElement) => container.querySelector("[data-slot=approval-bar]")?.getAttribute("data-status")

test("runs the action once, only after the countdown", async () => {
  const { onApprove, container } = setup()
  press("Refund")
  await pass(5900)
  expect(onApprove).not.toHaveBeenCalled()
  await pass(200)
  expect(onApprove).toHaveBeenCalledTimes(1)
  expect(status(container)).toBe("done")
  await pass(20000)
  expect(onApprove).toHaveBeenCalledTimes(1)
})

test("Stop cancels the action", async () => {
  const { onApprove, container } = setup()
  press("Refund")
  await pass(3000)
  press("Stop")
  await pass(20000)
  expect(onApprove).not.toHaveBeenCalled()
  expect(status(container)).toBe("waiting")
})

test("removing the bar during the countdown cancels the action", async () => {
  const { onApprove, unmount } = setup()
  press("Refund")
  unmount()
  await pass(20000)
  expect(onApprove).not.toHaveBeenCalled()
})

test("a parent re-render does not restart the countdown", async () => {
  const { onApprove, rerender } = setup()
  press("Refund")
  await pass(4000)
  rerender(<ApprovalBar title="Refund €84.00" approveLabel="Refund" onApprove={onApprove} />)
  await pass(2100)
  expect(onApprove).toHaveBeenCalledTimes(1)
})

test("a failed action can be tried again", async () => {
  const onApprove = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(undefined)
  const { container } = setup({ onApprove, undoSeconds: 0 })
  press("Refund")
  await pass(0)
  expect(status(container)).toBe("failed")
  press("Back")
  press("Refund")
  await pass(0)
  expect(status(container)).toBe("done")
})

test("the shortcut is off by default and ignored while typing", async () => {
  const first = setup()
  fireEvent.keyDown(document.body, { key: "Enter", metaKey: true })
  expect(status(first.container)).toBe("waiting")
  first.unmount()

  const { container } = setup({ shortcut: true })
  const input = document.body.appendChild(document.createElement("textarea"))
  fireEvent.keyDown(input, { key: "Enter", metaKey: true })
  expect(status(container)).toBe("waiting")
  fireEvent.keyDown(document.body, { key: "Enter", metaKey: true })
  expect(status(container)).toBe("countdown")
  input.remove()
})
