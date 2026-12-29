// In registry.json, components name each other by their GitHub address, so `shadcn add <owner>/<repository>/<name>`
// needs no setup. This runs after `shadcn build` and points the copies on the website at each other instead.
// What a component pulls in comes from /r/with/, a copy of the same files, so middleware.js counts only what people chose.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"

/** `github:owner/repository` in package.json is the one place for this address. */
export const readRepository = () => JSON.parse(readFileSync("package.json", "utf8")).repository.replace(/^github:/, "")

export function toWeb(item, repository, homepage) {
  if (!item.registryDependencies) return item
  const web = (name) => (name.startsWith(`${repository}/`) ? `${homepage.replace(/\/$/, "")}/r/with/${name.slice(repository.length + 1)}.json` : name)
  return { ...item, registryDependencies: item.registryDependencies.map(web) }
}

if (process.argv[1]?.endsWith("web-dependencies.mjs")) {
  const { homepage } = JSON.parse(readFileSync("registry.json", "utf8"))
  const repository = readRepository()
  mkdirSync("public/r/with", { recursive: true })
  for (const name of readdirSync("public/r").filter((file) => file.endsWith(".json"))) {
    const file = JSON.parse(readFileSync(`public/r/${name}`, "utf8"))
    const web = file.items ? { ...file, items: file.items.map((item) => toWeb(item, repository, homepage)) } : toWeb(file, repository, homepage)
    const text = `${JSON.stringify(web, null, 2)}\n`
    writeFileSync(`public/r/${name}`, text)
    if (!file.items) writeFileSync(`public/r/with/${name}`, text)
  }
}
