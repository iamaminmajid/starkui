/** Places people and agents. A branch is a person with their agents, or the agents without a person. */
export type OrgBranch = { id: string; parent?: string; agents: string[] }

export type Box = { x: number; y: number; width: number; height: number }

export type OrgLayout = {
  /** "tree" goes from top to bottom. "outline" is for when that doesn't fit, such as on a phone. */
  mode: "tree" | "outline"
  width: number
  height: number
  /** Branches that show names. The others show only what each agent does. */
  open: Set<string>
  people: Map<string, Box>
  agents: Map<string, Box>
  /** The button that shows or hides the names of a branch. */
  folds: Map<string, Box>
  /** Everything that belongs to a branch, for dropping an agent on it. */
  areas: Map<string, Box>
  /** From a person up to the one above them. */
  reports: Map<string, string>
  /** From an agent up to its person. In a folded branch, agents share one line, under the id of the branch. */
  owned: Map<string, string>
}

export const AVATAR = 40
export const TILE = 22

const FOLDED = 100
const OPEN = 162
const WIDEST = 216
const PERSON = 78
const GAP = 58
const ROW = 42
const STEP = 28
const FOLD = 24
const INDENT = 30
const GUTTER = 16

const round = (value: number) => Math.round(value * 10) / 10

/** Down, across and down again. Always the same commands, so a browser can animate from one to the other. */
function elbow(x1: number, y1: number, middle: number, x2: number, y2: number) {
  const side = Math.sign(x2 - x1)
  const r = Math.min(8, Math.abs(x2 - x1) / 2, Math.abs(middle - y1), Math.abs(y2 - middle))
  const down = Math.sign(y2 - y1) || 1
  return `M${round(x1)} ${round(y1)}V${round(middle - r * down)}Q${round(x1)} ${round(middle)} ${round(x1 + r * side)} ${round(middle)}H${round(x2 - r * side)}Q${round(x2)} ${round(middle)} ${round(x2)} ${round(middle + r * down)}V${round(y2)}`
}

/** From the left edge of something, to the line on its left and up. */
function hook(x: number, y: number, spine: number, top: number, end: number, endTop: number) {
  const r = Math.min(7, x - spine)
  const back = Math.min(7, Math.abs(end - spine) / 2, Math.max(0, top - endTop))
  const side = Math.sign(end - spine)
  return `M${round(x)} ${round(y)}H${round(spine + r)}Q${round(spine)} ${round(y)} ${round(spine)} ${round(y - r)}V${round(top + back)}Q${round(spine)} ${round(top)} ${round(spine + back * side)} ${round(top)}H${round(end - back * side)}Q${round(end)} ${round(top)} ${round(end)} ${round(top - back)}V${round(endTop)}`
}

type Node = OrgBranch & { depth: number; children: Node[] }

/** A person above someone who is missing, or people who are above each other, never hide anyone. */
export function toTree(branches: OrgBranch[]): Node[] {
  const nodes = new Map(branches.map((branch) => [branch.id, { ...branch, depth: 0, children: [] as Node[] }]))
  const above = (node: Node) => (node.parent === undefined ? undefined : nodes.get(node.parent))
  const inCircle = (node: Node) => {
    const seen = new Set<string>()
    for (let next = above(node); next && !seen.has(next.id); next = above(next)) {
      if (next === node) return true
      seen.add(next.id)
    }
    return false
  }
  const roots: Node[] = []
  for (const node of nodes.values()) {
    const parent = inCircle(node) ? undefined : above(node)
    if (parent) parent.children.push(node)
    else roots.push(node)
  }
  const setDepth = (node: Node, depth: number) => {
    node.depth = depth
    node.children.forEach((child) => setDepth(child, depth + 1))
  }
  roots.forEach((root) => setDepth(root, 0))
  return roots
}

const flatten = (nodes: Node[]): Node[] => nodes.flatMap((node) => [node, ...flatten(node.children)])

/** Everyone in reading order: a person, their agents, then the people below them. */
export const readingOrder = (branches: OrgBranch[]) => flatten(toTree(branches))

/** A person with people below them needs a column of their own for their agents. */
const needsColumn = (node: Node) => node.children.length === 0 || node.agents.length > 0

export const fitsTree = (branches: OrgBranch[], width: number) =>
  readingOrder(branches).filter(needsColumn).length * FOLDED <= width

