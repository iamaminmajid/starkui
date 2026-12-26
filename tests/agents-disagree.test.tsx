import { useState } from "react"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { AgentsDisagree, type AgentsDisagreeProps } from "@/registry/default/components/agents-disagree"
import type { Source } from "@/registry/default/components/sources"
import {
  compare,
  evidenceOf,
  finalAnswers,
  openDifferences,
  pointsWithoutSource,
  settlementOf,
  silentAgents,
  type AnsweringAgent,
  type ComparedPoint,
  type Settlements,
} from "@/registry/default/lib/agent-answers"

afterEach(cleanup)

const agents: AnsweringAgent[] = [
  { id: "a", name: "Contracts" },
  { id: "b", name: "Finance" },
  { id: "c", name: "Second opinion" },
]
const sources: Source[] = [
  { id: "lease", title: "Lease", excerpt: "Six months." },
  { id: "note", title: "Note", excerpt: "Three months." },
  { id: "scan", title: "Scan", excerpt: "Would not open.", checked: false },
]
const date: ComparedPoint = {
  id: "date",
  label: "Exit date",
  answers: [
    { id: "june", text: "30 June", positions: [{ agentId: "a", sourceIds: ["lease"], words: "End of June." }, { agentId: "c", sourceIds: ["lease"] }] },
    { id: "march", text: "31 March", positions: [{ agentId: "b", sourceIds: ["note"] }] },
  ],
}
const cost: ComparedPoint = {
  id: "cost",
  label: "Cost",
  answers: [{ id: "x", text: "€100", positions: [{ agentId: "a" }, { agentId: "b", sourceIds: ["scan", "typo"] }] }],
  noAnswer: [{ agentId: "c", reason: "The file was locked." }],
}
const june = { answerId: "june", text: "30 June" }

const setup = (props: Partial<AgentsDisagreeProps> = {}) => {
  const onChange = vi.fn()
  function Test() {
    const [settlements, setSettlements] = useState<Settlements>(props.settlements ?? {})
    return (
      <AgentsDisagree
        question="When?"
        agents={agents}
        points={[cost, date]}
        sources={sources}
        {...props}
        settlements={settlements}
        onSettlementsChange={(next) => {
          onChange(next)
          setSettlements(next)
        }}
      />
    )
  }
  const view = render(<Test />)
  return { onChange, status: () => view.container.querySelector("[data-slot=agents-disagree]")?.getAttribute("data-status") }
}
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>("button", { name })

test("compares answers", () => {
  expect(compare(date)).toBe("differs")
  expect(compare(cost)).toBe("agrees")
  const only = { ...cost, answers: [{ ...cost.answers[0]!, positions: [{ agentId: "a" }] }] }
  expect(compare(only)).toBe("single")
  expect(compare({ ...cost, answers: [{ id: "x", text: "€100", positions: [] }] })).toBe("none")
})

test("one passage counts once, and unchecked or unknown sources are no evidence", () => {
  expect(evidenceOf(date.answers[0]!, sources).checked.map((source) => source.id)).toEqual(["lease"])
  const weak = evidenceOf(cost.answers[0]!, sources)
  expect(weak.checked).toEqual([])
  expect(weak.unchecked.map((source) => source.id)).toEqual(["scan"])
  expect(weak.withoutSource).toEqual(["a", "b"])
})

test("names agents without an answer", () => {
  expect(silentAgents(cost, agents)).toEqual([{ agent: agents[2], reason: "The file was locked." }])
})

test("the majority never wins by itself", () => {
  expect(finalAnswers([date], {}, sources)).toEqual([{ pointId: "date", text: null, decidedBy: null, hasSource: false }])
  expect(finalAnswers([date], { date: june }, sources)).toEqual([{ pointId: "date", text: "30 June", decidedBy: "person", hasSource: true }])
})

