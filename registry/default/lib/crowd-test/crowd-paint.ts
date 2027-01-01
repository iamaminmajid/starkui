// Draws the station and the people in it, seen from above.

import { doorHalf, doorOf, toScreen, type CrowdWalk, type Floor, type Spot, type Walker } from "@/registry/default/lib/crowd-test/crowd-walk"

export type Paints = { card: string; foreground: string; quiet: string; attention: string; font: string }

/** The colors of the page, so the station follows the theme. */
export function readPaints(element: Element): Paints {
  const style = getComputedStyle(element)
  const read = (name: string, otherwise: string) => style.getPropertyValue(name).trim() || otherwise
  return {
    card: read("--card", "#ffffff"),
    foreground: read("--foreground", "#151517"),
    quiet: read("--muted-foreground", "#68686f"),
    attention: read("--attention", "#0067db"),
    font: style.fontFamily || "sans-serif",
  }
}

function sheet(width: number, height: number, ratio: number) {
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.ceil(width * ratio))
  canvas.height = Math.max(1, Math.ceil(height * ratio))
  const context = canvas.getContext("2d")
  context?.scale(ratio, ratio)
  return context
}

/** How thick the sheet under the station is, in pixels. */
export const slab = 7

/** What doesn't move. Drawn once, then copied for every picture. */
export function drawFloor(floor: Floor, paints: Paints, ratio: number) {
  const size = toScreen(floor, { a: floor.length, b: floor.breadth })
  const context = sheet(size.x, size.y + (floor.upright ? 0 : slab), ratio)
  if (!context) return null
  const box = (from: Spot, to: Spot) => {
    const start = toScreen(floor, from)
    const end = toScreen(floor, to)
    context.fillRect(start.x, start.y, end.x - start.x, end.y - start.y)
  }
  const wall = (from: Spot, to: Spot) => {
    const start = toScreen(floor, from)
    const end = toScreen(floor, to)
    context.beginPath()
    context.moveTo(start.x, start.y)
    context.lineTo(end.x, end.y)
    context.stroke()
  }

  const first = floor.halls[0]!.from
  const last = floor.halls.at(-1)!.to
  if (!floor.upright) {
    // The edge of the sheet it stands on.
    context.fillStyle = paints.foreground
    context.globalAlpha = 0.1
    context.fillRect(0, size.y, size.x, slab)
    context.globalAlpha = 1
  }
  context.fillStyle = paints.card
  context.fillRect(0, 0, size.x, size.y)
  context.fillStyle = paints.foreground
  context.globalAlpha = 0.045
  box({ a: first, b: floor.pool.from }, { a: last, b: floor.pool.to })
  // The walls throw a little shadow.
  context.globalAlpha = 0.05
  for (const a of [...floor.halls.map(({ from }) => from), last]) {
    box({ a, b: 0 }, { a: a + 7, b: floor.gate.at - floor.gate.half })
    box({ a, b: floor.gate.at + floor.gate.half }, { a: a + 7, b: floor.corridor.from })
  }

  const { at, half } = floor.gate
  // Raised dots in front of every gate, like at the edge of a platform.
  context.fillStyle = paints.foreground
  context.globalAlpha = 0.16
  for (const { from } of floor.halls)
    for (let row = 1; row <= 3; row++)
      for (let b = at - half + 2; b <= at + half - 1; b += 4) {
        const dot = toScreen(floor, { a: from - 1 - row * 4, b })
        context.beginPath()
        context.arc(dot.x, dot.y, 0.9, 0, 7)
        context.fill()
      }

  context.strokeStyle = paints.foreground
  context.globalAlpha = 0.24
  context.lineWidth = 1.5
  const ends = [...floor.halls.map(({ from }) => from), last]
  for (const a of ends) {
    wall({ a, b: 0 }, { a, b: at - half })
    wall({ a, b: at + half }, { a, b: floor.corridor.from })
  }
  // The sheet ends at the edges of the screen, so only its long sides have a line.
  wall({ a: 0, b: 0.75 }, { a: floor.length, b: 0.75 })
  wall({ a: 0, b: floor.breadth - 0.75 }, { a: floor.length, b: floor.breadth - 0.75 })
  let a = first
  for (let hall = 0; hall < floor.halls.length - 1; hall++) {
    const door = doorOf(floor, hall)
    wall({ a, b: floor.corridor.from }, { a: door - doorHalf, b: floor.corridor.from })
    a = door + doorHalf
  }
  wall({ a, b: floor.corridor.from }, { a: last, b: floor.corridor.from })

  // The posts people walk between.
  context.lineCap = "round"
  context.lineWidth = 3.5
  context.globalAlpha = 0.62
  for (const a of ends) for (const b of [at - half, at + half]) wall({ a: a - 3, b }, { a: a + 3, b })

  // Painted on the ground, so it is under the people.
  context.fillStyle = paints.quiet
  context.globalAlpha = 0.9
  context.font = `500 12px ${paints.font}`
  context.textBaseline = "middle"
  const sign = toScreen(floor, { a: doorOf(floor, 0) + doorHalf + 6, b: (floor.corridor.from + floor.corridor.to) / 2 })
  context.translate(sign.x, sign.y)
  if (floor.upright) context.rotate(Math.PI / 2)
  context.fillText("Your team  →", 0, 0.5)
  return context.canvas
}

