// Compares two versions of a prompt or model, case by case. No React in here, so your server or build can use
// the same file, for example to stop a release that got worse.

export type Verdict = "right" | "wrong"

/** What one version did with one case. */
export type TestResult = {
  /** Leave it out while the test is still running. Use null if it could not be checked. */
  verdict?: Verdict | null
  /** Why it is right or wrong, or why it could not be checked. */
  note?: string
  /** Who or what decided, such as "Rule" or "AI check". */
  checkedBy?: string
  seconds?: number
  cost?: number
}

export type ComparedCase = { id: string; before: TestResult; after: TestResult }

/** What a person decided, by case id. This always wins over the automatic check. */
export type Grades = Record<string, { before?: Verdict; after?: Verdict }>

/**
 * worse: was right, now wrong. better: was wrong, now right. wrong and right: the same in both versions.
 * unchecked: at least one side could not be checked. waiting: still running.
 */
export type Outcome = "worse" | "unchecked" | "better" | "wrong" | "right" | "waiting"

export function verdictOf(item: ComparedCase, side: "before" | "after", grades: Grades = {}) {
  return grades[item.id]?.[side] ?? item[side].verdict
}

export function outcomeOf(item: ComparedCase, grades: Grades = {}): Outcome {
  const before = verdictOf(item, "before", grades)
  const after = verdictOf(item, "after", grades)
  if (before === undefined || after === undefined) return "waiting"
  // Anything other than a clear right or wrong counts as not checked.
  if (!isVerdict(before) || !isVerdict(after)) return "unchecked"
  if (before === after) return after
  return after === "right" ? "better" : "worse"
}

const isVerdict = (value: unknown): value is Verdict => value === "right" || value === "wrong"

/**
 * How likely a split at least this uneven is if both versions were equally good (exact McNemar test).
 * Only cases that changed say anything about which version is better.
 */
export function chanceOf(better: number, worse: number) {
  const changed = better + worse
  let logTerm = -changed * Math.LN2
  let sum = 0
  for (let i = 0; i <= Math.min(better, worse); i++) {
    sum += Math.exp(logTerm)
    logTerm += Math.log((changed - i) / (i + 1))
  }
  return Math.min(1, 2 * sum)
}

/** Below this, a difference is too large to put down to chance. */
const threshold = 0.05

export type Comparison = {
  counts: Record<Outcome, number>
  /** Cases where both versions were checked. Only these are compared. */
  compared: number
  rightBefore: number
  rightAfter: number
  /** "unclear" means the difference could be chance. "none" means there is nothing to compare yet. */
  winner: "before" | "after" | "unclear" | "none"
  /** False while cases that are not checked or still running could undo the result. */
  settled: boolean
}

export function compareVersions(cases: ComparedCase[], grades: Grades = {}): Comparison {
  const counts: Comparison["counts"] = { worse: 0, unchecked: 0, better: 0, wrong: 0, right: 0, waiting: 0 }
  // Open cases that could still turn out worse or better, given the side that is already known.
  let couldBeWorse = 0
  let couldBeBetter = 0

  for (const item of cases) {
    const outcome = outcomeOf(item, grades)
    counts[outcome]++
    if (outcome !== "unchecked" && outcome !== "waiting") continue
    const before = verdictOf(item, "before", grades)
    const after = verdictOf(item, "after", grades)
    if (before !== "wrong" && after !== "right") couldBeWorse++
    if (before !== "right" && after !== "wrong") couldBeBetter++
  }

  const { better, worse, right, wrong } = counts
  const compared = better + worse + right + wrong
  const clear = chanceOf(better, worse) < threshold
  const winner = compared === 0 ? "none" : !clear ? "unclear" : better > worse ? "after" : "before"
  const holds = (b: number, w: number) => chanceOf(b, w) < threshold && b > w

  return {
    counts,
    compared,
    rightBefore: right + worse,
    rightAfter: right + better,
    winner,
    settled:
      winner === "after"
        ? holds(better, worse + couldBeWorse)
        : winner === "before"
          ? holds(worse, better + couldBeBetter)
          : couldBeWorse + couldBeBetter === 0,
  }
}

/** Average per answer for both versions, from the cases that have a value on both sides. Null if there are none. */
export function averageOf(cases: ComparedCase[], key: "seconds" | "cost") {
  const pairs = cases.flatMap(({ before, after }) => {
    const pair = [before[key], after[key]]
    return pair.every((value) => Number.isFinite(value)) ? [pair as [number, number]] : []
  })
  if (pairs.length === 0) return null
  const mean = (side: 0 | 1) => pairs.reduce((sum, pair) => sum + pair[side], 0) / pairs.length
  return { before: mean(0), after: mean(1) }
}
