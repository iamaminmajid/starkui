import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, expect, test } from "vitest"

import { AgentSteps, type AgentStep } from "@/registry/default/components/agent-steps"

afterEach(cleanup)

const step = (id: string, status: AgentStep["status"]): AgentStep => ({ id, label: `Step ${id}`, status, seconds: 10 })

test("the folded line shows failed steps to everyone, not only to screen readers", () => {
  const { rerender } = render(<AgentSteps working={false} steps={[step("a", "done"), step("b", "failed")]} />)
  const button = screen.getByRole("button", { name: "Worked for 20 seconds, 1 step failed" })
  expect(button.getAttribute("aria-expanded")).toBe("false")
  expect(button.querySelector(".sr-only")).toBeNull()

  rerender(<AgentSteps working={false} doneLabel="Paused" steps={[step("a", "failed"), step("b", "failed")]} />)
  expect(screen.getByRole("button", { name: "Paused, 2 steps failed" })).toBeTruthy()

  rerender(<AgentSteps working={false} steps={[step("a", "done")]} />)
  expect(screen.getByRole("button", { name: "Worked for 10 seconds" })).toBeTruthy()
})
