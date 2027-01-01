// Decides where every piece goes. The agent only says what comes first and how big it is.
// The same pieces always give the same layout, and a pinned piece is never moved.

export type Size = { w: number; h: number }
export type Place = Size & { x: number; y: number }
export type Item = { id: string; size: Size; pin?: Place }

export const columns = 12

export const overlaps = (a: Place, b: Place) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const isFree = (place: Place, taken: Place[]) => !taken.some((other) => overlaps(place, other))

/** The first spot with enough room, read like a page. */
function firstFree(size: Size, taken: Place[], width: number): Place {
  for (let y = 0; ; y++) {
    for (let x = 0; x + size.w <= width; x++) {
      const place = { x, y, ...size }
      if (isFree(place, taken)) return place
    }
  }
}

/** Keeps a place inside the grid. */
export function inside(place: Place, width = columns): Place {
  const w = Math.min(width, Math.max(1, Math.round(place.w)))
  return { w, h: Math.max(1, Math.round(place.h)), x: Math.min(width - w, Math.max(0, Math.round(place.x))), y: Math.max(0, Math.round(place.y)) }
}

/** The free spot closest to where the person let go. */
export function closestFree(wish: Place, taken: Place[], width = columns): Place {
  const wanted = inside(wish, width)
  if (isFree(wanted, taken)) return wanted
  let best: Place | null = null
  let distance = Infinity
  const bottom = Math.max(wanted.y, ...taken.map((place) => place.y + place.h))
  for (let y = 0; y <= bottom; y++) {
    for (let x = 0; x + wanted.w <= width; x++) {
      const place = { ...wanted, x, y }
      const away = (x - wanted.x) ** 2 + (y - wanted.y) ** 2
      if (away < distance && isFree(place, taken)) [best, distance] = [place, away]
    }
  }
  return best ?? { ...wanted, y: bottom }
}

/** The next free spot in one direction, or null if there is none. */
export function nextFree(from: Place, dx: number, dy: number, taken: Place[], width = columns): Place | null {
  const bottom = Math.max(from.y + 1, ...taken.map((place) => place.y + place.h))
  for (let place = { ...from, x: from.x + dx, y: from.y + dy }; place.x >= 0 && place.y >= 0 && place.x + place.w <= width && place.y <= bottom; place = { ...place, x: place.x + dx, y: place.y + dy }) {
    if (isFree(place, taken)) return place
  }
  return null
}

/** Makes a wanted size smaller until it touches no pinned piece. */
export function fitSize(wish: Place, least: Size, taken: Place[], width = columns): Place {
  const place = { ...wish, w: Math.min(width - wish.x, Math.max(least.w, Math.round(wish.w))), h: Math.max(least.h, Math.round(wish.h)) }
  while (!isFree(place, taken)) {
    if (place.w > least.w && place.w - least.w >= place.h - least.h) place.w--
    else if (place.h > least.h) place.h--
    else break
  }
  return place
}

export const leadSize: Size = { w: columns, h: 7 }

/** The biggest size for the leading chart that still fits at the top, next to what is pinned there. */
export function sizeForLead(pins: Place[]): Size {
  for (let w = leadSize.w; w >= 6; w--) {
    for (let x = 0; x + w <= columns; x++) if (isFree({ x, y: 0, w, h: leadSize.h }, pins)) return { w, h: leadSize.h }
  }
  return leadSize
}

/** Pieces that aren't pinned flow around the pinned ones, and grow a little to close the holes. Without `grow` they keep their size, for as long as more pieces are coming. */
export function arrange(items: Item[], grow = true, width = columns): Map<string, Place> {
  const places = new Map<string, Place>()
  // Two pinned pieces can only overlap if the app stored them like that. The later one then moves aside.
  for (const { id, pin } of items) if (pin) places.set(id, closestFree(pin, [...places.values()], width))
  const loose = items.filter((item) => !item.pin)
  for (const { id, size } of loose) places.set(id, firstFree({ w: Math.min(width, Math.max(1, size.w)), h: Math.max(1, size.h) }, [...places.values()], width))
  if (!grow) return places

  const bottom = Math.max(0, ...[...places.values()].map((place) => place.y + place.h))
  const others = (id: string) => [...places].flatMap(([other, place]) => (other === id ? [] : [place]))
  for (const { id } of inOrder(loose, places)) {
    let place = places.get(id)!
    const taken = others(id)
    const free = (x: number, y: number, w: number, h: number) => isFree({ x, y, w, h }, taken)
    while (place.x + place.w < width && free(place.x + place.w, place.y, 1, place.h)) place = { ...place, w: place.w + 1 }
    for (let grown = 0; grown < 2 && place.y + place.h < bottom && free(place.x, place.y + place.h, place.w, 1); grown++) place = { ...place, h: place.h + 1 }
    places.set(id, place)
  }
  return places
}

/** The pieces as a person reads them: from the top, then from the left. */
export const inOrder = <T extends { id: string }>(items: T[], places: Map<string, Place>): T[] =>
  [...items].sort((a, b) => {
    const [p, q] = [places.get(a.id)!, places.get(b.id)!]
    return p.y - q.y || p.x - q.x
  })

/** For a narrow screen: the same reading order in two columns, with small pieces side by side. */
export function stack(items: Item[], places: Map<string, Place>, small: (id: string) => boolean): Map<string, Place> {
  const result = new Map<string, Place>()
  const order = inOrder(items, places)
  let y = 0
  for (let index = 0; index < order.length; index++) {
    const [item, next] = [order[index]!, order[index + 1]]
    const pair = next && small(item.id) && small(next.id)
    const h = Math.max(item.size.h, pair ? next.size.h : 0)
    result.set(item.id, { x: 0, y, w: pair ? 1 : 2, h })
    if (pair) {
      result.set(next.id, { x: 1, y, w: 1, h })
      index++
    }
    y += h
  }
  return result
}

export const heightOf = (places: Iterable<Place>) => Math.max(0, ...[...places].map((place) => place.y + place.h))
