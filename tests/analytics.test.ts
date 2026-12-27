import { readFileSync } from "node:fs"
import { afterEach, expect, test } from "vitest"

import { headOf, readPages } from "../scripts/docs-plugin.mjs"
// @ts-expect-error A plain script without types.
import { readProject } from "../scripts/check-registry.mjs"
import { countVisits } from "@/site/analytics"

const { registry, sources } = readProject()
const scripts = () => document.querySelectorAll("script[src]")
const open = (page: { path?: string; title: string; description: string }) => void (document.head.innerHTML = headOf(page, registry.homepage))

afterEach(() => {
  document.head.innerHTML = ""
  delete window.va
  delete window.vaq
})

test("every page is counted at the public address, with and without www", () => {
  for (const page of readPages())
    for (const host of ["starkui.com", "www.starkui.com"]) {
      open(page)
      countVisits(host)
      expect(scripts(), page.path).toHaveLength(1)
    }
})

test("nothing is loaded on your own computer, in previews or on a copy of the site", () => {
  for (const host of [undefined, "localhost", "127.0.0.1", "starkui-git-main.vercel.app", "notstarkui.com", "starkui.com.example.org"]) {
    open(readPages()[0]!)
    countVisits(host)
    expect(scripts(), host).toHaveLength(0)
    expect(window.va).toBeUndefined()
  }
  open({ title: "Page not found", description: "None" })
  countVisits("starkui.com")
  expect(scripts()).toHaveLength(0)
})

test("each page of the website starts the count, and what people install never does", () => {
  for (const file of ["src/main.tsx", "src/site/main.tsx", "src/docs/main.tsx"]) expect(readFileSync(file, "utf8"), file).toContain("\ncountVisits()\n")
  expect(JSON.stringify([registry, sources])).not.toMatch(/@vercel|countVisits|site\/analytics|_vercel/)
})
