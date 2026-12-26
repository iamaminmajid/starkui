// Works out an error rate from a random sample. No React in here, so your server can pick the sample and
// check the result with the same file.

/** unsure: a person looked at it but could not tell. */
export type SpotVerdict = "right" | "wrong" | "unsure"

export type SpotCheck = { verdict: SpotVerdict; /** What is wrong, or why it could not be judged. */ note?: string }

/** What a person decided, by item id. An item without an entry has not been checked yet. */
export type SpotChecks = Record<string, SpotCheck>

/**
 * Picks items at random, each with the same chance. The same seed and the same list always give the same sample,
 * so someone else can pick it again and see that nobody chose the easy ones. Make the seed on your server.
 */
export function pickSample<T>(all: readonly T[], size: number, seed: string): T[] {
  const random = randomFrom(seed)
  const items = [...all]
  const count = Math.max(0, Math.min(Math.floor(size) || 0, items.length))
  for (let i = 0; i < count; i++) {
    const j = i + Math.floor(random() * (items.length - i))
    ;[items[i], items[j]] = [items[j]!, items[i]!]
  }
  return items.slice(0, count)
}

/** Numbers from 0 to 1 that only depend on the seed (sfc32, started from a hash of the text). */
function randomFrom(seed: string) {
  const state = [0x9e3779b9, 0x243f6a88, 0xb7e15162, 1]
  for (let i = 0; i < seed.length; i++) {
    for (let k = 0; k < 3; k++) state[k] = Math.imul(state[k]! ^ seed.charCodeAt(i), 0x01000193 + k * 2)
  }
  let [a, b, c, d] = state as [number, number, number, number]
  const next = () => {
    const sum = (a + b + d) | 0
    d = (d + 1) | 0
    a = b ^ (b >>> 9)
    b = (c + (c << 3)) | 0
    c = ((c << 21) | (c >>> 11)) + sum
    c |= 0
    return (sum >>> 0) / 2 ** 32
  }
  // The first numbers still look like the seed.
  for (let i = 0; i < 20; i++) next()
  return next
}

/** Log of n × (n - 1) × … × 1. Exact for small numbers, then Stirling's formula, so millions of items stay fast. */
function logFactorial(n: number) {
  if (n > 200) return n * Math.log(n) - n + Math.log(2 * Math.PI * n) / 2 + 1 / (12 * n) - 1 / (360 * n ** 3)
  let sum = 0
  for (let i = 2; i <= n; i++) sum += Math.log(i)
  return sum
}

/** Log of how many ways there are to take `take` out of `from`. */
const logWays = (from: number, take: number) => logFactorial(from) - logFactorial(take) - logFactorial(from - take)

/** Chance of finding at most `found` wrong ones in the sample if `wrong` of all items are wrong. */
function chanceOfAtMost(found: number, total: number, wrong: number, size: number) {
  const first = Math.max(0, size - (total - wrong))
  if (found < first) return 0
  let log = logWays(wrong, first) + logWays(total - wrong, size - first) - logWays(total, size)
  let sum = 0
  for (let i = first; i <= Math.min(found, wrong, size); i++) {
    sum += Math.exp(log)
    log += Math.log(((wrong - i) * (size - i)) / ((i + 1) * (total - wrong - size + i + 1)))
  }
  return Math.min(1, sum)
}

/** The smallest whole number from `low` to `high` that passes. Everything above it has to pass too. */
function firstThat(low: number, high: number, passes: (value: number) => boolean) {
  while (low < high) {
    const middle = Math.floor((low + high) / 2)
    if (passes(middle)) high = middle
    else low = middle + 1
  }
  return low
}

/** Chance of being wrong on each side. Both sides together leave 95%. */
const miss = 0.025

const fewest = (found: number, total: number, size: number) =>
  firstThat(found, total - size + found, (wrong) => 1 - chanceOfAtMost(found - 1, total, wrong, size) > miss)

const most = (found: number, total: number, size: number) =>
  // One before the first number that would make a sample this good too unlikely.
  firstThat(found, total - size + found + 1, (wrong) => wrong > total - size + found || chanceOfAtMost(found, total, wrong, size) <= miss) - 1

export type SpotCheckResult = {
  /** How many are in the sample, and in everything it was picked from. */
  size: number
  total: number
  right: number
  wrong: number
  unsure: number
  /** Not checked yet. */
  open: number
  /** Share of wrong ones among those judged right or wrong. Null if there are none. */
  rate: number | null
  /**
   * How many of all items are wrong, with 95% confidence. Items that are open or unsure count as right for `fewest`
   * and as wrong for `most`, so the range never depends on which ones were skipped.
   */
  fewest: number
  most: number
  /** What `most` would be if every open and unsure item turned out right. */
  mostIfRight: number
  /** Compared with the limit. Undefined without one. */
  verdict?: "below" | "above" | "unclear"
}

/** `ids` is the whole sample. `limit` is the highest error rate you accept, such as 0.1. */
export function spotCheckResult(ids: readonly string[], total: number, checks: SpotChecks = {}, limit?: number): SpotCheckResult {
  const size = ids.length
  const all = Math.max(size, Math.floor(total) || 0)
  const count = (verdict: SpotVerdict) => ids.filter((id) => checks[id]?.verdict === verdict).length
  const right = count("right")
  const wrong = count("wrong")
  const unsure = count("unsure")
  const judged = right + wrong
  const low = fewest(wrong, all, size)
  const high = most(size - right, all, size)

  return {
    size,
    total: all,
    right,
    wrong,
    unsure,
    open: size - judged - unsure,
    rate: judged > 0 ? wrong / judged : null,
    fewest: low,
    most: high,
    mostIfRight: most(wrong, all, size),
    verdict:
      limit === undefined ? undefined : size === 0 ? "unclear" : high / all < limit ? "below" : low / all > limit ? "above" : "unclear",
  }
}

/**
 * About how many to check to know on which side of the limit you are, if `rate` of them turn out wrong.
 * Null if no sample can tell, because the rate is the limit.
 */
export function sampleSizeFor(total: number, limit: number, rate = 0): number | null {
  if (total < 1 || rate === limit) return null
  const tells = (size: number) => {
    if (size >= total) return true
    const found = rate < limit ? Math.ceil(rate * size) : Math.floor(rate * size)
    return rate < limit ? most(found, total, size) / total < limit : fewest(found, total, size) / total > limit
  }
  let size = 1
  while (!tells(size)) size *= 2
  return firstThat(Math.floor(size / 2) + 1, Math.min(size, total), tells)
}
