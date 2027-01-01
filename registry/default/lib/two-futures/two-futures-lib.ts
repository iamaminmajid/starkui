// How two runs of the same agent differ, and whether a change caused it. No React in here, so your server can use the same file.
import { diffArrays } from "diff"

/** Something in a step that a person can change before the run plays on from there. */
export type StepField = {
  id: string
  label: string
  value: string
  type?: "text" | "long" | "number" | "choice"
  /** For `choice`. */
  options?: { value: string; label: string }[]
  /** Shown after the value, such as "days". */
  unit?: string
}

export type FutureStep = {
  /** Has to be the same in every rerun for the same step, and different within one run. */
  id: string
  label: string
  /** What a person may change. A step without fields can't be pulled out. */
  fields?: StepField[]
  /** What came out of the step. Without it, nobody can tell if the step differs. */
  output?: string
  /** Ids of the steps whose output this step used. They lead from a change to a difference. */
  reads?: string[]
  /** How long it took. Used to play both futures at the same pace. */
  seconds?: number
  /** held: the step would change something outside the run, so a rerun did not do it. */
  status?: "running" | "done" | "failed" | "held"
  /** What the agent could not verify here. */
  unchecked?: string
}

type PartBase = {
  id: string
  label: string
  /** The id of the step that made this part. */
  from?: string
  /** What the agent could not verify about this part. */
  unchecked?: string
}
export type CellValue = string | number
export type ValuePart = PartBase & { type: "value"; value: CellValue; format?: Intl.NumberFormatOptions }
export type TextPart = PartBase & { type: "text"; text: string }
export type RowsPart = PartBase & {
  type: "rows"
  /** The first column names the row. */
  columns: { id: string; label: string; format?: Intl.NumberFormatOptions }[]
  rows: { id: string; cells: { [columnId: string]: CellValue } }[]
}
export type ResultPart = ValuePart | TextPart | RowsPart

export type FieldChange = { fieldId: string; label: string; before: string; after: string }

export type Future = {
  id: string
  name: string
  steps: FutureStep[]
  result?: ResultPart[]
  status: "running" | "done" | "failed" | "stopped"
  /** Where it was pulled out of another future. The first run has none. */
  origin?: { parentId: string; stepId: string; changes: FieldChange[] }
  error?: string
}

/** Unchanged reruns from one step. They show what changes by itself. */
export type Control = {
  parentId: string
  stepId: string
  wanted: number
  status: "running" | "done" | "failed" | "stopped"
  results: ResultPart[][]
}

export const controlFor = (controls: Control[], parentId: string, stepId: string) =>
  controls.find((control) => control.parentId === parentId && control.stepId === stepId)

// ---- Values ----

export function showValue(value: CellValue | undefined, format?: Intl.NumberFormatOptions) {
  if (value === undefined) return ""
  return typeof value === "number" ? new Intl.NumberFormat("en", format).format(value) : value
}

export function showField(field: StepField, value = field.value) {
  const shown = field.options?.find((option) => option.value === value)?.label ?? value
  return field.unit && shown ? `${shown} ${field.unit}` : shown || "Empty"
}

/** Says why a new value can't be used, or returns null. */
export function fieldProblem(field: StepField, value: string): string | null {
  if (field.type === "number" && (value.trim() === "" || !Number.isFinite(Number(value)))) return "Enter a number"
  if (field.type === "choice" && !field.options?.some((option) => option.value === value)) return "Pick one"
  return null
}

export function changedFields(step: FutureStep, values: { [fieldId: string]: string }): FieldChange[] {
  return (step.fields ?? []).flatMap((field) => {
    const after = values[field.id] ?? field.value
    const same = field.type === "number" && after.trim() !== "" ? Number(after) === Number(field.value) : after === field.value
    return same ? [] : [{ fieldId: field.id, label: field.label, before: showField(field), after: showField(field, after) }]
  })
}

