import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { useState } from "react"
import { afterEach, describe, expect, test, vi } from "vitest"

import { FollowUpPrompts, SuggestedPrompts, type SuggestedPromptsProps } from "@/registry/default/components/suggested-prompts"
import { blankNames, blankText, fillPrompt, keepPrompt, listText, matchOptions, promptParts, type SuggestedPrompt } from "@/registry/default/lib/suggested-prompts"

afterEach(cleanup)

const customer = { options: [{ id: "ida", label: "Ida Holm", detail: "1 return" }, { id: "cafe", label: "Café Lindgren" }] }
const prompts: SuggestedPrompt[] = [
  { id: "invoice", text: "Check this invoice", looksAt: ["invoice 2291", "order 40718"] },
  { id: "write", text: "Write to [customer] about [topic]", looksAt: ["orders from [customer]"], blanks: { customer } },
  { id: "meeting", text: "Prepare my meeting", looksAt: ["your calendar"], missing: { text: "It can’t see your calendar.", blocks: true, fixLabel: "Connect calendar" } },
  { id: "tickets", text: "Sum up the tickets", missing: { text: "Only since 1 December." } },
  { id: "five", text: "Fifth" },
  { id: "six", text: "Sixth" },
]

const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>("button", { name })
const click = (name: string | RegExp) => act(async () => void fireEvent.click(button(name)))
const rows = (view: { container: HTMLElement }) =>
  [...view.container.querySelectorAll("[data-prompt]")].map((row) => row.getAttribute("data-prompt"))

const setup = (props: Partial<SuggestedPromptsProps> = {}) => {
  const onPick = vi.fn()
  return { onPick, ...render(<SuggestedPrompts prompts={prompts} onPick={onPick} {...props} />) }
}

describe("texts", () => {
  test("finds blanks, but not Markdown links or empty brackets", () => {
    expect(promptParts("To [a b], now")).toEqual([{ text: "To " }, { blank: "a b" }, { text: ", now" }])
    expect(blankNames("[a] and [b] and [a]")).toEqual(["a", "b"])
    expect(blankNames("[this](https://x.org) [] [ ]")).toEqual([])
    expect(fillPrompt("[a]-[a]", (name) => name.toUpperCase())).toBe("A-A")
    expect([listText([]), listText(["a"]), listText(["a", "b", "c"])]).toEqual(["", "a", "a, b and c"])
  })

  test("a value counts only while it is allowed", () => {
    expect(blankText(customer, "ida")).toBe("Ida Holm")
    expect(blankText(customer, "gone")).toBe("")
    expect(blankText({ date: true }, "2026-12-24")).toBe("24 December 2026")
    expect(blankText({ date: true }, "2026-13-40")).toBe("")
    expect(blankText({ date: { min: "2026-12-25" } }, "2026-12-24")).toBe("")
    expect(blankText({}, "  hello ")).toBe("hello")
  })

  test("keeps what was filled in, except single days", () => {
    const prompt = { id: "p", text: "[customer] on [day]", blanks: { day: { date: true, value: "2026-01-01" } } }
    const copy = keepPrompt(prompt, { customer, day: { date: true, value: "2026-01-01" } }, { customer: "ida", day: "2026-12-24" }, "new")
    expect(copy).toMatchObject({ id: "new", own: true, from: "p", blanks: { customer: { value: "ida" }, day: { date: true } } })
    expect(copy.blanks?.day).not.toHaveProperty("value")
    expect(JSON.parse(JSON.stringify(copy))).toEqual(copy)
  })

  test("finds options without accents", () => {
    expect(matchOptions(customer.options, "cafe lind").map((option) => option.id)).toEqual(["cafe"])
    expect(matchOptions(customer.options, "return").map((option) => option.id)).toEqual(["ida"])
  })
})

test("says what it looks at and what is missing before anything is picked", async () => {
  const onFix = vi.fn()
  const { onPick, container } = setup({ onFix })
  expect(screen.getByText(/invoice 2291 and order 40718/)).toBeTruthy()
  expect(screen.getByText(/orders from this customer/)).toBeTruthy()
  expect(screen.getByText(/Only since 1 December/)).toBeTruthy()
  expect(screen.queryByRole("button", { name: /^(Put|Ask).*Prepare my meeting/ })).toBeNull()
  await click("Connect calendar")
  expect(onFix).toHaveBeenCalledWith(prompts[2])
  await click("Put in the message field: Sum up the tickets")
  expect(onPick).toHaveBeenCalledTimes(1)
  expect(container.querySelector("[data-prompt=meeting]")?.getAttribute("data-state")).toBe("blocked")
})

