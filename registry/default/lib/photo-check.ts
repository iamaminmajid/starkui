/** A part of the photo. All numbers are fractions of the photo, from 0 to 1, measured from its top left corner. */
export type PhotoArea = { x: number; y: number; width: number; height: number }

/** Something the agent found. Every mark counts as not checked until a person has decided. */
export type PhotoMark = {
  id: string
  /** What it is, in a few words, such as "Crushed corner". */
  label: string
  /** Where it is. A mark without a usable area is kept, and the person is told that its place is unknown. */
  area?: PhotoArea
  /** What the agent saw there. */
  detail?: string
  /** Why the agent isn't sure. */
  doubt?: string
}

/** A part the agent looked at but could not make out. */
export type UnclearArea = {
  id: string
  area: PhotoArea
  reason: "dark" | "blurred"
  detail?: string
}

/** A part the agent says nothing about: it never looked there, or it could not make it out. */
export type HiddenArea = {
  id: string
  area: PhotoArea
  reason: UnclearArea["reason"] | "skipped"
  detail?: string
}

export type MarkDecision = {
  verdict: "confirmed" | "removed"
  /** Set when the person corrected the label. */
  label?: string
  /** Set when the person moved the mark. */
  area?: PhotoArea
}

/** What the person did. Start with `emptyReview` and store it as it is. */
export type PhotoReview = {
  /** Decisions about the agent's marks, by mark id. */
  marks: Record<string, MarkDecision>
  /** Marks the agent missed. */
  added: PhotoMark[]
  /** Ids of the hidden areas the person looked at. */
  looked: string[]
}

export const emptyReview: PhotoReview = { marks: {}, added: [], looked: [] }

export type MarkStatus = "unchecked" | "confirmed" | "corrected" | "removed" | "added"

export type PhotoFindings = {
  marks: PhotoMark[]
  /** Every part the agent looked at. The rest of the photo counts as not looked at. */
  looked: PhotoArea[]
  unclear?: UnclearArea[]
}

/** Narrower gaps come from rounding, not from a part that was left out. */
const sliver = 0.01

const round = (value: number) => Math.round(value * 1000) / 1000

/** False for a missing area, and for numbers that don't fit on a photo, such as pixels or percentages. */
export function isOnPhoto(area: PhotoArea | undefined): area is PhotoArea {
  if (!area) return false
  const { x, y, width, height } = area
  const edge = 1.001 // Models round, so an area may end a hair outside the photo.
  return x >= 0 && y >= 0 && width > 0 && height > 0 && x + width <= edge && y + height <= edge
}

const contains = (area: PhotoArea, x: number, y: number) =>
  x >= area.x && x <= area.x + area.width && y >= area.y && y <= area.y + area.height

/** The parts of the photo that none of the areas cover, as few rectangles that don't overlap. */
export function skippedAreas(looked: PhotoArea[]): PhotoArea[] {
  const areas = looked.filter(isOnPhoto)
  const edges = (of: (area: PhotoArea) => number[]) => {
    const sorted = [0, 1, ...areas.flatMap(of).map((edge) => Math.min(1, edge))].sort((a, b) => a - b)
    // Edges that almost touch count as the same edge, or rounding would leave thin stripes.
    const kept: number[] = []
    for (const edge of sorted) if (kept.length === 0 || edge - kept.at(-1)! >= sliver / 2) kept.push(edge)
    if (kept.at(-1) !== 1) kept[kept.length - 1] = 1
    return kept
  }
  const xs = edges((area) => [area.x, area.x + area.width])
  const ys = edges((area) => [area.y, area.y + area.height])

  const done: PhotoArea[] = []
  let growing: PhotoArea[] = []
  for (let row = 0; row < ys.length - 1; row++) {
    const top = ys[row]!
    const height = ys[row + 1]! - top
    const strips: PhotoArea[] = []
    for (let column = 0; column < xs.length - 1; column++) {
      const x = xs[column]!
      const width = xs[column + 1]! - x
      if (areas.some((area) => contains(area, x + width / 2, top + height / 2))) continue
      const last = strips.at(-1)
      if (last && last.x + last.width === x) last.width = xs[column + 1]! - last.x
      else strips.push({ x, y: top, width, height })
    }
    // A strip that is exactly below another one makes it taller.
    const next = strips.map((strip) => {
      const above = growing.find((area) => area.x === strip.x && area.width === strip.width)
      return above ? { ...above, height: top + height - above.y } : strip
    })
    done.push(...growing.filter((area) => !next.some((item) => item.x === area.x && item.y === area.y && item.width === area.width)))
    growing = next
  }
  return [...done, ...growing]
    .filter((area) => area.width >= sliver && area.height >= sliver)
    .map((area) => ({ x: round(area.x), y: round(area.y), width: round(area.width), height: round(area.height) }))
    .sort((a, b) => a.y - b.y || a.x - b.x)
}

