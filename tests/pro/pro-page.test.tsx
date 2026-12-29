import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { render, screen } from "@testing-library/react"
import { expect, test } from "vitest"

import { demos, ProPage } from "@/pro/page"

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
