// Takes a picture of every component, in light and dark, for the wall on the front page: `npm run pictures`.
// Only takes new ones where the component, its example or the theme changed. `npm run pictures -- --all` takes them all.
// Needs Google Chrome. If it is not in the usual place, set CHROME to its path.
import { spawn } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

const listFile = "src/site/wall-pictures.json"
const read = (file) => JSON.parse(readFileSync(file, "utf8"))
const pictureOf = (name, theme) => `public/wall/${theme}/${name}.webp`
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Changes when the picture has to change. */
function sourceOf(item) {
  const hash = createHash("sha256")
  for (const file of [...item.files.map(({ path }) => path), `src/docs/examples/${item.name}.tsx`, "src/theme.css"]) hash.update(readFileSync(file))
  return hash.digest("hex").slice(0, 12)
}

/** The components whose picture is missing or older than their code. */
export function oldPictures() {
  const list = existsSync(listFile) ? read(listFile) : {}
  return read("registry.json")
    .items.filter((item) => item.type === "registry:component" && existsSync(`src/docs/examples/${item.name}.tsx`))
    .filter((item) => list[item.name]?.source !== sourceOf(item) || !["light", "dark"].every((theme) => existsSync(pictureOf(item.name, theme))))
}

export async function openChrome() {
  const usual = ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "C:/Program Files/Google/Chrome/Application/chrome.exe"]
  const path = process.env.CHROME ?? usual.find((file) => existsSync(file))
  if (!path) throw new Error("Google Chrome was not found. Set CHROME to its path.")
  const profile = mkdtempSync(join(tmpdir(), "wall-pictures-"))
  const chrome = spawn(path, ["--headless=new", "--remote-debugging-port=0", "--no-first-run", "--hide-scrollbars", `--user-data-dir=${profile}`, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] })
  const address = await new Promise((resolve, reject) => {
    let text = ""
    chrome.stderr.on("data", (part) => {
      text += part
      const found = text.match(/listening on (ws:\S+)/)
      if (found) resolve(found[1])
    })
    chrome.on("exit", () => reject(new Error(`Chrome did not start.\n${text}`)))
  })
  const socket = new WebSocket(address)
  await new Promise((resolve, reject) => ((socket.onopen = resolve), (socket.onerror = reject)))
  const open = new Map()
  let last = 0
  socket.onmessage = ({ data }) => {
    const { id, result, error } = JSON.parse(data)
    if (!open.has(id)) return
    const [resolve, reject] = open.get(id)
    open.delete(id)
    if (error) reject(new Error(error.message))
    else resolve(result)
  }
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      open.set(++last, [resolve, reject])
      socket.send(JSON.stringify({ id: last, method, params, sessionId }))
    })
  const { targetId } = await send("Target.createTarget", { url: "about:blank" })
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true })
  return {
    send: (method, params) => send(method, params, sessionId),
    close: async () => {
      const gone = new Promise((resolve) => chrome.once("exit", resolve))
      // Chrome closes by itself, so none of its parts still writes to the folder that goes next.
      await send("Browser.close")
      await gone
      socket.close()
      rmSync(profile, { recursive: true, force: true, maxRetries: 5 })
    },
  }
}

async function main() {
  const everything = read("registry.json").items.filter((item) => item.type === "registry:component")
  const items = process.argv.includes("--all") ? everything : oldPictures()
  if (items.length === 0) return console.log("Every picture is up to date.")
  const { createServer } = await import("vite")
  const server = await createServer({ logLevel: "error", server: { port: 0, host: "127.0.0.1" } })
  await server.listen()
  const chrome = await openChrome()
  const list = existsSync(listFile) ? read(listFile) : {}
  try {
    const names = items.map((item) => item.name).join(",")
    let size = 0
    for (const theme of ["light", "dark"]) {
      mkdirSync(`public/wall/${theme}`, { recursive: true })
      await chrome.send("Emulation.setDeviceMetricsOverride", { width: 640, height: 900, deviceScaleFactor: 1, mobile: false })
      await chrome.send("Page.navigate", { url: `http://127.0.0.1:${server.httpServer.address().port}/src/site/wall-pictures.html?theme=${theme}&names=${names}` })
      // The examples need a moment to reach what they show in the end.
      await wait(11000)
      const { result } = await chrome.send("Runtime.evaluate", {
        returnByValue: true,
        expression: `[...document.querySelectorAll("[data-picture]")].map((card) => ({ name: card.dataset.picture, y: card.getBoundingClientRect().top + scrollY, height: card.offsetHeight, empty: card.childElementCount === 0 }))`,
      })
      if (result.value.length !== items.length || result.value.some((card) => card.empty)) throw new Error("Not every example showed up. Open the page in a browser to see why.")
      for (const { name, y, height } of result.value) {
        const { data } = await chrome.send("Page.captureScreenshot", { format: "webp", quality: 72, captureBeyondViewport: true, clip: { x: 0, y, width: 640, height, scale: 1 } })
        const picture = Buffer.from(data, "base64")
        size += picture.length
        writeFileSync(pictureOf(name, theme), picture)
        if (theme === "light") list[name] = { height, source: sourceOf(items.find((item) => item.name === name)) }
      }
    }
    const kept = Object.fromEntries(everything.filter((item) => list[item.name]).map((item) => [item.name, list[item.name]]))
    writeFileSync(listFile, `${JSON.stringify(kept, null, 2)}\n`)
    console.log(`Took ${items.length * 2} pictures, ${Math.round(size / 1000)} kB together.`)
  } finally {
    await chrome.close()
    await server.close()
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main()
