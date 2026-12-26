import { useState } from "react"
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { SharedDocument, type DocumentWriter, type SharedDocumentProps } from "@/registry/default/components/shared-document"
import {
  applyAction,
  checkState,
  countDocument,
  editsOf,
  passagesOf,
  placeOf,
  readWith,
  splitText,
  stripOf,
  waitingPassages,
  type DocumentAction,
  type Passage,
  type SharedText,
  type Suggestion,
} from "@/registry/default/lib/shared-document"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const writers: DocumentWriter[] = [
  { id: "prices", name: "Prices", kind: "agent", cursor: { passageId: "oak" }, doing: "Reading the list" },
  { id: "sales", name: "Sales", kind: "agent" },
  { id: "mara", name: "Mara", kind: "person" },
  { id: "you", name: "Amin", kind: "person" },
]
const oak: Passage = { id: "oak", text: "Oak costs €139.00.", by: ["prices"] }
const old: Passage = { id: "old", text: "Orders before 1 February keep the old price.", by: ["mara"] }
const january: Suggestion = { id: "january", by: "prices", passageId: "old", replace: "1 February", text: "15 January" }
const march: Suggestion = { id: "march", by: "sales", passageId: "old", replace: "before 1 February", text: "before 1 March", doubt: "If every shop was told." }
const same: Suggestion = { id: "same", by: "sales", passageId: "old", replace: "keep the old price", text: "cost the same" }
const make = (suggestions: Suggestion[] = [], passages = [oak, old]): SharedText => ({ blocks: [{ id: "b", passages }], suggestions })
const textOf = (doc: SharedText, id: string) => passagesOf(doc).find((passage) => passage.id === id)
const decide = (accept: string[], result: string, reject: string[] = []): DocumentAction => ({ type: "decide", passageId: "old", accept, reject, result })

test("finds the words to replace, but never guesses", () => {
  expect(placeOf(old, january)).toEqual({ from: 14, to: 24 })
  expect(placeOf(old, { ...january, replace: "2 February" })).toBeNull()
  expect(placeOf(old, { ...january, replace: "e" })).toBeNull()
  expect(placeOf(old, { ...january, replace: "" })).toBeNull()
  expect(readWith(old, [{ ...january, replace: undefined, text: "Always." }])).toBe(`${old.text} Always.`)
  expect(readWith(old, [{ ...january, replace: "before 1 February ", text: "" }])).toBe("Orders keep the old price.")
})

test("two edits only go together if they change different words", () => {
  expect(readWith(old, [january, march])).toBeNull()
  expect(readWith(old, [january, same])).toBe("Orders before 15 January cost the same.")
  expect(readWith(old, [same, january])).toBe("Orders before 15 January cost the same.")
})

test("an agent can't check its own text, and another agent is not a person", () => {
  expect(checkState(oak, writers)).toBe("open")
  expect(checkState({ ...oak, check: { by: "prices" } }, writers)).toBe("open")
  expect(checkState({ ...oak, check: { by: "sales" } }, writers)).toBe("agent")
  expect(checkState({ ...oak, check: { by: "nobody" } }, writers)).toBe("open")
  expect(checkState({ ...oak, check: { by: "mara" } }, writers)).toBe("settled")
  expect(checkState(old, writers)).toBe("settled")
  expect(checkState({ ...old, by: ["unknown"] }, writers)).toBe("open")
})

test("counts what waits, but not what is still being written", () => {
  expect(countDocument(make([january]), writers)).toEqual({ passages: 2, open: 1, edits: 1, clashes: 0 })
  expect(countDocument(make([{ ...january, writing: true }]), writers).edits).toBe(0)
  expect(countDocument(make([january, march]), writers)).toMatchObject({ edits: 0, clashes: 1 })
  expect(waitingPassages(make([january]), writers)).toEqual(["oak", "old"])
  expect(waitingPassages(make([{ ...january, writing: true }], [{ ...oak, writing: true }, old]), writers)).toEqual([])
})

test("accepting changes the words and removes the other version", () => {
  const next = applyAction(make([january, march]), decide(["january"], "Orders before 15 January keep the old price.", ["march"]), "you", writers)
  expect(textOf(next, "old")).toMatchObject({ text: "Orders before 15 January keep the old price.", by: ["mara", "prices"], check: { by: "you" } })
  expect(next.suggestions).toEqual([])
})

test("accepting an edit with a doubt leaves the sentence unchecked", () => {
  const next = applyAction(make([march]), decide(["march"], "Orders before 1 March keep the old price."), "you", writers)
  expect(textOf(next, "old")).toMatchObject({ check: undefined, doubt: "If every shop was told." })
  expect(checkState(textOf(next, "old")!, writers)).toBe("open")
})

