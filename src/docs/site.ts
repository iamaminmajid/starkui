import registry from "../../registry.json"

/** The only place in the documentation with the name of the library. */
export const site = { name: "Agent UI", tagline: "React components for AI work that people have to check." }

/** How people write the library in front of a component. Comes from `name` in registry.json. */
export const namespace = `@${registry.name}`

/** Where the installable files are. Comes from `homepage` in registry.json. */
export const registryAddress = `${registry.homepage.replace(/\/$/, "")}/r/{name}.json`

/** Has to run once per project, because components install each other by their short name. */
export const registryCommand = `registry add "${namespace}=${registryAddress}"`

/** True until the components have a public address. */
export const isLocal = /\/\/(localhost|127\.0\.0\.1)/.test(registry.homepage)

export const managers = ["npm", "pnpm", "yarn", "bun"] as const
export type Manager = (typeof managers)[number]

const runners: Record<Manager, string> = { npm: "npx", pnpm: "pnpm dlx", yarn: "yarn dlx", bun: "bunx --bun" }

/** Runs shadcn, such as `npx shadcn@latest init`. */
export const shadcn = (manager: Manager, command: string) => `${runners[manager]} shadcn@latest ${command}`

export const installCommand = (manager: Manager, name: string) => shadcn(manager, `add ${namespace}/${name}`)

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
