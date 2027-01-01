import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import reference from "virtual:docs-reference"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { Docs, pages } from "@/docs/app"
import { findImports } from "@/docs/component-page"
import { groups, ordered, searchComponents } from "@/docs/catalog"
import { readExample } from "@/docs/example-files"
import { findGuide, readGuide } from "@/docs/guide"
import { addressOf, asInstalled, components, installCommand } from "@/docs/site"

import list from "../docs/components/README.md?raw"
import readme from "../README.md?raw"

const examples = import.meta.glob<{ default: React.ComponentType }>("../src/docs/examples/*.tsx")

const open = async (path: string) => {
  history.pushState(null, "", `/docs/${path}`)
  await act(async () => void render(<Docs />))
}

beforeEach(() => history.pushState(null, "", "/docs/"))
afterEach(cleanup)

describe.each(components.map((item) => item.name))("%s", (name) => {
  test("has an example, a group, a guide with limits, and props", async () => {
    expect(groups.filter((group) => group.names.includes(name)).map((group) => group.id)).toEqual([readExample(name)?.group])
    expect(readExample(name)!.code).not.toMatch(/registry\/default|^\/\/ docs/)
    expect(findGuide(name)?.code.length).toBeGreaterThan(0)
    expect(findGuide(name)?.notes).toMatch(/^- /)
    expect(reference[name]?.components.length).toBeGreaterThan(0)
  })

  test("its example renders", async () => {
    const { default: Example } = await examples[`../src/docs/examples/${name}.tsx`]!()
    let view!: ReturnType<typeof render>
    await act(async () => void (view = render(<Example />)))
    expect(view.container.querySelector("[data-slot]")).not.toBeNull()
  })
})

test("the menu holds every component once", () => {
  expect(ordered.map((item) => item.name).sort()).toEqual(components.map((item) => item.name).sort())
})

test("commands and addresses come from registry.json", () => {
  expect(installCommand("npm", "approval-bar")).toBe(`npx shadcn@latest add ${addressOf("approval-bar")}`)
  expect(asInstalled('import { x } from "@/registry/default/lib/x"')).toBe('import { x } from "@/lib/x"')
})

test("the list in docs/components has every component once, in its group", () => {
  const listed = list.split(/^## /m).slice(1).map((part) => [part.split("\n")[0], [...part.matchAll(/^\| \[`([\w-]+)`\]\(\1\.md\) \|/gm)].map((match) => match[1]!).sort()])
  expect(listed.filter(([, names]) => names!.length > 0)).toEqual(groups.map((group) => [group.label, [...group.names].sort()]))
})

test("the README has no address that only works on your own computer", () => {
  expect(`${readme}${list}`).not.toMatch(/localhost|127\.0\.0\.1/)
})

test("a guide is split into its use, what it installs, code and notes", () => {
  const guide = readGuide("For drafts. Installs two files.\n\n```tsx\n<A />\n```\n\n- **Note.**\n")
  expect(guide).toEqual({ about: "For drafts.", installs: "Installs two files.", code: [{ language: "tsx", code: "<A />" }], notes: "- **Note.**" })
})

test("props keep their defaults, notes and inner fields", () => {
  const bar = reference["approval-bar"]!.components[0]!
  expect(bar.props.find((prop) => prop.name === "undoSeconds")).toMatchObject({ type: "number", required: false, default: "6" })
  expect(bar.props.find((prop) => prop.name === "title")).toMatchObject({ required: true, note: expect.stringContaining("What will happen") })
  const point = reference["two-person-approval"]!.types.find((type) => type.name === "ApprovalPoint")!
  expect(point.fields.find((field) => field.name === "source")?.fields?.map((field) => field.name)).toContain("checked")
})

test("usage gets the imports it needs", () => {
  const code = (name: string) => findGuide(name)!.code.map((block) => block.code).join("\n")
  expect(findImports("number-trace", code("number-trace"))).toMatch(/NumberTraceProvider, NumberTrace, figureComponents.*components\/number-trace/)
  expect(findImports("number-trace", code("number-trace"))).toMatch(/checkAnswer.*lib\/number-trace/)
  expect(findImports("living-sheet", code("living-sheet"))).toContain('import { sheetAsText, readProposal } from "@/lib/living-sheet/ripple"')
  expect(findImports("draft-review", code("draft-review"))).toContain('import { ApprovalBar } from "@/components/approval-bar"')
  for (const { name } of components) expect(findImports(name, code(name))).toContain(`"@/components/${name}"`)
})

test("search looks at names first and needs every word", () => {
  expect(searchComponents("approval")[0]!.name).toContain("approval")
  expect(searchComponents("dont know").map((item) => item.name)).toContain("dont-know")
  expect(searchComponents("approval zebra")).toEqual([])
})

test("every guide opens, and an unknown address says so", async () => {
  for (const page of pages.filter((entry) => !entry.path.startsWith("components/"))) {
    await open(page.path)
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBeTruthy()
    cleanup()
  }
  await open("nothing-here")
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Page not found")
})

test("a link opens a component page with its code and command", async () => {
  await open("")
  const menu = within(screen.getByRole("navigation", { name: "Documentation" }))
  await act(async () => void fireEvent.click(menu.getByRole("link", { name: "Approval Bar" })))
  expect(location.pathname).toBe("/docs/components/approval-bar/")
  expect(document.title).toContain("Approval Bar")
  expect(screen.getByText(installCommand("npm", "approval-bar"))).toBeTruthy()
  fireEvent.click(screen.getByRole("button", { name: "pnpm" }))
  expect(screen.getByText(installCommand("pnpm", "approval-bar"))).toBeTruthy()
  fireEvent.click(screen.getByRole("button", { name: "code" }))
  expect(document.querySelector("article")!.textContent).toContain('from "@/components/approval-bar"')
})

test("a category closes, stays closed on the next visit, and opens with one of its pages", async () => {
  localStorage.clear()
  const menu = () => within(screen.getByRole("navigation", { name: "Documentation" }))
  const group = groups.find((entry) => entry.names.includes("approval-bar"))!
  const heading = () => menu().getByRole("button", { name: group.label })
  await open("")
  expect(heading().getAttribute("aria-expanded")).toBe("true")
  fireEvent.click(heading())
  expect(menu().queryByRole("link", { name: "Approval Bar" })).toBeNull()

  cleanup()
  await open("")
  expect(heading().getAttribute("aria-expanded")).toBe("false")
  await act(async () => {
    history.pushState(null, "", "/docs/components/approval-bar/")
    dispatchEvent(new PopStateEvent("popstate"))
  })
  expect(menu().getByRole("link", { name: "Approval Bar" }).getAttribute("aria-current")).toBe("page")
  localStorage.clear()
})
