// docs: answers | Image results
import { useState } from "react"

import { ImageResults, type ImageChange } from "@/registry/default/components/image-results"
import type { ImageRound } from "@/registry/default/lib/image-results"

// Usually the address of a file your model made. These are drawn, so the example needs no files.
const vase = (color: string, wall = "#cfc8bb", flowers = "#d9a441") =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600"><rect width="600" height="600" fill="${wall}"/><rect y="430" width="600" height="170" fill="#8d6f56"/><ellipse cx="320" cy="500" rx="130" ry="16" opacity=".25"/><path d="M300 260Q270 170 210 120M300 260Q305 160 330 80M300 260Q350 190 410 160" stroke="#4d6148" stroke-width="7" fill="none"/><g fill="${flowers}"><circle cx="208" cy="116" r="34"/><circle cx="332" cy="78" r="40"/><circle cx="414" cy="158" r="31"/></g><path d="M262 250h76c-4 50 52 80 52 150 0 60-34 100-90 100s-90-40-90-100c0-70 56-100 52-150Z" fill="${color}"/><path d="M338 250c-4 50 52 80 52 150 0 60-34 100-90 100 70-60 40-150 10-250Z" opacity=".22"/></svg>`
  )}`

const settings = [
  { name: "Model", value: "your-image-model" },
  { name: "Quality", value: "High" },
]
const size = { width: 600, height: 600 }

const started: ImageRound[] = [
  {
    id: "first",
    prompt: "A vase with three yellow flowers on a wooden table",
    settings,
    images: [
      { id: "blue", ...size, status: "done", src: vase("#3d6277"), alt: "A blue vase with three yellow flowers", settings: [{ name: "Seed", value: "411" }] },
      { id: "clay", ...size, status: "done", src: vase("#a8583c", "#98a39b"), alt: "A clay vase with three yellow flowers", settings: [{ name: "Seed", value: "412" }] },
      { id: "third", ...size, status: "failed", reason: "The model ran out of time." },
    ],
  },
  {
    id: "white-flowers",
    kind: "change",
    from: "blue",
    prompt: "Make the flowers white",
    area: { x: 0.26, y: 0.04, width: 0.52, height: 0.34 },
    settings,
    images: [{ id: "white", ...size, status: "done", src: vase("#3d6277", "#b7c0bd", "#f3efe4"), alt: "A blue vase with three white flowers" }],
  },
]

export default function Example() {
  const [rounds, setRounds] = useState(started)

  // Your server would ask the model here, and update the round as pictures come in.
  const add = (round: Omit<ImageRound, "id" | "settings">) => setRounds((now) => [...now, { ...round, id: `round-${now.length}`, settings }])

  const change = (from: string, { text, area }: ImageChange) =>
    add({ kind: "change", from, prompt: text, area, images: [{ id: `made-${rounds.length}`, ...size, status: "done", src: vase("#6f7f4f"), unchecked: ["If this is what you asked for. This example always draws the same picture."] }] })

  const vary = (from: string) =>
    add({
      kind: "variations",
      from,
      prompt: started[0]!.prompt,
      images: ["#7d8790", "#54706a", "#c0aa84"].map((color, index) => ({ id: `made-${rounds.length}-${index}`, ...size, status: "done", src: vase(color) })),
    })

  return <ImageResults title="Pictures for the shop" rounds={rounds} onChangeImage={change} onVariations={vary} />
}
