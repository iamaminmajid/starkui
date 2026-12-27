// Takes the picture at the top of the README, in light and dark: `npm run readme-picture`.
// Needs Google Chrome. If it is not in the usual place, set CHROME to its path.
import { writeFileSync } from "node:fs"
import { createServer } from "vite"

import { openChrome } from "./wall-pictures.mjs"

const server = await createServer({ logLevel: "error", server: { port: 0, host: "127.0.0.1" } })
await server.listen()
const chrome = await openChrome()

/** Waits for the page, then holds every movement at the same moment, so a new picture only differs where the look changed. */
async function ready() {
  for (let tries = 0; tries < 100; tries++) {
    await new Promise((resolve) => setTimeout(resolve, 200))
    const { result } = await chrome.send("Runtime.evaluate", {
      returnByValue: true,
      awaitPromise: true,
      expression: `(async () => {
        if (!document.querySelector("#root")?.childElementCount) return false
        await document.fonts.ready
        await new Promise((resolve) => setTimeout(resolve, 500))
        for (const movement of document.getAnimations()) {
          if (movement.effect.getTiming().iterations !== Infinity) { movement.finish(); continue }
          movement.pause()
          movement.currentTime = 600
        }
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        return true
      })()`,
    })
    if (result.value) return
  }
  throw new Error("The picture is empty. Open the page in a browser to see why.")
}

try {
  await chrome.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 640, deviceScaleFactor: 2, mobile: false })
  // GitHub's background shows behind the round corners.
  await chrome.send("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } })
  for (const theme of ["light", "dark"]) {
    await chrome.send("Page.navigate", { url: `http://127.0.0.1:${server.httpServer.address().port}/src/site/readme-picture.html?theme=${theme}` })
    await ready()
    const { data } = await chrome.send("Page.captureScreenshot", { format: "png" })
    writeFileSync(`docs/readme-${theme}.png`, Buffer.from(data, "base64"))
  }
  console.log("Took docs/readme-light.png and docs/readme-dark.png.")
} finally {
  await chrome.close()
  await server.close()
}
