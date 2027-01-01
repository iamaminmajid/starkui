import type { Direction, Idea } from "@/registry/default/lib/option-space/option-space-lib"
import type { Judge, Make } from "@/registry/default/lib/option-space/use-option-space"
import { chance, learn, wait } from "./names"

/** Everything a poster is drawn from, each from 0 to 1. */
type Recipe = { dark: number; busy: number; loose: number; fast: number; seed: number }
type Trait = Exclude<keyof Recipe, "seed">

const gray = (light: number) => {
  const value = Math.round(20 + light * 226)
  return `rgb(${value},${value},${Math.min(255, value + 2)})`
}

/** Draws a poster for the night train. `done` from 0 to 1 is how much of it is finished. */
export function drawPoster({ dark, busy, loose, fast, seed }: Recipe, done = 1): string {
  const random = (name: string) => chance(`${name} ${seed}`)
  const paper = 1 - dark
  const ink = paper > 0.52 ? 0 : 1
  const tone = (strength: number) => gray(paper + (ink - paper) * strength)
  const horizon = 66 + random("horizon") * 34
  const lean = fast * 46
  const shapes: string[] = []

  const radius = 11 + random("moon") * 15
  const [moonX, moonY] = [26 + random("moon x") * 68, 24 + random("moon y") * 22]
  shapes.push(`<circle cx="${moonX}" cy="${moonY}" r="${radius}" fill="${tone(0.92)}"/>`)
  if (random("crescent") > 0.5) shapes.push(`<circle cx="${moonX + radius * 0.45}" cy="${moonY - radius * 0.2}" r="${radius * 0.88}" fill="${gray(paper)}"/>`)
  for (let star = 0; star < Math.round(busy * 26); star++) {
    shapes.push(`<circle cx="${random(`star x${star}`) * 120}" cy="${random(`star y${star}`) * (horizon - 8)}" r="${0.6 + random(`star r${star}`) * 0.8}" fill="${tone(0.7)}"/>`)
  }

  // Hills, then the rails in front of them.
  for (let hill = 0; hill < 2; hill++) {
    const top = horizon - 10 + hill * 9
    const wave = 4 + loose * 20
    shapes.push(`<path d="M-5 ${top}C25 ${top - wave * random(`hill a${hill}`)} 50 ${top + wave * random(`hill b${hill}`)} 75 ${top - wave * 0.4}S110 ${top + wave * 0.5} 125 ${top}V165H-5Z" fill="${tone(0.14 + hill * 0.12)}"/>`)
  }
  const rails = 2 + Math.round(busy * 12)
  for (let rail = 0; rail < rails; rail++) {
    const part = rails === 1 ? 0.5 : rail / (rails - 1)
    const [bottom, top] = [-14 + part * 148, 60 + lean + (part - 0.5) * 16]
    const sway = (random(`sway ${rail}`) - 0.5) * loose * 90
    shapes.push(`<path d="M${bottom} 164C${bottom + (top - bottom) * 0.35 + sway} ${140 - loose * 14} ${top - sway} ${horizon + 26} ${top} ${horizon + 4}" fill="none" stroke="${tone(0.88)}" stroke-width="${2.6 - busy * 1.5}"/>`)
  }

  // The train: a row of lit windows. A fast one leaves streaks.
  const windows = 3 + Math.round(busy * 6)
  const tilt = (random("tilt") - 0.5) * loose * 16
  const cars = Array.from({ length: windows }, (_, index) => `<rect x="${14 + index * (92 / windows)}" y="${horizon - 4}" width="${Math.max(3, 92 / windows - 3)}" height="6" rx="${loose * 3}" fill="${gray(paper)}"/>`)
  shapes.push(`<g transform="rotate(${tilt} 60 ${horizon})"><path d="M8 ${horizon - 9}H${100 + fast * 6}L${112} ${horizon + 6}H8Z" fill="${tone(0.95)}"/>${cars.join("")}</g>`)
  for (let streak = 0; streak < Math.round(fast * 9); streak++) {
    const y = horizon - 16 + random(`streak y${streak}`) * 30
    shapes.push(`<path d="M${-5 + random(`streak x${streak}`) * 40} ${y}h${20 + fast * 60 * random(`streak l${streak}`)}" stroke="${tone(0.6)}" stroke-width="1"/>`)
  }

  const drawn = shapes.slice(0, Math.ceil(shapes.length * done))
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 160"><rect width="120" height="160" fill="${gray(paper)}"/>${drawn.join("")}</svg>`)}`
}

