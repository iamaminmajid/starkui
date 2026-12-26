import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { SourcesProvider, type Source } from "@/registry/default/components/sources"
import { StreamingAnswer } from "@/registry/default/components/streaming-answer"

afterEach(cleanup)

const sources: Source[] = [
  { id: "email", title: "Email", excerpt: "Cracked" },
  { id: "stock", title: "Warehouse", excerpt: "No answer", checked: false },
]
const answer = (text: string, streaming = false) => (
  <SourcesProvider sources={sources}>
    <StreamingAnswer text={text} streaming={streaming} />
  </SourcesProvider>
)
const labels = () => screen.queryAllByRole("button").map((button) => button.getAttribute("aria-label"))

const full = [
  "## Result",
  "The **big lid** is *cracked* and `sku_20871` is ~~fine~~ broken. [[email]] See [the policy](https://example.com/policy).",
  "- first **point** [[email]]\n- second point\n  - nested",
  "1. one\n2. two",
  "- [x] done\n- [ ] open",
  "> A quote with **weight**",
  "![A chart](https://example.com/chart.png)",
  "| Item | Price |\n|---|---:|\n| Lid | €84.00 |",
  '```ts\nconst list = [["a"]]\n```',
  "No reply. [[stock]]",
].join("\n\n")

test("never shows raw Markdown or half a marker, wherever the stream is cut", () => {
  const { container, rerender } = render(answer("", true))
  const problems: string[] = []
  for (let end = 1; end <= full.length; end++) {
    rerender(answer(full.slice(0, end), true))
    const copy = container.cloneNode(true) as HTMLElement
    copy.querySelectorAll("pre").forEach((pre) => pre.remove())
    const shown = copy.textContent ?? ""
    if (/[*~`[\]|#]|https:|streamdown/.test(shown)) problems.push(`${JSON.stringify(full.slice(0, end).slice(-24))} -> ${shown.slice(-40)}`)
  }
  expect(problems).toEqual([])
})

test("words already on screen are kept, so they don't fade in twice", () => {
  const { container, rerender } = render(answer("The **big lid** is", true))
  const before = [...container.querySelectorAll("span")]
  rerender(answer("The **big lid** is cracked. [[email]]\n\nNext", true))
  expect(before.length).toBe(4)
  expect(before.every((word) => container.contains(word))).toBe(true)
})

test("shows known sources, marks unchecked ones and skips unknown ids", () => {
  render(answer("Broken. [[email]] No reply. [[stock]] Hm. [[nope]]"))
  expect(labels()).toEqual(["Source: Email", "Not checked: Warehouse"])
})

test("source tags work in lists, bold text and tables, but not in code", () => {
  render(answer("- one [[email]]\n\n**two** [[email]]\n\n| a |\n|---|\n| three [[email]] |\n\n`[[email]]`"))
  expect(labels()).toEqual(["Source: Email", "Source: Email", "Source: Email"])
  expect(screen.getByText("[[email]]").tagName).toBe("CODE")
})

test("keeps the punctuation after a tag in place", () => {
  const { container } = render(answer("Yes [[email]], and no."))
  expect(container.textContent).toBe("Yes Email, and no.")
})

test("does not run HTML, unsafe links or remote images", () => {
  const { container } = render(
    answer('<img src=x onerror="alert(1)"> <script>alert(1)</script>\n\n[click](javascript:alert(1))\n\n![chart](https://evil.example/?q=secret)')
  )
  expect(container.querySelector("img, script")).toBeNull()
  expect(container.innerHTML).not.toContain("javascript:")
  expect(screen.getByText("click").closest("a")?.hasAttribute("href")).toBe(false)
  expect(screen.getByRole("link", { name: "chart" }).getAttribute("href")).toBe("https://evil.example/?q=secret")
})

test("copies code exactly", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true })
  render(answer("```ts\nconst a = 1\n\nconst b = 2\n```"))
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Copy code" })))
  expect(writeText).toHaveBeenCalledWith("const a = 1\n\nconst b = 2\n")
  expect(labels()).toEqual(["Copied"])
})