const frames = 8
type Tone = 0 | 1 | 2 | 3 | 4
const STUCK: Tone = 3
const UNCHECKED: Tone = 4

export type People = { canvas: HTMLCanvasElement; box: number; ratio: number }

/** One small picture for each kind of person and each part of a step, looking to the right. */
export function drawPeople(size: number, paints: Paints, ratio: number): People | null {
  const box = Math.ceil(size * 1.7)
  const context = sheet(box * frames, box * 5, ratio)
  if (!context) return null
  const tones = [
    { color: paints.quiet, body: 0.42, head: 0.66 },
    { color: paints.quiet, body: 0.58, head: 0.86 },
    { color: paints.quiet, body: 0.3, head: 0.74 },
    { color: paints.foreground, body: 0.62, head: 1 },
    { color: paints.attention, body: 0.55, head: 1 },
  ]
  tones.forEach(({ color, body, head }, row) => {
    for (let frame = 0; frame < frames; frame++) {
      const swing = Math.sin((frame / frames) * Math.PI * 2)
      const shape = (x: number, y: number, rx: number, ry: number, strength: number, turn = 0, square = false) => {
        // The page color first, so nobody shines through somebody else.
        for (const [fill, alpha] of [[paints.card, 1], [color, strength]] as const) {
          context.globalAlpha = alpha
          context.fillStyle = fill
          context.beginPath()
          if (square) {
            context.save()
            context.rotate(turn)
            context.roundRect(-rx * size, -ry * size, rx * 2 * size, ry * 2 * size, rx * 0.9 * size)
            context.fill()
            context.restore()
          } else {
            context.ellipse(x * size, y * size, rx * size, ry * size, turn, 0, 7)
            context.fill()
          }
        }
      }
      context.save()
      context.translate((frame + 0.5) * box, (row + 0.5) * box)
      shape(swing * 0.24, -0.16, 0.14, 0.08, body)
      shape(-swing * 0.24, 0.16, 0.14, 0.08, body)
      shape(0, 0, 0.17, 0.38, body, swing * 0.2, true)
      shape(0.05, 0, 0.23, 0.22, head)
      context.restore()
    }
  })
  return { canvas: context.canvas, box, ratio }
}

const toneOf = ({ place, own }: Walker): Tone => (place.type === "stuck" ? STUCK : place.type === "unchecked" ? UNCHECKED : ((Math.floor(own * 97) % 3) as Tone))

export type Scene = {
  walk: CrowdWalk
  ground: HTMLCanvasElement
  people: People
  paints: Paints
  ratio: number
  /** Everyone else steps back. */
  lit: ReadonlySet<string> | null
  /** How far they have stepped back, from 0 to 1. */
  dim: number
  marked: string | undefined
  /** Seconds, for the small movements of those who wait. Leave it at 0 to have them stand still. */
  sway: number
}

export function paintScene(context: CanvasRenderingContext2D, { walk, ground, people, paints, ratio, lit, dim, marked, sway }: Scene) {
  const { floor } = walk
  context.setTransform(1, 0, 0, 1, 0, 0)
  context.globalAlpha = 1
  context.clearRect(0, 0, ground.width, ground.height)
  context.drawImage(ground, 0, 0)
  const piece = people.box * people.ratio
  const stride = floor.size * 1.5

  const draw = (walker: Walker) => {
    const isLit = !lit || lit.has(walker.id)
    const { x, y } = toScreen(floor, walker)
    let heading = walker.heading
    if (walker.settled) {
      // They look at the gate they couldn't get through.
      const wait = walker.place.type !== "in"
      const wall = walk.floor.halls[Math.max(0, walker.hall)]!.to
      if (wait) heading = Math.atan2(floor.gate.at - walker.b, wall - walker.a + floor.size)
      if (sway) heading += Math.sin(sway * (0.5 + walker.own) + walker.own * 40) * (wait ? 0.35 : 0.6)
    }
    if (floor.upright) heading = Math.PI / 2 - heading
    const frame = walker.settled ? 0 : Math.floor((walker.walked / stride) * frames) % frames
    const cos = Math.cos(heading) * ratio
    const sin = Math.sin(heading) * ratio
    context.setTransform(cos, sin, -sin, cos, x * ratio, y * ratio)
    context.globalAlpha = walker.shown * (isLit ? 1 : 1 - dim * 0.86)
    context.drawImage(people.canvas, frame * piece, toneOf(walker) * piece, piece, piece, -people.box / 2, -people.box / 2, people.box, people.box)
  }
  for (const walker of walk.walkers) if (walker.shown > 0 && walker.id !== marked) draw(walker)

  const one = walk.find(marked)
  if (one && one.shown > 0) {
    const { x, y } = toScreen(floor, one)
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
    context.globalAlpha = one.shown
    context.beginPath()
    context.arc(x, y, Math.max(9, floor.size * 0.95), 0, 7)
    context.fillStyle = paints.card
    context.fill()
    context.strokeStyle = paints.foreground
    context.lineWidth = 1.75
    context.stroke()
    draw({ ...one })
  }
}
