import { groups, ordered } from "@/docs/catalog"
import pictures from "@/site/wall-pictures.json"

export type Tile = { name: string; title: string; group: string; x: number; y: number; w: number; h: number }

const width = 640
const gap = 48
/** Taller ones are cut off on the wall. Opened, they scroll. */
export const tallest = 820
/** How tall each component is on the wall. `npm run pictures` measures it. */
export const heights: Record<string, { height: number } | undefined> = pictures

function place(columns: number): { tiles: Tile[]; w: number; h: number } {
  const items = ordered.map((item) => ({
    item,
    group: groups.find((group) => group.names.includes(item.name))!.id,
    h: Math.min(tallest, heights[item.name]?.height ?? 480),
  }))
  // Fills one column after the other, so the components of a group stay next to each other.
  const total = items.reduce((sum, { h }) => sum + h + gap, 0)
  const target = total / columns
  const stacks: (typeof items)[] = Array.from({ length: columns }, () => [])
  let filled = 0
  for (const entry of items) {
    const column = Math.min(columns - 1, Math.floor((filled + (entry.h + gap) / 2) / target))
    stacks[column]!.push(entry)
    filled += entry.h + gap
  }
  const tallestStack = Math.max(...stacks.map((stack) => stack.reduce((sum, { h }) => sum + h, 0) + gap * (stack.length - 1)))
  const tiles = stacks.flatMap((stack, column) => {
    const used = stack.reduce((sum, { h }) => sum + h, 0)
    // Every column ends on the same line.
    const space = stack.length > 1 ? (tallestStack - used) / (stack.length - 1) : 0
    let y = 0
    return stack.map(({ item, group, h }) => {
      const tile = { name: item.name, title: item.title, group, x: column * (width + gap), y, w: width, h }
      y += h + space
      return tile
    })
  })
  return { tiles, w: columns * (width + gap) - gap, h: tallestStack }
}

export const wall = place(11)
export const tileOf = new Map(wall.tiles.map((tile) => [tile.name, tile]))

/** The next tile in a direction, for the arrow keys. */
export function neighbour(from: Tile, key: string): Tile | undefined {
  const middle = (tile: Tile) => ({ x: tile.x + tile.w / 2, y: tile.y + tile.h / 2 })
  const start = middle(from)
  const upright = key === "ArrowUp" || key === "ArrowDown"
  const sign = key === "ArrowRight" || key === "ArrowDown" ? 1 : -1
  let best: Tile | undefined
  let shortest = Infinity
  for (const tile of wall.tiles) {
    const end = middle(tile)
    const along = (upright ? end.y - start.y : end.x - start.x) * sign
    const aside = Math.abs(upright ? end.x - start.x : end.y - start.y)
    if (along < 1 || (upright && aside > 1)) continue
    const distance = along + aside * 2
    if (distance < shortest) [best, shortest] = [tile, distance]
  }
  return best
}