/** Everything the agent can't say anything about. A skipped part gets its id from its place, so it is open again when that changes. */
export function hiddenAreas({ looked, unclear = [] }: Omit<PhotoFindings, "marks">): HiddenArea[] {
  return [
    ...unclear.filter((item) => isOnPhoto(item.area)),
    ...skippedAreas(looked).map((area) => ({
      id: `skipped:${area.x},${area.y},${area.width},${area.height}`,
      area,
      reason: "skipped" as const,
    })),
  ]
}

/** How much of the photo the agent looked at and could make out, from 0 to 1. */
export function coverage({ looked, unclear = [] }: Omit<PhotoFindings, "marks">): number {
  // The unclear parts are cut out of the looked-at ones, so a part is never counted twice.
  const skipped = skippedAreas(looked)
  const blocked = [...skipped, ...unclear.map((item) => item.area).filter(isOnPhoto)]
  return Math.max(0, skippedAreas(blocked).reduce((sum, area) => sum + area.width * area.height, 0))
}

/** The agent's own doubt, or a reason to doubt a mark because of where it is. */
export function doubtOf(mark: PhotoMark, hidden: HiddenArea[]): string | undefined {
  if (mark.doubt) return mark.doubt
  if (!isOnPhoto(mark.area)) return "The agent did not say where this is."
  const { x, y, width, height } = mark.area
  const around = hidden.find((item) => contains(item.area, x + width / 2, y + height / 2))
  if (!around) return undefined
  return around.reason === "skipped"
    ? "The agent marked this in a part it did not look at."
    : `This is in a part that is too ${around.reason} to make out.`
}

export function markStatus(mark: PhotoMark, review: PhotoReview): MarkStatus {
  if (review.added.some((item) => item.id === mark.id)) return "added"
  const decision = review.marks[mark.id]
  if (!decision) return "unchecked"
  if (decision.verdict === "removed") return "removed"
  return decision.label !== undefined || decision.area ? "corrected" : "confirmed"
}

/** The mark as it stands after the person's corrections. */
export function currentMark(mark: PhotoMark, review: PhotoReview): PhotoMark {
  const decision = review.marks[mark.id]
  return decision ? { ...mark, label: decision.label ?? mark.label, area: decision.area ?? mark.area } : mark
}

/** What still needs a person: ids of marks nobody decided about, and of hidden areas nobody looked at. */
export function openItems(findings: PhotoFindings, review: PhotoReview): string[] {
  return [
    ...findings.marks.filter((mark) => markStatus(mark, review) === "unchecked").map((mark) => mark.id),
    ...hiddenAreas(findings)
      .filter((item) => !review.looked.includes(item.id))
      .map((item) => item.id),
  ]
}

/** The marks to use: what a person confirmed, corrected or added. Marks nobody checked are left out. */
export function checkedMarks(marks: PhotoMark[], review: PhotoReview): PhotoMark[] {
  return [
    ...marks.filter((mark) => ["confirmed", "corrected"].includes(markStatus(mark, review))).map((mark) => currentMark(mark, review)),
    ...review.added,
  ]
}

export const smallest = 0.03

/** Keeps an area on the photo and big enough to see. */
export function fitArea({ x, y, width, height }: PhotoArea): PhotoArea {
  const w = Math.min(1, Math.max(smallest, width))
  const h = Math.min(1, Math.max(smallest, height))
  return { x: round(Math.min(1 - w, Math.max(0, x))), y: round(Math.min(1 - h, Math.max(0, y))), width: round(w), height: round(h) }
}

/** The area between two points, whichever way it was drawn. */
export function areaBetween(a: { x: number; y: number }, b: { x: number; y: number }): PhotoArea {
  const clamp = (value: number) => Math.min(1, Math.max(0, value))
  const left = clamp(Math.min(a.x, b.x))
  const top = clamp(Math.min(a.y, b.y))
  return fitArea({ x: left, y: top, width: clamp(Math.max(a.x, b.x)) - left, height: clamp(Math.max(a.y, b.y)) - top })
}