test("accepting an edit never checks a sentence nobody had checked", () => {
  const doc = make([{ ...january, passageId: "oak", replace: "€139.00", text: "€129.00" }])
  const next = applyAction(doc, { type: "decide", passageId: "oak", accept: ["january"], reject: [], result: "Oak costs €129.00." }, "you", writers)
  expect(textOf(next, "oak")!.text).toBe("Oak costs €129.00.")
  expect(checkState(textOf(next, "oak")!, writers)).toBe("open")
})

test("a decision about an older text does nothing", () => {
  const doc = make([january])
  expect(applyAction(doc, decide(["january"], "Something else."), "you", writers)).toBe(doc)
  expect(applyAction(doc, decide(["gone"], old.text), "you", writers)).toBe(doc)
  expect(applyAction(doc, { type: "check", passageId: "oak", text: "Oak costs €129.00." }, "you", writers)).toBe(doc)
  expect(applyAction(doc, { type: "edit", passageId: "oak", from: "Older.", text: "New." }, "you", writers)).toBe(doc)
  const writing = make([{ ...january, writing: true }])
  expect(applyAction(writing, decide(["january"], "Orders before 15 January keep the old price."), "you", writers)).toBe(writing)
})

test("an edit by a person replaces suggestions, and leaves later ones outdated", () => {
  const doc = make([january, same])
  const next = applyAction(doc, { type: "edit", passageId: "old", from: old.text, text: "Old orders keep the old price.", reject: ["january"] }, "you", writers)
  expect(textOf(next, "old")).toMatchObject({ by: ["mara", "you"], check: { by: "you" } })
  expect(editsOf(next, textOf(next, "old")!).fitting.map((item) => item.id)).toEqual(["same"])
  const gone = applyAction(doc, { type: "edit", passageId: "old", from: old.text, text: " " }, "you", writers)
  expect(textOf(gone, "old")).toBeUndefined()
  expect(gone.suggestions).toEqual([])
})

test("splits text at every place and lines up the strip", () => {
  expect(splitText("abcdef", [{ from: 1, to: 3 }, { from: 2, to: 9 }]).map((part) => part.text)).toEqual(["a", "b", "c", "def"])
  expect(splitText("", [])).toEqual([])
  const strip = stripOf(make())
  expect(strip[0]!.start).toBe(0)
  expect(strip.at(-1)!.start + strip.at(-1)!.size).toBeCloseTo(1)
})

function Live({ start, ...props }: { start: SharedText } & Partial<SharedDocumentProps>) {
  const [doc, setDoc] = useState(start)
  return (
    <SharedDocument
      title="Letter"
      document={doc}
      writers={writers}
      you="you"
      onAction={(action) => setDoc((now) => applyAction(now, action, "you", writers))}
      {...props}
    />
  )
}
const press = (element: HTMLElement) => act(async () => void fireEvent.click(element))
const mark = (name: RegExp) => screen.getByRole("button", { name })
const passage = (id: string) => document.querySelector(`[data-passage="${id}"]`)!

test("shows an edit in the sentence and accepts it", async () => {
  render(<Live start={make([january])} />)
  expect(passage("old").querySelector("del")!.textContent).toBe("1 February")
  expect(passage("old").querySelector("ins")!.textContent).toBe("15 January")
  await press(screen.getByRole("button", { name: "Accept" }))
  expect(passage("old").textContent).toBe("Orders before 15 January keep the old price.")
  // The pressed button is gone, so focus moves to the sentence.
  expect((document.activeElement as HTMLElement).dataset.mark).toBe("old")
})

test("shows a clash in place and settles it", async () => {
  render(<Live start={make([january, march])} />)
  const clash = screen.getByRole("group", { name: "Prices and Sales edited the same sentence" })
  expect(within(clash).queryByText("Both together")).toBeNull()
  expect(within(clash).getByText("If every shop was told.")).toBeTruthy()
  expect(screen.getByRole("status").textContent).toContain("Prices and Sales edited the same sentence")
  await press(within(clash).getByRole("button", { name: "Use this: Sales" }))
  expect(passage("old").textContent).toBe("Orders before 1 March keep the old price.")
  expect(screen.queryByRole("group", { name: /same sentence/ })).toBeNull()
  // The doubt stays visible without opening anything.
  expect(screen.getByText("If every shop was told.")).toBeTruthy()
})

