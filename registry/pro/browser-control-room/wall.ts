// Where each browser hangs. One in front with the others in a strip below, or all of them in an even wall.

export type WallBox = { x: number; y: number; width: number; height: number }

const captioned = 26
const least = 104

/** All the same size, as large as they fit, with the block and its last row in the middle. */
export function hangWall(ids: string[], { width, height, gap, ratio }: { width: number; /** Leave it out to let the wall become as high as it needs. */ height?: number; gap: number; ratio: number }) {
  const boxes = new Map<string, WallBox>()
  const count = ids.length
  if (count === 0 || width <= 0) return { boxes, height: 0 }
  const most = Math.min(count, Math.max(1, Math.floor((width + gap) / (least + gap))))
  const cellOf = (columns: number) => {
    const wide = (width - gap * (columns - 1)) / columns
    if (height === undefined) return wide
    const rows = Math.ceil(count / columns)
    return Math.min(wide, ((height + gap) / rows - gap - captioned) / ratio)
  }
  let columns = height === undefined ? Math.max(1, Math.min(count, width < 640 ? 2 : Math.floor(width / 240))) : 1
  if (height !== undefined) for (let next = 2; next <= most; next++) if (cellOf(next) > cellOf(columns)) columns = next
  // More than fit at a size that can still be seen: the wall gets higher, and scrolls.
  const cell = Math.max(Math.min(least, width), cellOf(columns))
  if (cell > cellOf(columns)) columns = most
  const row = cell * ratio + captioned
  const rows = Math.ceil(count / columns)
  const total = rows * (row + gap) - gap
  const top = height === undefined ? 0 : Math.max(0, (height - total) / 2)
  ids.forEach((id, index) => {
    const y = Math.floor(index / columns)
    const inRow = y === rows - 1 ? count - y * columns : columns
    const left = (width - inRow * (cell + gap) + gap) / 2
    boxes.set(id, { x: left + (index % columns) * (cell + gap), y: top + y * (row + gap), width: cell, height: row })
  })
  return { boxes, height: top + total }
}

export type StageOptions = {
  width: number
  /** Leave it out on a phone, where the page scrolls. */
  height?: number
  gap: number
  /** Height of a screen divided by its width, for the others. */
  ratio: number
  /** The same for the one in front. */
  frontRatio: number
  /** Height of the line above a large screen. */
  bar: number
  /** Room for the floating bar between the front and the strip. */
  controls: number
}

/** One in front, up to two behind it at its sides, and the rest in a strip below. */
export function hangStage(front: string, sides: string[], rest: string[], { width, height, gap, ratio, frontRatio, bar, controls }: StageOptions) {
  const boxes = new Map<string, WallBox>()

  // The strip: one row while the pictures can still be told apart, and then more rows.
  const plan = (count: number) => {
    if (height === undefined) return { columns: Math.min(4, Math.max(1, count)), cell: (width - gap * 3) / 4, rows: Math.ceil(count / 4) }
    for (let rows = 1; ; rows++) {
      const columns = Math.ceil(count / rows)
      const cell = Math.min(rows === 1 ? 132 : 88, (width - gap * (columns - 1)) / Math.max(1, columns))
      if (cell >= 76 || columns <= 1 || rows >= 4) return { columns, cell, rows: count === 0 ? 0 : rows }
    }
  }
  const measure = (count: number) => {
    const strip = plan(count)
    const stripHeight = strip.rows * (strip.cell * ratio + gap)
    const free = height === undefined ? Infinity : Math.max(160, height - stripHeight - controls)
    const wide = Math.min(width, (free - bar) / frontRatio)
    return { ...strip, stripHeight, wide, side: (width - wide) / 2 }
  }

  let { columns, cell, rows, stripHeight, wide, side } = measure(rest.length)
  // Too little room beside the front: everyone goes to the strip.
  const hasSides = sides.length > 0 && side >= 170
  if (!hasSides && sides.length > 0) {
    rest = [...sides, ...rest]
    ;({ columns, cell, rows, stripHeight, wide, side } = measure(rest.length))
  }
  const high = wide * frontRatio + bar
  boxes.set(front, { x: side, y: 0, width: wide, height: high })

  /** How far the front covers the ones behind it. */
  const under = 28
  if (hasSides) {
    const sideWidth = Math.min(side + under, wide * 0.5)
    const sideHeight = sideWidth * ratio + bar
    sides.forEach((id, index) => boxes.set(id, { x: index === 0 ? side + wide - under : side + under - sideWidth, y: (high - sideHeight) / 2, width: sideWidth, height: sideHeight }))
  }

  // A tall room has height to spare: the strip grows into it, and stays close to the front.
  if (height !== undefined && rows > 0) {
    const spare = height - high - controls - stripHeight
    if (spare > 0) cell = Math.max(cell, Math.min(132, (width - gap * (columns - 1)) / columns, cell + spare / rows / ratio))
  }
  const top = height === undefined ? high + controls : Math.min(height - rows * (cell * ratio + gap), high + controls) + gap
  rest.forEach((id, index) => {
    const y = Math.floor(index / columns)
    const inRow = y === rows - 1 ? rest.length - y * columns : columns
    const left = height === undefined ? 0 : (width - inRow * (cell + gap) + gap) / 2
    boxes.set(id, { x: left + (index % columns) * (cell + gap), y: top + y * (cell * ratio + gap), width: cell, height: cell * ratio })
  })
  return { boxes, sides: hasSides ? sides : [], controlsAt: high, height: height ?? high + controls + stripHeight }
}