/** `wanted` holds the branches that should show names, most important first. A tree opens as many as fit. */
export function layoutOrg(branches: OrgBranch[], width: number, wanted: string[]): OrgLayout {
  return fitsTree(branches, width) ? layoutTree(toTree(branches), width, wanted) : layoutOutline(readingOrder(branches), width, wanted)
}

function empty(mode: OrgLayout["mode"], width: number, open: Set<string>): OrgLayout {
  return { mode, width, height: 0, open, people: new Map(), agents: new Map(), folds: new Map(), areas: new Map(), reports: new Map(), owned: new Map() }
}

function layoutTree(roots: Node[], width: number, wanted: string[]): OrgLayout {
  const nodes = flatten(roots)
  const columns = nodes.filter(needsColumn)
  const room = width - columns.length * FOLDED
  const withAgents = new Set(columns.filter((node) => node.agents.length > 0).map((node) => node.id))
  const open = new Set([...new Set(wanted)].filter((id) => withAgents.has(id)).slice(0, Math.floor(room / (OPEN - FOLDED))))
  const layout = empty("tree", width, open)
  const openWidth = open.size === 0 ? 0 : Math.min(WIDEST, OPEN + (room - open.size * (OPEN - FOLDED)) / open.size)
  const columnWidth = (node: Node) => (open.has(node.id) ? openWidth : FOLDED)

  const deepest = Math.max(0, ...nodes.map((node) => node.depth))
  const total = columns.reduce((sum, node) => sum + columnWidth(node), 0)
  const topOf = (depth: number) => 4 + depth * (PERSON + GAP)
  let left = (width - total) / 2
  let bottom = 0

  const placeAgents = (node: Node, x: number, top: number, from: { x: number; y: number } | null) => {
    const size = columnWidth(node)
    const center = x + size / 2
    layout.folds.set(node.id, { x: center - 44, y: top, width: 88, height: FOLD })
    const under = top + FOLD
    if (open.has(node.id)) {
      const spine = x + 10
      node.agents.forEach((id, index) => {
        const box = { x: x + 23, y: under + 14 + index * ROW, width: size - 27, height: ROW - 4 }
        layout.agents.set(id, box)
        layout.owned.set(id, hook(box.x, box.y + box.height / 2, spine, under + 6, center, under))
      })
      bottom = Math.max(bottom, under + 14 + node.agents.length * ROW)
    } else {
      node.agents.forEach((id, index) => {
        const row = Math.floor(index / 3)
        const inRow = Math.min(3, node.agents.length - row * 3)
        layout.agents.set(id, { x: center - (inRow * STEP) / 2 + (index % 3) * STEP + 3, y: under + 10 + row * STEP, width: TILE, height: TILE })
      })
      layout.owned.set(node.id, elbow(center, under + 9, under + 5, center, under))
      bottom = Math.max(bottom, under + 10 + Math.ceil(node.agents.length / 3) * STEP)
    }
    if (from) layout.reports.set(`${node.id}/agents`, elbow(center, top, top - 26, from.x, from.y))
  }

  const place = (node: Node, depth: number): number => {
    const top = topOf(depth)
    const start = left
    bottom = Math.max(bottom, top + PERSON)
    if (node.children.length === 0) {
      const size = columnWidth(node)
      left += size
      layout.people.set(node.id, { x: start, y: top, width: size, height: PERSON })
      layout.areas.set(node.id, { x: start, y: top, width: size, height: 0 })
      if (node.agents.length > 0) placeAgents(node, start, top + PERSON + 2, null)
      return start + size / 2
    }
    const ownColumn = node.agents.length > 0 ? left : null
    if (ownColumn !== null) left += columnWidth(node)
    const centers = node.children.map((child) => place(child, depth + 1))
    const outer = ownColumn === null ? centers : [ownColumn + columnWidth(node) / 2, ...centers]
    const center = (Math.min(...outer) + Math.max(...outer)) / 2
    layout.people.set(node.id, { x: center - 70, y: top, width: 140, height: PERSON })
    const from = { x: center, y: top + PERSON }
    node.children.forEach((child, index) => {
      const childTop = topOf(depth + 1)
      layout.reports.set(child.id, elbow(centers[index]!, childTop - 4, childTop - 26, from.x, from.y))
    })
    if (ownColumn !== null) placeAgents(node, ownColumn, topOf(depth + 1), from)
    layout.areas.set(node.id, { x: center - 70, y: top, width: 140, height: PERSON })
    return center
  }

  // Single people at the top stand next to the others, not next to whoever is above those.
  for (const root of roots) place(root, root.children.length === 0 ? Math.min(1, deepest) : 0)

  layout.height = bottom + 4
  for (const node of nodes) {
    const area = layout.areas.get(node.id)!
    if (area.height === 0) area.height = layout.height - area.y
  }
  return layout
}