const words: { [trait in Trait]: { low: string[]; high: string[]; says: [string, string] } } = {
  busy: { low: ["calm", "empty", "simple", "quiet", "minimal"], high: ["busy", "full", "crowded", "loud", "rich"], says: ["Few lines and few stars.", "Many rails, windows and stars."] },
  dark: { low: ["day", "light", "bright", "white"], high: ["night", "dark", "black"], says: ["Mostly light paper.", "Mostly dark."] },
  loose: { low: ["strict", "straight", "tidy", "geometric", "precise"], high: ["loose", "wavy", "organic", "wild", "free"], says: ["Straight rails, flat hills.", "The rails bend and the hills roll."] },
  fast: { low: ["still", "slow", "resting"], high: ["fast", "moving", "rushing", "quick"], says: ["Nothing leans.", "Everything leans to the right."] },
}
export const posterDirections: Direction[] = [
  { from: "calm", to: "busy" },
  { from: "day", to: "night" },
  { from: "strict", to: "loose" },
  { from: "still", to: "fast" },
]

function readDirection({ from, to }: Direction) {
  const [a, b] = [from.trim().toLowerCase(), to.trim().toLowerCase()]
  for (const trait of Object.keys(words) as Trait[]) {
    if (words[trait].low.includes(a) && words[trait].high.includes(b)) return { trait, turned: false }
    if (words[trait].high.includes(a) && words[trait].low.includes(b)) return { trait, turned: true }
  }
  return null
}

const recipes = new Map<string, Recipe>()
let count = 0
function toIdea(recipe: Recipe): Pick<Idea, "text" | "picture"> {
  const text = `Poster ${++count}`
  recipes.set(text, recipe)
  return { text, picture: drawPoster(recipe) }
}

// Like most first attempts, these are alike: calm, dark and tidy.
export const startPosters: Idea[] = Array.from({ length: 40 }, (_, index) => {
  const roll = (name: string) => chance(`${name} poster ${index}`)
  const odd = index % 5 === 4
  const near = (name: string, middle: number, spread: number) => Math.min(0.97, Math.max(0.03, odd ? roll(name) : middle + (roll(name) + roll(`${name} again`) - 1) * spread))
  return { id: `p${index}`, by: "ai", ...toIdea({ busy: near("busy", 0.27, 0.27), dark: near("dark", 0.74, 0.26), loose: near("loose", 0.2, 0.3), fast: near("fast", 0.25, 0.35), seed: index }) }
})
export const startPosterDirections = { across: posterDirections[0]!, up: posterDirections[1]! }

function judgePoster(idea: Idea, direction: Direction) {
  const [recipe, found] = [recipes.get(idea.text), readDirection(direction)]
  if (!recipe || !found) return null
  const { trait, turned } = found
  const at = Math.min(0.97, Math.max(0.03, recipe[trait] + (chance(idea.text + trait) - 0.5) * 0.1))
  return { at: turned ? 1 - at : at, give: 0.04 + chance(trait + idea.text) * 0.08, why: words[trait].says[recipe[trait] < 0.5 ? 0 : 1] }
}

export const judgePosters: Judge = async function* ({ direction, ideas, examples, signal }) {
  await wait(500, signal)
  const corrections = examples.flatMap(({ idea, at }) => {
    const was = judgePoster(idea, direction)
    return was ? [{ was: was.at, at }] : []
  })
  for (const idea of ideas) {
    if (signal.aborted) return
    const judgment = judgePoster(idea, direction)
    yield judgment ? { id: idea.id, ...judgment, at: learn(judgment.at, corrections) } : { id: idea.id, at: null }
    await wait(55, signal)
  }
}

export const makePoster: Make = async function* ({ spot, directions, signal }) {
  const seed = Math.floor(Math.random() * 1e6)
  const recipe: Recipe = { busy: Math.random(), dark: Math.random(), loose: Math.random(), fast: Math.random(), seed }
  for (const side of ["across", "up"] as const) {
    const found = readDirection(directions[side])
    // It aims for the spot, but not perfectly.
    if (found) recipe[found.trait] = Math.min(1, Math.max(0, (found.turned ? 1 - spot[side] : spot[side]) + (Math.random() - 0.5) * 0.12))
  }
  await wait(500, signal)
  for (let step = 1; step <= 12; step++) {
    if (signal.aborted) return
    yield { picture: drawPoster(recipe, step / 12) }
    await wait(110, signal)
  }
  yield toIdea(recipe)
}
