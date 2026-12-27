import { useEffect, useRef, useState } from "react"
import { Plus } from "lucide-react"

import { ImageResults, type ImageChange } from "@/registry/default/components/image-results"
import { numberImages, type ImageRound, type ImageSetting, type MadeImage } from "@/registry/default/lib/image-results"
import { cn } from "@/lib/utils"
import { draw, sizes, type Jug, type Lake, type Poster, type Scene } from "@/demo/drawn-pictures"

type Outcome = { scene: Scene } | { status: "failed" | "blocked"; reason: string }

const settings: ImageSetting[] = [
  { name: "Model", value: "Drawn by this demo" },
  { name: "Quality", value: "High" },
]
const words = "The words on the poster. The model can’t read what it drew."

const asks: { label: string; prompt: string; settings: ImageSetting[]; made: Outcome[] }[] = [
  {
    label: "A lake at dawn",
    prompt: "A small rowing boat on a mountain lake at dawn, calm water, wide view",
    settings: [...settings, { name: "Shape", value: "3:2", asked: "16:9" }],
    made: [
      { scene: { kind: "lake", time: "dawn", seed: 3, sky: 1, mist: true, boat: { x: 420, color: "#7c5a3e" } } },
      { scene: { kind: "lake", time: "dawn", seed: 8, sky: 2, boat: { x: 760, color: "#3c5a66" } } },
      { status: "blocked", reason: "The safety filter stopped it after it was made. It did not say what it saw." },
      { scene: { kind: "lake", time: "noon", seed: 5, sky: 3, boat: { x: 560, color: "#8a6a45" } } },
    ],
  },
  {
    label: "A poster with a date",
    prompt: "A simple poster for a swim day, with the words “Lake day” and “Saturday 14 June”",
    settings: [...settings, { name: "Shape", value: "5:7" }],
    made: [
      { scene: { kind: "poster", ink: "#17324a", paper: "#efe6d3", accent: "#e2643a", seed: 1, date: "Saturday 14 June" } },
      { scene: { kind: "poster", ink: "#1f3d33", paper: "#e9ead9", accent: "#e0b13c", seed: 4, date: "Saturday 14 Jnue" } },
      { status: "failed", reason: "The model ran out of time after 60 seconds." },
      { scene: { kind: "poster", ink: "#3a2a26", paper: "#e6d6c6", accent: "#5f8f94", seed: 9, date: "Saturday 14 June" } },
    ],
  },
  {
    label: "A jug and pears",
    prompt: "A clay jug and a few pears on a wooden table, soft light from the left",
    settings: [...settings, { name: "Shape", value: "1:1" }],
    made: [
      { scene: { kind: "jug", glaze: "#3f6675", wall: "#c9c2b4", pears: 3, seed: 2 } },
      { scene: { kind: "jug", glaze: "#a4553a", wall: "#9aa59c", pears: 2, seed: 5 } },
      { scene: { kind: "jug", glaze: "#c9b48c", wall: "#5d686b", pears: 1, seed: 7 } },
    ],
  },
]

const colors: Record<string, string> = { red: "#b3422f", blue: "#35617d", green: "#50714a", yellow: "#d0a238", white: "#e8e4da", black: "#2a2b2d" }

const ideas: Record<Scene["kind"], string[]> = {
  lake: ["Paint the boat red", "Add a small cabin", "Make it night", "Take the boat away"],
  poster: ["Make the sun yellow", "Turn the water green"],
  jug: ["Make the jug white", "Leave only one pear"],
}

/** The few changes this demo can draw. A real model would read the words. */
function change(scene: Scene, text: string): Scene | undefined {
  const said = text.toLowerCase()
  const color = Object.entries(colors).find(([name]) => said.includes(name))?.[1]
  if (scene.kind === "lake") {
    const next: Lake = { ...scene }
    if (/night|dark|moon/.test(said)) next.time = "night"
    else if (/dawn|morning/.test(said)) next.time = "dawn"
    else if (/noon|day|sunny/.test(said)) next.time = "noon"
    else if (/cabin|house|hut/.test(said)) next.cabin = !/without|away|remove|no /.test(said)
    else if (/mist|fog/.test(said)) next.mist = !/without|away|remove|no |less/.test(said)
    else if (/boat/.test(said) && /without|away|remove|no /.test(said)) next.boat = undefined
    // As real models often do, it also touches something nobody asked about: the clouds.
    else if (color) (next.boat = { x: next.boat?.x ?? 520, color }), (next.sky = scene.sky + 1)
    else return undefined
    return next
  }
  if (!color) return scene.kind === "jug" && /pear/.test(said) ? { ...scene, pears: /without|no /.test(said) ? 0 : 1 } : undefined
  if (scene.kind === "jug") return { ...scene, glaze: color }
  return /water|wave|word|text|ink/.test(said) ? { ...scene, ink: color } : { ...scene, accent: color }
}

function vary(scene: Scene, index: number): Scene {
  if (scene.kind === "lake") return { ...scene, seed: scene.seed + 11 * (index + 1), sky: scene.sky + index + 2, boat: scene.boat && { ...scene.boat, x: [300, 860, 610][index]! } } satisfies Lake
  if (scene.kind === "poster") return { ...scene, seed: scene.seed + index + 1, accent: ["#d9573c", "#d8a63c", "#6b8f7c"][index]! } satisfies Poster
  return { ...scene, seed: scene.seed + index + 3, pears: [1, 2, 3][index]!, wall: ["#b9ab98", "#8d9a98", "#6a6f70"][index]! } satisfies Jug
}

