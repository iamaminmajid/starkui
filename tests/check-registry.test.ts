import { expect, test } from "vitest"

// @ts-expect-error A plain script without types.
import { checkRegistry } from "../scripts/check-registry.mjs"

type Item = {
  name: string
  dependencies?: string[]
  registryDependencies?: string[]
  files: { path: string }[]
  cssVars?: Record<string, Record<string, string>>
}

const bar = "registry/default/components/bar.tsx"
const note = "registry/default/components/note.tsx"
const rules = "registry/default/lib/note.ts"

/** Two components, where note uses bar. `change` breaks something before the check. */
function check(change: (project: { items: Item[]; sources: Record<string, string>; readme: string }) => void = () => {}) {
  const project = {
    items: [
      { name: "tokens", files: [], cssVars: { theme: { "color-attention": "red" }, light: { "lift-near": "red" } } },
      { name: "bar", dependencies: ["lucide-react"], registryDependencies: ["@kit/tokens"], files: [{ path: bar }] },
      { name: "note", registryDependencies: ["@kit/bar"], files: [{ path: note }, { path: rules }] },
    ] as Item[],
    sources: {
      [bar]: `"use client"\nimport { useState } from "react"\nimport { Check } from "lucide-react"\nconst look = "text-attention"`,
      [note]: `import { Bar } from "@/registry/default/components/bar"\nimport { rule } from "@/registry/default/lib/note"`,
      [rules]: `export const rule = 1`,
    } as Record<string, string>,
    readme: `registry add "@kit=http://localhost:1/r/{name}.json"`,
  }
  change(project)
  const { items, sources, readme } = project
  const built = Object.fromEntries(
    items.map((item) => [item.name, { files: item.files.map(({ path }) => ({ path, content: sources[path] })) }])
  )
  return checkRegistry({ registry: { name: "kit", homepage: "http://localhost:1", items }, sources, built, readme }) as string[]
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
    `note: ${note} needs @kit/bar in registryDependencies`,
  ])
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
    `bar: ${bar} needs @kit/tokens in registryDependencies`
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
  expect(check(({ items }) => { item(items, "bar").registryDependencies = ["@old/tokens"] })).toContain("bar: @old/tokens should start with @kit/")
  expect(check((project) => { project.readme = "" })).toEqual([
    'README.md does not show the install address "@kit=http://localhost:1/r/{name}.json"',
  ])
})
