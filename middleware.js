// Counts installs on Vercel. It runs when someone asks for /r/<name>.json, and never changes or delays the answer.
// What a component pulls in has its own address, /r/with/<name>.json, which does not run this.
// Only a day, a name and a number are stored, nothing about who asked. `npm run installs` shows the numbers.

export const config = { runtime: "nodejs", matcher: "/r/:file" }

// What Vercel reads as "carry on and send the file".
const carryOn = () => new Response(null, { headers: { "x-middleware-next": "1" } })

/** The component that a request installs, or undefined if it is a browser, a bot or the list of all components. */
export function installedName(request) {
  if (request.method !== "GET" || request.headers.get("user-agent") !== "shadcn") return
  const name = new URL(request.url).pathname.match(/^\/r\/([a-z0-9-]{1,40})\.json$/)?.[1]
  return name === "registry" ? undefined : name
}

/** One list per year, with a number for each day and component. `scripts/installs.mjs` reads it. */
async function count(name, { url, token }) {
  const [day] = new Date().toISOString().split("T")
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(["HINCRBY", `installs:${day.slice(0, 4)}`, `${day} ${name}`, 1]),
    signal: AbortSignal.timeout(3000),
  })
  if (!response.ok) throw new Error(`The database answered ${response.status}`)
}

export default function middleware(request, context) {
  try {
    const { VERCEL_ENV, KV_REST_API_URL, KV_REST_API_TOKEN, UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN } = process.env
    const url = KV_REST_API_URL || UPSTASH_REDIS_REST_URL
    const token = KV_REST_API_TOKEN || UPSTASH_REDIS_REST_TOKEN
    const name = VERCEL_ENV !== "preview" && url && token ? installedName(request) : undefined
    // The file does not wait for this. If it fails, the install goes on and only the count is missing.
    if (name) context.waitUntil(count(name, { url, token }).catch((error) => console.error("Install not counted:", error.message)))
  } catch (error) {
    console.error("Install not counted:", error)
  }
  return carryOn()
}