function layoutOutline(nodes: Node[], width: number, wanted: string[]): OrgLayout {
  const open = new Set(wanted.filter((id) => nodes.some((node) => node.id === id && node.agents.length > 0)))
  const layout = empty("outline", width, open)
  let y = 4
  for (const node of nodes) {
    const x = GUTTER + Math.min(node.depth, 4) * INDENT
    const top = y
    const center = x + AVATAR / 2
    const hasAgents = node.agents.length > 0
    layout.people.set(node.id, { x, y, width: width - x - (hasAgents ? 92 : 0), height: AVATAR + 4 })
    if (hasAgents) layout.folds.set(node.id, { x: width - 88, y: y + 10, width: 88, height: FOLD })
    const parent = node.parent === undefined || node.depth === 0 ? undefined : layout.people.get(node.parent)
    if (parent) {
      const spine = parent.x + AVATAR / 2
      const end = parent.y + AVATAR + 4
      layout.reports.set(node.id, hook(x - 3, y + AVATAR / 2, spine, end, spine, end))
    }
    y += AVATAR + 8
    if (open.has(node.id)) {
      node.agents.forEach((id, index) => {
        const box = { x: x + INDENT + 6, y: y + index * ROW, width: width - x - INDENT - 6, height: ROW - 4 }
        layout.agents.set(id, box)
        layout.owned.set(id, hook(box.x, box.y + box.height / 2, center, top + AVATAR + 4, center, top + AVATAR + 4))
      })
      y += node.agents.length * ROW
    } else if (hasAgents) {
      const from = x + AVATAR + 10
      const inRow = Math.max(1, Math.floor((width - from) / STEP))
      node.agents.forEach((id, index) => {
        layout.agents.set(id, { x: from + (index % inRow) * STEP, y: y + Math.floor(index / inRow) * STEP, width: TILE, height: TILE })
      })
      layout.owned.set(node.id, hook(from - 3, y + TILE / 2, center, top + AVATAR + 4, center, top + AVATAR + 4))
      y += Math.ceil(node.agents.length / inRow) * STEP
    }
    layout.areas.set(node.id, { x: 0, y: top - 4, width, height: y - top + 6 })
    y += 14
  }
  layout.height = y
  return layout
}

/** From someone who is away to whoever answers for them. */
export function coverLine(layout: OrgLayout, from: string, to: string): string | null {
  const [a, b] = [layout.people.get(from), layout.people.get(to)]
  if (!a || !b) return null
  if (layout.mode === "outline") {
    const [ay, by] = [a.y + AVATAR / 2, b.y + AVATAR / 2]
    const side = Math.min(a.x, b.x) - 14
    return `M${a.x - 3} ${ay}C${side} ${ay} ${side} ${ay} ${side} ${(ay + by) / 2}C${side} ${by} ${side} ${by} ${b.x - 3} ${by}`
  }
  const [ax, bx] = [a.x + a.width / 2, b.x + b.width / 2]
  const side = Math.sign(bx - ax) || 1
  if (a.y === b.y) {
    const [start, end] = [ax + side * 15, bx - side * 15]
    return `M${round(start)} ${a.y + 3}C${round(start + side * 8)} ${a.y - 24} ${round(end - side * 8)} ${a.y - 24} ${round(end)} ${b.y + 3}`
  }
  // Leaves at the side and lands at the side, so it stays apart from the lines between people.
  const [start, end] = [ax + side * 24, bx - side * 24]
  const reach = Math.max(30, Math.abs(end - start) / 2)
  return `M${round(start)} ${a.y + 16}C${round(start + side * 24)} ${a.y - 30} ${round(end - side * reach)} ${b.y + 20} ${round(end)} ${b.y + 20}`
}
