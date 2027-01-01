// Works out where every step and every piece of work goes. Each piece of work is one line that runs through all its steps.
import { nextAt, reachable, START, stepAt, waysOf, type Flow, type Result, type Spot, type StepKind } from "@/registry/default/lib/flow-studio/flow"

export const cardWidth = 152
export const headHeight = 54
const pad = 10
const rowGap = 28
const labelRoom = 20
export const stub = 40

export type RiverWay = Spot & {
  key: string
  label?: string
  to: string | null
  count: number
  /** The middle of the bundle where it leaves the step. */
  x: number
  y: number
  labelY: number
  /** Where the button to add a step sits. */
  plus: { x: number; y: number }
  /** A thin line for a way that no work took. */
  line: string
}
export type RiverStep = { id: string; x: number; y: number; height: number; count: number; connected: boolean }
export type Strand = { id: string; path: string; route: string; end: { x: number; y: number }; stopped: boolean }
/** `lanes` are where lines pass without a step. */
export type River = { width: number; height: number; lanes: { x: number; y: number; width: number; height: number }[]; steps: RiverStep[]; ways: RiverWay[]; strands: Strand[] }

type Box = { key: string; stepId?: string; col: number; x: number; y: number; height: number; into: Map<string, number>; out: Map<string, number>; middle: number }
type Bundle = { ids: string[]; at: number }

export const wayKey = (spot: Spot) => `${spot.from}/${spot.way}`
const curve = (x1: number, y1: number, x2: number, y2: number) => {
  const half = (x1 + x2) / 2
  return `C${half} ${y1} ${half} ${y2} ${x2} ${y2}`
}

