"use client"

import * as React from "react"
import { Check, ChevronLeft, ChevronRight, Info, Maximize2, Pause, Play, RotateCw, Square, X } from "lucide-react"

import { ApprovalBar } from "@/registry/default/components/approval-bar"
import { DoubtMark, EndTable, FutureEnd, type EndMarks } from "@/registry/default/components/two-futures/future-end"
import { END, layoutFutures, placeBeside, type Side, type Spot } from "@/registry/default/lib/two-futures/futures-layout"
import { FuturesMap } from "@/registry/default/components/two-futures/futures-map"
import { NotChecked, ResultCompare, ResultView } from "@/registry/default/components/two-futures/result-compare"
import {
  changedFields,
  compareResults,
  compareText,
  controlFor,
  endTimes,
  fieldProblem,
  judge,
  lineUp,
  pathBetween,
  placeAt,
  relate,
  showField,
  type Control,
  type Difference,
  type Future,
  type FutureStep,
  type StepField,
  type Verdict,
} from "@/registry/default/lib/two-futures/two-futures-lib"
import { useFutures, type Rerun } from "@/registry/default/lib/two-futures/use-futures"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

const focus = "focus-visible:outline-2 focus-visible:outline-ring"
const small = cn(
  "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-[transform,background-color,color,opacity] active:scale-97 disabled:pointer-events-none disabled:opacity-45 motion-reduce:transition-none [&_svg]:size-3.5 [&_svg]:stroke-[1.75]",
  focus
)
const solid = cn(small, "bg-primary text-primary-foreground shadow-xs hover:opacity-90")
const outlined = cn(small, "border bg-background shadow-xs hover:bg-muted")
const ghost = cn(small, "text-muted-foreground hover:bg-muted hover:text-foreground")
const chip = cn(small, "rounded-full border bg-card px-3 tabular-nums shadow-xs hover:bg-muted")
const surface = "rounded-2xl border bg-card text-card-foreground shadow-lift"
const CARD = 272

const count = (amount: number, one: string, many = `${one}s`) => `${amount} ${amount === 1 ? one : many}`

