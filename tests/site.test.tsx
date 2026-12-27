import { readFileSync } from "node:fs"
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { useEffect } from "react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import registry from "../registry.json"
import { headOf, readPages } from "../scripts/docs-plugin.mjs"
import { App } from "@/demo/app"
import { pages } from "@/docs/app"
import { ordered } from "@/docs/catalog"
import { pathTo } from "@/docs/router"
import { FrontPage } from "@/site/front-page"
import { Stage } from "@/site/stage"

const originalObserver = window.IntersectionObserver
beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  window.IntersectionObserver = originalObserver
  history.replaceState(null, "", "/")
})

test("every page of the documentation gets its own file, title and description", () => {
  const files = readPages()
  expect(files.filter(({ path }) => path.startsWith("/docs/")).map(({ path }) => path).sort()).toEqual(pages.map(({ path }) => pathTo(path)).sort())
  expect(new Set(files.map(({ title }) => title)).size).toBe(files.length)
  for (const { description } of files) expect(description.length).toBeGreaterThan(30)
})

test("the head holds the public address, and escapes what would break it", () => {
  const head = headOf({ path: "/docs/x/", title: 'A "quoted" <b>', description: "Me & you" }, registry.homepage)
  expect(registry.homepage).toBe("https://starkui.com")
  expect(head).toContain('<link rel="canonical" href="https://starkui.com/docs/x/" />')
  expect(head).toContain("<title>A &quot;quoted&quot; &lt;b></title>")
  expect(head).toContain('content="Me &amp; you"')
  expect(headOf({ title: "Page not found", description: "None" }, registry.homepage)).toContain("noindex")
})

test("the front page links to every component and says how many there are", async () => {
  await act(async () => void render(<FrontPage />))
  for (const item of ordered) expect(document.querySelector(`a[href="${pathTo(`components/${item.name}`)}"]`), item.name).not.toBeNull()
  expect(document.querySelector("main")!.textContent).toContain(`${ordered.length} free React components`)
})

test("the license is in the repository, in package.json and one click away", async () => {
  const license = readFileSync("LICENSE", "utf8")
  expect(license).toMatch(/^MIT License\n\nCopyright \(c\) \d{4} \S/)
  expect(JSON.parse(readFileSync("package.json", "utf8")).license).toBe("MIT")
  await act(async () => void render(<FrontPage />))
  expect(screen.getByRole("link", { name: "MIT license" }).getAttribute("href")).toBe("/license.txt")
})

test("the tabs at the top open one example at a time, also with the arrow keys", async () => {
  await act(async () => void render(<FrontPage />))
  const tab = (name: string) => screen.getByRole("tab", { name })
  expect(screen.getAllByRole("tabpanel")).toHaveLength(1)
  tab("A conversation").focus()
  await act(async () => void fireEvent.keyDown(tab("A conversation"), { key: "ArrowLeft" }))
  expect(tab("Writing together").getAttribute("aria-selected")).toBe("true")
  expect(document.activeElement).toBe(tab("Writing together"))
  expect(screen.getAllByRole("tabpanel").map((panel) => panel.id)).toEqual(["hero-document"])
})

test("a live example loads when it comes near, and stops when it is far away", async () => {
  let tell!: (isIntersecting: boolean) => void
  window.IntersectionObserver = class {
    constructor(callback: IntersectionObserverCallback) {
      tell = (isIntersecting) => callback([{ isIntersecting } as IntersectionObserverEntry], this as unknown as IntersectionObserver)
    }
    observe() {}
    disconnect() {}
  } as unknown as typeof IntersectionObserver

  const running = vi.fn()
  const Example = () => {
    useEffect(() => {
      running(true)
      return () => running(false)
    }, [])
    return <input aria-label="Note" />
  }
  await act(async () => void render(<Stage minHeight={100}><Example /></Stage>))
  expect(screen.queryByLabelText("Note")).toBeNull()

  await act(async () => tell(true))
  const field = screen.getByLabelText<HTMLInputElement>("Note")
  field.value = "kept"
  expect(running).toHaveBeenLastCalledWith(true)

  await act(async () => tell(false))
  expect(running).toHaveBeenLastCalledWith(false)
  await act(async () => tell(true))
  expect(screen.getByLabelText<HTMLInputElement>("Note").value).toBe("kept")
})

test("a link to the demo opens the component in it, and leads back to its page", async () => {
  history.replaceState(null, "", "/demo/#undo-log")
  await act(async () => void render(<App />))
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("What can still be undone")
  expect(within(screen.getByRole("heading", { level: 1 }).closest("header")!).getByRole("link", { name: "Docs" }).getAttribute("href")).toBe("/docs/components/undo-log/")
})