export function layoutRiver(flow: Flow, kinds: StepKind[], results: Result[], room: number, tall = 600): River {
  // Only depends on the screen and the amount of work, so the lines keep their distance while somebody edits.
  const pitch = Math.min(5.5, Math.max(0.75, tall / 3.3 / Math.max(1, results.length)))
  const connected = reachable(flow)

  // Every step goes one column after the last step that leads to it.
  const incoming = new Map<string, string[]>()
  for (const step of flow.steps) {
    for (const way of waysOf(kinds, step)) {
      const to = nextAt(flow, { from: step.id, way: way.id })
      if (to) incoming.set(to, [...(incoming.get(to) ?? []), step.id])
    }
  }
  const columns = new Map<string, number>()
  const columnOf = (id: string, path: string[] = []): number => {
    const known = columns.get(id)
    if (known !== undefined) return known
    const col = 1 + Math.max(0, ...(incoming.get(id) ?? []).filter((from) => !path.includes(from)).map((from) => columnOf(from, [...path, id])))
    columns.set(id, col)
    return col
  }
  flow.steps.forEach((step) => columnOf(step.id))
  const last = Math.max(0, ...columns.values())
  const gap = Math.min(120, Math.max(46, (room - stub - (last + 1) * cardWidth) / Math.max(1, last)))
  const xOf = (col: number) => col * (cardWidth + gap)

  // Which work took which way.
  const taken = new Map<string, Set<string>>()
  const reached = new Map<string, Set<string>>([[START, new Set(results.map((result) => result.item.id))]])
  const note = (map: Map<string, Set<string>>, key: string, id: string) => map.set(key, (map.get(key) ?? new Set()).add(id))
  for (const { item, after } of results) {
    note(taken, wayKey({ from: START, way: "next" }), item.id)
    for (const hop of after.hops) {
      note(reached, hop.stepId, item.id)
      note(taken, wayKey({ from: hop.stepId, way: hop.way ?? "" }), item.id)
    }
    if (after.end.type !== "done") note(reached, after.end.stepId, item.id)
  }

  const spots = (id: string) => (id === START ? [{ id: "next" }] : waysOf(kinds, stepAt(flow, id)!)).map((way) => ({ ...way, spot: { from: id, way: way.id } }))
  const colOf = (id: string) => (id === START ? 0 : columns.get(id)!)
  const boxes = new Map<string, Box>()
  const ways: RiverWay[] = []
  // A way that skips columns gets a free lane in each of them, so its lines never run behind a step.
  const arriving = new Map<string, Bundle[]>()
  const lanes: { key: string; col: number; ids: string[] }[] = []
  for (const id of [START, ...flow.steps.map((step) => step.id)]) {
    for (const { spot } of spots(id)) {
      const to = nextAt(flow, spot)
      if (!to) continue
      for (let col = colOf(id) + 1; col < colOf(to); col++) lanes.push({ key: `${wayKey(spot)}@${col}`, col, ids: [...(taken.get(wayKey(spot)) ?? [])] })
    }
  }

  for (let col = 0; col <= last; col++) {
    const entries = [
      ...(col === 0 ? [START] : flow.steps.filter((step) => columns.get(step.id) === col).map((step) => step.id)).map((id) => ({ key: id, stepId: id as string | undefined, ids: [...(reached.get(id) ?? [])] })),
      ...lanes.filter((lane) => lane.col === col).map((lane) => ({ key: lane.key, stepId: undefined, ids: lane.ids })),
    ].map((entry, index) => {
      const bundles = (arriving.get(entry.key) ?? []).sort((a, b) => a.at - b.at)
      const order = bundles.length ? bundles.flatMap((bundle) => bundle.ids) : entry.ids
      const out = entry.stepId
        ? spots(entry.stepId).map((way) => {
            const own = taken.get(wayKey(way.spot))
            const ids = order.filter((id) => own?.has(id))
            return { way, ids, height: Math.max(10, ids.length * pitch) + (way.label ? labelRoom : 0) }
          })
        : []
      const flowHeight = order.length * pitch
      const inner = Math.max(entry.stepId ? 14 : 8, flowHeight, out.reduce((sum, one) => sum + one.height, 0))
      const height = entry.stepId ? headHeight + pad * 2 + inner : inner
      const weight = bundles.reduce((sum, bundle) => sum + bundle.ids.length + 0.5, 0)
      const middle = weight ? bundles.reduce((sum, bundle) => sum + bundle.at * (bundle.ids.length + 0.5), 0) / weight : 100000 + index
      const offset = entry.stepId ? headHeight + pad + inner / 2 : inner / 2
      return { ...entry, order, out, inner, height, offset, wish: middle }
    })

    entries.sort((a, b) => a.wish - b.wish)
    const loose = entries.filter((entry) => entry.wish >= 100000)
    const tied = entries.filter((entry) => entry.wish < 100000)
    let floor = -Infinity
    const tops = tied.map((entry) => {
      const top = Math.max(entry.wish - entry.offset, floor)
      floor = top + entry.height + rowGap
      return top
    })
    const shift = tied.length ? tied.reduce((sum, entry, index) => sum + tops[index]! - (entry.wish - entry.offset), 0) / tied.length : 0
    const placed = tied.map((entry, index) => ({ entry, top: tops[index]! - shift }))
    // Steps that nothing leads to wait below everything else.
    let below = Math.max(0, ...[...boxes.values()].map((box) => box.y + box.height + rowGap), ...placed.map(({ entry, top }) => top + entry.height + rowGap))
    for (const entry of loose) {
      placed.push({ entry, top: col === 0 ? 0 : below })
      below += entry.height + rowGap
    }

    for (const { entry, top } of placed) {
      const x = xOf(col)
      const innerTop = entry.stepId ? top + headHeight + pad : top
      const middle = innerTop + entry.inner / 2
      const slots = (ids: string[], start: number) => new Map(ids.map((id, index) => [id, start + (index + 0.5) * pitch] as const))
      const into = slots(entry.order, middle - (entry.order.length * pitch) / 2)
      const box: Box = { key: entry.key, stepId: entry.stepId, col, x, y: top, height: entry.height, into, out: new Map(into), middle }
      boxes.set(entry.key, box)
      const send = (key: string, bundle: Bundle) => arriving.set(key, [...(arriving.get(key) ?? []), bundle])

      if (!entry.stepId) {
        const [spotKey, at] = [entry.key.slice(0, entry.key.lastIndexOf("@")), Number(entry.key.slice(entry.key.lastIndexOf("@") + 1))]
        const lane = `${spotKey}@${at + 1}`
        const way = ways.find((one) => one.key === spotKey)!
        send(lanes.some((one) => one.key === lane) ? lane : way.to!, { ids: entry.order, at: middle })
        continue
      }
      let y = innerTop + (entry.inner - entry.out.reduce((sum, one) => sum + one.height, 0)) / 2
      for (const { way, ids, height } of entry.out) {
        const label = way.label ? labelRoom : 0
        const centre = y + label + (height - label) / 2
        for (const [id, slot] of slots(ids, centre - (ids.length * pitch) / 2)) box.out.set(id, slot)
        const key = wayKey(way.spot)
        const to = nextAt(flow, way.spot)
        ways.push({ ...way.spot, key, label: way.label, to, count: ids.length, x: x + cardWidth, y: centre, labelY: y, plus: { x: 0, y: 0 }, line: "" })
        if (to) send(lanes.some((lane) => lane.key === `${key}@${col + 1}`) ? `${key}@${col + 1}` : to, { ids, at: centre })
        y += height
      }
    }
  }

  const top = Math.min(0, ...[...boxes.values()].map((box) => box.y))
  const bottom = Math.max(0, ...[...boxes.values()].map((box) => box.y + box.height))
  const down = -top
  const chain = (spot: Spot): Box[] => {
    const to = nextAt(flow, spot)
    if (!to) return []
    const between = lanes.filter((lane) => lane.key.slice(0, lane.key.lastIndexOf("@")) === wayKey(spot)).map((lane) => boxes.get(lane.key)!)
    return [...between, boxes.get(to)!]
  }

  for (const way of ways) {
    const links = chain(way)
    const first = links[0]
    way.y += down
    way.labelY += down
    way.plus = first ? { x: way.x + gap / 2, y: (way.y + (first.stepId ? middleOf(first, way) : first.middle) + down) / 2 } : { x: way.x + stub - 8, y: way.y }
    let from = { x: way.x, y: way.y }
    way.line = `M${from.x} ${from.y}`
    for (const box of links) {
      const y = box.middle + down
      way.line += curve(from.x, from.y, box.x, y)
      if (!box.stepId) way.line += `L${box.x + cardWidth} ${y}`
      from = { x: box.x + cardWidth, y }
    }
    if (!first) way.line += `h${stub - 18}`
  }
  /** Where this bundle arrives, not the middle of everything that arrives. */
  function middleOf(box: Box, way: RiverWay) {
    const slots = [...(taken.get(way.key) ?? [])].map((id) => box.into.get(id)).filter((y) => y !== undefined)
    return slots.length ? slots.reduce((sum, y) => sum + y, 0) / slots.length : box.middle
  }

  const strands = results.map(({ item, after }): Strand => {
    const start = boxes.get(START)!
    const out = start.out.get(item.id)! + down
    let path = `M${start.x} ${start.into.get(item.id)! + down}${curve(start.x, start.into.get(item.id)! + down, start.x + cardWidth, out)}`
    let at = { x: start.x + cardWidth, y: out }
    const go = (spot: Spot) => {
      const links = chain(spot)
      for (const box of links) {
        const y = (box.into.get(item.id) ?? box.middle) + down
        path += curve(at.x, at.y, box.x, y)
        at = { x: box.x, y }
        if (!box.stepId) {
          path += `H${box.x + cardWidth}`
          at.x = box.x + cardWidth
        }
      }
      return links.length > 0
    }
    let more = go({ from: START, way: "next" })
    for (const hop of after.hops) {
      const box = boxes.get(hop.stepId)!
      const y = box.out.get(item.id)! + down
      path += curve(at.x, at.y, box.x + cardWidth, y)
      at = { x: box.x + cardWidth, y }
      more = go({ from: hop.stepId, way: hop.way ?? "" })
    }
    const stopped = after.end.type !== "done"
    if (stopped) {
      at = { x: at.x + cardWidth * 0.3, y: at.y }
      path += `H${at.x}`
    } else if (!more && (after.hops.length === 0 || waysOf(kinds, stepAt(flow, after.hops.at(-1)!.stepId)!).length)) {
      at = { x: at.x + stub - 18, y: at.y }
      path += `H${at.x}`
    }
    return { id: item.id, path, route: after.hops.map((hop) => `${hop.stepId}/${hop.way ?? ""}`).join(">") + after.end.type, end: at, stopped }
  })

  return {
    width: xOf(last) + cardWidth + stub,
    height: bottom - top,
    lanes: [...boxes.values()].flatMap((box) => (box.stepId ? [] : [{ x: box.x, y: box.y + down, width: cardWidth, height: box.height }])),
    steps: [...boxes.values()].flatMap((box) => (box.stepId ? [{ id: box.stepId, x: box.x, y: box.y + down, height: box.height, count: box.into.size, connected: box.stepId === START || connected.has(box.stepId) }] : [])),
    ways,
    strands,
  }
}