test("the button says if picking sends", () => {
  setup({ action: "send" })
  expect(button("Ask now: Check this invoice")).toBeTruthy()
})

test("goes through the blanks and picks the finished sentence", async () => {
  const { onPick } = setup()
  await click("Fill in: Write to customer about topic")
  expect(onPick).not.toHaveBeenCalled()
  expect(button("customer: not filled in").getAttribute("aria-expanded")).toBe("true")
  expect(document.activeElement?.textContent).toContain("Ida Holm")
  fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" })
  expect(document.activeElement?.textContent).toContain("Café")
  fireEvent.keyDown(document.activeElement!, { key: "ArrowUp" })
  await act(async () => void fireEvent.click(document.activeElement!))
  const topic = screen.getByRole("textbox", { name: "topic" })
  expect(document.activeElement).toBe(topic)
  expect(screen.getByText(/orders from Ida Holm/)).toBeTruthy()
  fireEvent.keyDown(topic, { key: "Enter" })
  expect(document.activeElement).toBe(topic)
  fireEvent.change(topic, { target: { value: " the lamp " } })
  fireEvent.keyDown(topic, { key: "Enter" })
  const pick = button("Put in the message field: Write to Ida Holm about the lamp")
  expect(document.activeElement).toBe(pick)
  fireEvent.click(pick)
  expect(onPick).toHaveBeenCalledWith({ id: "write", text: "Write to Ida Holm about the lamp", values: { customer: "ida", topic: "the lamp" }, prompt: prompts[1] })
})

test("Escape closes the choices and goes back to the blank", async () => {
  const outside = vi.fn()
  render(
    <div onKeyDown={outside}>
      <SuggestedPrompts prompts={prompts} onPick={() => {}} />
    </div>
  )
  await click("customer: not filled in")
  fireEvent.keyDown(document.activeElement!, { key: "Escape" })
  expect(document.activeElement).toBe(button("customer: not filled in"))
  expect(button("customer: not filled in").getAttribute("aria-expanded")).toBe("false")
  expect(outside).not.toHaveBeenCalled()
})

test("a day is used only when confirmed and inside the limits", async () => {
  const onPick = vi.fn()
  render(<SuggestedPrompts prompts={[{ id: "d", text: "Before [day]", blanks: { day: { date: { min: "2026-12-10" } } } }]} onPick={onPick} />)
  await click("day: not filled in")
  const field = screen.getByLabelText("Day")
  fireEvent.change(field, { target: { value: "2026-12-01" } })
  expect(button("Use this day").disabled).toBe(true)
  fireEvent.change(field, { target: { value: "2026-12-24" } })
  expect(button("day: not filled in")).toBeTruthy()
  await click("Use this day")
  await click("Put in the message field: Before 24 December 2026")
  expect(onPick.mock.calls[0]![0].values).toEqual({ day: "2026-12-24" })
})

test("a long list can be searched", async () => {
  const options = Array.from({ length: 12 }, (_, index) => ({ id: `${index}`, label: `Shop ${index}` }))
  render(<SuggestedPrompts prompts={[{ id: "s", text: "About [shop]" }]} blanks={{ shop: { options } }} onPick={() => {}} />)
  await click("shop: not filled in")
  fireEvent.keyDown(document.activeElement!, { key: "1" })
  const filter = screen.getByRole("textbox", { name: "Find: shop" })
  expect(document.activeElement).toBe(filter)
  fireEvent.change(filter, { target: { value: "11" } })
  fireEvent.keyDown(filter, { key: "Enter" })
  expect(button("shop: Shop 11")).toBeTruthy()
})

test("hiding brings up the next idea, keeps focus and can be taken back", async () => {
  const onHiddenChange = vi.fn()
  const view = setup({ onHiddenChange })
  expect(rows(view)).toEqual(["invoice", "write", "meeting", "tickets"])
  await click("Hide: Check this invoice")
  expect(rows(view)).toEqual(["write", "meeting", "tickets", "five"])
  expect(document.activeElement).toBe(button("Hide: Write to customer about topic"))
  expect(onHiddenChange).toHaveBeenLastCalledWith(["invoice"])
  await click("1 hidden")
  await click("Bring back: Check this invoice")
  expect(rows(view)[0]).toBe("invoice")
  expect(onHiddenChange).toHaveBeenLastCalledWith([])
  expect(screen.queryByRole("button", { name: /hidden/ })).toBeNull()
})

