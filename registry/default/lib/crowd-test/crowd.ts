// What a run of simulated customers shows: who was helped, who got stuck where, and what nobody checked.
// No React in here, so your server or your test runner can use the same file.

export type CrowdStep = { id: string; name: string }

export type CrowdVisit = {
  /** The id of a step. The same step can come up again if the agent went back. */
  step: string
  /** How long the customer spent there. */
  seconds?: number
}

export type CrowdTurn = {
  /** "log" is something the agent did in between, such as looking up an order. */
  speaker: "customer" | "agent" | "log"
  text: string
  /** The step it belongs to. */
  step?: string
  /** What went wrong here, in a full sentence. */
  problem?: string
}

/** "handed-over": a person took over. "stuck": it ended without what the customer came for. */
export type CrowdResult = "helped" | "handed-over" | "stuck"

export type CrowdCustomer = {
  id: string
  name: string
  /** What kind of customer this is, such as "No order number". Customers are compared by it. */
  kind?: string
  /** What they came for. */
  goal?: string
  /** Seconds since the run started. Left out: customers come in one after another. */
  startedAt?: number
  /** The steps they went through, in order. If they got stuck, it was at the last one. */
  visits: CrowdVisit[]
  turns: CrowdTurn[]
  /** Leave it out while the conversation is still going. */
  result?: CrowdResult
  /** Why it didn't work. Use the same words for the same cause, because customers are grouped by it. */
  reason?: string
  /** Who or what confirmed the result, such as "Order record". Someone "helped" without this counts as not checked. */
  checkedBy?: string
  /** Why it could not be checked, in a full sentence. */
  uncheckedReason?: string
}

export type CrowdState = "running" | "helped" | "handed-over" | "stuck" | "unchecked"

export type CrowdPerson = {
  customer: CrowdCustomer
  state: CrowdState
  /** Seconds since the run started. */
  start: number
  end: number
  /** The steps they went through, as positions in `steps`. */
  stops: { hall: number; from: number; to: number }[]
  /** The step where it ended. */
  hall: number
  /** How many others already stood in the same place when this one got there. */
  rank: number
}

export type Crowd = {
  steps: CrowdStep[]
  people: CrowdPerson[]
  /** Seconds from the start of the run to the last thing that happened. */
  length: number
  /** How long a stop usually takes. */
  usualStop: number
}

const defaultSeconds = 20

const amount = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined)

/** A good result counts only if something confirmed it. Unknown words are never read as success. */
export function stateOf({ result, checkedBy }: Pick<CrowdCustomer, "result" | "checkedBy">): CrowdState {
  if (result === undefined || result === null) return "running"
  if (result === "stuck" || result === "handed-over") return result
  return result === "helped" && checkedBy ? "helped" : "unchecked"
}

export const reasonOf = (customer: CrowdCustomer) => customer.reason?.trim() || "No reason given"

export function readCrowd(listed: CrowdStep[], customers: CrowdCustomer[]): Crowd {
  const steps = [...listed]
  const halls = new Map(steps.map((step, index) => [step.id, index]))
  const hallOf = (id: string) => {
    // A step that is not listed must not make its customers disappear.
    if (!halls.has(id)) {
      halls.set(id, steps.length)
      steps.push({ id, name: id })
    }
    return halls.get(id)!
  }
  const unique = [...new Map(customers.map((customer) => [customer.id, customer])).values()]
  const seconds = unique.flatMap((customer) => customer.visits.map((visit) => amount(visit.seconds) ?? defaultSeconds)).sort((a, b) => a - b)
  const usualStop = Math.max(0.001, seconds[Math.floor(seconds.length / 2)] ?? defaultSeconds)
  /** Without start times, up to 40 of them are in the station at once. */
  const gap = (usualStop * Math.max(1, steps.length)) / Math.min(40, Math.max(1, unique.length / 4))

  const people = unique.map((customer, index): CrowdPerson => {
    const start = amount(customer.startedAt) ?? index * gap
    let at = start
    const visits: CrowdVisit[] = customer.visits.length > 0 ? customer.visits : [{ step: steps[0]?.id ?? "start" }]
    const stops = visits.map((visit) => {
      const from = at
      at += amount(visit.seconds) ?? defaultSeconds
      return { hall: hallOf(visit.step), from, to: at }
    })
    return { customer, state: stateOf(customer), start, end: at, stops, hall: stops.at(-1)!.hall, rank: 0 }
  })

  const places = new Map<string, number>()
  for (const person of [...people].sort((a, b) => a.end - b.end)) {
    const place = person.state === "stuck" ? `stuck ${person.hall}` : person.state
    person.rank = places.get(place) ?? 0
    places.set(place, person.rank + 1)
  }
  return { steps, people, length: people.reduce((last, person) => Math.max(last, person.end), 0), usualStop }
}

