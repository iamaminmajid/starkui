import { fileURLToPath } from "node:url"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { configDefaults, defineConfig } from "vitest/config"

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url))

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      { find: "@/registry", replacement: path("./registry") },
      { find: "@", replacement: path("./src") },
    ],
  },
  // Other branches can be checked out in .claude/worktrees. They have their own tests and dev server.
  server: { watch: { ignored: ["**/.claude/**"] } },
  test: { environment: "jsdom", globals: true, exclude: [...configDefaults.exclude, "**/.claude/**"] },
})
