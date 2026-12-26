// Finds which mistakes keep coming back. No React in here, so your server can use the same file,
// for example to warn someone when a mistake returns.

export type DateValue = string | number | Date

/** One thing a person fixed in the agent's work. */
export type Correction = {
  id: string
  /** When the person fixed it. */
  at: DateValue
  /**
   * When the agent did the work, if that was earlier. Without it, old work that is corrected after a fix
   * looks like the mistake came back.
   */
  workedAt?: DateValue
  /** Who fixed it. */
  person: string
  /** The piece of work it was in. Several corrections in the same run count once. */
  run: { id: string; title: string; href?: string }
  /** What was wrong, such as "Refund amount". */
  field: string
  /** What the agent wrote. Empty if something was missing. */
  before: string
  /** What the person made of it. Empty if they removed it. */
  after: string
  /** Why, in the person's words. */
  note?: string
  /** The kind of mistake. Null if it fits none of them. */
  mistakeId: string | null
  /** Who decided on the kind of mistake. Anything the agent sorted shows as not checked. */
  sortedBy: "agent" | "person"
}

/** What was done so that the agent stops making a mistake. */
export type MistakeFix = {
  /** What the agent was told to do instead. */
  text: string
  /** When the agent started to follow it. */
  at: DateValue
  /** How many runs a person has checked since then. Without it, nobody can tell if the fix works. */
  checkedSince?: number
}

export type Mistake = {
  id: string
  label: string
  fix?: MistakeFix
}

/**
 * back: happened again after the fix.
 * maybe-back: the same, but only the agent says it is this mistake.
 * repeats: happens again and again, and there is no fix.
 * untested: there is a fix, but nobody has checked any work since.
 * holding: there is a fix, work was checked, and the mistake was not seen again.
 * few: too few times to call it a pattern.
 */
export type MistakeState = "back" | "maybe-back" | "repeats" | "untested" | "holding" | "few"

export type MistakeSummary = {
  mistake: Mistake
  state: MistakeState
  /** Newest first. */
  corrections: Correction[]
  /** In how many runs it happened. */
  runs: number
  /** In how many runs it happened after the fix. */
  runsSinceFix: number
  /** How many corrections only the agent put here. */
  unchecked: number
}

const time = (value: DateValue) => new Date(value).getTime()

/** When the mistake was made, as far as known. */
export const mistakeTime = (correction: Correction) => time(correction.workedAt ?? correction.at)

export const isAfterFix = (correction: Correction, fix: MistakeFix | undefined) =>
  fix !== undefined && mistakeTime(correction) >= time(fix.at)

export const countRuns = (corrections: Correction[]) => new Set(corrections.map((correction) => correction.run.id)).size

/** The corrections made in a period, newest first. */
export function inPeriod(corrections: Correction[], from: DateValue, to: DateValue) {
  return corrections
    .filter((correction) => time(correction.at) >= time(from) && time(correction.at) <= time(to))
    .sort((a, b) => time(b.at) - time(a.at))
}

const order: MistakeState[] = ["back", "maybe-back", "repeats", "untested", "holding", "few"]

/** Sums up every mistake, with the ones that need a person first. Mistakes that never happened and have no fix are left out. */
export function summarizeMistakes(
  mistakes: Mistake[],
  corrections: Correction[],
  /** From how many runs a mistake without a fix counts as one that keeps coming back. */
  repeatsFrom = 3
): MistakeSummary[] {
  return mistakes
    .map((mistake): MistakeSummary => {
      const own = corrections
        .filter((correction) => correction.mistakeId === mistake.id)
        .sort((a, b) => time(b.at) - time(a.at))
      const since = own.filter((correction) => isAfterFix(correction, mistake.fix))
      const runs = countRuns(own)

      let state: MistakeState = "few"
      if (since.some((correction) => correction.sortedBy === "person")) state = "back"
      else if (since.length > 0) state = "maybe-back"
      else if (mistake.fix) state = (mistake.fix.checkedSince ?? 0) > 0 ? "holding" : "untested"
      else if (runs >= repeatsFrom) state = "repeats"

      return {
        mistake,
        state,
        corrections: own,
        runs,
        runsSinceFix: countRuns(since),
        unchecked: own.filter((correction) => correction.sortedBy === "agent").length,
      }
    })
    .filter((summary) => summary.runs > 0 || summary.mistake.fix)
    .sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state) || b.runs - a.runs)
}
