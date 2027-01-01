// What the website needs from Vite: the props read from the source, a real file for every page,
// and what search engines and link previews read.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { readReference } from "./docs-reference.mjs"

const referenceId = "virtual:docs-reference"
const groupsId = "virtual:docs-groups"
const read = (root, file) => JSON.parse(readFileSync(join(root, file), "utf8"))
const isComponent = (item) => item.type === "registry:component"

// Every page of the documentation is the same file. The browser picks the page from the address.
function serveDocs(request, response, next) {
  const [path] = (request.url ?? "").split("?")
  if (/^\/docs(\/[\w-]+)*\/?$/.test(path)) request.url = "/docs/index.html"
  else if (path === "/license.txt") return void response.setHeader("Content-Type", "text/plain; charset=utf-8").end(readFileSync("LICENSE"))
  // While you try things on your own computer, the install files get each other from there too.
  else if (/^\/r\/(with\/)?[\w-]+\.json$/.test(path) && existsSync(`public${path}`)) {
    const { homepage } = JSON.parse(readFileSync("registry.json", "utf8"))
    const file = readFileSync(`public${path}`, "utf8").replaceAll(`"${homepage}/r/`, `"http://${request.headers.host}/r/`)
    return void response.setHeader("Content-Type", "application/json").end(file)
  } else if (path === "/demo") request.url = "/demo/index.html"
  next()
}

const escape = (text) => text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;")

/** Every address of the website, with what search engines and link previews say about it. */
export function readPages(root = process.cwd()) {
  const site = read(root, "src/site/site.json")
  const { items } = read(root, "registry.json")
  return [
    { path: "/", title: `${site.name} – ${site.tagline.replace(/\.$/, "")}`, description: site.summary },
    { path: "/demo/", title: `Demo – ${site.name}`, description: `Every ${site.name} component at work in one example app, with made-up data.` },
    ...site.guides.map((guide) => ({
      path: guide.path ? `/docs/${guide.path}/` : "/docs/",
      title: guide.path ? `${guide.title} – ${site.name}` : `${site.name} documentation`,
      description: guide.description,
    })),
    ...items.filter(isComponent).map((item) => ({ path: `/docs/components/${item.name}/`, title: `${item.title} – ${site.name}`, description: item.description })),
  ]
}

const missing = { title: "Page not found – StarkUI", description: "There is no page at this address." }

export function headOf(page, homepage) {
  const image = `${homepage}/share.png`
  const count = read(process.cwd(), "registry.json").items.filter(isComponent).length
  const tags = [
    `<title>${escape(page.title)}</title>`,
    `<meta name="description" content="${escape(page.description)}" />`,
    `<link rel="icon" href="/favicon.ico" sizes="32x32" />`,
    `<link rel="icon" href="/icon.svg" type="image/svg+xml" />`,
    `<link rel="apple-touch-icon" href="/apple-touch-icon.png" />`,
    `<meta name="theme-color" content="#f1f1f2" media="(prefers-color-scheme: light)" />`,
    `<meta name="theme-color" content="#0b0b0c" media="(prefers-color-scheme: dark)" />`,
    ...(page.path
      ? [
          `<link rel="canonical" href="${homepage}${page.path}" />`,
          `<meta property="og:type" content="website" />`,
          `<meta property="og:site_name" content="StarkUI" />`,
          `<meta property="og:title" content="${escape(page.title)}" />`,
          `<meta property="og:description" content="${escape(page.description)}" />`,
          `<meta property="og:url" content="${homepage}${page.path}" />`,
          `<meta property="og:image" content="${image}" />`,
          `<meta property="og:image:width" content="1200" />`,
          `<meta property="og:image:height" content="630" />`,
          `<meta property="og:image:alt" content="A whole AI product. In ${count} free parts. Next to it, an AI product taken apart into its components" />`,
          `<meta name="twitter:card" content="summary_large_image" />`,
        ]
      : [`<meta name="robots" content="noindex" />`]),
    // Before the page shows, so it never flashes in the wrong theme. src/site/theme.tsx writes the same key.
    `<script>
      try {
        var theme = localStorage.getItem("starkui-theme")
      } catch {}
      if (theme ? theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches) document.documentElement.classList.add("dark")
    </script>`,
  ]
  return `<!--head-->\n    ${tags.join("\n    ")}\n    <!--/head-->`
}

const fill = (html, page, homepage) =>
  html
    .replace(/<!--head-->(?:[\s\S]*<!--\/head-->)?/, () => headOf(page, homepage))
    .replace(/<!--description-->(?:[\s\S]*<!--\/description-->)?/, () => `<!--description-->${escape(page.description)}<!--/description-->`)

export function docs() {
  let root = process.cwd()
  let outDir = "dist"
  const homepage = () => read(root, "registry.json").homepage.replace(/\/$/, "")
  const components = () => read(root, "registry.json").items.filter(isComponent)

  return {
    name: "docs",
    configResolved(config) {
      root = config.root
      outDir = join(root, config.build.outDir)
    },
    resolveId: (id) => (id === referenceId || id === groupsId ? `\0${id}` : undefined),
    load(id) {
      if (id === `\0${referenceId}`) {
        for (const file of ["registry.json", ...read(root, "registry.json").items.flatMap((item) => item.files.map((entry) => entry.path))])
          this.addWatchFile(join(root, file))
        return `export default ${JSON.stringify(readReference(root))}`
      }
      if (id === `\0${groupsId}`) {
        const groups = {}
        for (const { name } of components()) {
          const file = join(root, `src/docs/examples/${name}.tsx`)
          try {
            groups[name] = readFileSync(file, "utf8").match(/^\/\/ docs: ([\w-]+)/)?.[1]
            this.addWatchFile(file)
          } catch {
            // No example yet. The component then shows under "Other".
          }
        }
        return `export default ${JSON.stringify(groups)}`
      }
    },
    transformIndexHtml: {
      order: "pre",
      handler(html, { path }) {
        const address = path.replace(/index\.html$/, "")
        return fill(html, readPages(root).find((page) => page.path === address) ?? missing, homepage())
      },
    },
    configureServer: ({ middlewares }) => void middlewares.use(serveDocs),
    // No detour here: `vite preview` shows the files as a plain host would serve them.
    writeBundle() {
      const pages = readPages(root)
      const html = readFileSync(join(outDir, "docs/index.html"), "utf8")
      for (const page of pages.filter(({ path }) => path.startsWith("/docs/") && path !== "/docs/")) {
        const file = join(outDir, page.path, "index.html")
        mkdirSync(dirname(file), { recursive: true })
        writeFileSync(file, fill(html, page, homepage()))
      }
      writeFileSync(
        join(outDir, "sitemap.xml"),
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map(({ path }) => `  <url><loc>${homepage()}${path}</loc></url>`).join("\n")}\n</urlset>\n`
      )
      copyFileSync(join(root, "LICENSE"), join(outDir, "license.txt"))
      writeFileSync(join(outDir, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${homepage()}/sitemap.xml\n`)
    },
  }
}