export const withValues = (step: FutureStep, values: { [fieldId: string]: string }): FutureStep => ({
  ...step,
  fields: step.fields?.map((field) => ({ ...field, value: values[field.id] ?? field.value })),
})

// ---- Words ----

/** A stretch of text. `hunk` is the number of the difference it belongs to. */
export type Piece = { text: string; hunk?: number }
export type Hunk = { before: string; after: string; left: [start: number, end: number]; right: [start: number, end: number] }

const words = (text: string) => text.match(/\s+|[^\s]+/g) ?? []

const sentences = (text: string) => text.split(/(?<=[.!?]\s+|\n)(?=\S)/).filter(Boolean)

/** Shared words, from 0 to 1. */
function likeness(a: Set<string>, b: Set<string>) {
  let same = 0
  for (const word of a) if (b.has(word)) same++
  return (2 * same) / Math.max(1, a.size + b.size)
}

/** Puts sentences that belong together next to each other. A sentence without a counterpart stands alone. */
function pairSentences(before: string, after: string): [string, string][] {
  const [a, b] = [sentences(before), sentences(after)]
  // Beyond this it would get slow, so very long texts are compared as a whole.
  if (a.length * b.length > 40_000) return [[before, after]]
  const [setsA, setsB] = [a, b].map((list) => list.map((text) => new Set(text.match(/\S+/g)))) as [Set<string>[], Set<string>[]]
  const best = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  const like = a.map((_, i) => b.map((_, j) => likeness(setsA[i]!, setsB[j]!)))
  const pairs = (i: number, j: number) => like[i]![j]! >= 0.5
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      best[i]![j] = Math.max(best[i + 1]![j]!, best[i]![j + 1]!, pairs(i, j) ? like[i]![j]! + best[i + 1]![j + 1]! : 0)
    }
  }
  const out: [string, string][] = []
  let [i, j] = [0, 0]
  let alone: [string, string] = ["", ""]
  const close = () => {
    if (alone[0] || alone[1]) out.push(alone)
    alone = ["", ""]
  }
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && pairs(i, j) && best[i]![j] === like[i]![j]! + best[i + 1]![j + 1]!) {
      close()
      out.push([a[i++]!, b[j++]!])
    } else if (j >= b.length || (i < a.length && best[i]![j] === best[i + 1]![j])) alone[0] += a[i++]!
    else alone[1] += b[j++]!
  }
  close()
  return out
}

type Stretch = { same: boolean; before: string; after: string }

function compareWords(before: string, after: string): Stretch[] {
  const parts: Stretch[] = []
  for (const change of diffArrays(words(before), words(after))) {
    const text = change.value.join("")
    const same = !change.added && !change.removed
    const last = parts.at(-1)
    if (!same && last && !last.same) {
      if (change.added) last.after += text
      else last.before += text
    } else parts.push({ same, before: change.added ? "" : text, after: change.removed ? "" : text })
  }
  const joined: Stretch[] = []
  parts.forEach((part, index) => {
    const last = joined.at(-1)
    const between = part.same && index < parts.length - 1 && !/\n|[.!?](\s|$)/.test(part.before) && (part.before.match(/\S+/g)?.length ?? 0) < 3
    if (last && !last.same && (between || !part.same)) {
      last.before += part.before
      last.after += part.after
    } else joined.push({ ...part })
  })
  return joined
}

/**
 * Compares sentence by sentence, then word by word. Changes with only a word or two between them count as one, but
 * never across two sentences, because those can differ for different reasons.
 */
