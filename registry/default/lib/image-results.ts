/** A part of a picture. All numbers are fractions of the picture, from 0 to 1, measured from its top left corner. */
export type ImageArea = { x: number; y: number; width: number; height: number }

export type ImageStatus = "waiting" | "making" | "done" | "failed" | "blocked" | "stopped"

export type ImageSetting = {
  name: string
  value: string
  /** What was asked for, if the model used something else. */
  asked?: string
}

export type MadeImage = {
  id: string
  /** The size it has or will have, in any unit. Send it from the start, so its place is kept free. */
  width: number
  height: number
  status: ImageStatus
  /** Address of the picture. While it is being made, this can be an unfinished version. */
  src?: string
  /** What the picture shows. Without it, a screen reader only hears what was asked for. */
  alt?: string
  /** From 0 to 1. Leave it out if the model does not say. */
  progress?: number
  /** Why it failed or was blocked, in words a person understands. */
  reason?: string
  /** Settings only this picture has, such as its seed. They replace settings of the round with the same name. */
  settings?: ImageSetting[]
  /** What nobody could check about this picture, such as "The words on the poster". */
  unchecked?: string[]
}

/** One request and the pictures it made. */
export type ImageRound = {
  id: string
  /** What was asked for. For a change, what should be different. */
  prompt: string
  kind?: "new" | "variations" | "change"
  /** Id of the picture this round started from. */
  from?: string
  /** The part that should change. Without it, the whole picture. */
  area?: ImageArea
  /** Settings that all pictures of the round share. */
  settings?: ImageSetting[]
  images: MadeImage[]
}

/** A picture with its round, and the number people see. */
export type NumberedImage = { image: MadeImage; round: ImageRound; number: number }

/** All pictures in order. The numbers stay the same as long as new rounds come last. */
export function numberImages(rounds: ImageRound[]): NumberedImage[] {
  return rounds.flatMap((round) => round.images.map((image) => ({ image, round }))).map((item, index) => ({ ...item, number: index + 1 }))
}

/** Width divided by height. Unusable sizes count as a square. */
export function shapeOf({ width, height }: Pick<MadeImage, "width" | "height">): number {
  const shape = width / height
  return Number.isFinite(shape) && shape > 0 ? shape : 1
}

/** True if two pictures can lie exactly on top of each other. Models round sizes, so a hair of difference is fine. */
export const sameShape = (a: MadeImage, b: MadeImage) => Math.abs(shapeOf(a) / shapeOf(b) - 1) < 0.02

export const isRunning = ({ status }: MadeImage) => status === "waiting" || status === "making"

/** The settings that made a picture. Its own come before those of its round. */
export function settingsOf({ image, round }: NumberedImage): ImageSetting[] {
  const own = image.settings ?? []
  return [...(round.settings ?? []).filter((setting) => !own.some((item) => item.name === setting.name)), ...own]
}

/** Only the settings that are not the same in both. A missing one was not reported. */
export function differentSettings(a: ImageSetting[], b: ImageSetting[]): { name: string; a?: string; b?: string }[] {
  const names = [...new Set([...a, ...b].map((setting) => setting.name))]
  const value = (settings: ImageSetting[], name: string) => settings.find((setting) => setting.name === name)?.value
  return names.map((name) => ({ name, a: value(a, name), b: value(b, name) })).filter((item) => item.a !== item.b)
}

/** The pictures that led to this one, oldest first, ending with the picture itself. */
export function pathTo(images: NumberedImage[], id: string): NumberedImage[] {
  const path: NumberedImage[] = []
  let next = images.find((item) => item.image.id === id)
  while (next && !path.includes(next)) {
    path.unshift(next)
    const from = next.round.from
    next = from === undefined ? undefined : images.find((item) => item.image.id === from)
  }
  return path
}

export type FamilyMember = NumberedImage & { column: number; row: number; parent?: string }

/** Everything that shares a first picture with this one, placed as a tree: each step to the right, each branch in its own row. */
export function familyOf(images: NumberedImage[], id: string): FamilyMember[] {
  const first = pathTo(images, id)[0]
  if (!first) return []
  const members: FamilyMember[] = []
  let row = 0
  const add = (item: NumberedImage, column: number, parent?: string) => {
    members.push({ ...item, column, row, parent })
    const children = images.filter((other) => other.round.from === item.image.id && !members.some((member) => member.image.id === other.image.id))
    children.forEach((child, index) => {
      if (members.some((member) => member.image.id === child.image.id)) return
      if (index > 0) row++
      add(child, column + 1, item.image.id)
    })
  }
  add(first, 0)
  return members
}

