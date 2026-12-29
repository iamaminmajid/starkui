import { compile } from "@tailwindcss/node"
import { Scanner } from "@tailwindcss/oxide"
import { readdirSync, readFileSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, expect, test } from "vitest"

import { demos, ProPage } from "@/pro/page"

afterEach(cleanup)

const filesIn = (folder: string) =>
  readdirSync(folder, { recursive: true, encoding: "utf8" })
    .map((file) => join(folder, file))
    .filter((file) => /\.(tsx?|mjs|json|md|html)$/.test(file))

test("lists every demo by its title", async () => {
  render(<ProPage open={null} />)
  if (Object.keys(demos).length === 0) await screen.findByText("None are finished yet.")
  for (const load of Object.values(demos)) await screen.findByText((await load()).title)
  expect(screen.queryByText(/Doesn’t open/)).toBeNull()
})

test("every demo says when to use it", async () => {
  const { container } = render(<ProPage open={null} />)
  await screen.findAllByRole("link")
  for (const [name, load] of Object.entries(demos)) {
    const { useWhen } = await load()
    expect(useWhen, name).toMatch(/^[a-z].*\.$/)
    expect(container.textContent).toContain(`Use it when ${useWhen}`)
  }
})

test("says so when a demo does not exist", async () => {
  render(<ProPage open="nothing-here" />)
  expect((await screen.findByRole("alert")).textContent).toContain("src/pro/nothing-here/demo.tsx")
})

test("no public file mentions a pro component", () => {
  const open = ["registry.json", "README.md", "index.html", "demo/index.html", "docs/index.html", ...["registry/default", "src", "docs", "scripts"].flatMap(filesIn)]
  const isPro = (file: string) => file.startsWith(join("src", "pro"))
  expect(open.filter((file) => !isPro(file) && /registry\/pro|@\/pro\/|src\/pro/.test(readFileSync(file, "utf8")))).toEqual([])
  expect(readFileSync("vite.config.ts", "utf8")).not.toMatch(/"pro\/index"/)
})

/** The files whose class names end up in a stylesheet, found the way Tailwind's Vite plugin finds them. */
async function filesBehind(stylesheet: string) {
  const css = await compile(readFileSync(stylesheet, "utf8"), { base: dirname(resolve(stylesheet)), onDependency: () => {} })
  expect(css.root).toBeNull()
  const scanner = new Scanner({ sources: [{ base: process.cwd(), pattern: "**/*", negated: false }, ...css.sources] })
  scanner.scan()
  return scanner.files.map((file) => relative(process.cwd(), file))
}

test("the website's styles hold no class of a pro component, and /pro/ has them all", async () => {
  const isPro = (file: string) => file.split(/[\\/]/).includes("pro")
  const website = await filesBehind("src/index.css")
  expect(website.filter(isPro)).toEqual([])
  expect(website).toContain(join("registry", "default", "components", "live-table.tsx"))
  const pro = await filesBehind("src/pro/pro.css")
  for (const file of filesIn(join("registry", "pro"))) expect(pro).toContain(file)
  expect(pro).toContain(join("registry", "default", "components", "live-table.tsx"))
})