export function compareText(before: string, after: string): { hunks: Hunk[]; left: Piece[]; right: Piece[] } {
  const hunks: Hunk[] = []
  const left: Piece[] = []
  const right: Piece[] = []
  let [l, r] = [0, 0]
  for (const part of pairSentences(before, after).flatMap(([a, b]) => (a && b && likeness(new Set(a.match(/\S+/g)), new Set(b.match(/\S+/g))) < 0.5 ? [{ same: false, before: a, after: b }] : compareWords(a, b)))) {
    const change = !part.same && (part.before.trim() !== "" || part.after.trim() !== "")
    const hunk = change ? hunks.length : undefined
    if (change) {
      hunks.push({ before: part.before.trim(), after: part.after.trim(), left: [l, l + part.before.length], right: [r, r + part.after.length] })
    }
    left.push({ text: part.before, hunk })
    right.push({ text: part.after, hunk })
    l += part.before.length
    r += part.after.length
  }
  return { hunks, left, right }
}

/** 0 when two outputs are the same, 1 when they share no words. Null when one of them was not recorded. */
export function distanceOf(before: string | undefined, after: string | undefined): number | null {
  if (before === undefined || after === undefined) return null
  if (before === after) return 0
  const [a, b] = [before.match(/\S+/g) ?? [], after.match(/\S+/g) ?? []]
  const same = diffArrays(a, b).reduce((sum, change) => sum + (change.added || change.removed ? 0 : change.value.length), 0)
  // One changed number in a long sentence should still be visible.
  return Math.max(0.3, Math.sqrt(1 - (2 * same) / Math.max(1, a.length + b.length)))
}

// ---- Differences ----

export type Difference = {
  id: string
  partId: string
  partLabel: string
  /** Such as "Trail helmet, Order". */
  label: string
  kind: "changed" | "added" | "removed"
  before?: string
  after?: string
  /** For numbers. */
  delta?: string
  /** The step that made it. */
  from?: string
  rowId?: string
  columnId?: string
  hunk?: Hunk
  /** Neither run could verify this part. */
  unchecked?: string
}

function delta(before: CellValue | undefined, after: CellValue | undefined, format?: Intl.NumberFormatOptions) {
  if (typeof before !== "number" || typeof after !== "number") return undefined
  return new Intl.NumberFormat("en", { ...format, signDisplay: "exceptZero" }).format(after - before)
}

export function compareResults(left: ResultPart[], right: ResultPart[]): Difference[] {
  const found: Difference[] = []
  const ids = [...new Set([...left, ...right].map((part) => part.id))]
  for (const partId of ids) {
    const a = left.find((part) => part.id === partId)
    const b = right.find((part) => part.id === partId)
    const part = (b ?? a)!
    const base = { partId, partLabel: part.label, from: part.from, unchecked: b?.unchecked ?? a?.unchecked }
    if (!a || !b || a.type !== b.type) {
      found.push({ ...base, id: partId, label: part.label, kind: !a ? "added" : !b ? "removed" : "changed" })
    } else if (a.type === "value" && b.type === "value") {
      if (a.value !== b.value) {
        const [before, after] = [showValue(a.value, a.format), showValue(b.value, b.format)]
        found.push({ ...base, id: partId, label: part.label, kind: "changed", before, after, delta: delta(a.value, b.value, b.format) })
      }
    } else if (a.type === "text" && b.type === "text") {
      compareText(a.text, b.text).hunks.forEach((hunk, index) => {
        const kind = !hunk.before ? "added" : !hunk.after ? "removed" : "changed"
        found.push({ ...base, id: `${partId}#${index}`, label: part.label, kind, before: hunk.before, after: hunk.after, hunk })
      })
    } else if (a.type === "rows" && b.type === "rows") {
      const name = (part: RowsPart, row: RowsPart["rows"][number]) => showValue(row.cells[part.columns[0]?.id ?? ""]) || row.id
      for (const { old, now } of alignRows(a, b)) {
        const row = (now ?? old)!
        const rowId = row.id
        if (!old || !now) {
          found.push({ ...base, id: `${partId}/${rowId}`, label: name(now ? b : a, row), kind: now ? "added" : "removed", rowId })
          continue
        }
        for (const column of b.columns) {
          const [before, after] = [old.cells[column.id], now.cells[column.id]]
          if (before === after) continue
          found.push({
            ...base,
            id: `${partId}/${rowId}/${column.id}`,
            label: `${name(b, now)}, ${column.label}`,
            kind: "changed",
            before: showValue(before, column.format),
            after: showValue(after, column.format),
            delta: delta(before, after, column.format),
            rowId,
            columnId: column.id,
          })
        }
      }
    }
  }
  return found
}

