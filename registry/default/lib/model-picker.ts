// The rules behind choosing a model. No React in here, so your server can use the same file.
// Every number comes from you. Nothing is filled in: a missing number stays missing.

/** A number that was measured, or one that is only an estimate. */
export type Reading = number | { value: number; estimated: boolean }

export type Readings = {
  /** Seconds until a typical answer is complete. */
  time?: Reading
  /** What a typical answer costs, in any unit. Use the same one for every model. */
  cost?: Reading
}

export type PickerModel = Readings & {
  id: string
  name: string
  /** What it is good for, in a few words, such as "Hard problems and long documents". Shown before the name. */
  goodFor: string
  /** Short subjects to filter by, such as "Code". */
  goodAt?: string[]
  maker?: string
  /** The thinking levels it has, by id, each with its own numbers. They replace `time` and `cost`. */
  thinking?: Record<string, Readings>
  /** What it can do, by the id of a need. Leave a need out if you don't know, and it says so. */
  can?: Record<string, boolean>
  /** Why nobody can use it now, such as "Down for repairs until 15:00". */
  unavailable?: string
  /** The plan it needs, if the person doesn't have it, such as "Team plan". */
  needsPlan?: string
}

/** Something this request needs from a model. */
export type RequestNeed = {
  id: string
  /** Follows "Can’t", such as "read the attached picture". */
  label: string
}

/** From the least thinking to the most. */
export type ThinkingLevel = { id: string; label: string; description?: string }

/** The `model` that means: choose for me. */
export const AUTO = "auto"

export type ModelChoice = { model: string; thinking?: string }

export type ModelFit = {
  /** plan: could be used on another plan. blocked: can't be used for this request. */
  state: "ready" | "plan" | "blocked"
  /** Why it can't be used. */
  problems: string[]
  /** What nobody knows about it. It can still be chosen. */
  unknowns: string[]
}

/** Whether a model can take this request. */
export function fitOf(model: PickerModel, needs: RequestNeed[] = []): ModelFit {
  const answer = (need: RequestNeed) => (model.can && Object.hasOwn(model.can, need.id) ? model.can[need.id] : undefined)
  const problems = needs.filter((need) => answer(need) === false).map((need) => `Can’t ${need.label}`)
  if (model.unavailable) problems.unshift(model.unavailable)
  const unknowns = needs.filter((need) => answer(need) === undefined).map((need) => `Not known if it can ${need.label}`)
  if (problems.length > 0) return { state: "blocked", problems, unknowns }
  if (model.needsPlan) return { state: "plan", problems: [`Needs the ${model.needsPlan}`], unknowns }
  return { state: "ready", problems, unknowns }
}

/** The levels a model has, in the order of `levels`. */
export const levelsOf = (model: PickerModel, levels: ThinkingLevel[] = []) =>
  levels.filter((level) => model.thinking && Object.hasOwn(model.thinking, level.id))

/** The level a model really uses if someone wants `wanted`: that one, or else the next lower one it has. */
export function levelFor(model: PickerModel, wanted: string | undefined, levels: ThinkingLevel[] = []): string | undefined {
  const own = levelsOf(model, levels)
  const limit = levels.findIndex((level) => level.id === wanted)
  return (own.findLast((level) => levels.indexOf(level) <= limit) ?? own[0])?.id
}

export type KnownReading = { value: number; estimated: boolean }

/** Null if the number is missing or impossible. */
export function readReading(reading: Reading | undefined): KnownReading | null {
  const known = typeof reading === "number" ? { value: reading, estimated: false } : reading
  return known && Number.isFinite(known.value) && known.value >= 0 ? known : null
}

export type Measure = "time" | "cost"

/** The number of a model at a thinking level. A level without its own number has none, even if others do. */
export function readingOf(model: PickerModel, measure: Measure, level?: string): KnownReading | null {
  const from = level !== undefined && model.thinking && Object.hasOwn(model.thinking, level) ? model.thinking[level] : model
  return readReading(from?.[measure])
}

/** The largest number on show, which gets the longest bar. `level` says which level each model is shown at. */
export function largest(models: PickerModel[], measure: Measure, level: (model: PickerModel) => string | undefined): number {
  return Math.max(0, ...models.map((model) => readingOf(model, measure, level(model))?.value ?? 0))
}

const plain = (text: string) => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "")

export type ModelQuery = { search?: string; goodAt?: string | null; sort?: Measure | null; wanted?: string; levels?: ThinkingLevel[] }

/** The models that match, in your order or with the lowest number first. Missing numbers come last. */
export function findModels(models: PickerModel[], { search = "", goodAt, sort, wanted, levels }: ModelQuery): PickerModel[] {
  const words = plain(search).split(/\s+/).filter(Boolean)
  const found = models.filter((model) => {
    const text = plain([model.name, model.maker, model.goodFor, ...(model.goodAt ?? [])].filter(Boolean).join(" "))
    return (!goodAt || model.goodAt?.includes(goodAt)) && words.every((word) => text.includes(word))
  })
  if (!sort) return found
  const number = (model: PickerModel) => readingOf(model, sort, levelFor(model, wanted, levels))?.value ?? Number.MAX_VALUE
  return found.toSorted((a, b) => number(a) - number(b))
}

/** "2.4 s", "38 s" or "1 min 20 s". */
export function formatSeconds(seconds: number): string {
  if (seconds < 9.95) return `${Number(seconds.toFixed(1))} s`
  const whole = Math.round(seconds)
  if (whole < 60) return `${whole} s`
  return `${Math.floor(whole / 60)} min${whole % 60 ? ` ${whole % 60} s` : ""}`
}