/** Splits pictures into rows of about the same height. `ideal` is how many times wider than high a row should be. */
export function rowsOf(shapes: number[], ideal: number, most: number): number[][] {
  // The best way to lay out the first n pictures, for every n.
  const best: { cost: number; rows: number[][] }[] = [{ cost: 0, rows: [] }]
  for (let end = 1; end <= shapes.length; end++) {
    for (let start = Math.max(0, end - most); start < end; start++) {
      const wide = shapes.slice(start, end).reduce((sum, shape) => sum + shape, 0)
      const cost = best[start]!.cost + (wide - ideal) ** 2
      const known = best[end]
      if (!known || cost < known.cost) {
        best[end] = { cost, rows: [...best[start]!.rows, Array.from({ length: end - start }, (_, index) => start + index)] }
      }
    }
  }
  return best[shapes.length]!.rows
}

const smallest = 0.04
const round = (value: number) => Math.round(value * 1000) / 1000
const clamp = (value: number) => Math.min(1, Math.max(0, value))

/** Keeps an area on the picture and big enough to see. */
export function fitImageArea({ x, y, width, height }: ImageArea): ImageArea {
  const w = Math.min(1, Math.max(smallest, width))
  const h = Math.min(1, Math.max(smallest, height))
  return { x: round(Math.min(1 - w, Math.max(0, x))), y: round(Math.min(1 - h, Math.max(0, y))), width: round(w), height: round(h) }
}

/** The area between two points, whichever way it was drawn. */
export function imageAreaBetween(a: { x: number; y: number }, b: { x: number; y: number }): ImageArea {
  const x = clamp(Math.min(a.x, b.x))
  const y = clamp(Math.min(a.y, b.y))
  return fitImageArea({ x, y, width: clamp(Math.max(a.x, b.x)) - x, height: clamp(Math.max(a.y, b.y)) - y })
}

/** Both versions of a picture at the same small size, as red, green, blue and alpha from 0 to 255. */
export type ImagePixels = { width: number; height: number; before: ArrayLike<number>; after: ArrayLike<number> }

export type StrayChanges = {
  /** Squares outside the area that look different. */
  places: ImageArea[]
  /** How much of the picture outside the area they cover, from 0 to 1. */
  share: number
}

/**
 * Finds what changed outside the part that should have changed. It compares squares of `size` pixels,
 * so it misses small or faint differences. An empty result does not prove that nothing changed.
 */
export function strayChanges({ width, height, before, after }: ImagePixels, area: ImageArea, size = 4): StrayChanges {
  const places: ImageArea[] = []
  let outside = 0
  let changed = 0
  // Models blend the edge of the part, so one square around it belongs to it.
  const left = area.x * width - size
  const top = area.y * height - size
  const right = (area.x + area.width) * width + size
  const bottom = (area.y + area.height) * height + size
  for (let y = 0; y < height; y += size) {
    for (let x = 0; x < width; x += size) {
      const w = Math.min(size, width - x)
      const h = Math.min(size, height - y)
      if (x + w / 2 > left && x + w / 2 < right && y + h / 2 > top && y + h / 2 < bottom) continue
      let difference = 0
      for (let row = y; row < y + h; row++) {
        for (let column = x; column < x + w; column++) {
          const at = (row * width + column) * 4
          for (let channel = 0; channel < 3; channel++) difference += Math.abs(before[at + channel]! - after[at + channel]!)
        }
      }
      outside += w * h
      if (difference / (w * h * 3 * 255) < 0.035) continue
      changed += w * h
      const last = places.at(-1)
      // Neighbors in a row become one strip, which is less to draw.
      if (last && Math.abs(last.y - y / height) < 1e-6 && Math.abs(last.x + last.width - x / width) < 1e-6) last.width += w / width
      else places.push({ x: x / width, y: y / height, width: w / width, height: h / height })
    }
  }
  return { places, share: outside ? changed / outside : 0 }
}
