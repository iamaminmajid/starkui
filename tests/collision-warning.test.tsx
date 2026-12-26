import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { CollisionWarning, type CollisionWarningProps } from "@/registry/default/components/collision-warning"
import { collisionKey, findProblem, isCurrent, planSteps, type Collision } from "@/registry/default/lib/agent-collision"

afterEach(cleanup)

const collision: Collision = {
  thing: "Price of the storage set",
  now: "€129",
  changes: [
    { id: "sale", agent: "Sale", action: "Set it to €99", held: true, ifFirst: { value: "€99", end: "€109" } },
    {
      id: "supplier",
      agent: "Supplier",
      action: "Add €10",
      held: true,
      unchecked: "when it starts.",
      ifFirst: { value: "€139", end: "€99", lost: true, unchecked: "if it covers the cost." },
    },
  ],
}

const change = (index: 0 | 1, props: Partial<Collision["changes"][0]>): Collision => {
  const changes: Collision["changes"] = [...collision.changes]
  changes[index] = { ...changes[index], ...props }
  return { ...collision, changes }
}

const setup = (props: Partial<CollisionWarningProps> = {}) => {
  const onDecide = vi.fn()
  const all = { collision, onDecide, ...props }
  const view = render(<CollisionWarning {...all} />)
  return {
    ...view,
    onDecide,
    form: view.container.querySelector("form")!,
    update: (next: Partial<CollisionWarningProps>) => view.rerender(<CollisionWarning {...all} {...next} />),
  }
}
const radio = (name: string) => screen.getByRole<HTMLInputElement>("radio", { name: `${name} goes first` })
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>("button", { name })
const press = (name: string | RegExp) => act(async () => void fireEvent.click(button(name)))
const cells = () => within(screen.getByRole("list")).getAllByRole("listitem").map((item) => item.textContent)

test("picks nobody for the person, and nothing is sent without a choice", () => {
  const { form, onDecide } = setup()
  expect(radio("Sale").checked || radio("Supplier").checked).toBe(false)
  expect(button("Pick who goes first").disabled).toBe(true)
  fireEvent.submit(form)
  expect(onDecide).not.toHaveBeenCalled()
})

test("both results and all doubts are visible before picking", () => {
  setup()
  expect(screen.getByText("€109")).toBeTruthy()
  expect(screen.getByText("€99")).toBeTruthy()
  expect(screen.getByText(/when it starts/)).toBeTruthy()
  expect(screen.getByText(/if it covers the cost/)).toBeTruthy()
})

test("shows the value after each change in the picked order", () => {
  setup()
  fireEvent.click(radio("Sale"))
  expect(cells()).toEqual(["Now€129", "First Sale€99", expect.stringContaining("Then Supplier€109")])
  fireEvent.click(radio("Supplier"))
  expect(cells()).toEqual(["Now€129", "First Supplier€139Will be overwritten", expect.stringContaining("Then Sale€99")])
})

test("sends the choice once", async () => {
  let finish = () => {}
  const onDecide = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)))
  const { form } = setup({ onDecide })
  fireEvent.click(radio("Sale"))
  await press("Sale first")
  fireEvent.submit(form)
  expect(onDecide).toHaveBeenCalledTimes(1)
  expect(onDecide).toHaveBeenCalledWith({ firstId: "sale", skipSecond: false, seen: collisionKey(collision) })
  await act(async () => finish())
  expect(form.dataset.status).toBe("decided")
  expect(screen.queryByRole("radio")).toBeNull()
})

test("the second change can be left out, and then nothing is overwritten", async () => {
  const { onDecide } = setup()
  fireEvent.click(radio("Supplier"))
  fireEvent.click(button(/Skip this one/))
  expect(cells()[1]).toBe("First Supplier€139")
  expect(cells()[2]).toContain("No change")
  await press("Only Supplier")
  expect(onDecide).toHaveBeenCalledWith(expect.objectContaining({ firstId: "supplier", skipSecond: true }))
})

