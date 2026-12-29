import { expect, test } from "vitest"

// @ts-expect-error A plain script without types.
import { checkRegistry } from "../scripts/check-registry.mjs"
// @ts-expect-error A plain script without types.
import { toWeb } from "../scripts/web-dependencies.mjs"

type Item = {
  name: string
  type?: string
  dependencies?: string[]
  registryDependencies?: string[]
  files: { path: string }[]
  cssVars?: Record<string, Record<string, string>>
}

const bar = "registry/default/components/bar.tsx"
const note = "registry/default/components/note.tsx"
const rules = "registry/default/lib/note.ts"

/** Two components, where note uses bar. `change` breaks something before the check. */
function check(change: (project: { items: Item[]; sources: Record<string, string>; readme: string; pulledIn?: Record<string, unknown> }) => void = () => {}) {
  const project: Parameters<typeof change>[0] = {
    items: [
      { name: "tokens", files: [], cssVars: { theme: { "color-attention": "red" }, light: { "lift-near": "red" } } },
      { name: "bar", type: "registry:component", dependencies: ["lucide-react"], registryDependencies: ["me/kit/tokens"], files: [{ path: bar }] },
      { name: "note", type: "registry:component", registryDependencies: ["me/kit/bar"], files: [{ path: note }, { path: rules }] },
      { name: "all", type: "registry:block", registryDependencies: ["me/kit/bar", "me/kit/note"], files: [] },
    ] as Item[],
    sources: {
      [bar]: `"use client"\nimport { useState } from "react"\nimport { Check } from "lucide-react"\nconst look = "text-attention"`,
      [note]: `import { Bar } from "@/registry/default/components/bar"\nimport { rule } from "@/registry/default/lib/note"`,
      [rules]: `export const rule = 1`,
    } as Record<string, string>,
    readme: "npx shadcn@latest add @kit/bar",
  }
  change(project)
  const { items, sources, readme } = project
  const built = Object.fromEntries(
    items.map((item) => [item.name, { ...toWeb(item, "me/kit", "http://localhost:1"), files: item.files.map(({ path }) => ({ path, content: sources[path] })) }])
  )
  return checkRegistry({ registry: { name: "kit", homepage: "http://localhost:1", items }, repository: "me/kit", sources, built, pulledIn: project.pulledIn ?? built, readme }) as string[]
}

const item = (items: Item[], name: string) => items.find((entry) => entry.name === name)!

test("finds nothing when every item has what it needs", () => {
  expect(check()).toEqual([])
})

test("finds a package that is not listed", () => {
  expect(check(({ items }) => { item(items, "bar").dependencies = [] })).toEqual([`bar: ${bar} needs lucide-react in dependencies`])
})

test("finds a component that is not listed", () => {
  expect(check(({ items }) => { item(items, "note").registryDependencies = [] })).toEqual([
    `note: ${note} needs me/kit/bar in registryDependencies`,
  ])
})

test("finds a component that is not installed with all the others", () => {
  expect(check(({ items }) => { item(items, "all").registryDependencies!.pop() })).toEqual(["all: me/kit/note is missing in registryDependencies"])
  expect(check(({ items }) => { items.pop() })).toHaveLength(2)
})

test("finds a file that is not listed", () => {
  const problems = check(({ items }) => { item(items, "note").files.pop() })
  expect(problems).toContain(`${rules} is not in registry.json, so nobody can install it`)
  expect(problems).toContain(`note: ${note} imports @/registry/default/lib/note, which is not in registry.json`)
})

test("finds a listed file that does not exist", () => {
  expect(check(({ sources }) => { delete sources[rules] })).toContain(`note: ${rules} does not exist`)
})

test("finds an import from the demo", () => {
  expect(check(({ sources }) => { sources[rules] = `import { runs } from "@/demo/runs"` })).toEqual([
    `note: ${rules} imports @/demo/runs, which is not installed with it`,
  ])
})

test("finds colors, variables and motion that are not installed", () => {
  expect(check(({ items }) => { item(items, "bar").registryDependencies = [] })).toContain(
    `bar: ${bar} needs me/kit/tokens in registryDependencies`
  )
  expect(check(({ sources }) => { sources[bar] += `\nconst more = "animate-agent-spin bg-[var(--glow)]"` })).toEqual([
    `bar: ${bar} uses --glow, which no installed item defines`,
    `bar: ${bar} uses animate-agent-spin, which no installed item defines`,
  ])
})

test("finds a missing “use client”", () => {
  expect(check(({ sources }) => { sources[note] += `\nconst [open] = React.useState(false)` })).toEqual([
    `note: ${note} uses React hooks but does not start with "use client"`,
  ])
})

test("finds an old prefix or address after a rename", () => {
  expect(check(({ items }) => { item(items, "bar").registryDependencies = ["@old/tokens"] })).toContain("bar: @old/tokens should start with me/kit/")
  expect(check((project) => { project.readme = "" })).toEqual([
    'README.md does not show the install name "@kit/"',
  ])
})

test("finds a missing copy for what a component pulls in", () => {
  expect(check((project) => { project.pulledIn = {} })).toContain("bar: public/r/with/bar.json is missing or old")
})

test("the files on the website get each other from the website", () => {
  expect(toWeb({ registryDependencies: ["me/kit/bar", "button"] }, "me/kit", "https://kit.dev/").registryDependencies).toEqual(["https://kit.dev/r/with/bar.json", "button"])
})
