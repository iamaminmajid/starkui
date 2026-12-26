/** One thing the step did to the test data. For real, it would do the same to your data. */
export type DryRunEffect =
  | {
      type: "change"
      /** What changes, such as "Subscription". */
      label: string
      /** Use null if it did not exist before. Leave it out if you don't know. */
      before?: string | null
      /** Use null if it was removed. */
      after: string | null
      /** For real, this can't be undone. Set it in your own code, not from what the agent says. */
      permanent?: boolean
    }
  | {
      type: "message"
      to: string
      subject?: string
      /** The exact words that would be sent. */
      text: string
    }

export type DryRunStepStatus = "waiting" | "running" | "worked" | "failed" | "not-tried"

export type DryRunStep = {
  /** Use the same id for the same step in every case. */
  id: string
  label: string
  status: DryRunStepStatus
  /** What took the place of the real system, such as "Copy of your customers from 24 December". Leave it out if you don't know. */
  standIn?: string
  /** What it did. Use an empty list if it changed nothing, and leave it out if you don't know. */
  effects?: DryRunEffect[]
  /** Why it failed, or why it was not tried. */
  reason?: string
  /** Where the real system could act differently. Write these yourself for each stand-in. */
  differences?: string[]
}

export type DryRunRun = {
  /** A new id for every run. */
  id: string
  /** The version of the action that was tried. */
  version?: string
  steps: DryRunStep[]
}

/** One example to try the action on. */
export type DryRunCase = {
  id: string
  label: string
  detail?: string
  /** The latest run. Leave it out if this case was not tried yet. */
  run?: DryRunRun
}

/** Something the dry run can't answer. */
export type DryRunGap = { key: string; stepId: string; text: string }

/** A person looked into a gap. It only counts for the version they saw. */
export type DryRunCheck = { key: string; version?: string; by: string }

export type DryRunStatus = "not-tried" | "running" | "outdated" | "stopped" | "incomplete" | "finished"

const settled = (step: DryRunStep) => step.status !== "waiting" && step.status !== "running"

/** Everything the dry run can't answer about one step. Empty until the step has ended. */
export function findGaps(run: DryRunRun, step: DryRunStep): DryRunGap[] {
  if (!settled(step)) return []
  // The same difference in two cases is one gap, so a person checks it once.
  const known = (text: string) => ({ key: JSON.stringify([step.id, text]), stepId: step.id, text })
  // These are about what happened in this run, so a check never carries over to the next one.
  const thisRun = (text: string) => ({ key: JSON.stringify([step.id, text, run.id]), stepId: step.id, text })

  const gaps: DryRunGap[] = []
  if (step.status === "not-tried") {
    gaps.push(known(step.reason ? `Not tried. ${step.reason}` : "Not tried. No reason was recorded."))
  } else {
    if (!step.standIn) gaps.push(thisRun("What this ran on was not recorded. It may have changed real data."))
    if (!step.effects) gaps.push(thisRun("What it changed was not recorded."))
  }
  for (const text of new Set(step.differences)) gaps.push(known(text))
  return gaps
}

export const findCheck = (gap: DryRunGap, checks: DryRunCheck[], version?: string) =>
  checks.find((check) => check.key === gap.key && check.version === version)

/** How the latest run of a case ended. Pass the current version, so a run of an older one never counts. */
export function statusOf(run: DryRunRun | undefined, version?: string): DryRunStatus {
  if (!run) return "not-tried"
  const has = (status: DryRunStepStatus) => run.steps.some((step) => step.status === status)
  if (has("running") || run.steps.length === 0 || (has("waiting") && !has("failed"))) return "running"
  if (version !== undefined && run.version !== version) return "outdated"
  if (has("failed")) return "stopped"
  return has("not-tried") ? "incomplete" : "finished"
}

/** What would already have happened when the action stopped halfway. Null if it did not stop. */
export function leftBehind(run: DryRunRun): { step: DryRunStep; effects: DryRunEffect[]; unknown: boolean } | null {
  const index = run.steps.findIndex((step) => step.status === "failed")
  const step = run.steps[index]
  if (!step) return null
  const until = run.steps.slice(0, index + 1)
  return {
    step,
    effects: until.flatMap((entry) => (entry.status === "not-tried" ? [] : (entry.effects ?? []))),
    unknown: until.some((entry) => entry.status === "not-tried" || !entry.effects),
  }
}

/** What a person should know before the real thing. Use it on your server too. */
export function reviewDryRun(cases: DryRunCase[], checks: DryRunCheck[], version?: string) {
  const withStatus = (status: DryRunStatus) => cases.filter((entry) => statusOf(entry.run, version) === status)
  const gaps = new Map<string, DryRunGap>()
  for (const { run } of cases) {
    const status = statusOf(run, version)
    if (!run || status === "running" || status === "outdated") continue
    for (const gap of run.steps.flatMap((step) => findGaps(run, step))) {
      if (!findCheck(gap, checks, version)) gaps.set(gap.key, gap)
    }
  }
  const result = {
    notTried: withStatus("not-tried"),
    running: withStatus("running"),
    outdated: withStatus("outdated"),
    stopped: withStatus("stopped"),
    openGaps: [...gaps.values()],
  }
  return { ...result, clear: cases.length > 0 && Object.values(result).every((list) => list.length === 0) }
}