function clock(seconds: number) {
  const total = Math.floor(seconds + 1e-6)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`
}

function duration(seconds: number) {
  if (seconds > 0 && seconds < 1) return "under 1s"
  const total = Math.round(seconds)
  const [min, s] = [Math.floor(total / 60), total % 60]
  return min > 0 ? `${min} min${s > 0 ? ` ${s}s` : ""}` : `${s}s`
}

/** The result, one step, or a moment while both futures play. */
type View = { kind: "result" } | { kind: "step"; column: number; side: Side } | { kind: "time"; seconds: number; playing: boolean }
type Draft = { parentId: string; stepId: string; values: { [fieldId: string]: string } }

/** The real size of something. Nothing that is measured here can change the size of the stage, so this can't go round in circles. */
function useSize<T extends HTMLElement>(start: { width: number; height: number }) {
  const [size, setSize] = React.useState(start)
  const ref = React.useCallback((element: T | null) => {
    if (!element) return
    const read = () => {
      const { offsetWidth: width, offsetHeight: height } = element
      if (width > 0 && height > 0) setSize((old) => (old.width === width && old.height === height ? old : { width, height }))
    }
    read()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(read)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return [size, ref] as const
}

const shine = "animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_40%,var(--foreground)_50%,var(--muted-foreground)_60%)] bg-size-[250%_100%] bg-clip-text text-transparent motion-reduce:animate-none"

// ---- Cards ----

function Output({ step, other, side }: { step: FutureStep; other?: FutureStep; side: Side }) {
  if (step.status === "running") return <p className={cn("w-fit", shine)}>Working on it</p>
  if (step.output === undefined) return <p className="text-muted-foreground">{step.status === "failed" ? "Broke off" : "Not recorded"}</p>
  if (other?.output === undefined || other.output === step.output) return <p className="whitespace-pre-line">{step.output}</p>
  const pieces = side === "left" ? compareText(step.output, other.output).left : compareText(other.output, step.output).right
  return (
    <p className="whitespace-pre-line">
      {pieces.map((piece, index) =>
        piece.hunk === undefined || !piece.text.trim() ? piece.text : <mark key={index} className="rounded-[4px] bg-foreground/10 box-decoration-clone text-inherit">{piece.text}</mark>
      )}
    </p>
  )
}

/** One step, with what a person can change about it. */
function StepBody({ step, other, side, onChange }: { step: FutureStep; other?: FutureStep; side: Side; onChange?: () => void }) {
  return (
    <>
      <div className="flex items-baseline gap-2">
        <h3 className="mr-auto min-w-0 text-[0.8125rem]/5 font-medium">{step.label}</h3>
        {step.seconds !== undefined && step.status !== "running" && <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{duration(step.seconds)}</span>}
      </div>
      {step.fields?.map((field) => {
        const before = other?.fields?.find((entry) => entry.id === field.id)
        const changed = before !== undefined && before.value !== field.value
        return (
          <div key={field.id} className="mt-1.5">
            <div className="text-xs/4 text-muted-foreground">{field.label}</div>
            <div className="text-lg/6 font-semibold tracking-tight wrap-anywhere">
              {showField(field)}
              {changed && <span className="ml-2 text-xs font-normal tracking-normal text-muted-foreground">not {showField(before)}</span>}
            </div>
          </div>
        )
      })}
      <div className="mt-1.5 max-h-28 overflow-y-auto text-xs/4.5 [scrollbar-width:thin]"><Output step={step} other={other} side={side} /></div>
      {step.status === "failed" && step.output !== undefined && <p className="mt-1.5 text-xs/4.5 font-medium">Failed</p>}
      {step.status === "held" && <p className="mt-1.5 text-xs/4.5 text-muted-foreground" title="This would change something outside the run, so it did not happen.">Held back, did not happen</p>}
      {step.unchecked && <p className="mt-2 flex gap-1.5 text-xs/4.5"><span><DoubtMark /></span> {step.unchecked}</p>}
      {onChange && <button type="button" className={cn(outlined, "mt-2.5")} onClick={onChange}>Change this step</button>}
    </>
  )
}

const input = "w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring max-sm:text-base"

function StepEditor({ step, values, onValues, onPlay, onCancel }: { step: FutureStep; values: Draft["values"]; onValues: (values: Draft["values"]) => void; onPlay: () => void; onCancel: () => void }) {
  const form = React.useRef<HTMLFormElement>(null)
  const id = React.useId()
  const problems = (step.fields ?? []).map((field) => fieldProblem(field, values[field.id] ?? field.value))
  const changes = changedFields(step, values)
  React.useEffect(() => form.current?.querySelector<HTMLElement>("input, textarea, [aria-pressed=true]")?.focus({ preventScroll: true }), [])

  return (
    <form
      ref={form}
      aria-label={`Change “${step.label}”`}
      className="min-w-0"
      onSubmit={(event) => {
        event.preventDefault()
        if (changes.length > 0 && !problems.some(Boolean)) onPlay()
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return
        event.preventDefault()
        onCancel()
      }}
    >
      <h3 className="text-[0.8125rem]/5 font-medium">{step.label}</h3>
      <div className="mt-2 mb-3 space-y-3">
        {step.fields?.map((field, index) => {
          const value = values[field.id] ?? field.value
          const set = (next: string) => onValues({ ...values, [field.id]: next })
          return (
            <div key={field.id}>
              <label id={`${id}${field.id}label`} htmlFor={field.type === "choice" ? undefined : `${id}${field.id}`} className="mb-1 flex gap-2 text-xs/4 text-muted-foreground">
                {field.label}
                {field.unit && ` (${field.unit})`}
                {value !== field.value && <Was field={field} />}
              </label>
              {field.type === "choice" ? (
                <div role="group" aria-labelledby={`${id}${field.id}label`} className="flex flex-wrap gap-1.5">
                  {field.options?.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={option.value === value}
                      onClick={() => set(option.value)}
                      className={cn(small, "border", option.value === value ? "border-foreground bg-primary text-primary-foreground" : "bg-background hover:bg-muted")}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              ) : field.type === "long" ? (
                <textarea id={`${id}${field.id}`} rows={4} value={value} onChange={(event) => set(event.target.value)} className={cn(input, "block py-2 leading-6")} />
              ) : (
                <input id={`${id}${field.id}`} inputMode={field.type === "number" ? "decimal" : undefined} value={value} onChange={(event) => set(event.target.value)} aria-invalid={problems[index] ? true : undefined} className={cn(input, "h-9 text-base font-semibold")} />
              )}
              {problems[index] && <p className={cn("mt-1 text-xs", flagged)}>{problems[index]}</p>}
            </div>
          )
        })}
      </div>
      <div className="flex items-center gap-1.5">
        <button type="submit" className={solid} disabled={changes.length === 0 || problems.some(Boolean)}>
          <Play aria-hidden /> Play from here
        </button>
        <button type="button" className={ghost} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}

const Was = ({ field }: { field: StepField }) => <span className="ml-auto truncate">was {showField(field)}</span>

// ---- What the differences mean ----

const kinds = { steady: "Likely your change", varies: "Changes by itself", unknown: "Cause not checked" }

function explain(verdict: Verdict, direct: boolean) {
  if (!direct) return "More than one change lies between these futures, so nothing says which one did this."
  if (verdict.kind === "unknown") return "Not known if your change did this. The agent may have given something else anyway."
  if (verdict.kind === "steady") return `This stayed the same in ${verdict.reruns === 1 ? "the only unchanged rerun" : `all ${verdict.reruns} unchanged reruns`}, so your change likely did it.`
  return `This also came out differently in ${verdict.changed} of ${count(verdict.reruns, "unchanged rerun")}, so it may not be your change.`
}

type DetailProps = {
  difference: Difference
  verdict: Verdict
  direct: boolean
  position: string
  /** False if the run recorded no way from the change to here. */
  traced: boolean
  onRerun?: () => void
  rerunLabel: string
  onMove: (by: number) => void
  onClose: () => void
}

function DifferenceDetail({ difference, verdict, direct, position, traced, onRerun, rerunLabel, onMove, onClose }: DetailProps) {
  const { kind } = difference
  const [before, after] = kind === "changed" ? [difference.before, difference.after] : [kind === "added" ? "None" : (difference.before ?? "Included"), kind === "removed" ? "None" : (difference.after ?? "Included")]
  const short = (before?.length ?? 0) + (after?.length ?? 0) < 24
  return (
    <div role="group" aria-label="The chosen difference">
      <div className="-mt-1 -mr-1.5 flex items-center">
        <span className="mr-auto min-w-0 truncate text-xs text-muted-foreground">{difference.label}</span>
        <button type="button" aria-label="Previous difference" className={cn(ghost, "size-7 px-0")} onClick={() => onMove(-1)}><ChevronLeft aria-hidden /></button>
        <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">{position}</span>
        <button type="button" aria-label="Next difference" className={cn(ghost, "size-7 px-0")} onClick={() => onMove(1)}><ChevronRight aria-hidden /></button>
        <button type="button" aria-label="Close" className={cn(ghost, "size-7 px-0")} onClick={onClose}><X aria-hidden /></button>
      </div>
      {before === undefined && after === undefined ? null : short ? (
        <p className="flex flex-wrap items-baseline gap-x-2 text-lg/7 font-semibold tracking-tight tabular-nums">
          <span className="font-normal text-muted-foreground">{before || "None"}</span>
          <ChevronRight aria-hidden className="size-3.5 self-center text-muted-foreground" />
          <span>{after || "None"}</span>
          {difference.delta && <span className="text-xs font-normal tracking-normal text-muted-foreground">{difference.delta}</span>}
        </p>
      ) : (
        <div className="max-h-36 space-y-1 overflow-y-auto text-[0.8125rem]/5 [scrollbar-width:thin]">
          <p className="text-muted-foreground">{before || "None"}</p>
          <p className="font-medium">{after || "None"}</p>
        </div>
      )}
      <details className="group mt-1.5 text-xs/4.5">
        <summary className={cn("flex cursor-pointer list-none items-center gap-1.5 rounded-sm [&::-webkit-details-marker]:hidden", focus)}>
          {verdict.kind === "unknown" || !direct ? <DoubtMark /> : (
            // One ring for each unchanged rerun, filled where this changed too.
            <span aria-hidden className="flex gap-0.5">{Array.from({ length: Math.min(12, verdict.reruns) }, (_, index) => <span key={index} className={cn("size-2 rounded-full border border-foreground", index < verdict.changed && "bg-foreground")} />)}</span>
          )}
          <span className="font-medium">{direct ? kinds[verdict.kind] : kinds.unknown}</span>
          <ChevronRight aria-hidden className="size-3 text-muted-foreground transition-transform group-open:rotate-90 motion-reduce:transition-none" />
        </summary>
        <p className="mt-1 text-muted-foreground">
          {explain(verdict, direct)}
          {verdict.kind === "varies" && verdict.values.length > 0 && verdict.values.join("").length < 90 && ` They gave ${verdict.values.join(", ")}.`}
        </p>
      </details>
      {direct && !traced && <p className="mt-1.5 flex items-center gap-1.5 text-xs/4.5" title="The run did not record how your change could have led here."><DoubtMark /> No recorded path from your change</p>}
      {onRerun && <button type="button" className={cn(outlined, "mt-2.5")} onClick={onRerun}><RotateCw aria-hidden /> {rerunLabel}</button>}
    </div>
  )
}

// ---- All futures ----

function Thumb({ future, shared }: { future: Future; shared: number }) {
  const at = 6 + (shared / Math.max(1, future.steps.length)) * 34
  const root = !future.origin
  return (
    <svg aria-hidden viewBox="0 0 56 24" className="h-5 w-11 shrink-0 fill-none" strokeWidth="1.75" strokeLinecap="round">
      <path d={root ? "M3 12H53" : `M3 7H53`} className={root ? "stroke-foreground" : "stroke-foreground/25"} />
      {!root && <path d={`M3 7H${at - 4}C${at + 3} 7 ${at} 18 ${at + 8} 18H53`} className="stroke-foreground" strokeDasharray={future.status === "running" ? "2 4" : undefined} />}
      {!root && <circle cx={at + 8} cy="18" r="3" className="fill-foreground stroke-background" />}
    </svg>
  )
}

export type TwoFuturesProps = Omit<React.ComponentProps<"section">, "title" | "children" | "about" | "ref"> & {
  /** What the agent was asked, such as "Plan the spring reorder". */
  title: string
  /** The run that really happened. Use a `key` to switch to another run. */
  run: Future
  /** Futures that were already played, oldest first. */
  defaultFutures?: Future[]
  /** Unchanged reruns that were already done. */
  defaultControls?: Control[]
  /**
   * Plays the run on from one step. Yield each step as it starts and ends, then the result. Don't do anything that
   * reaches outside the run: send such a step with status "held". Throw if it fails.
   */
  rerun: Rerun
  /** Runs once the person chose a future and the countdown ended. Without it there is nothing to choose. */
  onKeep?: (future: Future) => void | Promise<unknown>
  onFuturesChange?: (futures: Future[]) => void
  /** Opens behind the small “i”, for what people should know about this run. */
  about?: React.ReactNode
  /** How many unchanged reruns one check does. */
  checkTimes?: number
}

/** Pull one step out of an agent's run, change it, and see what would have become different. */
export function TwoFutures({ title, run, defaultFutures = [], defaultControls = [], rerun, onKeep, onFuturesChange, about, checkTimes = 3, className, onKeyDown, ...props }: TwoFuturesProps) {
  const { futures, controls, branch, again, check, stop } = useFutures(run, defaultFutures, defaultControls, rerun, onFuturesChange)
  const newest = defaultFutures.at(-1)
  const [rightId, setRightId] = React.useState<string | null>(newest?.id ?? null)
  const [leftId, setLeftId] = React.useState<string>(newest?.origin?.parentId ?? run.id)
  const [view, setView] = React.useState<View>({ kind: "result" })
  const [draft, setDraft] = React.useState<Draft | null>(null)
  const [chosenId, setChosenId] = React.useState<string | null>(null)
  const [filter, setFilter] = React.useState<Verdict["kind"] | null>(null)
  const [elapsed, setElapsed] = React.useState(0)
  const [panel, setPanel] = React.useState<"unchecked" | "full" | "keep" | null>(null)
  const [keptId, setKeptId] = React.useState<string | null>(null)
  const [stage, stageRef] = useSize<HTMLElement>({ width: 1280, height: 780 })
  const [leftEnd, leftEndRef] = useSize<HTMLDivElement>({ width: END.width, height: 240 })
  const [rightEnd, rightEndRef] = useSize<HTMLDivElement>({ width: END.width, height: 240 })
  const [card, cardRef] = useSize<HTMLDivElement>({ width: CARD, height: 170 })

  // While a step is being changed, the new future is only the past and that step.
  const parent = draft ? futures.find((future) => future.id === draft.parentId) : undefined
  const draftFuture = React.useMemo((): Future | null => {
    const at = parent?.steps.findIndex((step) => step.id === draft?.stepId) ?? -1
    if (!parent || !draft || at < 0) return null
    return { id: "draft", name: "The new future", status: "stopped", steps: parent.steps.slice(0, at + 1), origin: { parentId: parent.id, stepId: draft.stepId, changes: [] } }
  }, [parent, draft?.stepId])

  const left = parent ?? futures.find((future) => future.id === leftId) ?? futures[0]!
  const right = draftFuture ?? futures.find((future) => future.id === rightId) ?? null
  const live = right !== null && right.status === "running"
  const relation = React.useMemo(() => (right ? relate(draftFuture ? [...futures, draftFuture] : futures, left, right) : null), [futures, left, right, draftFuture])
  const shared = relation?.shared ?? left.steps.length
  const columns = React.useMemo(() => lineUp(left, right ?? left, shared), [left, right, shared])
  const names = { left: left.name, right: right?.name ?? "" }

  // ---- What differs ----
  const differences = React.useMemo(() => (left.result && right?.result ? compareResults(left.result, right.result) : null), [left, right])
  const direct = relation?.direct
  const control = direct && controlFor(controls, direct.parentId, direct.stepId)
  const verdicts = React.useMemo(() => {
    const baseline = direct?.baseline === "right" ? right?.result : left.result
    return new Map((differences ?? []).map((difference) => [difference.id, judge(difference, baseline ?? [], control, direct?.baseline)]))
  }, [differences, control, direct?.baseline, left, right])
  const tally = { steady: 0, varies: 0, unknown: 0 }
  verdicts.forEach((verdict) => tally[verdict.kind]++)
  const kept = differences?.filter((difference) => !filter || verdicts.get(difference.id)?.kind === filter) ?? []
  const faded = new Set(differences?.filter((difference) => !kept.includes(difference)).map((difference) => difference.id))
  const chosen = view.kind === "result" ? differences?.find((difference) => difference.id === chosenId) : undefined
  const changedSide = direct?.baseline === "right" ? left : right
  const path = chosen && direct && changedSide ? pathBetween(changedSide.steps, direct.stepId, chosen.from) : null

  // ---- Where both futures are ----
  const time = React.useMemo(() => {
    const own = (side: Side) => columns.flatMap((column, index) => (!column.shared && column[side] ? [index] : []))
    return { left: { ends: endTimes(left.steps, shared), at: own("left") }, right: { ends: endTimes(right?.steps ?? [], shared), at: own("right") } }
  }, [columns, left, right, shared])
  const length = Math.max(time.left.ends.at(-1) ?? 0, time.right.ends.at(-1) ?? 0)
  const seconds = live ? elapsed : view.kind === "time" ? view.seconds : Infinity

  const placeOf = (side: Side) => {
    const { ends, at } = time[side]
    const future = side === "left" ? left : right
    if (!future) return { head: columns.length, step: undefined, finished: true }
    let place = placeAt(ends, seconds)
    if (side === "right" && (live || future.status !== "done")) {
      // While it works, or after it broke off, it is where its last step is.
      const last = ends.length - 1
      if (live || seconds === Infinity) place = { index: last, part: live && future.steps.at(-1)?.status === "running" ? 0.6 : 1 }
    }
    if (place.index >= at.length) return { head: columns.length, step: undefined, finished: true }
    const to = at[place.index] ?? shared
    const from = place.index > 0 ? at[place.index - 1]! : shared - 1
    return { head: Math.max(0, from + (to - from) * place.part), step: future.steps[shared + place.index], finished: false }
  }
  const [placeLeft, placeRight] = [placeOf("left"), placeOf("right")]
  const playing = live || (view.kind === "time" && view.playing)

  React.useEffect(() => {
    if (!live) return
    const started = performance.now()
    setElapsed(0)
    const timer = setInterval(() => setElapsed((performance.now() - started) / 1000), 60)
    return () => clearInterval(timer)
  }, [live, rightId])

  const replaying = view.kind === "time" && view.playing && !live
  React.useEffect(() => {
    if (!replaying) return
    // Long runs are sped up, so a replay never takes more than a few seconds.
    const speed = Math.max(1, length / 7)
    let last = performance.now()
    const timer = setInterval(() => {
      const now = performance.now()
      const passed = ((now - last) / 1000) * speed
      last = now
      setView((old) => {
        if (old.kind !== "time") return old
        const next = old.seconds + passed
        return next >= length ? { kind: "result" } : { ...old, seconds: next }
      })
    }, 50)
    return () => clearInterval(timer)
  }, [replaying, length])

  // ---- What a person can do ----
  const pullOut = (side: Side, step: FutureStep) => {
    const from = side === "right" && right && !draft ? right : left
    setDraft({ parentId: from.id, stepId: step.id, values: {} })
    setPanel(null)
    setView({ kind: "result" })
    setChosenId(null)
  }
  const compare = (id: string) => {
    const future = futures.find((other) => other.id === id)!
    setDraft(null)
    setChosenId(null)
    setFilter(null)
    setPanel(null)
    setView({ kind: "result" })
    setRightId(future.origin ? id : null)
    setLeftId(future.origin?.parentId ?? id)
  }
  const play = () => {
    if (!draft || !parent) return
    const id = branch(parent, draft.stepId, draft.values)
    if (!id) return
    setDraft(null)
    setLeftId(parent.id)
    setRightId(id)
    setFilter(null)
    setView({ kind: "result" })
  }
  const move = (by: number, kind = filter) => {
    const list = (differences ?? []).filter((difference) => !kind || verdicts.get(difference.id)?.kind === kind)
    if (list.length === 0) return
    const at = list.findIndex((difference) => difference.id === chosenId)
    setFilter(kind)
    setPanel(null)
    setView({ kind: "result" })
    setChosenId(list[at < 0 ? (by > 0 ? 0 : list.length - 1) : (at + by + list.length) % list.length]!.id)
  }
  const letGo = () => {
    setChosenId(null)
    setFilter(null)
    setView({ kind: "result" })
  }
  const rerunTimes = () => direct && void check(futures.find((future) => future.id === direct.parentId)!, direct.stepId, checkTimes)
  const showTime = (next: View) => {
    setChosenId(null)
    setFilter(null)
    setPanel(null)
    setView(next)
  }

  // ---- Where everything stands ----
  const result = columns.length
  const forked = right !== null
  const apart = React.useMemo(() => {
    let held = 0.5
    return columns.map((column) => (column.shared ? null : (held = draft ? 1 : (column.distance ?? held))))
  }, [columns, draft])
  const layout = layoutFutures({
    ...stage,
    apart,
    forked,
    resultApart: draft ? 1 : differences ? (differences.length === 0 ? 0 : Math.min(1, 0.3 + differences.length / 14)) : (apart.at(-1) ?? 0.5),
    ends: { left: leftEnd.height, right: rightEnd.height },
  })
  const { wide } = layout
  const lanes = layout.end.x - 16

  const timed = live || view.kind === "time"
  const columnOf = (side: Side, step?: FutureStep) => columns.findIndex((column) => !column.shared && column[side] === step)
  const picked = view.kind === "step" && !draft ? columns[view.column] : undefined
  const pickedSide: Side = view.kind === "step" && right && !picked?.shared ? view.side : "left"
  const pickedStep = picked?.[pickedSide]
  const shown = draft
    ? { left: shared, right: shared }
    : timed
      ? { left: placeLeft.finished ? result : columnOf("left", placeLeft.step), right: placeRight.finished ? result : columnOf("right", placeRight.step) }
      : view.kind === "step"
        ? { left: picked?.shared || pickedSide === "left" ? view.column : -1, right: picked && !picked.shared && pickedSide === "right" ? view.column : -1 }
        : { left: wide ? -1 : result, right: wide ? -1 : result }
  // A new future that broke off can be played again, so nothing should hang on it.
  const canPullFrom = (future: Future | null) => !live && !draft && future !== null && (future.status === "done" || !future.origin)
  const canPull = (future: Future | null, step?: FutureStep) => canPullFrom(future) && (step?.fields?.length ?? 0) > 0 && step?.status !== "running"
  const threads =
    control && !draft
      ? { side: direct!.baseline, from: shared, done: control.results.length, wanted: control.wanted, running: control.status === "running" }
      : null
  const area = { left: 12, right: lanes, top: 56, bottom: stage.height - 84 }
  const beside = (side: Side, column: number, size: { width: number; height: number }) =>
    placeBeside({ x: layout.x(column), y: layout.y(side, column) }, side === "left" && !columns[column]?.shared && forked ? "up" : "down", size, area)

  const openCard: { key: string; side: Side; column: number; body: React.ReactNode } | null = draft && parent
    ? {
        key: `draft/${draft.parentId}/${draft.stepId}`,
        side: "right",
        column: shared,
        body: <StepEditor step={parent.steps[shared]!} values={draft.values} onValues={(values) => setDraft({ ...draft, values })} onPlay={play} onCancel={() => setDraft(null)} />,
      }
    : pickedStep && view.kind === "step"
      ? {
          key: `step/${pickedSide}/${pickedStep.id}`,
          side: pickedSide,
          column: view.column,
          body: (
            <StepBody
              step={pickedStep}
              other={right && !picked!.shared ? picked![pickedSide === "left" ? "right" : "left"] : undefined}
              side={pickedSide}
              onChange={canPull(pickedSide === "left" ? left : right, pickedStep) ? () => pullOut(pickedSide, pickedStep) : undefined}
            />
          ),
        }
      : null
  const cardSpot = openCard && beside(openCard.side, openCard.column, { width: CARD, height: card.height })
  /** Where the line from a step meets its card. */
  const edgeOf = (spot: Spot, node: Spot): Spot =>
    node.y < spot.y || node.y > spot.y + card.height
      ? { x: Math.max(spot.x + 16, Math.min(spot.x + CARD - 16, node.x)), y: node.y < spot.y ? spot.y : spot.y + card.height }
      : { x: node.x < spot.x ? spot.x : spot.x + CARD, y: node.y }

  // ---- The chosen difference is tied to both places where it shows ----
  const root = React.useRef<HTMLElement | null>(null)
  const rootRef = React.useCallback((element: HTMLElement | null) => {
    root.current = element
    return stageRef(element)
  }, [stageRef])
  const [ties, setTies] = React.useState<Spot[]>([])
  const chosenKey = wide && chosen ? chosen.id : null
  React.useLayoutEffect(() => {
    const element = root.current
    if (!element || chosenKey === null) return setTies((old) => (old.length === 0 ? old : []))
    const box = element.getBoundingClientRect()
    const next = [...element.querySelectorAll<HTMLElement>("[data-mark]")].flatMap((mark): Spot[] => {
      if (mark.dataset.mark !== chosenKey) return []
      const end = mark.closest("[data-slot=future-end]")
      if (!end) return []
      const [own, around] = [mark.getBoundingClientRect(), end.getBoundingClientRect()]
      return [{ x: around.left - box.left, y: Math.round(Math.max(around.top + 12, Math.min(around.bottom - 12, own.top + own.height / 2)) - box.top) }]
    })
    setTies((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next))
  }, [chosenKey, stage, leftEnd.height, rightEnd.height])
  React.useEffect(() => {
    if (chosen) root.current?.querySelectorAll<HTMLElement>("[data-mark][data-side=right]").forEach((mark) => mark.dataset.mark === chosen.id && mark.scrollIntoView?.({ block: "nearest" }))
  }, [chosen])
  React.useEffect(() => {
    root.current?.querySelector<HTMLElement>("[data-active=true]")?.scrollIntoView?.({ block: "nearest", inline: "nearest" })
  }, [rightId])
  const detailAt = { x: lanes - 20 - CARD, y: Math.max(area.top, Math.min(area.bottom - card.height, (layout.end.left + layout.end.right) / 2 - card.height / 2)) }

  // ---- What nobody checked ----
  const heldSteps = right?.steps.filter((step) => step.status === "held") ?? []
  const doubts = right && !draft && !live
    ? [
        ...right.steps.flatMap((step) => (step.unchecked ? [{ key: `step/${step.id}`, label: step.label, text: step.unchecked, stepId: step.id }] : [])),
        ...(right.result ?? []).flatMap((part) => (part.unchecked ? [{ key: `part/${part.id}`, label: part.label, text: part.unchecked, stepId: part.from }] : [])),
      ]
    : []
  const causeOpen = !live && !draft && differences !== null && differences.length > 0 && tally.unknown > 0
  const brokenOff = control?.status === "failed" ? control.wanted - control.results.length : 0
  const unchecked = doubts.length + (causeOpen ? 1 : 0) + (brokenOff > 0 ? 1 : 0)
  const rerunning = control?.status === "running" && !draft && !live
  const rerunLabel = control?.results.length ? `Rerun ${checkTimes} more` : `Rerun ${checkTimes} times unchanged`
  const goToStep = (id?: string) => {
    const column = columns.findIndex((entry) => entry.right?.id === id || entry.left?.id === id)
    if (column < 0) return
    showTime({ kind: "step", column, side: columns[column]!.right?.id === id ? "right" : "left" })
  }

  // How far apart both futures are over time.
  const profile = React.useMemo(() => {
    const { ends, at } = time.right.ends.length > 0 ? time.right : time.left
    return Array.from({ length: 48 }, (_, index) => {
      const { index: step } = placeAt(ends, ((index + 0.5) / 48) * length)
      return at[step] === undefined ? (differences?.length ? 1 : 0) : (apart[at[step]!] ?? 0)
    })
  }, [time, length, apart, differences])
  const now = Math.min(seconds, length)

  const marks: EndMarks = {
    verdicts,
    chosenId: chosen?.id ?? null,
    faded,
    onChoose: (id) => {
      setPanel(null)
      setView({ kind: "result" })
      setChosenId(id === chosenId ? null : id)
    },
  }
  const back = () => {
    if (panel) setPanel(null)
    else if (draft) setDraft(null)
    else letGo()
  }
  const busy = panel === "keep"
  const both = left.result && right?.result && differences && !draft && !live ? { left: left.result, right: right.result } : null
  const full = both ?? (left.result ?? right?.result ? { one: (left.result ?? right?.result)! } : null)

  const seeAll = full && !live && !draft && (
    <button type="button" aria-label="See all" title="See all" className={cn(ghost, "size-7 px-0")} onClick={() => { letGo(); setPanel("full") }}>
      <Maximize2 aria-hidden />
    </button>
  )
  const keep = onKeep && right && both && right.status === "done" && (
    keptId === right.id
      ? <span className="flex h-7 shrink-0 items-center gap-1.5 text-[0.8125rem] font-medium"><Check aria-hidden className="size-4 text-success" /> In use</span>
      : <button type="button" className={cn(solid, "h-7")} onClick={() => { letGo(); setPanel("keep") }}>Use it</button>
  )
  const broken = right && !draft && !live && right.status !== "done" && (
    <>
      <p className="text-[0.9375rem]/6 font-semibold tracking-tight">{right.status === "failed" ? "Broke off" : "You stopped it"}</p>
      {right.error && <p className="text-xs/4.5 wrap-anywhere text-muted-foreground">{right.error}</p>}
      <button type="button" className={cn(outlined, "mt-2.5")} onClick={() => again(right)}><RotateCw aria-hidden /> Play it again</button>
    </>
  )
  const compareWith = futures.length > 2 && right && !draft && !live ? (
    <select
      aria-label="Compare with"
      value={left.id}
      onChange={(event) => {
        setLeftId(event.target.value)
        setPanel(null)
        letGo()
      }}
      className={cn("-ml-1 h-6 max-w-full min-w-0 rounded-md bg-transparent px-0.5 text-xs text-muted-foreground hover:bg-muted", focus)}
    >
      {futures.filter((future) => future.id !== right.id && future.status !== "running").map((future) => <option key={future.id} value={future.id}>{future.name}</option>)}
    </select>
  ) : <span className="truncate text-xs/6 text-muted-foreground">{left.name}</span>

  const endOf = (side: Side) => {
    const future = side === "left" ? left : right
    if (!future) return null
    const waiting = side === "right" && (draft !== null || live)
    const place = side === "left" ? placeLeft : placeRight
    const y = layout.end[side]
    const height = Math.min(side === "left" ? leftEnd.height : rightEnd.height, layout.end.limit)
    return (
      <div
        key={`end-${side}`}
        ref={side === "left" ? leftEndRef : rightEndRef}
        data-slot="future-end"
        role="group"
        aria-label={side === "left" ? `Result of ${left.name}` : `Result of ${names.right}`}
        className={cn(
          "absolute top-0 left-0 flex flex-col overflow-hidden transition-[transform,opacity] duration-400 ease-out motion-reduce:transition-none",
          waiting ? "rounded-2xl border border-dashed border-foreground/25" : surface,
          !waiting && timed && !place.finished && "opacity-35",
          draft && side === "left" && "opacity-35"
        )}
        style={{ width: layout.end.width, maxHeight: layout.end.limit, transform: `translate(${layout.end.x}px, ${y - height / 2}px)` }}
      >
        <div className="flex min-h-9 shrink-0 items-center gap-2 px-3.5 pt-2">
          <span className="mr-auto flex min-w-0">{side === "left" ? compareWith : <span className="truncate text-xs/6 font-medium">{names.right}</span>}</span>
          {!waiting && future.result && (side === "right" || !forked) && <span className="-mr-1.5 flex shrink-0 items-center gap-1">{seeAll}{keep}</span>}
        </div>
        <div className="min-h-0 overflow-y-auto px-3.5 pb-3 [scrollbar-width:none]">
          {waiting ? (
            <p className={cn("w-fit text-2xl/8 font-semibold tracking-tight", live ? shine : "text-muted-foreground/60")}>{live ? "Playing" : "?"}</p>
          ) : side === "right" && broken ? broken : future.result ? (
            <FutureEnd result={future.result} other={both ? (side === "left" ? both.right : both.left) : undefined} side={side} differences={both ? differences! : []} marks={marks} />
          ) : (
            <p className="text-[0.8125rem]/5 text-muted-foreground">No result</p>
          )}
        </div>
      </div>
    )
  }

  /** What each future does at this moment. */
  const nowCard = (side: Side) => {
    const [place, step] = side === "left" ? [placeLeft, placeLeft.step] : [placeRight, placeRight.step]
    const column = columnOf(side, step)
    if (!timed || draft || place.finished || !step || column < 0) return null
    const other = columns[column]?.[side === "left" ? "right" : "left"]
    const body = (
      <>
        {!wide && <p className="truncate text-xs/4 text-muted-foreground">{names[side]}</p>}
        <p className="truncate text-[0.8125rem]/5 font-medium">{step.label}</p>
        <div className="line-clamp-2 text-xs/4.5"><Output step={step} other={other?.status === "running" ? undefined : other} side={side} /></div>
      </>
    )
    if (!wide) return <div key={`now-${side}`} data-slot="future-now" className={cn(surface, "min-w-0 flex-1 p-3 shadow-xs")}>{body}</div>
    const spot = beside(side, column, { width: 208, height: 76 })
    return (
      <div key={`now-${side}`} data-slot="future-now" className={cn(surface, "pointer-events-none absolute top-0 left-0 flex h-19 w-52 flex-col px-3 py-2 transition-transform duration-400 ease-out motion-reduce:transition-none")} style={{ transform: `translate(${spot.x}px, ${spot.y}px)` }}>
        {body}
      </div>
    )
  }

  const detail = chosen && (
    <DifferenceDetail
      key={chosen.id}
      difference={chosen}
      verdict={verdicts.get(chosen.id)!}
      direct={direct !== undefined}
      position={`${(kept.includes(chosen) ? kept : differences!).indexOf(chosen) + 1}/${(kept.includes(chosen) ? kept : differences!).length}`}
      traced={path !== null}
      onRerun={direct && !rerunning && verdicts.get(chosen.id)!.kind === "unknown" ? rerunTimes : undefined}
      rerunLabel={rerunLabel}
      onMove={move}
      onClose={letGo}
    />
  )
  const map = (
    <FuturesMap
      layout={layout}
      columns={columns}
      forked={forked}
      names={names}
      heads={{ left: placeLeft.head, right: draft ? shared : placeRight.head }}
      moving={playing}
      shown={shown}
      links={wide && openCard && cardSpot ? [{ side: openCard.side, column: openCard.column, to: edgeOf(cardSpot, { x: layout.x(openCard.column), y: layout.y(openCard.side, openCard.column) }) }] : []}
      path={path}
      draft={draft !== null}
      threads={threads}
      pullable={{ left: canPullFrom(left), right: canPullFrom(right) }}
      onSelect={(next, side) => {
        if (draft || live) return
        if (next >= result || (view.kind === "step" && view.column === next && pickedSide === side)) return showTime({ kind: "result" })
        showTime({ kind: "step", column: next, side })
      }}
      onPull={pullOut}
    />
  )

  const bar = right && !draft && !busy && right.status !== "failed" && (
    <div data-slot="futures-bar" className={cn(surface, "absolute bottom-3 flex items-center gap-2.5 p-2 sm:bottom-4")} style={wide ? { width: Math.min(560, lanes - 40), left: Math.max(20, (lanes - Math.min(560, lanes - 40)) / 2) } : { left: 12, right: 12 }}>
      {live ? (
        <button type="button" aria-label="Stop" className={cn(small, "size-9 px-0 hover:bg-muted [&_svg]:size-4")} onClick={() => stop(right.id)}><Square aria-hidden /></button>
      ) : (
        <button
          type="button"
          aria-label={replaying ? "Pause" : "Play both futures"}
          className={cn(small, "size-9 px-0 hover:bg-muted [&_svg]:size-4")}
          onClick={() => showTime(replaying ? { kind: "time", seconds: view.seconds, playing: false } : { kind: "time", seconds: view.kind === "time" ? view.seconds : 0, playing: true })}
        >
          {replaying ? <Pause aria-hidden /> : <Play aria-hidden />}
        </button>
      )}
      <span className="w-9 shrink-0 text-[0.9375rem]/5 font-semibold tabular-nums">{clock(live ? elapsed : now)}</span>
      {live ? <span className={cn("text-[0.8125rem]", shine)}>Playing both futures</span> : (
        <div className="relative h-8 min-w-0 flex-1">
          <svg aria-hidden width="100%" height="100%" viewBox={`0 0 ${profile.length} 2`} preserveAspectRatio="none" className="absolute inset-0">
            {profile.map((part, index) => {
              const past = (index + 0.5) / profile.length <= now / (length || 1)
              const tall = 0.06 + part * 0.9
              return (
                <g key={index} className={cn(!past && "opacity-30")}>
                  <rect x={index + 0.14} width={0.72} y={1 - tall} height={tall} className="fill-foreground/35" />
                  <rect x={index + 0.14} width={0.72} y={1} height={tall} className="fill-foreground/80" />
                </g>
              )
            })}
          </svg>
          <span aria-hidden className="pointer-events-none absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-foreground" style={{ left: `${(now / (length || 1)) * 100}%` }} />
          <input
            type="range"
            aria-label="Time since the changed step"
            aria-valuetext={`${duration(now)} of ${duration(length)}`}
            min={0}
            max={length}
            step={length / 200 || 1}
            value={now}
            onChange={(event) => {
              const next = Number(event.target.value)
              showTime(next >= length ? { kind: "result" } : { kind: "time", seconds: next, playing: false })
            }}
            className={cn("absolute inset-0 m-0 size-full cursor-ew-resize touch-none opacity-0 focus-visible:opacity-100 focus-visible:[appearance:none] focus-visible:bg-transparent focus-visible:[&::-moz-range-thumb]:opacity-0 focus-visible:[&::-webkit-slider-thumb]:opacity-0", focus)}
          />
        </div>
      )}
      {!live && <span className="shrink-0 pr-2 text-xs text-muted-foreground tabular-nums">{clock(length)}</span>}
    </div>
  )

  const chips = right && !draft && !live && right.status === "done" && (
    <div className="flex flex-wrap items-center gap-2">
      {rerunning && (
        <button type="button" className={chip} onClick={() => stop(`${direct!.parentId}/${direct!.stepId}`)}>
          <Square aria-hidden /> Stop, {control!.results.length} of {control!.wanted} done
        </button>
      )}
      {differences && differences.length === 0 && <span className={cn(chip, "pointer-events-none text-muted-foreground")}>Same result</span>}
      {differences && differences.length > 0 && (tally.unknown > 0 ? (
        <button type="button" aria-label={`${count(differences.length, "difference")}, show the next`} onClick={() => move(1, null)} className={cn(chip, chosen && "bg-muted")}>
          {count(differences.length, "difference")} <ChevronRight aria-hidden className="-mr-1 text-muted-foreground" />
        </button>
      ) : (["steady", "varies"] as const).filter((kind) => tally[kind] > 0).map((kind) => (
        <button key={kind} type="button" aria-label={`${kinds[kind]}: ${tally[kind]}, show the next`} onClick={() => move(1, kind)} className={cn(chip, filter === kind && "border-foreground/60")}>
          <span className="font-semibold">{tally[kind]}</span>
          <span className={cn(kind === "varies" && "underline decoration-dashed decoration-1 underline-offset-4")}>{kind === "steady" ? "likely yours" : "by itself"}</span>
          <ChevronRight aria-hidden className="-mr-1 text-muted-foreground" />
        </button>
      )))}
      {unchecked > 0 && (
        <button type="button" aria-expanded={panel === "unchecked"} onClick={() => { letGo(); setPanel(panel === "unchecked" ? null : "unchecked") }} className={cn(chip, panel === "unchecked" && "bg-muted")}>
          <DoubtMark /> {unchecked} not checked
        </button>
      )}
    </div>
  )

  return (
    <section
      ref={rootRef}
      aria-label={title}
      data-slot="two-futures"
      className={cn("@container relative h-[46rem] min-h-[34rem] w-full overflow-hidden bg-sidebar text-sm text-foreground", className)}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        if (event.key === "Escape" && !event.defaultPrevented) back()
      }}
      {...props}
    >
      {wide && (
        <>
          <div className="absolute inset-0" onClick={(event) => (event.target as Element).closest("button") === null && !draft && !timed && (setPanel(null), letGo())}>{map}</div>
          {chosen && (
            <svg aria-hidden className="pointer-events-none absolute inset-0 size-full fill-none stroke-foreground/50">
              {ties.map((tie, index) => {
                const from = { x: detailAt.x + CARD, y: Math.max(detailAt.y + 20, Math.min(detailAt.y + card.height - 20, tie.y)) }
                const bend = (from.x + tie.x) / 2
                return <path key={index} d={`M${from.x} ${from.y}C${bend} ${from.y} ${bend} ${tie.y} ${tie.x} ${tie.y}`} />
              })}
            </svg>
          )}
          {endOf("left")}
          {endOf("right")}
          {nowCard("left")}
          {nowCard("right")}
          {(openCard || detail) && (
            <div
              key={openCard?.key ?? "difference"}
              ref={cardRef}
              data-slot="futures-card"
              className={cn("absolute top-0 left-0 z-10", !openCard && "transition-transform duration-200 motion-reduce:transition-none")}
              style={{ width: CARD, transform: `translate(${(cardSpot ?? detailAt).x}px, ${(cardSpot ?? detailAt).y}px)` }}
            >
              <div className={cn(surface, "animate-agent-in p-3 motion-reduce:animate-none")}>{openCard?.body ?? detail}</div>
            </div>
          )}
        </>
      )}

      {!wide && (
        <div className="absolute inset-0 overflow-y-auto pt-22 pb-24">
          {map}
          <div className="space-y-3 px-3">
            {chips}
            {timed && !draft && <div className="flex gap-2.5">{nowCard("left")}{nowCard("right")}</div>}
            {broken && <div className={cn(surface, "p-3.5")}>{broken}</div>}
            {both ? (
              <div className={cn(surface, "overflow-hidden", view.kind === "time" && "opacity-35")}>
                {futures.length > 2 && <div className="flex border-b px-4 py-1.5">{compareWith}</div>}
                {differences!.length > 0 ? <EndTable differences={differences!} names={names} marks={marks} /> : <p className="p-4 text-muted-foreground">The same result</p>}
                <div className="flex items-center justify-between gap-2 border-t px-4 py-2.5">{keep || <span />}{seeAll}</div>
              </div>
            ) : !live && !draft && (
              <div className={cn(surface, "p-3.5")}>
                <p className="truncate text-xs/6 text-muted-foreground">{left.result || !right?.result ? left.name : right.name}</p>
                {full ? <FutureEnd result={(left.result ?? right?.result)!} side="left" differences={[]} marks={marks} /> : <p className="text-muted-foreground">No result</p>}
              </div>
            )}
          </div>
        </div>
      )}
      {!wide && (openCard || detail) && (
        <div key={openCard?.key ?? "difference"} data-slot="futures-card" className={cn(surface, "absolute inset-x-3 z-10 max-h-80 animate-agent-rise overflow-y-auto p-3.5 [scrollbar-width:none] motion-reduce:animate-none", bar ? "bottom-19" : "bottom-3")}>
          {openCard?.body ?? detail}
        </div>
      )}

      <header className={cn("pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-4 p-3 *:pointer-events-auto sm:px-5 sm:pt-4", !wide && "bg-sidebar")}>
        <div className="min-w-0 flex-1">
          <div className="flex w-fit max-w-full items-center">
            <h2 className="truncate px-1 text-base/7 font-semibold">{title}</h2>
            <details className="relative ml-1 shrink-0" onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && event.currentTarget.removeAttribute("open")}>
              <summary aria-label="About this" className={cn("grid size-7 cursor-pointer list-none place-items-center rounded-full text-muted-foreground transition-colors hover:text-foreground [&::-webkit-details-marker]:hidden", focus)}><Info aria-hidden className="size-4 stroke-[1.75]" /></summary>
              <div tabIndex={-1} className={cn(surface, "absolute top-8 left-1/2 z-30 w-64 max-w-[70vw] -translate-x-1/2 space-y-2 p-3 text-xs/4.5 text-muted-foreground outline-none")}>
                <p>Pull a step out of a line to change it. The further apart the lines, the more that step differs.</p>
                {about && <div>{about}</div>}
              </div>
            </details>
          </div>
          {futures.length > 1 && (
            <div role="group" aria-label="Futures" className={cn("-mx-1 mt-0.5 flex gap-1 overflow-x-auto p-1 [scrollbar-width:none]", wide && "w-fit max-w-full")}>
              {futures.map((future) => {
                const active = !draft && future.id === (right?.id ?? left.id)
                return (
                  <button
                    key={future.id}
                    type="button"
                    aria-pressed={active}
                    data-active={active}
                    onClick={() => compare(future.id)}
                    className={cn("flex h-8 max-w-56 shrink-0 items-center gap-2 rounded-full border pr-3 pl-2 text-xs transition-colors", focus, active ? "bg-card shadow-xs" : "border-transparent text-muted-foreground hover:bg-foreground/5 hover:text-foreground")}
                  >
                    <Thumb future={future} shared={future.origin ? future.steps.findIndex((step) => step.id === future.origin!.stepId) : 0} />
                    <span className="min-w-0 truncate">{future.name}</span>
                    {future.status !== "done" && future.origin && <span className="text-muted-foreground">{future.status === "running" ? "Playing" : future.status === "failed" ? "Failed" : "Stopped"}</span>}
                  </button>
                )
              })}
            </div>
          )}
        </div>
        {wide && chips}
      </header>

      {panel === "unchecked" && unchecked > 0 && (
        <div data-slot="futures-unchecked" className={cn(surface, "absolute top-14 right-5 z-20 max-h-[calc(100%-9rem)] w-80 max-w-[calc(100%-1.5rem)] animate-agent-in overflow-y-auto p-3 text-xs/4.5 motion-reduce:animate-none @max-[860px]:top-75 @max-[860px]:right-3")}>
          {causeOpen && (
            <div className={cn(doubts.length > 0 && "mb-2 border-b pb-3")}>
              <p className="font-medium">What caused the {count(differences!.length, "difference")}</p>
              <p className="text-muted-foreground">{direct ? "An agent can give something else every time. Unchanged reruns show what your change did." : "More than one change lies between these futures, so nothing says which one caused what."}</p>
              {direct && !rerunning && <button type="button" className={cn(solid, "mt-2")} onClick={() => { rerunTimes(); setPanel(null) }}><RotateCw aria-hidden /> {rerunLabel}</button>}
            </div>
          )}
          {brokenOff > 0 && <NotChecked className="mb-2">{`${count(brokenOff, "unchanged rerun")} broke off and ${brokenOff === 1 ? "is" : "are"} not counted.`}</NotChecked>}
          <ul aria-label="Not checked">
            {doubts.map((doubt) => (
              <li key={doubt.key}>
                <button type="button" onClick={() => goToStep(doubt.stepId)} className={cn("-mx-1.5 block w-[calc(100%+0.75rem)] rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-muted", focus)}>
                  <span className="block font-medium">{doubt.label}</span>
                  <span className="block text-muted-foreground">{doubt.text}</span>
                </button>
              </li>
            ))}
          </ul>
          {!causeOpen && direct && !rerunning && <button type="button" className={cn(outlined, "mt-2")} onClick={() => { rerunTimes(); setPanel(null) }}><RotateCw aria-hidden /> {rerunLabel}</button>}
        </div>
      )}

      {bar}
      {!right && !draft && wide && !openCard && <p className="pointer-events-none absolute bottom-6 rounded-full border bg-card px-3 py-1 text-xs/5 text-muted-foreground shadow-xs" style={{ left: lanes / 2, transform: "translateX(-50%)" }}>Pull a step to change it</p>}

      {busy && onKeep && right && (
        <div className="absolute bottom-3 z-20 sm:bottom-4" style={wide ? { width: Math.min(560, lanes - 40), left: Math.max(20, (lanes - Math.min(560, lanes - 40)) / 2) } : { left: 12, right: 12 }}>
          <ApprovalBar
            key={right.id}
            title="Use the new future"
            description={heldSteps.length > 0 ? `Then happens for real: ${heldSteps.map((step) => step.label).join(", ")}` : right.name}
            warning={unchecked > 0 && `${unchecked} not checked`}
            approveLabel="Use it"
            runningTitle="Switching to the new future"
            doneTitle="Now using the new future"
            onReject={() => setPanel(null)}
            onApprove={async () => {
              await onKeep(right)
              setKeptId(right.id)
              setPanel(null)
            }}
          />
        </div>
      )}

      {panel === "full" && full && (
        <div role="dialog" aria-label="The full result" className="@container absolute inset-0 z-30 animate-agent-in overflow-y-auto bg-sidebar p-3 motion-reduce:animate-none sm:p-5">
          <div className="mx-auto max-w-5xl">
            <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-center @3xl:grid-cols-[minmax(0,1fr)_3.5rem_minmax(0,1fr)_auto]">
              <span className="truncate px-1 text-[0.8125rem] text-muted-foreground">{both ? names.left : left.result ? left.name : names.right}</span>
              <span className="truncate px-1 text-[0.8125rem] font-medium @max-3xl:hidden @3xl:col-start-3">{both && names.right}</span>
              <button type="button" autoFocus aria-label="Close" className={cn(ghost, "size-8 px-0 @3xl:-mr-10")} onClick={() => setPanel(null)}><X aria-hidden /></button>
            </div>
            {both ? <ResultCompare left={both.left} right={both.right} names={names} differences={differences!} {...marks} /> : <div className={cn(surface, "p-5")}><ResultView result={(left.result ?? right?.result)!} /></div>}
          </div>
        </div>
      )}
      <div role="status" className="sr-only">
        {live ? "Both futures are playing" : right?.status === "done" && differences ? `Finished with ${count(differences.length, "difference")}` : ""}
      </div>
    </section>
  )
}
