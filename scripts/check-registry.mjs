// Checks that every item in registry.json can be installed on its own.
// Runs after `shadcn build`, so `npm run registry` and `npm run build` fail when something is missing.
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { readRepository, toWeb } from "./web-dependencies.mjs"

const folders = ["registry/default/components", "registry/default/lib"]
// What every shadcn project already has.
const alwaysThere = new Set(["react", "react-dom", "@/lib/utils"])
const shadcnVars = /^(background|foreground|card|popover|primary|secondary|muted|accent|destructive|border|input|ring|sidebar|radius|chart|font)(-|$)/

const importsOf = (code) =>
  [...code.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*["']([^"'\s]+)["'](?! to ")/g)].map((match) => match[1])

const packageOf = (path) => path.split("/").slice(0, path.startsWith("@") ? 2 : 1).join("/")

/**
 * Returns a list of problems, empty when all is well.
 * `sources` maps each file in the registry folders to its code. `built` maps item names to the built JSON.
 * `pulledIn` maps them to the copies in public/r/with.
 * `repository` is the GitHub address that items use to name each other.
 */
export function checkRegistry({ registry, repository, sources, built, pulledIn, readme }) {
  const problems = []
  const prefix = `${repository}/`
  const items = new Map(registry.items.map((item) => [item.name, item]))
  const owner = new Map()

  if (items.size !== registry.items.length) problems.push("registry.json lists the same item name twice")

  for (const item of registry.items) {
    for (const { path } of item.files ?? []) {
      if (owner.has(path)) problems.push(`${item.name}: ${path} already belongs to ${owner.get(path)}`)
      owner.set(path, item.name)
      if (!(path in sources)) problems.push(`${item.name}: ${path} does not exist`)
    }
  }
  for (const path of Object.keys(sources)) {
    if (!owner.has(path)) problems.push(`${path} is not in registry.json, so nobody can install it`)
  }

  // Everything that gets installed along with an item, including itself.
  const installed = (name, seen = new Set()) => {
    if (seen.has(name) || !items.has(name)) return seen
    seen.add(name)
    for (const dep of items.get(name).registryDependencies ?? []) installed(dep.replace(prefix, ""), seen)
    return seen
  }

  for (const item of registry.items) {
    const packages = new Set((item.dependencies ?? []).map((dep) => dep.replace(/(?!^)@.*$/, "")))
    const withItem = installed(item.name)
    const provided = [...withItem].flatMap((name) => {
      const { cssVars = {}, css = {} } = items.get(name)
      return [...Object.values(cssVars).flatMap(Object.keys), ...Object.keys(css)]
    })

    for (const dep of item.registryDependencies ?? []) {
      if (!dep.startsWith(prefix)) problems.push(`${item.name}: ${dep} should start with ${prefix}`)
      else if (!items.has(dep.slice(prefix.length))) problems.push(`${item.name}: ${dep} is not in registry.json`)
    }

    for (const { path } of item.files ?? []) {
      const code = sources[path]
      if (code === undefined) continue
      const where = `${item.name}: ${path}`

      for (const from of importsOf(code)) {
        if (alwaysThere.has(from) || alwaysThere.has(packageOf(from))) continue
        if (from.startsWith("@/registry/")) {
          const target = [".tsx", ".ts"].map((end) => owner.get(from.slice(2) + end)).find(Boolean)
          if (!target) problems.push(`${where} imports ${from}, which is not in registry.json`)
          else if (!withItem.has(target)) problems.push(`${where} needs ${prefix}${target} in registryDependencies`)
        } else if (/^[.@]\/|^\.\./.test(from)) {
          problems.push(`${where} imports ${from}, which is not installed with it`)
        } else if (!packages.has(packageOf(from))) {
          problems.push(`${where} needs ${packageOf(from)} in dependencies`)
        }
      }

      for (const [, name] of code.matchAll(/var\(--([a-z][a-z0-9-]*)/g)) {
        const own = code.includes(`"--${name}"`) || code.includes(`[--${name}:`)
        if (!own && !shadcnVars.test(name) && !provided.includes(name)) problems.push(`${where} uses --${name}, which no installed item defines`)
      }
      for (const [name] of code.matchAll(/\banimate-agent-[a-z]+/g)) {
        const frames = name.replace("animate-", "@keyframes ")
        if (!provided.includes(name) || !provided.includes(frames)) problems.push(`${where} uses ${name}, which no installed item defines`)
      }
      if (/\b(attention|success|shadow-lift|ease-spring)\b/.test(code) && path.endsWith(".tsx") && !provided.includes("color-attention")) {
        problems.push(`${where} needs ${prefix}tokens in registryDependencies`)
      }
      // Next.js refuses hooks with state or effects in a file without this line.
      if (/\buse(State|Effect|LayoutEffect|Ref|Reducer|Context|SyncExternalStore)\s*[(<]/.test(code) && !/^\s*["']use client["']/.test(code)) {
        problems.push(`${where} uses React hooks but does not start with "use client"`)
      }
    }

    const file = built[item.name]
    if (!file) problems.push(`${item.name}: public/r/${item.name}.json was not built`)
    else {
      if (JSON.stringify(pulledIn[item.name]) !== JSON.stringify(file)) problems.push(`${item.name}: public/r/with/${item.name}.json is missing or old`)
      const expected = toWeb(item, repository, registry.homepage).registryDependencies ?? []
      if (String(file.registryDependencies ?? []) !== String(expected)) problems.push(`${item.name}: the built file does not get its other items from ${registry.homepage}`)
      for (const { path } of item.files ?? []) {
        const copy = file.files?.find((entry) => entry.path === path)
        if (!copy?.content) problems.push(`${item.name}: the built file is missing ${path}`)
        else if (copy.content.trim() !== sources[path]?.trim()) problems.push(`${item.name}: the built file has an old ${path}`)
      }
    }
  }

  // `all` installs everything with one command, so it has to list every component.
  const listed = items.get("all")?.registryDependencies ?? []
  for (const { name, type } of registry.items) {
    if (type === "registry:component" && !listed.includes(prefix + name)) problems.push(`all: ${prefix}${name} is missing in registryDependencies`)
  }

  // People install by the name in shadcn's directory, which is `name` in registry.json. The README has to say the same.
  if (!readme.includes(`shadcn@latest add @${registry.name}/`)) problems.push(`README.md does not show the install name "@${registry.name}/"`)

  return problems
}

export function readProject() {
  const registry = JSON.parse(readFileSync("registry.json", "utf8"))
  const paths = folders.flatMap((folder) => readdirSync(folder, { recursive: true, encoding: "utf8" }).map((file) => file.replaceAll("\\", "/")).filter((file) => /\.tsx?$/.test(file)).map((file) => `${folder}/${file}`))
  const builtIn = (folder) =>
    Object.fromEntries(
      registry.items
        .map(({ name }) => [name, `${folder}/${name}.json`])
        .filter(([, path]) => existsSync(path))
        .map(([name, path]) => [name, JSON.parse(readFileSync(path, "utf8"))])
    )
  return {
    registry,
    repository: readRepository(),
    sources: Object.fromEntries(paths.map((path) => [path, readFileSync(path, "utf8")])),
    built: builtIn("public/r"),
    pulledIn: builtIn("public/r/with"),
    readme: readFileSync("README.md", "utf8"),
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const project = readProject()
  const problems = checkRegistry(project)
  if (problems.length > 0) {
    console.error(`These would break an install:\n${problems.map((problem) => `- ${problem}`).join("\n")}`)
    process.exit(1)
  }
  console.log(`✔ All ${project.registry.items.length} items can be installed.`)
}