/** What a picture looks like on its way: nothing yet, then rough shapes, then more and more of it. */
const stages = [
  { progress: 0.08 },
  { progress: 0.24, blur: 64 },
  { progress: 0.46, blur: 26 },
  { progress: 0.68, blur: 11 },
  { progress: 0.88, blur: 4 },
]

/** Asks for pictures and works on them. Nothing here is made by a real model: the pictures are drawn in code. */
export function ImagesDemo({ className }: { className?: string }) {
  const [rounds, setRounds] = useState<ImageRound[]>([])
  const scenes = useRef<Record<string, Scene>>({})
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  const last = useRef(0)

  const patch = (id: string, next: Partial<MadeImage>) =>
    setRounds((now) => now.map((round) => (round.images.some((image) => image.id === id) ? { ...round, images: round.images.map((image) => (image.id === id ? { ...image, ...next } : image)) } : round)))

  /** Goes through the stages of one picture. A real app would do this with what the model sends. */
  const make = (id: string, outcome: Outcome, delay: number, stage = 0) => {
    const timer = setTimeout(() => {
      const next = stages[stage]
      if ("status" in outcome) {
        if (!next || stage > 2) return patch(id, { ...outcome, src: undefined, progress: undefined })
        patch(id, { status: "making", progress: next.progress })
      } else {
        if (!next) return patch(id, { status: "done", src: draw(outcome.scene), progress: undefined })
        patch(id, { status: "making", progress: next.progress, ...(next.blur && { src: draw(outcome.scene, next.blur) }) })
      }
      make(id, outcome, 650 + Math.random() * 500, stage + 1)
    }, delay)
    timers.current.set(id, timer)
  }

  const start = (round: Omit<ImageRound, "id" | "images">, made: Outcome[], kind: Scene["kind"]) => {
    const number = ++last.current
    const images = made.map((outcome, index): MadeImage => {
      const id = `${number}-${index + 1}`
      if ("scene" in outcome) scenes.current[id] = outcome.scene
      make(id, outcome, 300 + index * 450)
      return { id, ...sizes[kind], status: "waiting", settings: [{ name: "Seed", value: String(48210 + number * 97 + index * 13) }], ...(kind === "poster" && { unchecked: [words] }) }
    })
    setRounds((now) => [...now, { ...round, id: `round-${number}`, images }])
  }

  const ask = ({ prompt, settings, made }: (typeof asks)[number]) => start({ prompt, settings }, made, "scene" in made[0]! ? made[0].scene.kind : "lake")

  useEffect(() => {
    ask(asks[0]!)
    const running = timers.current
    return () => {
      running.forEach(clearTimeout)
      setRounds([])
    }
  }, [])

  const roundOf = (id: string) => rounds.find((round) => round.images.some((image) => image.id === id))!

  const variations = (id: string) => {
    const { prompt, settings } = roundOf(id)
    const scene = scenes.current[id]!
    start({ kind: "variations", from: id, prompt, settings }, [0, 1, 2].map((index) => ({ scene: vary(scene, index) })), scene.kind)
  }

  const changeImage = (id: string, { text, area }: ImageChange) => {
    const scene = scenes.current[id]!
    const next = change(scene, text)
    const reason = `This demo can only draw a few changes, such as “${ideas[scene.kind][0]}”. A real model would try yours.`
    start({ kind: "change", from: id, prompt: text, area, settings: roundOf(id).settings }, [next ? { scene: next } : { status: "failed", reason }], scene.kind)
  }

  const retry = (id: string) => {
    const round = roundOf(id)
    const parent = round.from && scenes.current[round.from]
    const known = scenes.current[id]
    const scene = known ?? (parent ? change(parent, round.prompt) : ({ kind: "poster", ink: "#22405c", paper: "#ece7dc", accent: "#cf4d4a", seed: 6, date: "Saturday 14 June" } satisfies Poster))
    if (scene) scenes.current[id] = scene
    patch(id, { status: "waiting", src: undefined, reason: undefined, progress: undefined })
    make(id, scene ? { scene } : { status: "failed", reason: round.images.find((image) => image.id === id)?.reason ?? "" }, 400)
  }

  const stop = (roundId: string) => {
    for (const image of rounds.find((round) => round.id === roundId)?.images ?? []) {
      if (image.status !== "waiting" && image.status !== "making") continue
      clearTimeout(timers.current.get(image.id))
      patch(image.id, { status: "stopped", progress: undefined })
    }
  }

  const busy = numberImages(rounds).some(({ image }) => image.status === "waiting" || image.status === "making")

  return (
    <main className={cn("min-h-0 flex-1 overflow-auto px-4 py-7 max-md:overflow-visible max-md:px-2 md:px-6", className)}>
      <div className="mx-auto max-w-190">
        <ImageResults
          title="Pictures for the lake guide"
          rounds={rounds}
          onVariations={variations}
          onChangeImage={changeImage}
          onRetry={retry}
          onStop={stop}
          changeIdeas={(image) => ideas[scenes.current[image.id]?.kind ?? "lake"]}
        />
        <div className="mt-3 flex flex-wrap items-center gap-2 px-1">
          <p className="mr-auto basis-64 text-xs/4.5 text-pretty text-muted-foreground max-sm:basis-full">No real model made these. This demo draws them in code, including the mistakes.</p>
          {asks.slice(1).map((entry) => (
            <button
              key={entry.label}
              type="button"
              disabled={busy}
              onClick={() => ask(entry)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border bg-card px-3 text-[0.8125rem] font-medium shadow-xs transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-40"
            >
              <Plus aria-hidden className="size-4 stroke-[1.75]" />
              {entry.label}
            </button>
          ))}
        </div>
      </div>
    </main>
  )
}