test("offers both edits together if they fit", async () => {
  render(<Live start={make([january, same])} />)
  await press(screen.getByRole("button", { name: "Use this: all changes together" }))
  expect(passage("old").textContent).toBe("Orders before 15 January cost the same.")
})

test("an edit that is still being written can't be used", () => {
  render(<Live start={make([january, { ...march, text: "bef", writing: true }])} />)
  expect(screen.getByRole("button", { name: "Use this: Prices" })).toBeTruthy()
  expect(screen.queryByRole("button", { name: "Use this: Sales" })).toBeNull()
})

test("a person can write their own version of a clash", async () => {
  render(<Live start={make([january, march])} />)
  await press(screen.getByRole("button", { name: "Write it myself" }))
  fireEvent.change(screen.getByRole("textbox", { name: "Your text" }), { target: { value: "Orders before 1 April keep it." } })
  await press(screen.getByRole("button", { name: "Save" }))
  expect(passage("old").textContent).toBe("Orders before 1 April keep it.")
  expect(screen.queryByRole("textbox")).toBeNull()
  expect(document.querySelector("ins")).toBeNull()
})

test("says who wrote a sentence and lets a person check it", async () => {
  render(<Live start={make()} />)
  expect(screen.getByText("1 of 2 not checked")).toBeTruthy()
  await press(mark(/Written by Prices. Nobody has checked it/))
  await press(screen.getByRole("button", { name: "Mark as checked" }))
  expect(mark(/Written by Prices. Checked by you/)).toBeTruthy()
  expect(screen.getByText("Everything is checked")).toBeTruthy()
  await press(screen.getByRole("button", { name: "Not checked after all" }))
  expect(screen.getByText("1 of 2 not checked")).toBeTruthy()
})

test("an edit that came too late can only be dismissed", async () => {
  render(<Live start={make([{ ...january, replace: "3 February" }])} />)
  expect(screen.getByText(/The sentence changed in the meantime/)).toBeTruthy()
  expect(screen.queryByRole("button", { name: "Accept" })).toBeNull()
  await press(screen.getByRole("button", { name: "Dismiss" }))
  expect(screen.queryByText(/in the meantime/)).toBeNull()
})

test("keeps the edit and says so when a decision fails", async () => {
  render(<Live start={make([january])} onAction={() => Promise.reject(new Error("offline"))} />)
  await press(screen.getByRole("button", { name: "Accept" }))
  expect(screen.getAllByText(/may not have arrived/).length).toBeGreaterThan(0)
  expect((screen.getByRole("button", { name: "Accept" }) as HTMLButtonElement).disabled).toBe(false)
})

test("goes to the next sentence that waits, and starts over at the end", async () => {
  render(<Live start={make([january])} />)
  const next = screen.getByRole("button", { name: /Next/ })
  const focused = () => (document.activeElement as HTMLElement).dataset.mark
  await press(next)
  expect(focused()).toBe("oak")
  await press(next)
  expect(focused()).toBe("old")
  await press(next)
  expect(focused()).toBe("oak")
})

test("follows a writer until the person scrolls", async () => {
  render(<Live start={make()} />)
  const chip = screen.getByRole("button", { name: /Prices.*Reading the list/ })
  await press(chip)
  expect(chip.getAttribute("aria-pressed")).toBe("true")
  fireEvent.wheel(screen.getByRole("region", { name: "Text" }))
  expect(chip.getAttribute("aria-pressed")).toBe("false")
  // Someone who isn't in the document can't be followed.
  expect((screen.getByRole("button", { name: /Sales/ }) as HTMLButtonElement).disabled).toBe(true)
})

test("with less motion, text appears when it is complete", () => {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("reduce"), addEventListener() {}, removeEventListener() {} }))
  const { rerender } = render(<SharedDocument title="Letter" document={make([], [{ ...oak, text: "Oak co", writing: true }])} writers={writers} you="you" />)
  expect(passage("oak").textContent).toBe("…")
  rerender(<SharedDocument title="Letter" document={make([], [oak])} writers={writers} you="you" />)
  expect(passage("oak").textContent).toBe(oak.text)
})

test("without onAction it only shows the document", () => {
  render(<SharedDocument title="Letter" document={make([january, march, { ...january, id: "x", passageId: "oak", replace: "€139.00", text: "€1" }])} writers={writers} you="you" />)
  expect(screen.getByRole("group", { name: /same sentence/ })).toBeTruthy()
  expect(screen.queryByRole("button", { name: /^(Accept|Reject|Use this|Keep the|Write it)/ })).toBeNull()
})
