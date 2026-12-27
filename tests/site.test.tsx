import { existsSync, readFileSync } from "node:fs"
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { useEffect } from "react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import registry from "../registry.json"
import { headOf, readPages } from "../scripts/docs-plugin.mjs"
import { App } from "@/demo/app"
import { pages } from "@/docs/app"
import { ordered } from "@/docs/catalog"
import { pathTo } from "@/docs/router"
import { addressOf, installCommand } from "@/docs/site"
import { FrontPage } from "@/site/front-page"
import { Stage } from "@/site/stage"
import { answer, at, momentAt } from "@/site/story"
import { Wall } from "@/site/wall"
import { neighbour, wall } from "@/site/wall-layout"
import pictures from "@/site/wall-pictures.json"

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
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(`A whole AI product. In ${ordered.length} free parts.`)
  expect(screen.getByLabelText("Install command").textContent).toBe(installCommand("npm", "all"))
})

test("the license is in the repository, in package.json and one click away", async () => {
  const license = readFileSync("LICENSE", "utf8")
  expect(license).toMatch(/^MIT License\n\nCopyright \(c\) \d{4} \S/)
  expect(JSON.parse(readFileSync("package.json", "utf8")).license).toBe("MIT")
  await act(async () => void render(<FrontPage />))
  expect(screen.getByRole("link", { name: "MIT license" }).getAttribute("href")).toBe("/license.txt")
})

test("every component has its picture for the wall, in light and dark", () => {
  for (const { name } of ordered) {
    expect(pictures, name).toHaveProperty([name, "height"])
    for (const theme of ["light", "dark"]) expect(existsSync(`public/wall/${theme}/${name}.webp`), `${name}, ${theme}: run npm run pictures`).toBe(true)
  }
  expect(Object.keys(pictures)).toHaveLength(ordered.length)
})

test("no two components overlap on the wall, and the arrow keys reach every one", () => {
  for (const a of wall.tiles)
    for (const b of wall.tiles) if (a !== b) expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h, `${a.name}, ${b.name}`).toBe(false)
  const seen = new Set([wall.tiles[0]!])
  for (const tile of seen)
    for (const key of ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]) {
      const next = neighbour(tile, key)
      if (next) seen.add(next)
    }
  expect(seen.size).toBe(ordered.length)
})

test("the wall holds pictures, and only the opened component is real", async () => {
  vi.useRealTimers()
  const onOpen = vi.fn()
  const wallWith = (openName: string | null) => <Wall openName={openName} isFaded={() => false} onOpen={onOpen} />
  const view = render(wallWith(null))
  expect(view.container.querySelectorAll("img")).toHaveLength(ordered.length * 2)
  expect(view.container.querySelector("[data-slot]")).toBeNull()

  const first = screen.getByRole("button", { name: "Open Conversation" })
  first.focus()
  fireEvent.keyDown(first, { key: "ArrowRight" })
  expect(document.activeElement).not.toBe(first)
  expect(document.activeElement?.getAttribute("aria-label")).toMatch(/^Open /)

  fireEvent.click(screen.getByRole("button", { name: "Open Approval Bar" }))
  expect(onOpen).toHaveBeenCalledWith("approval-bar")
  view.rerender(wallWith("approval-bar"))
  await waitFor(() => expect(view.container.querySelector('[data-tile-open] [data-slot="approval-bar"]')).not.toBeNull(), { timeout: 20000 })
  expect(view.container.querySelectorAll("[data-tile-open]")).toHaveLength(1)
  await waitFor(() => expect(view.container.querySelector("[data-tile-open] img")!.className).toContain("opacity-0"))

  view.rerender(wallWith(null))
  expect(view.container.querySelector("[data-tile-open]")).toBeNull()
  expect(view.container.querySelector('[class*="opacity-0"]')).toBeNull()
})

test("the run at the top can stop at any second, and ends with a question for a person", () => {
  expect(momentAt(0)).toMatchObject({ typed: "", sent: false, sources: [], text: "", asks: false })
  let last = ""
  for (let second = 0; second <= at.end; second += 0.1) {
    const { text } = momentAt(second)
    expect(text.startsWith(last)).toBe(true)
    last = text
  }
  const end = momentAt(at.end)
  expect(end).toMatchObject({ text: answer, streaming: false, working: false, asks: true })
  expect(end.lanes.filter((lane) => !lane.finished).map((lane) => lane.id)).toEqual(["food"])
})

test("the bill gives one command for exactly what is left on it", async () => {
  await act(async () => void render(<FrontPage />))
  const bill = screen.getByRole("region", { name: "Keep it." })
  const command = () => bill.querySelector("code, pre")!.textContent!
  expect(command()).toBe(installCommand("npm", "all"))
  await act(async () => void fireEvent.click(within(bill).getByRole("checkbox", { name: "Approval Bar" })))
  const names = command().split(" ").slice(3)
  expect(names).toEqual(ordered.filter((item) => item.name !== "approval-bar").map((item) => addressOf(item.name)))
  expect(within(bill).getByText(`Take these ${ordered.length - 1} with one command`)).toBeTruthy()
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
