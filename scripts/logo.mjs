// Makes the icons, the share image and the moving README logo from src/site/logo.json: `npm run logo`.
// Needs Google Chrome. If it is not in the usual place, set CHROME to its path.
import { readFileSync, writeFileSync } from "node:fs"
import { createServer } from "vite"

import { openChrome } from "./wall-pictures.mjs"

const { size, round, words } = JSON.parse(readFileSync("src/site/logo.json", "utf8"))
const rects = (extra = () => "") => words.map((word, index) => `<rect ${Object.entries(word).map(([name, value]) => `${name}="${value}"`).join(" ")} rx="${round}"${extra(index)} />`).join("\n  ")

writeFileSync(
  "public/icon.svg",
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" fill="#151517">
  <style>
    @media (prefers-color-scheme: dark) { svg { fill: #f2f2f3 } }
  </style>
  ${rects()}
</svg>
`
)

// GitHub shows an SVG as a picture, so it brings its own movement. It writes itself, stays a while and starts again.
const loop = 8
const at = (seconds) => `${+((seconds / loop) * 100).toFixed(2)}%`
for (const [theme, color] of [["light", "#151517"], ["dark", "#f2f2f3"]]) {
  const steps = words.map((_, index) => {
    const start = 0.4 + index * 0.24
    return `@keyframes word-${index} { 0%, ${at(start)} { transform: scaleX(0); animation-timing-function: cubic-bezier(.2,.8,.2,1) } ${at(start + 0.55)}, ${at(7.6)} { transform: none; opacity: 1 } 100% { transform: none; opacity: 0 } }`
  })
  writeFileSync(
    `docs/logo-${theme}.svg`,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" fill="${color}">
  <style>
    @media (prefers-reduced-motion: no-preference) {
      rect { transform-box: fill-box; transform-origin: left; animation: ${loop}s infinite }
      ${words.map((_, index) => `.word-${index} { animation-name: word-${index} }`).join("\n      ")}
    }
    ${steps.join("\n    ")}
  </style>
  ${rects((index) => ` class="word-${index}"`)}
</svg>
`
  )
}

const server = await createServer({ logLevel: "error", server: { port: 0, host: "127.0.0.1" } })
await server.listen()
const chrome = await openChrome()

/** White on a dark square: these two can’t follow a light or dark theme. */
async function icon(pixels, corner, mark) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${pixels}" height="${pixels}" style="display:block"><rect width="${pixels}" height="${pixels}" rx="${corner}" fill="#151517"/><svg x="${(pixels - mark) / 2}" y="${(pixels - mark) / 2}" width="${mark}" height="${mark}" viewBox="0 0 ${size} ${size}" fill="#fff">${rects()}</svg></svg>`
  await chrome.send("Emulation.setDeviceMetricsOverride", { width: pixels, height: pixels, deviceScaleFactor: 1, mobile: false })
  await chrome.send("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } })
  await chrome.send("Page.navigate", { url: `data:text/html,${encodeURIComponent(`<!doctype html><body style="margin:0">${svg}`)}` })
  await new Promise((resolve) => setTimeout(resolve, 500))
  const { data } = await chrome.send("Page.captureScreenshot", { format: "png" })
  return Buffer.from(data, "base64")
}

try {
  writeFileSync("public/apple-touch-icon.png", await icon(180, 0, 96))
  const picture = await icon(32, 7, 24)
  // An .ico file with one PNG in it: a header, one entry, then the picture.
  const head = Buffer.alloc(22)
  head.writeUInt16LE(1, 2)
  head.writeUInt16LE(1, 4)
  head.set([32, 32], 6)
  head.writeUInt16LE(1, 10)
  head.writeUInt16LE(32, 12)
  head.writeUInt32LE(picture.length, 14)
  head.writeUInt32LE(22, 18)
  writeFileSync("public/favicon.ico", Buffer.concat([head, picture]))

  await chrome.send("Emulation.setDefaultBackgroundColorOverride", {})
  await chrome.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] })
  await chrome.send("Emulation.setDeviceMetricsOverride", { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false })
  await chrome.send("Page.navigate", { url: `http://127.0.0.1:${server.httpServer.address().port}/src/site/share-image.html` })
  await new Promise((resolve) => setTimeout(resolve, 9000))
  const { data } = await chrome.send("Page.captureScreenshot", { format: "png" })
  writeFileSync("public/share.png", Buffer.from(data, "base64"))
  console.log("Made the icons, the share image, docs/logo-light.svg and docs/logo-dark.svg.")
} finally {
  await chrome.close()
  await server.close()
}