export type CrowdPlace =
  | { type: "outside" }
  | { type: "in"; hall: number }
  | { type: "stuck"; hall: number }
  | { type: "handed-over"; hall: number }
  | { type: "helped" }
  | { type: "unchecked" }

/** Where someone is at a moment of the run. */
export function placeAt(person: CrowdPerson, time: number): CrowdPlace {
  if (time < person.start) return { type: "outside" }
  if (time < person.end || person.state === "running")
    return { type: "in", hall: (person.stops.find((stop) => time < stop.to) ?? person.stops.at(-1)!).hall }
  if (person.state === "stuck" || person.state === "handed-over") return { type: person.state, hall: person.hall }
  return { type: person.state }
}

export type CrowdCounts = Record<CrowdState, number> & {
  /** Everyone with a result. */
  finished: number
  /** How many got stuck at each step. */
  stuckAt: number[]
}

export function countCrowd(crowd: Crowd, time = Infinity): CrowdCounts {
  const counts: CrowdCounts = { running: 0, helped: 0, "handed-over": 0, stuck: 0, unchecked: 0, finished: 0, stuckAt: crowd.steps.map(() => 0) }
  for (const person of crowd.people) {
    const place = placeAt(person, time)
    if (place.type === "outside") continue
    if (place.type === "in") {
      counts.running++
      continue
    }
    counts.finished++
    counts[place.type]++
    if (place.type === "stuck") counts.stuckAt[place.hall]!++
  }
  return counts
}

/** The lowest and highest share that can be true, because the ones nobody checked could be either. */
export function helpedShare({ helped, unchecked, finished }: Pick<CrowdCounts, "helped" | "unchecked" | "finished">) {
  if (finished === 0) return null
  return { low: Math.floor((helped / finished) * 100), high: Math.floor(((helped + unchecked) / finished) * 100) }
}

export type CrowdGroup = {
  name: string
  people: CrowdPerson[]
  /** Everyone it is a share of. */
  of: number
}

/** Why customers got stuck, the most common cause first. */
export function groupByReason(people: CrowdPerson[]): CrowdGroup[] {
  const groups = new Map<string, CrowdPerson[]>()
  const stuck = people.filter((person) => person.state === "stuck")
  for (const person of stuck) {
    const reason = reasonOf(person.customer)
    const group = groups.get(reason)
    if (group) group.push(person)
    else groups.set(reason, [person])
  }
  return [...groups].map(([name, list]) => ({ name, people: list, of: stuck.length })).sort((a, b) => b.people.length - a.people.length)
}

/** Which kinds of customers got stuck, the worst share first. Only counts those with a result. */
export function groupByKind(people: CrowdPerson[]): CrowdGroup[] {
  const groups = new Map<string, CrowdGroup>()
  for (const person of people) {
    const { kind } = person.customer
    if (person.state === "running" || !kind) continue
    const group = groups.get(kind) ?? { name: kind, people: [], of: 0 }
    group.of++
    if (person.state === "stuck") group.people.push(person)
    groups.set(kind, group)
  }
  return [...groups.values()].sort((a, b) => b.people.length / b.of - a.people.length / a.of || b.of - a.of)
}

