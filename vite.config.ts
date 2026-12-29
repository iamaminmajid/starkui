import { realpathSync } from "node:fs"
import { dirname } from "node:path"
import { fileURLToPath } from "node:url"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { configDefaults, defineConfig } from "vitest/config"
import { docs } from "./scripts/docs-plugin.mjs"

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url))

export default defineConfig({
  plugins: [react(), tailwindcss(), docs()],
  // Several pages instead of one app, so an unknown address is really not found.
  appType: "mpa",
  resolve: {
    alias: [
      { find: "@/registry", replacement: path("./registry") },
      { find: "@", replacement: path("./src") },
    ],
  },
  build: { rollupOptions: { input: ["index", "demo/index", "docs/index", "404"].map((page) => path(`./${page}.html`)) } },
  // Other branches can be checked out in .claude/worktrees. They have their own tests and dev server.
  // Only the folder below this root is ignored, so a server started inside a worktree still sees its own edits.
  // A worktree can link to the packages of another checkout, which are then outside this root.
  server: { watch: { ignored: [path("./.claude/**")] }, fs: { allow: [path("."), dirname(realpathSync(path("./node_modules/vite")))] } },
  test: { environment: "jsdom", globals: true, exclude: [...configDefaults.exclude, "**/.claude/**"] },
})