type Row = RowsPart["rows"][number]

/** Rows of both sides in one order, so the same row can sit on the same line. */
export function alignRows(left: RowsPart, right: RowsPart): { id: string; old?: Row; now?: Row }[] {
  const lines = right.rows.map((now): { id: string; old?: Row; now?: Row } => ({ id: now.id, now, old: left.rows.find((row) => row.id === now.id) }))
  left.rows.forEach((old, index) => {
    if (lines.some((line) => line.id === old.id)) return
    // A dropped row stays below the row it used to follow.
    const above = left.rows.slice(0, index).findLast((row) => lines.some((line) => line.id === row.id))
    lines.splice(above ? lines.findIndex((line) => line.id === above.id) + 1 : 0, 0, { id: old.id, old })
  })
  return lines
}

// ---- Did the change cause it? ----

export type Verdict = {
  /** steady: never changed in unchanged reruns. varies: it also changes by itself. unknown: nothing tells. */
  kind: "steady" | "varies" | "unknown"
  /** Unchanged reruns that finished, and in how many of them this spot changed too. */
  reruns: number
  changed: number
  /** What the unchanged reruns gave here. */
  values: string[]
}

const touches = (a: [number, number], b: [number, number]) => (a[0] === a[1] || b[0] === b[1] ? a[0] <= b[1] && b[0] <= a[1] : a[0] < b[1] && b[0] < a[1])

/** `baseline` is the result both the change and the unchanged reruns started from, and `side` is where it stands in the comparison. */
export function judge(difference: Difference, baseline: ResultPart[], control: Control | undefined, side: "left" | "right" = "left"): Verdict {
  const results = control?.results ?? []
  const values: string[] = []
  let changed = 0
  for (const result of results) {
    const spots = compareResults(baseline, result).filter((other) => {
      if (other.partId !== difference.partId) return false
      if (difference.hunk) return other.hunk ? touches(difference.hunk[side], other.hunk.left) : true
      // A row that comes or goes by itself makes everything in that row uncertain.
      if (difference.rowId) return other.rowId === undefined || (other.rowId === difference.rowId && (!other.columnId || !difference.columnId || other.columnId === difference.columnId))
      return true
    })
    if (spots.length > 0) changed++
    values.push(...spots.flatMap((spot) => (spot.after ? [spot.after] : [])))
  }
  return { kind: results.length === 0 ? "unknown" : changed > 0 ? "varies" : "steady", reruns: results.length, changed, values: [...new Set(values)] }
}

// ---- How two futures belong together ----

/** The future itself, then the one it was pulled from, and so on. */
export function lineage(futures: Future[], id: string): Future[] {
  const line: Future[] = []
  let at = futures.find((future) => future.id === id)
  while (at && !line.includes(at)) {
    line.push(at)
    const parentId = at.origin?.parentId
    at = futures.find((future) => future.id === parentId)
  }
  return line
}

export type Relation = {
  /** How many steps both share before they part. */
  shared: number
  /** The changes that lie between them. */
  changes: FieldChange[]
  /** Set if one was pulled straight out of the other. Only then can unchanged reruns say what a change did. */
  direct?: { parentId: string; stepId: string; baseline: "left" | "right" }
}