export type CrowdFile = { title?: string; steps: CrowdStep[]; customers: CrowdCustomer[] }

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value)
const textOf = (value: unknown) => (typeof value === "string" && value.trim() ? value : typeof value === "number" ? String(value) : undefined)

/**
 * Reads the results of a run from a file: JSON with `steps` and `customers`, a JSON list of customers, or one customer
 * per line. Throws an error a person can read, and says which customer it is about.
 */
export function parseCrowdFile(source: string): CrowdFile {
  let data: unknown
  try {
    data = JSON.parse(source)
  } catch {
    const lines = source.split("\n").map((line, index) => ({ line: line.trim(), number: index + 1 }))
    data = lines
      .filter(({ line }) => line)
      .map(({ line, number }): unknown => {
        try {
          return JSON.parse(line)
        } catch {
          throw new Error(lines.length === 1 || number === 1 ? "This file is not valid JSON." : `Line ${number} is not valid JSON.`)
        }
      })
  }
  const file = Array.isArray(data) ? { customers: data } : isRecord(data) && !("customers" in data) && "visits" in data ? { customers: [data] } : data
  if (!isRecord(file) || !Array.isArray(file.customers)) throw new Error("There is no list of customers in this file.")
  if (file.customers.length === 0) throw new Error("The list of customers is empty.")

  const seen = new Set<string>()
  const customers = file.customers.map((item: unknown, index): CrowdCustomer => {
    const where = `Customer ${index + 1}`
    if (!isRecord(item)) throw new Error(`${where} is not an object.`)
    const id = textOf(item.id) ?? String(index + 1)
    if (seen.has(id)) throw new Error(`${where} has the id “${id}”, which another customer already has.`)
    seen.add(id)
    if (!Array.isArray(item.visits) || item.visits.length === 0) throw new Error(`${where} has no visits, so nobody can tell which steps they went through.`)
    const visits = item.visits.map((visit: unknown): CrowdVisit => {
      const step = textOf(isRecord(visit) ? visit.step : visit)
      if (!step) throw new Error(`${where} has a visit without a step.`)
      return { step, seconds: isRecord(visit) ? amount(visit.seconds) : undefined }
    })
    const turns = (Array.isArray(item.turns) ? item.turns : []).map((turn: unknown): CrowdTurn => {
      const text = isRecord(turn) ? textOf(turn.text) : undefined
      if (!isRecord(turn) || text === undefined) throw new Error(`${where} has a turn without text.`)
      const { speaker } = turn
      if (speaker !== "customer" && speaker !== "agent" && speaker !== "log")
        throw new Error(`${where} has a turn by “${String(speaker)}”. Use customer, agent or log.`)
      return { speaker, text, step: textOf(turn.step), problem: textOf(turn.problem) }
    })
    const result = item.result ?? undefined
    if (result !== undefined && result !== "helped" && result !== "handed-over" && result !== "stuck")
      throw new Error(`${where} has the result “${String(result)}”. Use helped, handed-over or stuck.`)
    return {
      id,
      name: textOf(item.name) ?? where,
      kind: textOf(item.kind),
      goal: textOf(item.goal),
      startedAt: amount(item.startedAt),
      visits,
      turns,
      result,
      reason: textOf(item.reason),
      checkedBy: textOf(item.checkedBy),
      uncheckedReason: textOf(item.uncheckedReason),
    }
  })

  const steps = (Array.isArray(file.steps) ? file.steps : []).map((step: unknown, index): CrowdStep => {
    const id = textOf(isRecord(step) ? step.id : step)
    if (!id) throw new Error(`Step ${index + 1} has no id.`)
    return { id, name: (isRecord(step) && textOf(step.name)) || id }
  })
  // The order they first come up in is the best guess if the file doesn't say.
  for (const { step } of customers.flatMap((customer) => customer.visits)) if (!steps.some(({ id }) => id === step)) steps.push({ id: step, name: step })
  return { title: textOf(file.title), steps, customers }
}
