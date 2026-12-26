import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { AgentTeam } from "@/registry/default/components/agent-team"
import { partState, reviewTeam, weakBasis, YOU, type PartCheck, type TeamAgent } from "@/registry/default/lib/agent-team"

afterEach(cleanup)

const agent = (id: string, more: Partial<TeamAgent<string>> = {}): TeamAgent<string> => ({
  id,
  name: id.toUpperCase(),
  task: `Task of ${id}`,
  status: "done",
  ...more,
})
const part = (id: string, checks?: PartCheck[], uses?: string[]) => ({ id, title: `Part ${id}`, content: `Text of ${id}`, checks, uses })

test("checking your own work does not count", () => {
  expect(partState(part("p", [{ by: "a" }]), "a")).toMatchObject({ state: "unchecked", selfChecked: true })
  expect(partState(part("p", [{ by: "b" }, { by: "a" }]), "a")).toMatchObject({ state: "checked", selfChecked: false })
  expect(partState(part("p"), "a")).toMatchObject({ state: "unchecked", selfChecked: false })
})

test("the newest check by someone else decides, and the maker can't overrule it", () => {
  expect(partState(part("p", [{ by: "b" }, { by: "c", passed: false }]), "a").state).toBe("problem")
  expect(partState(part("p", [{ by: "b", passed: false }, { by: "a" }]), "a").state).toBe("problem")
  expect(partState(part("p", [{ by: "b", passed: false }, { by: YOU }]), "a").state).toBe("checked")
})

test("finds agents whose work never arrived, but not agents that only checked others", () => {
  const team = [
    agent("lead", { parts: [part("p", [{ by: "checker" }])] }),
    agent("checker"),
    agent("silent"),
    agent("broken", { status: "failed" }),
    agent("busy", { status: "working" }),
  ]
  expect(reviewTeam(team)).toEqual({ finished: false, unchecked: [], problems: [], missing: ["silent", "broken"], needsYou: [] })
})

test("follows unchecked work through several handovers, and survives loops and unknown parts", () => {
  const ok = [{ by: "x" }]
  const team = [
    agent("lead", { parts: [part("end", ok, ["middle", "gone"])] }),
    agent("a", { parts: [part("middle", ok, ["bottom", "end"])] }),
    agent("b", { parts: [part("bottom")] }),
  ]
  expect(weakBasis("end", team).sort()).toEqual(["bottom", "gone"])
  expect(weakBasis("bottom", team)).toEqual([])
})

const lead = agent("lead", { parts: [part("end", [{ by: "a" }], ["raw"])] })
const button = (name: string | RegExp) => screen.getByRole("button", { name })

test("shows what each agent does now and what it handed over", () => {
  render(
    <AgentTeam
      lead={agent("lead", { status: "working", steps: [{ id: "1", label: "Comparing prices", status: "running" }] })}
      agents={[agent("a", { parts: [part("raw")] }), agent("b", { status: "waiting", note: "Waiting for A" })]}
    />
  )
  expect(button("Comparing prices").getAttribute("aria-expanded")).toBe("false")
  expect(screen.getByText("Waiting for A")).toBeTruthy()
  expect(within(screen.getByRole("list", { name: "Handed over by A" })).getByText("Part raw")).toBeTruthy()
  expect(screen.getByRole("status").textContent).toBe("1 of 3 agents finished, 1 part handed over")
})

test("unchecked work only turns into a warning when nobody can check it any more", () => {
  const agents = [agent("a", { parts: [part("raw")] })]
  const view = render(<AgentTeam lead={agent("lead", { status: "working" })} agents={agents} />)
  expect(button("1 not checked yet").className).not.toContain("attention")
  view.rerender(<AgentTeam lead={lead} agents={agents} />)
  expect(button("1 not checked").className).toContain("attention")
  expect(screen.getByText(/but made from 1 unconfirmed part/)).toBeTruthy()
})

test("the counter steps through every open part and opens it", () => {
  render(<AgentTeam lead={lead} agents={[agent("a", { parts: [part("one"), part("raw")] }), agent("b", { status: "failed" })]} />)
  const next = () => fireEvent.click(button("1 missing, 2 not checked"))
  next()
  expect(document.activeElement).toBe(button(/Part one/))
  expect(document.activeElement?.getAttribute("aria-expanded")).toBe("true")
  next()
  expect(document.activeElement).toBe(button(/Part raw.*Nobody checked/))
  next()
  expect(document.activeElement).toBe(screen.getByRole("group", { name: "B, Stopped" }))
  next()
  expect(document.activeElement).toBe(button(/Part one/))
})

test("a person can check a part and take it back", () => {
  const onCheckedChange = vi.fn()
  const props = { lead: agent("lead", { parts: [part("end", [{ by: "a" }])] }), onCheckedChange }
  const view = render(<AgentTeam {...props} agents={[agent("a", { parts: [part("raw", [{ by: "a" }])] })]} />)
  fireEvent.click(button(/Part raw.+/))
  expect(screen.getByText(/A only checked its own work/)).toBeTruthy()
  fireEvent.click(button("I checked this"))
  expect(onCheckedChange).toHaveBeenLastCalledWith("raw", true)

  view.rerender(<AgentTeam {...props} agents={[agent("a", { parts: [part("raw", [{ by: YOU }])] })]} />)
  expect(screen.getByText("Every part was checked")).toBeTruthy()
  fireEvent.click(button("Take back my check"))
  expect(onCheckedChange).toHaveBeenLastCalledWith("raw", false)
})

test("without onCheckedChange there is nothing to press", () => {
  render(<AgentTeam lead={lead} agents={[agent("a", { parts: [part("raw")] })]} />)
  fireEvent.click(button(/Part raw.+/))
  expect(screen.queryByRole("button", { name: "I checked this" })).toBeNull()
})

test("says when nothing was handed over instead of calling it checked", () => {
  render(<AgentTeam lead={agent("lead")} agents={[]} />)
  expect(screen.queryByText("Every part was checked")).toBeNull()
  expect(screen.getByText(/Nothing was handed over/)).toBeTruthy()
})
