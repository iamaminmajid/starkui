import registry from "../../registry.json"
import about from "@/site/site.json"

/** The name of the library and the texts for search engines come from src/site/site.json. */
export const site = about

/** The name of the library in shadcn’s directory. Comes from `name` in registry.json. */
export const namespace = `@${registry.name}`

/** True while the site runs on your own computer with `npm run dev`. */
export const isLocal = import.meta.env.DEV

/** Where the installable files are: `homepage` in registry.json, or your own computer during development. */
export const registryAddress = `${isLocal ? location.origin : registry.homepage.replace(/\/$/, "")}/r/{name}.json`

export const managers = ["npm", "pnpm", "yarn", "bun"] as const
export type Manager = (typeof managers)[number]

const runners: Record<Manager, string> = { npm: "npx", pnpm: "pnpm dlx", yarn: "yarn dlx", bun: "bunx --bun" }

/** Runs shadcn, such as `npx shadcn@latest init`. */
export const shadcn = (manager: Manager, command: string) => `${runners[manager]} shadcn@latest ${command}`

/** What `shadcn add` needs. shadcn finds the name in its own directory, so a project needs no setup first. */
export const addressOf = (name: string) => (isLocal ? registryAddress.replace("{name}", name) : `${namespace}/${name}`)

export const installCommand = (manager: Manager, name: string) => shadcn(manager, `add ${addressOf(name)}`)

/** The source as it looks in a project after installing. */
export const asInstalled = (code: string) => code.replaceAll("@/registry/default/", "@/")

/** The part of registry.json the documentation uses. */
export type RegistryItem = {
  name: string
  type: string
  title: string
  description: string
  dependencies?: string[]
  registryDependencies?: string[]
  files: { path: string; type: string }[]
  cssVars?: { theme?: Record<string, string>; light?: Record<string, string>; dark?: Record<string, string> }
}

export const items = registry.items as unknown as RegistryItem[]
export const components = items.filter((item) => item.type === "registry:component")
export const findItem = (name: string) => items.find((item) => item.name === name)