export function relate(futures: Future[], left: Future, right: Future): Relation {
  if (left.id === right.id) return { shared: left.steps.length, changes: [] }
  const [a, b] = [lineage(futures, left.id), lineage(futures, right.id)]
  const common = a.find((future) => b.includes(future))
  const apart = [...a.slice(0, common ? a.indexOf(common) : a.length), ...b.slice(0, common ? b.indexOf(common) : b.length)]
  const forks = apart.flatMap((future) => (future.origin ? [Math.max(0, future.steps.findIndex((step) => step.id === future.origin!.stepId))] : []))
  const child = right.origin?.parentId === left.id ? right : left.origin?.parentId === right.id ? left : undefined
  return {
    shared: common && forks.length > 0 ? Math.min(...forks) : 0,
    changes: apart.flatMap((future) => future.origin?.changes ?? []),
    direct: child?.origin && { parentId: child.origin.parentId, stepId: child.origin.stepId, baseline: child === right ? "left" : "right" },
  }
}

/** One moment on the map. After the fork, a step can be missing on one side. */
export type Column = {
  id: string
  shared: boolean
  left?: FutureStep
  right?: FutureStep
  /** From 0, the same, to 1. Null when it can't be told. */
  distance: number | null
}

const sameFields = (a: FutureStep, b: FutureStep) => JSON.stringify(a.fields?.map((f) => [f.id, f.value])) === JSON.stringify(b.fields?.map((f) => [f.id, f.value]))

/** Puts the same step of both futures in the same column. */
export function lineUp(left: Future, right: Future, shared: number): Column[] {
  const columns: Column[] = left.steps.slice(0, shared).map((step, index) => ({ id: step.id, shared: true, left: step, right: right.steps[index] ?? step, distance: 0 }))
  const [a, b] = [left.steps.slice(shared), right.steps.slice(shared)]
  let [i, j] = [0, 0]
  const pair = (l?: FutureStep, r?: FutureStep) => {
    let distance: number | null = 1
    if (l && r) {
      distance = r.status === "running" || l.status === "running" ? null : distanceOf(l.output, r.output)
      if (distance === 0 && !sameFields(l, r)) distance = 0.3
    } else if (right.status === "running" || left.status === "running") distance = null
    columns.push({ id: (l ?? r)!.id, shared: false, left: l, right: r, distance })
  }
  for (const change of diffArrays(a.map((step) => step.id), b.map((step) => step.id))) {
    for (let n = 0; n < change.value.length; n++) pair(change.added ? undefined : a[i++], change.removed ? undefined : b[j++])
  }
  // A step that moved shows up once per side, so its id is not enough as a key.
  const seen = new Set<string>()
  return columns.map((column) => {
    const id = seen.has(column.id) ? `${column.id} again` : column.id
    seen.add(column.id)
    return { ...column, id }
  })
}

/** The steps that lead from the changed one to the one that made a difference. Null if the run recorded no such way. */
export function pathBetween(steps: FutureStep[], fromId: string, toId: string | undefined): string[] | null {
  if (toId === undefined) return null
  const reached = new Set([fromId])
  for (const step of steps) if (step.reads?.some((id) => reached.has(id))) reached.add(step.id)
  if (!reached.has(toId)) return null
  const needed = new Set([toId])
  for (const step of steps.toReversed()) if (needed.has(step.id)) step.reads?.forEach((id) => reached.has(id) && needed.add(id))
  return steps.filter((step) => needed.has(step.id) && reached.has(step.id)).map((step) => step.id)
}

// ---- Playing both at once ----

/** Seconds after the fork at which each step ends. A step without a time counts as one second. */
export function endTimes(steps: FutureStep[], shared: number): number[] {
  let at = 0
  return steps.slice(shared).map((step) => (at += step.seconds ?? 1))
}

/** How far a future is after some seconds. `index` counts from its first own step and equals the number of steps once it is finished. */
export function placeAt(ends: number[], seconds: number): { index: number; part: number } {
  const index = ends.findIndex((end) => seconds < end)
  if (index < 0) return { index: ends.length, part: 0 }
  const start = index > 0 ? ends[index - 1]! : 0
  return { index, part: Math.max(0, seconds - start) / Math.max(0.001, ends[index]! - start) }
}
