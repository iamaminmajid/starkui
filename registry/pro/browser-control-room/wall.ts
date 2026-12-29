// Where each browser hangs on the wall. All cells have the same shape, so a browser that grows
// takes a block of cells around its own place, and the others move as little as possible.

export type WallSize = "small" | "raised" | "main"
export type WallItem = { id: string; size: WallSize }
export type WallBox = { x: number; y: number; width: number; height: number }
export type Wall = { boxes: Map<string, WallBox>; height: number; fits: boolean }

export type WallOptions = {
  width: number
  /** Leave it out to let the wall become as high as it needs. */
  height?: number
  gap: number
  /** Height of a screen divided by its width. */
  ratio: number
  /** Room for words, besides the screen. */
  words: Record<WallSize, number>
}

const smallest = 128
const raisedWidth = 264
const mainWidth = 520

type Block = { item: WallItem; home: number; wide: number; high: number }

function pack(blocks: Block[], columns: number, limit: number) {
  const taken = new Set<number>()
  const spots = new Map<string, { x: number; y: number }>()
  let rows = 0

  for (const { item, home, wide, high } of blocks) {
    const [homeX, homeY] = [home % columns, Math.floor(home / columns)]
    let best: { x: number; y: number; far: number } | null = null
    const last = Math.max(0, limit - high)
    for (let y = 0; y <= last; y++) {
      for (let x = 0; x <= columns - wide; x++) {
        const far = Math.hypot(x + (wide - 1) / 2 - homeX, (y + (high - 1) / 2 - homeY) * 1.2)
        if (best && far >= best.far) continue
        let free = true
        for (let row = y; free && row < y + high; row++) for (let column = x; column < x + wide; column++) if (taken.has(row * columns + column)) free = false
        if (free) best = { x, y, far }
      }
    }
    if (!best) return null
    for (let row = best.y; row < best.y + high; row++) for (let column = best.x; column < best.x + wide; column++) taken.add(row * columns + column)
    spots.set(item.id, best)
    rows = Math.max(rows, best.y + high)
  }
  return { spots, rows }
}

const order: Record<WallSize, number> = { main: 0, raised: 1, small: 2 }

export function hangWall(items: WallItem[], { width, height, gap, ratio, words }: WallOptions): Wall {
  if (items.length === 0 || width <= 0) return { boxes: new Map(), height: 0, fits: true }
  if (height === undefined) return stack(items, { width, gap, ratio, words })

  const hasMain = items.some((item) => item.size === "main")
  const hasRaised = items.some((item) => item.size === "raised")
  const most = Math.max(1, Math.min(items.length + 6, Math.floor((width + gap) / (smallest + gap))))
  let best: { wall: Wall; score: number } | null = null

  for (let columns = 1; columns <= most; columns++) {
    const cell = (width - gap * (columns - 1)) / columns
    const row = cell * ratio + words.small
    const across = (span: number) => span * cell + (span - 1) * gap
    const limit = Math.max(1, Math.floor((height + gap) / (row + gap)))
    const block = (item: WallItem, home: number, span: number): Block => {
      const need = across(span) * ratio + words[item.size]
      return { item, home, wide: span, high: item.size === "small" ? 1 : Math.ceil((need + gap - 0.5) / (row + gap)) }
    }

    for (let main = hasMain ? columns : 1; main >= 1; main--) {
      if (hasMain && across(main) < Math.min(mainWidth, width)) break
      for (let raised = hasRaised ? Math.min(columns, 4) : 1; raised >= 1; raised--) {
        if (hasRaised && across(raised) < Math.min(raisedWidth, width)) break
        if (hasRaised && !hasMain && raised === 1 && columns > 1) break
        if (hasMain && hasRaised && raised > main) continue
        const blocks = items
          .map((item, home) => block(item, home, item.size === "main" ? main : item.size === "raised" ? raised : 1))
          .sort((a, b) => order[a.item.size] - order[b.item.size] || a.home - b.home)
        const fitting = blocks.every(({ high }) => high <= limit) && pack(blocks, columns, limit)
        const packed = fitting || pack(blocks, columns, 400)
        if (!packed) continue
        const total = packed.rows * row + (packed.rows - 1) * gap
        // What needs you comes first, then how well the calm ones can still be seen.
        const score = (fitting ? 1e6 : -total * 4) + (hasMain ? across(main) * 3 : 0) + (hasRaised ? across(raised) * (hasMain ? 0.4 : 1) : 0) + cell * (hasMain ? 0.5 : 3)
        if (best && score <= best.score) continue
        const boxes = new Map(
          blocks.map(({ item, wide, high }) => {
            const { x, y } = packed.spots.get(item.id)!
            return [item.id, { x: x * (cell + gap), y: y * (row + gap), width: across(wide), height: high * row + (high - 1) * gap }]
          })
        )
        best = { wall: { boxes, height: total, fits: Boolean(fitting) }, score }
      }
    }
  }
  return best?.wall ?? stack(items, { width, gap, ratio, words })
}

/** On a phone: what needs you across the full width, the rest in pairs below. */
function stack(items: WallItem[], { width, gap, ratio, words }: Omit<WallOptions, "height">): Wall {
  const boxes = new Map<string, WallBox>()
  let y = 0
  for (const size of ["main", "raised"] as const)
    for (const item of items.filter((other) => other.size === size)) {
      const height = width * ratio + words[size]
      boxes.set(item.id, { x: 0, y, width, height })
      y += height + gap
    }
  const pairs = Math.max(2, Math.floor((width + gap) / (220 + gap)))
  const cell = (width - gap * (pairs - 1)) / pairs
  const row = cell * ratio + words.small
  const small = items.filter((item) => item.size === "small")
  small.forEach((item, index) => boxes.set(item.id, { x: (index % pairs) * (cell + gap), y: y + Math.floor(index / pairs) * (row + gap), width: cell, height: row }))
  const rows = Math.ceil(small.length / pairs)
  return { boxes, height: Math.max(0, y + rows * (row + gap) - gap), fits: true }
}
