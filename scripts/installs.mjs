// Shows how often each component was installed: `npm run installs`.
// Needs the address and the read-only token of the database in .env.local. See docs/going-live.md.
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

const firstYear = 2026
// One `shadcn add` asks for the same file about three times (measured with shadcn 4.24.1).
const requestsPerInstall = 3
const dayMs = 24 * 60 * 60 * 1000

/** Turns `{ "2026-12-29 sources": 6 }` into rows, the most installed first. Names that are not in `names` are left out. */
export function summarize(counts, names, now = new Date()) {
  const today = now.toISOString().slice(0, 10)
  const since = (days) => new Date(now.getTime() - (days - 1) * dayMs).toISOString().slice(0, 10)
  const starts = [today, since(7), since(30), ""]
  const rows = new Map()
  const all = starts.map(() => 0)
  for (const [field, value] of Object.entries(counts)) {
    const [day, name] = field.split(" ")
    if (!names.includes(name)) continue
    const row = rows.get(name) ?? starts.map(() => 0)
    rows.set(name, row)
    starts.forEach((start, index) => {
      if (day < start) return
      row[index] += Number(value)
      all[index] += Number(value)
    })
  }
  const installs = (row) => row.map((requests) => (requests > 0 ? Math.max(1, Math.round(requests / requestsPerInstall)) : 0))
  return {
    rows: [...rows].sort(([a, x], [b, y]) => y[3] - x[3] || a.localeCompare(b)).map(([name, row]) => [name, ...installs(row)]),
    total: ["Total", ...installs(all)],
  }
}

export function table({ rows, total }) {
  const lines = [["Component", "Today", "7 days", "30 days", "All time"], ...rows, total].map((line) => line.map(String))
  const widths = lines[0].map((_, column) => Math.max(...lines.map((line) => line[column].length)))
  const text = lines.map((line) => line.map((cell, column) => (column === 0 ? cell.padEnd(widths[0]) : cell.padStart(widths[column] + 3))).join(""))
  const rule = "-".repeat(text[0].length)
  return [text[0], rule, ...text.slice(1, -1), rule, text.at(-1)].join("\n")
}

export async function readCounts({ url, token }, now = new Date()) {
  const years = Array.from({ length: now.getUTCFullYear() - firstYear + 1 }, (_, index) => firstYear + index)
  const response = await fetch(`${url.replace(/\/$/, "")}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(years.map((year) => ["HGETALL", `installs:${year}`])),
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) throw new Error(`The database answered ${response.status}. Check the address and the token in .env.local.`)
  const counts = {}
  for (const { result, error } of await response.json()) {
    if (error) throw new Error(error)
    // Redis sends name, number, name, number.
    for (let index = 0; index < (result ?? []).length; index += 2) counts[result[index]] = result[index + 1]
  }
  return counts
}

async function main() {
  try {
    process.loadEnvFile(".env.local")
  } catch {
    // Without the file, the message below says what to do.
  }
  const { KV_REST_API_URL, KV_REST_API_READ_ONLY_TOKEN, UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_READ_ONLY_TOKEN } = process.env
  const url = KV_REST_API_URL || UPSTASH_REDIS_REST_URL
  const token = KV_REST_API_READ_ONLY_TOKEN || UPSTASH_REDIS_REST_READ_ONLY_TOKEN
  if (!url || !token) throw new Error("Put KV_REST_API_URL and KV_REST_API_READ_ONLY_TOKEN in .env.local first. docs/going-live.md says where they are.")
  const names = JSON.parse(readFileSync("registry.json", "utf8")).items.map((item) => item.name)
  const summary = summarize(await readCounts({ url, token }), names)
  if (summary.rows.length === 0) return console.log("Connected. No installs counted yet.")
  console.log(`${table(summary)}\n\nAbout this many installs, by day in UTC. Repeat installs, automatic builds and previews count too.`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
