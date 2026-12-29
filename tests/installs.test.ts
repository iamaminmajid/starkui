// @vitest-environment node
import { afterEach, beforeEach, expect, test, vi } from "vitest"

// @ts-expect-error A plain script without types.
import middleware, { installedName } from "../middleware.js"
// @ts-expect-error A plain script without types.
import { readCounts, summarize, table } from "../scripts/installs.mjs"

const ask = (path: string, agent = "shadcn", method = "GET") => new Request(`https://www.starkui.com${path}`, { method, headers: { "user-agent": agent } })

/** Runs the middleware, and waits for what it does after the file was sent. */
async function run(request: Request) {
  const later: Promise<unknown>[] = []
  const response: Response = middleware(request, { waitUntil: (promise: Promise<unknown>) => later.push(promise) })
  expect(response.headers.get("x-middleware-next")).toBe("1")
  await Promise.all(later)
  return later.length
}

const database = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.stubGlobal("fetch", database.mockReset().mockImplementation(async () => Response.json({ result: 1 })))
  vi.spyOn(console, "error").mockImplementation(() => {})
  vi.useFakeTimers({ now: new Date("2026-12-29T23:00:00Z"), toFake: ["Date"] })
  vi.stubEnv("VERCEL_ENV", "production")
  vi.stubEnv("KV_REST_API_URL", "https://db.example.com")
  vi.stubEnv("KV_REST_API_TOKEN", "secret")
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

test("counts only the component that the shadcn command asked for", () => {
  expect(installedName(ask("/r/sources.json"))).toBe("sources")
  expect(installedName(ask("/r/all.json?x=1"))).toBe("all")
  for (const path of ["/r/registry.json", "/r/with/sources.json", "/r/sources", `/r/${"a".repeat(41)}.json`, "/r/a%20b.json"]) expect(installedName(ask(path)), path).toBeUndefined()
  for (const agent of ["Mozilla/5.0", "curl/8", "shadcnbot", ""]) expect(installedName(ask("/r/sources.json", agent)), agent).toBeUndefined()
  expect(installedName(ask("/r/sources.json", "shadcn", "HEAD"))).toBeUndefined()
})

test("stores a day, a name and a number, and nothing about who asked", async () => {
  await run(ask("/r/sources.json"))
  expect(database).toHaveBeenCalledOnce()
  const [url, init] = database.mock.calls[0]!
  expect(url).toBe("https://db.example.com")
  expect(JSON.parse(String(init!.body))).toEqual(["HINCRBY", "installs:2026", "2026-12-29 sources", 1])
})

test("an install works without a database, in previews, and when the count fails", async () => {
  database.mockRejectedValue(new Error("down"))
  expect(await run(ask("/r/sources.json"))).toBe(1)
  database.mockImplementation(async () => new Response("no", { status: 500 }))
  expect(await run(ask("/r/sources.json"))).toBe(1)
  expect(middleware(ask("/r/sources.json"), undefined).headers.get("x-middleware-next")).toBe("1")

  database.mockClear()
  vi.stubEnv("VERCEL_ENV", "preview")
  expect(await run(ask("/r/sources.json"))).toBe(0)
  vi.stubEnv("VERCEL_ENV", "production")
  vi.stubEnv("KV_REST_API_TOKEN", "")
  expect(await run(ask("/r/sources.json"))).toBe(0)
  expect(database).not.toHaveBeenCalled()
})

test("adds up today, 7 days, 30 days and all time, and leaves out unknown names", () => {
  const counts = {
    "2026-12-29 sources": "6",
    "2026-12-23 sources": "3",
    "2026-12-22 sources": "3",
    "2026-11-30 sources": "3",
    "2026-11-29 sources": "3",
    "2026-12-29 all": "1",
    "2026-12-29 made-up": "900",
  }
  const summary = summarize(counts, ["sources", "all", "tokens"], new Date("2026-12-29T23:00:00Z"))
  expect(summary).toEqual({ rows: [["sources", 2, 3, 5, 6], ["all", 1, 1, 1, 1]], total: ["Total", 2, 3, 5, 6] })
  expect(new Set(table(summary).split("\n").map((line: string) => line.length)).size).toBe(1)
})

test("reads every year since the start", async () => {
  database.mockImplementation(async () => Response.json([{ result: ["2026-12-29 all", "3"] }, { result: [] }]))
  expect(await readCounts({ url: "https://db.example.com/", token: "read" }, new Date("2027-01-02T00:00:00Z"))).toEqual({ "2026-12-29 all": "3" })
  const [url, init] = database.mock.calls[0]!
  expect(url).toBe("https://db.example.com/pipeline")
  expect(JSON.parse(String(init!.body))).toEqual([["HGETALL", "installs:2026"], ["HGETALL", "installs:2027"]])
  database.mockImplementation(async () => new Response("no", { status: 401 }))
  await expect(readCounts({ url: "https://db.example.com", token: "bad" })).rejects.toThrow("401")
})
