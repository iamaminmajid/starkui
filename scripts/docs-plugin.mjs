// What the documentation needs from Vite: the props read from the source, and a real address for every page.
import { copyFileSync, mkdirSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { readReference } from "./docs-reference.mjs"

const moduleId = "virtual:docs-reference"
const guides = ["installation", "theming", "your-part", "components"]

// Every page of the documentation is the same file. The browser picks the page from the address.
function serveDocs(request, _response, next) {
  const [path] = (request.url ?? "").split("?")
  if (/^\/docs(\/[\w-]+)*\/?$/.test(path)) request.url = "/docs/index.html"
  next()
}

export function docs() {
  let root = process.cwd()
  let outDir = "dist"
  const registry = () => JSON.parse(readFileSync(join(root, "registry.json"), "utf8")).items

  return {
    name: "docs",
    configResolved(config) {
      root = config.root
      outDir = join(root, config.build.outDir)
    },
    resolveId: (id) => (id === moduleId ? `\0${moduleId}` : undefined),
    load(id) {
      if (id !== `\0${moduleId}`) return
      for (const file of ["registry.json", ...registry().flatMap((item) => item.files.map((entry) => entry.path))])
        this.addWatchFile(join(root, file))
      return `export default ${JSON.stringify(readReference(root))}`
    },
    configureServer: ({ middlewares }) => void middlewares.use(serveDocs),
    configurePreviewServer: ({ middlewares }) => void middlewares.use(serveDocs),
    writeBundle() {
      const page = join(outDir, "docs/index.html")
      const names = registry().filter((item) => item.type === "registry:component").map((item) => `components/${item.name}`)
      for (const path of [...guides, ...names]) {
        const file = join(outDir, "docs", path, "index.html")
        mkdirSync(dirname(file), { recursive: true })
        copyFileSync(page, file)
      }
    },
  }
}