test("skipping can be turned off", () => {
  setup({ allowSkip: false })
  fireEvent.click(radio("Sale"))
  expect(screen.queryByRole("button", { name: /Skip/ })).toBeNull()
})

test("a choice does not count for a plan the person did not see", () => {
  const { update, form, onDecide } = setup()
  fireEvent.click(radio("Sale"))
  update({ collision: change(1, { action: "Add €20", ifFirst: { value: "€149", end: "€99" } }) })
  expect(radio("Sale").checked).toBe(false)
  expect(screen.getAllByText(/Pick again/).length).toBeGreaterThan(0)
  fireEvent.submit(form)
  expect(onDecide).not.toHaveBeenCalled()
})

test("keeps the choice if sending fails", async () => {
  const { form } = setup({ onDecide: () => Promise.reject(new Error("offline")) })
  fireEvent.click(radio("Sale"))
  await press("Sale first")
  expect(form.dataset.status).toBe("failed")
  expect(screen.getByText(/may not have arrived\. Try again/)).toBeTruthy()
  expect(radio("Sale").checked).toBe(true)
  expect(button("Sale first").disabled).toBe(false)
})

test("says so if an agent could not be stopped", () => {
  setup({ collision: change(1, { held: false }) })
  expect(screen.getByText("Not stopped.")).toBeTruthy()
  expect(screen.getByText("Supplier could not be stopped.")).toBeTruthy()
  expect(screen.queryByText(/Both agents wait/)).toBeNull()
})

test("an unknown result is shown as not known", () => {
  setup({ collision: change(0, { ifFirst: undefined }) })
  expect(screen.getByText("Not known.")).toBeTruthy()
  fireEvent.click(radio("Sale"))
  expect(cells()[2]).toContain("Not known")
})

test("after the decision it shows real values and keeps the old one as before", async () => {
  const { update } = setup()
  fireEvent.click(radio("Sale"))
  await press("Sale first")
  update({ collision: { ...collision, now: "€99" }, progress: { sale: { status: "done", value: "€99" }, supplier: { status: "working" } } })
  expect(cells()).toEqual(["Before€129", "First Sale€99Done", "Then Supplier€109Changing it now"])
  update({ progress: { sale: { status: "done", value: "€99" }, supplier: { status: "done", value: "€119" } } })
  expect(cells()[2]).toBe("Then Supplier€119Expected €109. ")
  expect(screen.getAllByText("Needs a look").length).toBeGreaterThan(0)
})

test("done without reading the value back is not checked", async () => {
  const { update } = setup()
  fireEvent.click(radio("Sale"))
  await press("Sale first")
  update({ progress: { sale: { status: "done" }, supplier: { status: "failed" } } })
  expect(cells()[1]).toBe("First SaleNot knownNot checked. The new value was not read back.")
  expect(cells()[2]).toContain("Didn’t work.")
})

test("opens an earlier decision without asking again", () => {
  setup({ defaultDecision: { firstId: "sale", skipSecond: true, seen: collisionKey(collision) } })
  expect(screen.queryByRole("radio")).toBeNull()
  expect(screen.getByText("You let only Sale go")).toBeTruthy()
})

test("the server can refuse a decision about an older plan", () => {
  const decision = { firstId: "sale", skipSecond: false, seen: collisionKey(collision) }
  expect(isCurrent(collision, decision)).toBe(true)
  expect(isCurrent({ ...collision, now: "€120" }, decision)).toBe(false)
  expect(isCurrent(change(0, { unchecked: "the date." }), decision)).toBe(false)
  expect(isCurrent(collision, { ...decision, firstId: "someone" })).toBe(false)
})

test("a skipped step never counts as a problem", () => {
  const [, second] = planSteps(collision, { firstId: "sale", skipSecond: true })
  expect(findProblem(second!, { supplier: { status: "failed" } })).toBeNull()
})
