// Compares how sure an agent said it was with how often a person found it right. No React in here, so your server
// can decide with the same file what may skip review.

/** unsure: a person looked at it but could not tell. */
export type SureVerdict = "right" | "wrong" | "unsure"

export type SureCase = {
  id: string
  /** What it was about. */
  title: string
  /** What the agent decided. */
  answer: string
  /** How sure it said it was, from 0 to 1. Leave it out if it didn't say. */
  sure?: number
  /** What a person decided. Leave it out if nobody checked. Never fill in "right". */
  verdict?: SureVerdict
  /** What was right instead, or why it could not be judged. */
  note?: string
  /** Who checked it. */
  by?: string
}

/** The lowest sureness that skips review, such as 0.9. With null, nothing skips it. */
export type ReviewLine = number | null

/** Fewer checked cases than this say too little about a group. */
export const enoughChecked = 10

// Takes out noise such as 0.7 * 10 = 7.000000000000001 without rounding 0.9499 up to 0.95.
const tiny = 1e-9

/** Undefined for anything that is not from 0 to 1, such as 92 instead of 0.92. */
export const statedSureness = ({ sure }: Pick<SureCase, "sure">) =>
  typeof sure === "number" && sure >= 0 && sure <= 1 ? sure : undefined

/** True if this may skip review. A case without a usable sureness never does. */
export function skipsReview(sure: number | undefined, line: ReviewLine) {
  const stated = statedSureness({ sure })
  return stated !== undefined && line !== null && Number.isFinite(line) && stated >= line - tiny
}

export type Tally = {
  total: number
  right: number
  wrong: number
  /** Looked at, but nobody could tell. */
  unsure: number
  /** Nobody looked. */
  unchecked: number
  /** Right and wrong together. Only these count in a rate. */
  judged: number
  /** Share of right ones among those judged. Null if there are none. */
  rate: number | null
  /** Where the real share of right ones probably is. It goes from 0 to 1 if nothing was judged. */
  range: [low: number, high: number]
}

/** 95% range for a share, after Wilson. It also works for small numbers and for 0 out of 5. */
export function likelyRange(found: number, of: number): [low: number, high: number] {
  if (of <= 0) return [0, 1]
  const z = 1.96
  const share = found / of
  const middle = share + z ** 2 / (2 * of)
  const spread = z * Math.sqrt((share * (1 - share)) / of + z ** 2 / (4 * of ** 2))
  const size = 1 + z ** 2 / of
  return [found === 0 ? 0 : (middle - spread) / size, found === of ? 1 : (middle + spread) / size]
}

export function tally(cases: readonly SureCase[]): Tally {
  const count = (verdict: SureVerdict) => cases.filter((entry) => entry.verdict === verdict).length
  const right = count("right")
  const wrong = count("wrong")
  const unsure = count("unsure")
  const judged = right + wrong
  return {
    total: cases.length,
    right,
    wrong,
    unsure,
    unchecked: cases.length - judged - unsure,
    judged,
    rate: judged > 0 ? right / judged : null,
    range: likelyRange(right, judged),
  }
}

/**
 * over: right less often than it said. under: right more often than it said.
 * fits: what it said is inside the likely range. few: too few were checked to say.
 */
export type SureReading = "over" | "under" | "fits" | "few"

export type SureGroup = Tally & {
  /** Such as 0.8 and 0.9. The upper end belongs to the next group, except for 1. */
  from: number
  to: number
  /** How sure it said it was, on average, in the cases that were judged. Null if there are none. */
  said: number | null
  reading: SureReading
  cases: SureCase[]
}

/** Groups of ten points each, from `start` up to 100%. Empty groups are there too. */
export function groupBySureness(cases: readonly SureCase[], start = 0): SureGroup[] {
  const placeOf = (sure: number) => Math.min(9, Math.floor(sure * 10 + tiny))
  const first = placeOf(Math.min(start, ...cases.map(statedSureness).filter((sure) => sure !== undefined)))
  return Array.from({ length: 10 - first }, (_, index) => {
    const place = first + index
    const inside = cases.filter((entry) => {
      const sure = statedSureness(entry)
      return sure !== undefined && placeOf(sure) === place
    })
    const judged = inside.filter((entry) => entry.verdict === "right" || entry.verdict === "wrong")
    const counts = tally(inside)
    const said = judged.length > 0 ? judged.reduce((sum, entry) => sum + entry.sure!, 0) / judged.length : null
    const [low, high] = counts.range
    const reading = said === null || counts.judged < enoughChecked ? "few" : high < said ? "over" : low > said ? "under" : "fits"
    return { ...counts, from: place / 10, to: (place + 1) / 10, said, reading, cases: inside }
  })
}

/** The group that is furthest off, overconfident ones first. Undefined if no group is clearly off. */
export function furthestOff(groups: readonly SureGroup[]) {
  const gap = (group: SureGroup) => Math.abs(group.said! - group.rate!)
  const worst = (reading: SureReading) => groups.filter((group) => group.reading === reading).sort((a, b) => gap(b) - gap(a))[0]
  return worst("over") ?? worst("under")
}

export type LineEffect = {
  /** What would have skipped review. `wrong` in here is the number of known mistakes that slip through. */
  skipped: Tally
  /** What a person would still have checked. */
  reviewed: Tally
}

/** What a line would have meant for these cases. */
export function effectOf(cases: readonly SureCase[], line: ReviewLine): LineEffect {
  return {
    skipped: tally(cases.filter((entry) => skipsReview(entry.sure, line))),
    reviewed: tally(cases.filter((entry) => !skipsReview(entry.sure, line))),
  }
}