test("other ideas go through the list and start again without onMore", async () => {
  const view = setup()
  await click("Other ideas")
  expect(rows(view)).toEqual(["five", "six"])
  await click("Other ideas")
  expect(rows(view)[0]).toBe("invoice")
})

test("asks the app for new ideas once, and says when there are none or it failed", async () => {
  let finish = () => {}
  let fail = () => {}
  const onMore = vi.fn(() => new Promise<void>((resolve, reject) => ((finish = resolve), (fail = reject))))
  const props = { onPick: () => {}, onMore }
  const view = render(<SuggestedPrompts prompts={prompts.slice(0, 2)} {...props} />)
  await click("Other ideas")
  await click("Other ideas")
  expect(onMore).toHaveBeenCalledTimes(1)
  await act(async () => fail())
  expect(screen.getByText(/Could not get other ideas/)).toBeTruthy()
  await click("Other ideas")
  view.rerender(<SuggestedPrompts prompts={[...prompts.slice(0, 2), prompts[4]!]} {...props} />)
  await act(async () => finish())
  expect(rows(view)).toEqual(["five"])
  await click("Other ideas")
  await act(async () => finish())
  expect(screen.getByText("There are no other ideas right now.")).toBeTruthy()
  expect(rows(view).length).toBe(3)
})

function WithSaved({ save = async () => {} }: { save?: () => Promise<void> }) {
  const [saved, setSaved] = useState<SuggestedPrompt[]>([])
  return (
    <SuggestedPrompts
      prompts={prompts}
      blanks={{ customer }}
      saved={saved}
      onPick={() => {}}
      onSave={async (prompt) => {
        await save()
        setSaved((now) => [...now, prompt])
      }}
      onDelete={(prompt) => setSaved((now) => now.filter((item) => item !== prompt))}
    />
  )
}

test("saving a suggestion keeps what was filled in and moves it to the top", async () => {
  const view = render(<WithSaved />)
  await click("customer: not filled in")
  await act(async () => void fireEvent.click(document.activeElement!))
  await click("Save: Write to Ida Holm about topic")
  const own = within(screen.getByRole("list", { name: "Saved by you" }))
  expect(own.getByRole("button", { name: "customer: Ida Holm" })).toBeTruthy()
  expect(rows(view)).not.toContain("write")
  expect(screen.queryByRole("button", { name: /^Delete/ })).toBeNull()
  await click("Hide: Write to Ida Holm about topic")
  await click("1 hidden")
  await click(/^Delete/)
  expect(rows(view)).toContain("write")
})

test("people can write their own with blanks, and a failed save keeps the text", async () => {
  const save = vi.fn().mockRejectedValueOnce(new Error()).mockResolvedValue(undefined)
  render(<WithSaved save={save} />)
  await click("Write your own")
  const field = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "What do you ask often?" })
  expect(document.activeElement).toBe(field)
  fireEvent.change(field, { target: { value: "Call" } })
  field.setSelectionRange(4, 4)
  await click("Add a blank: customer")
  expect(field.value).toBe("Call [customer]")
  await click("Save")
  expect(screen.getByRole("alert").textContent).toContain("not saved")
  expect(field.value).toBe("Call [customer]")
  await click("Save")
  const own = within(screen.getByRole("list", { name: "Saved by you" }))
  expect(own.getByRole("button", { name: "customer: not filled in" })).toBeTruthy()
  expect(own.getByText(/The AI decides what to look at/)).toBeTruthy()
  expect(field.value).toBe("")
  expect(document.activeElement).toBe(button("Write your own"))
})

test("arrow keys move between suggestions", () => {
  setup()
  button(/^Put.*Check this invoice/).focus()
  fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" })
  expect(document.activeElement).toBe(button(/^Fill in: Write/))
})

test("follow-ups are small, can be sent and can be put away", async () => {
  const onPick = vi.fn()
  const onDismiss = vi.fn()
  const { container, rerender } = render(<FollowUpPrompts prompts={prompts.slice(0, 1)} onPick={onPick} onDismiss={onDismiss} />)
  await click("Ask now: Check this invoice")
  expect(onPick.mock.calls[0]![0].text).toBe("Check this invoice")
  expect(screen.queryByRole("button", { name: /^Hide: / })).toBeNull()
  await click("Hide these questions")
  expect(onDismiss).toHaveBeenCalledTimes(1)
  rerender(<FollowUpPrompts prompts={[]} onPick={onPick} />)
  expect(container.innerHTML).toBe("")
})
