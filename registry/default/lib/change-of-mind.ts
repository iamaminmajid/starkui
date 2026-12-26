// The rules for following one agent's view of one question. No React in here, so your server can use the same file.
// How sure an agent says it is comes from the agent itself. It is kept as a word, never as a number, because nobody measured it.

export type MindAnswer = {
  id: string
  /** The answer in a few words, such as "Packed badly". */
  text: string
}

/** What the agent said about itself. */
export type Sureness = "leaning" | "fairly" | "sure"

export type MindEvidence = {
  sourceId: string
  /** Id of the answer this passage speaks for. Leave it out if that isn't clear. */
  pointsTo?: string
}

/** The agent's view after it read something, or after somebody said something. */
export type MindMoment = {
  id: string
  /** When, such as "After 40s". */
  at?: string
  /** Null when it has no answer. */
  answerId: string | null
  /** Leave it out if the agent didn't say. */
  sureness?: Sureness
  /** What it read right before this. Leave it empty if there was nothing. Don't fill it in with a guess. */
  evidence?: MindEvidence[]
  /** The agent's own explanation. */
  reason?: string
  /** What a person wrote right before this, if anything. */
  said?: string
}

/** What the rules need to know about a source. */
export type MindSource = {
  id: string
  /** Set to false when the agent could not check it. */
  checked?: boolean
  /** Id of the source this one only repeats, such as an email that quotes a report. */
  basedOn?: string
}

export type MindShift =
  | "start"
  /** It had no answer before. */
  | "found"
  | "surer"
  | "less-sure"
  /** Another answer. */
  | "changed"
  /** It gave its answer up. */
  | "lost"
  | "same"

export type MindSupport =
  /** Something new that was checked, and that fits the shift. */
  | "checked"
  /** It only used what it had read before. */
  | "repeated"
  /** What it read speaks for something else. */
  | "against"
  /** It names a source that nobody could check. */
  | "unchecked"
  /** It read nothing before this. */
  | "none"

export type MindStep = {
  moment: MindMoment
  /** Undefined when it has no answer. */
  answer?: MindAnswer
  /** 0 is no answer, 3 is sure. For drawing and comparing only. Don't show it to people. */
  level: 0 | 1 | 2 | 3
  shift: MindShift
  /** What is behind this moment. */
  support: MindSupport
  /** What the view rests on from here. A moment that changes nothing keeps what was there before. */
  standing: MindSupport | "guess"
}

const levels = { leaning: 1, fairly: 2, sure: 3 } as const

/** Follows copies back to the original. A copy of something unchecked is unchecked too, and so is an unknown source. */
export function originalOf(id: string, sources: MindSource[]) {
  const seen = new Set<string>()
  let checked = true
  let current = id
  while (!seen.has(current)) {
    seen.add(current)
    const source = sources.find((entry) => entry.id === current)
    if (!source || source.checked === false) checked = false
    if (source?.basedOn === undefined) return { id: current, checked }
    current = source.basedOn
  }
  // Sources that only repeat each other have no original. The same one is named every time.
  return { id: [...seen].sort()[0]!, checked }
}

function shiftOf(before: MindStep | undefined, answer: MindAnswer | undefined, level: number): MindShift {
  if (!before) return "start"
  if (!answer) return before.answer ? "lost" : "same"
  if (!before.answer) return "found"
  if (before.answer.id !== answer.id) return "changed"
  return level === before.level ? "same" : level > before.level ? "surer" : "less-sure"
}

/** Works out what every moment did to the view, and whether anything the agent read explains it. */
export function readMind(moments: MindMoment[], answers: MindAnswer[], sources: MindSource[]): MindStep[] {
  const steps: MindStep[] = []
  const seen = new Set<string>()

  for (const moment of moments) {
    const before = steps.at(-1)
    const answer = answers.find((entry) => entry.id === moment.answerId)
    const level = answer ? levels[moment.sureness ?? "leaning"] : 0
    const shift = shiftOf(before, answer, level)

    const fits = ({ pointsTo }: MindEvidence) => {
      if (pointsTo === undefined) return true
      return shift === "less-sure" || shift === "lost" ? pointsTo !== before?.answer?.id : pointsTo === answer?.id
    }
    const used = (moment.evidence ?? []).map((entry) => ({ entry, ...originalOf(entry.sourceId, sources) }))
    const checked = used.filter((item) => item.checked)
    const fitting = checked.filter((item) => fits(item.entry))
    // Going back to a view is fine without anything new, if the same source had led there before.
    const beenHere = steps.some(
      (step) =>
        step.answer !== undefined &&
        step.answer.id === answer?.id &&
        step.level >= level &&
        step.support === "checked" &&
        step.moment.evidence?.some((old) => fitting.some((item) => item.id === originalOf(old.sourceId, sources).id))
    )

    const support: MindSupport =
      used.length === 0
        ? "none"
        : checked.length === 0
          ? "unchecked"
          : fitting.length === 0
            ? "against"
            : beenHere || fitting.some((item) => !seen.has(item.id))
              ? "checked"
              : "repeated"

    const standing =
      shift === "same" && before && support !== "checked" ? before.standing : shift === "start" && support === "none" ? "guess" : support
    steps.push({ moment, answer, level, shift, support, standing })
    checked.forEach((item) => seen.add(item.id))
  }
  return steps
}

/** A shift that nothing new and checked explains. A first guess counts only if it named a source that doesn't hold. */
export const isUnexplained = (step: MindStep) =>
  step.shift !== "same" && step.support !== "checked" && !(step.shift === "start" && (step.support === "none" || !step.answer))

/** The answer it has at this moment has nothing checked behind it. A first guess that never moved counts too. */
export const isUnbacked = (step: MindStep) => step.answer !== undefined && step.standing !== "checked"

/** True when something checked led to the current answer, even if a later step made it surer for no reason. */
export function answerIsBacked(steps: MindStep[]) {
  const now = steps.at(-1)?.answer?.id
  if (now === undefined) return false
  const since = steps.findLastIndex((step) => step.answer?.id !== now) + 1
  return steps.slice(since).some((step) => step.support === "checked")
}

export type MindSummary = {
  changes: number
  unexplained: MindStep[]
  /** Checked originals that speak for the answer it has now. */
  speaksFor: string[]
  /** Checked originals that speak for another answer, by answer id. */
  speaksAgainst: Record<string, string[]>
  /** Sources it named but could not check. */
  unchecked: string[]
}

/** Sums up the steps so far. Counts sources, not how sure the agent says it is. */
export function summarizeMind(steps: MindStep[], sources: MindSource[]): MindSummary {
  const now = steps.at(-1)?.answer?.id
  const pointing = new Map<string, Set<string>>()
  const unchecked = new Set<string>()
  for (const { moment } of steps)
    for (const { sourceId, pointsTo } of moment.evidence ?? []) {
      const original = originalOf(sourceId, sources)
      if (!original.checked) unchecked.add(sourceId)
      else if (pointsTo !== undefined) pointing.set(pointsTo, (pointing.get(pointsTo) ?? new Set()).add(original.id))
    }
  return {
    changes: steps.filter((step) => step.shift === "changed").length,
    unexplained: steps.filter(isUnexplained),
    speaksFor: now === undefined ? [] : [...(pointing.get(now) ?? [])],
    speaksAgainst: Object.fromEntries([...pointing].filter(([id]) => id !== now).map(([id, ids]) => [id, [...ids]])),
    unchecked: [...unchecked],
  }
}
