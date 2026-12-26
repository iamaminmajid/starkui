// registry.json is the single source for design tokens.
// This writes them to src/theme.css so the demo always shows what people install.
import { readFileSync, writeFileSync } from "node:fs"

const { items } = JSON.parse(readFileSync("registry.json", "utf8"))
const parts = items.filter((item) => item.cssVars || item.css)

const vars = (key) =>
  parts
    .flatMap((item) => Object.entries(item.cssVars?.[key] ?? {}))
    .map(([name, value]) => `  --${name}: ${value};`)
    .join("\n")

const block = (rules, pad = "") =>
  Object.entries(rules)
    .map(([key, value]) =>
      typeof value === "string"
        ? `${pad}${key}: ${value};`
        : `${pad}${key} {\n${block(value, pad + "  ")}\n${pad}}`
    )
    .join("\n")

writeFileSync(
  "src/theme.css",
  `/* Generated from registry.json by scripts/theme-css.mjs. Do not edit. */
@theme inline {
${vars("theme")}
}

:root {
${vars("light")}
}

.dark {
${vars("dark")}
}

${parts.map((item) => block(item.css ?? {})).filter(Boolean).join("\n\n")}
`
)
