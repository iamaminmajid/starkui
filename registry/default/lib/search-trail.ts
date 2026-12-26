/** How much was read. Take it from what your tools returned, not from what the model says. */
export type TrailRead =
  | "all"
  | {
      seen: number
      /** Left out: it is not known how much there was. */
      of?: number
      /** What the numbers count. Left out: "pages", or "results" for a search. */
      unit?: string
    }

export type TrailStep = {
  id: string
  /** The search or page that led here. Left out: the agent started here from the question. */
  from?: string
  kind: "search" | "page"
  /** The words it searched for, or the title of the page. */
  label: string
  /** Where that is, such as "Web", "Supplier list" or "amsel.example". */
  place?: string
  url?: string
  /** "unopened": the agent knew about it and never looked. "failed": it tried and could not read it. */
  state: "working" | "done" | "failed" | "unopened"
  /** Left out: it is not known, and the trail says so. */
  read?: TrailRead
  /** What the agent took from it. Leave it out if there was nothing about the question. */
  found?: string
  /** Why it could not be read, such as "It asks for a password." */
  problem?: string
  /** Why the agent went here, or why it did not. */
  why?: string
  /** True when something from here is in the answer. */
  used?: boolean
  /** True when a person sent the agent here. */
  asked?: boolean
}

/**
 * How a path went on or ended. "aside": read, but not used. "passed": only led on to other pages.
 * "skimmed" also covers pages where nobody knows how much was read.
 */
export type TrailOutcome = "working" | "used" | "aside" | "skimmed" | "dead-end" | "failed" | "unopened" | "passed"

/** Why a page behind the answer can't be relied on. */
export type TrailDoubt = "never-read" | "partly" | "unknown"

export type TrailNode = {
  step: TrailStep
  outcome: TrailOutcome
  /** Only for steps that are behind the answer. */
  doubt: TrailDoubt | null
  /** True when this step or one after it is behind the answer. */
  onWay: boolean
  /** How much was read, from 0 to 1. Null when it is not known. */
  share: number | null
  children: TrailNode[]
}

export type TrailReading = {
  /** Where the agent started, in the order of `steps`. */
  roots: TrailNode[]
  /** Every step, each one after the step that led to it. */
  nodes: TrailNode[]
  /** Steps behind the answer that were not read in full. */
  doubts: TrailNode[]
  counts: Record<TrailOutcome, number>
}

function shareOf({ read }: TrailStep): number | null {
  if (read === "all") return 1
  if (!read || read.of === undefined) return null
  return read.of <= 0 ? 1 : Math.min(1, Math.max(0, read.seen / read.of))
}

/** Puts the steps in order and works out how each path ended. */
export function readTrail(steps: TrailStep[]): TrailReading {
  const byId = new Map<string, TrailStep>()
  for (const step of steps) if (!byId.has(step.id)) byId.set(step.id, step)

  const after = new Map<string | undefined, TrailStep[]>()
  for (const step of byId.values()) {
    const from = step.from !== undefined && byId.has(step.from) ? step.from : undefined
    after.set(from, [...(after.get(from) ?? []), step])
  }

  const nodes: TrailNode[] = []
  const placed = new Set<string>()
  const build = (step: TrailStep): TrailNode => {
    placed.add(step.id)
    const share = shareOf(step)
    const node: TrailNode = { step, outcome: "passed", doubt: null, onWay: false, share, children: [] }
    nodes.push(node)
    node.children = (after.get(step.id) ?? []).filter((next) => !placed.has(next.id)).map(build)

    const used = step.used === true
    const ledOn = node.children.some((child) => child.onWay)
    node.onWay = used || ledOn
    if (used && (step.state === "failed" || step.state === "unopened")) node.doubt = "never-read"
    else if (used && share !== 1) node.doubt = share === null ? "unknown" : "partly"

    const hasNext = node.children.length > 0
    node.outcome =
      step.state !== "done"
        ? step.state
        : used
          ? "used"
          : step.kind === "search" && hasNext
            ? "passed"
            : share !== 1
              ? "skimmed"
              : step.found && !ledOn
                ? "aside"
                : hasNext || step.found
                  ? "passed"
                  : "dead-end"
    return node
  }

  const roots = (after.get(undefined) ?? []).map(build)
  // Steps that lead to each other in a circle have no start. Better shown in the wrong place than left out.
  for (const step of byId.values()) if (!placed.has(step.id)) roots.push(build(step))

  const counts: TrailReading["counts"] = { working: 0, used: 0, aside: 0, skimmed: 0, "dead-end": 0, failed: 0, unopened: 0, passed: 0 }
  for (const node of nodes) counts[node.outcome]++
  return { roots, nodes, doubts: nodes.filter((node) => node.doubt), counts }
}

/** The steps from the question to this one, this one included. */
export function pathTo(roots: TrailNode[], id: string): TrailNode[] {
  for (const node of roots) {
    if (node.step.id === id) return [node]
    const rest = pathTo(node.children, id)
    if (rest.length > 0) return [node, ...rest]
  }
  return []
}

/** Such as "2 of 19 pages". Null when nothing is known. */
export function amountRead({ read, kind }: TrailStep): string | null {
  if (!read || read === "all") return null
  const unit = read.unit ?? (kind === "search" ? "results" : "pages")
  return read.of === undefined ? `${read.seen} ${unit}` : `${read.seen} of ${read.of} ${unit}`
}

/** What happened at a step, in full sentences. */
export function describeStep({ step, outcome, doubt, share }: TrailNode): string {
  const amount = amountRead(step)
  const search = step.kind === "search"
  const how =
    share === 1
      ? search
        ? "It went through all results."
        : "Read in full."
      : share === null
        ? amount
          ? `It read ${amount}. It is not known how many there are.`
          : "It is not known how much of this was read."
        : `It only read ${amount}.`
  const why = step.problem ?? (search ? "The search did not work." : "It did not load.")

  if (doubt === "never-read") {
    return `The answer uses this, but it was never read.${step.state === "failed" ? ` ${why}` : ""}`
  }
  switch (outcome) {
    case "working":
      return `${search ? "It is searching" : "It is reading this"} now.${amount ? ` So far ${amount}.` : ""}`
    case "used":
      return `${how} The answer uses this.`
    case "aside":
      return `${how} The answer does not use it.`
    case "dead-end":
      return search && typeof step.read === "object" && step.read.of === 0
        ? "Dead end. Nothing came up."
        : `Dead end. ${how} There was nothing about the question.`
    case "failed":
      return `Not read. ${why}`
    case "unopened":
      return search ? "It thought of this search but never ran it." : "It knew about this but never opened it."
    case "skimmed":
    case "passed":
      return how
  }
}