test("a decision stops counting when the picked answer changes or disappears", () => {
  expect(settlementOf(date, { date: june })).toEqual(june)
  const changed = { ...date, answers: date.answers.map((answer) => (answer.id === "june" ? { ...answer, text: "30 September" } : answer)) }
  expect(settlementOf(changed, { date: june })).toBeNull()
  expect(openDifferences([changed], { date: june })).toHaveLength(1)
  expect(settlementOf(date, { date: { answerId: null, text: "  " } })).toBeNull()
})

test("counts answers without a source, but not open differences or a person's own answer", () => {
  expect(pointsWithoutSource([date, cost], {}, sources)).toEqual(["cost"])
  expect(pointsWithoutSource([date], { date: { answerId: null, text: "May" } }, sources)).toEqual([])
  expect(pointsWithoutSource([date], { date: june }, [])).toEqual(["date"])
  expect(pointsWithoutSource([{ ...cost, answers: [] }], {}, sources)).toEqual(["cost"])
})

test("shows differences first, with evidence and what is missing", () => {
  const { status } = setup()
  expect(status()).toBe("open")
  expect(screen.getByRole("status").textContent).toContain("1 difference needs you")
  expect(screen.getByRole("status").textContent).toContain("1 answer without a source")
  const headings = screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent)
  expect(headings).toEqual(["Exit date (agents differ)", "No difference found"])
  expect(screen.getByText("Six months.").closest("[inert]")).toBeNull()
  expect(screen.getByText("Both used the same passage, so it counts once.")).toBeTruthy()
  expect(button(/^Cost/).textContent).toContain("No checked source")
  fireEvent.click(button(/^Cost/))
  expect(screen.getByText(/The file was locked/).closest("[inert]")).toBeNull()
})

test("settles a difference and can undo it", () => {
  const { onChange, status } = setup()
  fireEvent.click(button("Use this: 30 June"))
  expect(onChange).toHaveBeenLastCalledWith({ date: june })
  expect(status()).toBe("settled")
  expect(screen.queryByRole("button", { name: "Use this: 31 March" })).toBeNull()
  // The other answer stays readable.
  expect(screen.getByText("31 March").closest("[inert]")).toBeNull()
  fireEvent.click(button("Undo: 30 June"))
  expect(onChange).toHaveBeenLastCalledWith({})
  expect(status()).toBe("open")
})

test("takes an own answer, keeps focus and keeps the text after undo", () => {
  const { onChange } = setup()
  fireEvent.click(button("None of these"))
  const field = screen.getByRole<HTMLInputElement>("textbox")
  expect(document.activeElement).toBe(field)
  expect(button("Use this").disabled).toBe(true)
  fireEvent.change(field, { target: { value: " End of May " } })
  fireEvent.submit(field.closest("form")!)
  expect(onChange).toHaveBeenLastCalledWith({ date: { answerId: null, text: "End of May" } })
  expect(document.activeElement).toBe(button(/^Undo your answer/))
  fireEvent.click(button(/^Undo your answer/))
  expect(screen.getByRole<HTMLInputElement>("textbox").value).toBe("End of May")
})

test("nothing can be settled while an agent is still working", () => {
  const { onChange, status } = setup({ agents: agents.map((agent) => (agent.id === "b" ? { ...agent, status: "working" as const } : agent)) })
  expect(status()).toBe("working")
  expect(button("Use this: 30 June").disabled).toBe(true)
  fireEvent.click(button("Use this: 30 June"))
  expect(onChange).not.toHaveBeenCalled()
  expect(screen.queryByText(/needs you/)).toBeNull()
})

test("locked shows the decision without any way to change it", () => {
  setup({ locked: true, settlements: { date: june } })
  const point = screen.getByRole("heading", { name: /Exit date/ }).closest("section")!
  expect(within(point).queryByRole("button", { name: /Undo|Use this|None/ })).toBeNull()
  expect(within(point).getByText(/picked by you/)).toBeTruthy()
})
