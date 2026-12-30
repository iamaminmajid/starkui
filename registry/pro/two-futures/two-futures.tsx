"use client"

import * as React from "react"
import { ArrowLeft, ArrowRight, GitFork, Pause, Play, Square, X } from "lucide-react"

import { ApprovalBar } from "@/registry/default/components/approval-bar"
import { FuturesMap, type Side } from "@/registry/pro/two-futures/futures-map"
import { NotChecked, ResultCompare, ResultView } from "@/registry/pro/two-futures/result-compare"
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
  type Verdict,
} from "@/registry/pro/two-futures/two-futures-lib"
import { useFutures, type Rerun } from "@/registry/pro/two-futures/use-futures"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

const button =
  "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-[transform,background-color,opacity] active:scale-97 disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none [&_svg]:size-4 [&_svg]:stroke-[1.75]"
const quiet = cn(button, "text-muted-foreground hover:bg-foreground/6 hover:text-foreground")
const solid = cn(button, "bg-primary text-primary-foreground shadow-xs hover:opacity-90")
const outlined = cn(button, "border bg-card shadow-xs hover:bg-muted")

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
type View = { kind: "result" } | { kind: "step"; column: number } | { kind: "time"; seconds: number; playing: boolean }
type Draft = { parentId: string; stepId: string; values: { [fieldId: string]: string } }

// ---- One step ----

function StepPane({ step, other, side, name, named, onChange, missing }: { step?: FutureStep; other?: FutureStep; side: Side; name: string; /** The name already stands above on a wide screen. */ named?: boolean; onChange?: () => void; missing?: string }) {
  const compared = other?.output !== undefined && step?.output !== undefined ? (side === "left" ? compareText(step.output, other.output).left : compareText(other.output, step.output).right) : null
  return (
    <section aria-label={name} className={cn("flex min-h-56 min-w-0 flex-col rounded-2xl p-5", side === "left" ? "bg-muted" : "border bg-card")}>
      <div className={cn("flex min-h-9 items-center gap-3", named && !(step && onChange) && "@3xl:min-h-0")}>
        <div className={cn("mr-auto min-w-0 truncate text-xs text-muted-foreground", named && "@3xl:sr-only")}>{name}</div>
        {step && onChange && (
          <button type="button" className={cn(quiet, "-mr-2 ml-auto")} onClick={onChange}>
            <GitFork aria-hidden className="rotate-90" /> Change this step
          </button>
        )}
      </div>
      {step ? (
        <>
          <h3 className="text-base/6 font-semibold tracking-tight">
            {step.label}
            {step.seconds !== undefined && step.status !== "running" && <span className="ml-2 text-xs font-normal text-muted-foreground tabular-nums">{duration(step.seconds)}</span>}
          </h3>
          {step.fields && step.fields.length > 0 && (
            <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
              {step.fields.map((field) => {
                const before = other?.fields?.find((entry) => entry.id === field.id)
                const changed = before !== undefined && before.value !== field.value
                return (
                  <div key={field.id} className="min-w-0">
                    <dt className="text-xs text-muted-foreground">{field.label}</dt>
                    <dd className={cn("w-fit text-sm/6", changed && "-mx-1 rounded-[4px] px-1", changed && (side === "left" ? "bg-foreground/8" : "bg-foreground text-background"))}>{showField(field)}</dd>
                  </div>
                )
              })}
            </dl>
          )}
          <div className="mt-3 text-sm/6">
            {step.status === "running" ? (
              <span className="animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_40%,var(--foreground)_50%,var(--muted-foreground)_60%)] bg-size-[250%_100%] bg-clip-text text-transparent motion-reduce:animate-none">Working on it</span>
            ) : compared ? (
              <p className="whitespace-pre-line">
                {compared.map((piece, index) =>
                  piece.hunk === undefined || !piece.text.trim() ? piece.text : <mark key={index} className={cn("rounded-[4px] box-decoration-clone text-inherit", side === "left" ? "bg-foreground/8" : "bg-foreground/12 font-medium")}>{piece.text}</mark>
                )}
              </p>
            ) : step.output !== undefined ? (
              <p className="whitespace-pre-line">{step.output}</p>
            ) : (
              <p className="text-muted-foreground">{step.status === "failed" ? "It ended before anything came out." : "What came out was not recorded."}</p>
            )}
          </div>
          {step.status === "held" && <p className="mt-2 text-xs/4.5 text-muted-foreground">Held back. This would change something outside the run, so it did not happen.</p>}
          {step.status === "failed" && step.output !== undefined && <p className="mt-2 text-xs/4.5 font-medium">This step failed.</p>}
          {step.unchecked && <NotChecked className="mt-auto pt-3">{step.unchecked}</NotChecked>}
        </>
      ) : (
        <p className="my-auto text-center text-sm text-muted-foreground">{missing}</p>
      )}
    </section>
  )
}

// ---- Changing a step ----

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
      className="flex min-h-56 min-w-0 animate-agent-in flex-col rounded-2xl border border-foreground/60 bg-card p-5 shadow-lift motion-reduce:animate-none"
      onSubmit={(event) => {
        event.preventDefault()
        if (changes.length > 0 && !problems.some(Boolean)) onPlay()
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") onCancel()
      }}
    >
      <div className="flex min-h-9 items-center text-xs text-muted-foreground">The new future</div>
      <h3 className="text-base/6 font-semibold tracking-tight">{step.label}</h3>
      <div className="mt-3 mb-5 space-y-4">
        {step.fields?.map((field, index) => {
          const value = values[field.id] ?? field.value
          const set = (next: string) => onValues({ ...values, [field.id]: next })
          return (
            <div key={field.id}>
              <label id={`${id}${field.id}label`} htmlFor={field.type === "choice" ? undefined : `${id}${field.id}`} className="mb-1.5 block text-xs text-muted-foreground">
                {field.label}
                {field.unit && ` (${field.unit})`}
              </label>
              {field.type === "choice" ? (
                <div role="group" aria-labelledby={`${id}${field.id}label`} className="flex flex-wrap gap-1.5">
                  {field.options?.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={option.value === value}
                      onClick={() => set(option.value)}
                      className={cn(button, "border", option.value === value ? "border-foreground bg-primary text-primary-foreground" : "bg-background hover:bg-muted")}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              ) : field.type === "long" ? (
                <textarea id={`${id}${field.id}`} rows={4} value={value} onChange={(event) => set(event.target.value)} className={cn(input, "block py-2 leading-6")} />
              ) : (
                <input id={`${id}${field.id}`} inputMode={field.type === "number" ? "decimal" : undefined} value={value} onChange={(event) => set(event.target.value)} aria-invalid={problems[index] ? true : undefined} className={cn(input, "h-10")} />
              )}
              {problems[index] && <p className={cn("mt-1 text-xs", flagged)}>{problems[index]}</p>}
            </div>
          )
        })}
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-2">
        <button type="submit" className={solid} disabled={changes.length === 0 || problems.some(Boolean)}>
          <Play aria-hidden /> Play from here
        </button>
        <button type="button" className={quiet} onClick={onCancel}>
          Cancel
        </button>
        {changes.length === 0 && <span className="text-xs text-muted-foreground">Change something first.</span>}
      </div>
    </form>
  )
}

// ---- What the differences mean ----

const kinds = { steady: "Likely your change", varies: "Changes by itself", unknown: "Not known" }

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
  path: FutureStep[] | null
  onStep: (id: string) => void
  onMove: (by: number) => void
  onClose: () => void
}

function DifferenceDetail({ difference, verdict, direct, position, path, onStep, onMove, onClose }: DetailProps) {
  return (
    <div role="group" aria-label="The chosen difference" className="animate-agent-in motion-reduce:animate-none">
      <div className="flex items-start gap-1">
        <div className="mr-auto min-w-0 pt-1.5">
          <div className="text-base/6 font-semibold tracking-tight">
            {difference.label}
            {difference.delta && <span className="ml-2 font-normal text-muted-foreground tabular-nums">{difference.delta}</span>}
          </div>
        </div>
        <span className="self-center px-1 text-xs whitespace-nowrap text-muted-foreground tabular-nums">{position}</span>
        <button type="button" aria-label="Previous difference" className={cn(quiet, "w-9 px-0")} onClick={() => onMove(-1)}>
          <ArrowLeft aria-hidden />
        </button>
        <button type="button" aria-label="Next difference" className={cn(quiet, "w-9 px-0")} onClick={() => onMove(1)}>
          <ArrowRight aria-hidden />
        </button>
        <button type="button" aria-label="Close" className={cn(quiet, "w-9 px-0")} onClick={onClose}>
          <X aria-hidden />
        </button>
      </div>
      <p className={cn("max-w-prose text-sm/5.5", verdict.kind === "unknown" ? flagged : "text-muted-foreground")}>
        {explain(verdict, direct)}
        {verdict.kind === "varies" && verdict.values.length > 0 && verdict.values.join("").length < 90 && ` They gave ${verdict.values.join(", ")}.`}
      </p>
      {direct && (
        <div className="mt-2.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs">
          {path ? (
            path.map((step, index) => (
              <React.Fragment key={step.id}>
                {index > 0 && <ArrowRight aria-hidden className="size-3 text-muted-foreground" />}
                <button type="button" onClick={() => onStep(step.id)} className="rounded-md bg-foreground/6 px-2 py-1 transition-colors hover:bg-foreground/12 focus-visible:outline-2 focus-visible:outline-ring">
                  {step.label}
                </button>
              </React.Fragment>
            ))
          ) : (
            <NotChecked>The run did not record how your change could have led here.</NotChecked>
          )}
        </div>
      )}
    </div>
  )
}

// ---- All futures ----

function Thumb({ future, shared }: { future: Future; shared: number }) {
  const at = 6 + (shared / Math.max(1, future.steps.length)) * 34
  const root = !future.origin
  return (
    <svg aria-hidden viewBox="0 0 56 24" className="h-6 w-14 shrink-0 fill-none" strokeWidth="1.75" strokeLinecap="round">
      <path d={root ? "M3 12H53" : `M3 7H53`} className={root ? "stroke-foreground" : "stroke-foreground/25"} />
      {!root && <path d={`M3 7H${at - 4}C${at + 3} 7 ${at} 18 ${at + 8} 18H53`} className="stroke-foreground" strokeDasharray={future.status === "running" ? "2 4" : undefined} />}
      {!root && <circle cx={at + 8} cy="18" r="3" className="fill-foreground stroke-background" />}
    </svg>
  )
}

export type TwoFuturesProps = Omit<React.ComponentProps<"div">, "title" | "children"> & {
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
  /** How many unchanged reruns one check does. */
  checkTimes?: number
}

/** Pull one step out of an agent's run, change it, and see what would have become different. */
export function TwoFutures({ title, run, defaultFutures = [], defaultControls = [], rerun, onKeep, onFuturesChange, checkTimes = 3, className, ...props }: TwoFuturesProps) {
  const { futures, controls, branch, again, check, stop } = useFutures(run, defaultFutures, defaultControls, rerun, onFuturesChange)
  const newest = defaultFutures.at(-1)
  const [rightId, setRightId] = React.useState<string | null>(newest?.id ?? null)
  const [leftId, setLeftId] = React.useState<string>(newest?.origin?.parentId ?? run.id)
  const [view, setView] = React.useState<View>({ kind: "result" })
  const [draft, setDraft] = React.useState<Draft | null>(null)
  const [chosenId, setChosenId] = React.useState<string | null>(null)
  const [filter, setFilter] = React.useState<Verdict["kind"] | null>(null)
  const [elapsed, setElapsed] = React.useState(0)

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
  const resultDistance = !right || draft ? null : differences ? (differences.length === 0 ? 0 : Math.min(1, 0.3 + differences.length / 14)) : null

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
    setView({ kind: "result" })
    setChosenId(null)
  }
  const compare = (id: string) => {
    const future = futures.find((other) => other.id === id)!
    setDraft(null)
    setChosenId(null)
    setFilter(null)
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
  const move = (by: number) => {
    const list = kept.length > 0 ? kept : (differences ?? [])
    if (list.length === 0) return
    const at = list.findIndex((difference) => difference.id === chosenId)
    setChosenId(list[at < 0 ? (by > 0 ? 0 : list.length - 1) : (at + by + list.length) % list.length]!.id)
  }

  const result = columns.length
  const shownColumn = view.kind === "step" ? Math.min(view.column, result) : result
  const shown = draft
    ? { left: shared, right: shared }
    : live || view.kind === "time"
      ? { left: placeLeft.finished ? result : columns.findIndex((column) => !column.shared && column.left === placeLeft.step), right: placeRight.finished ? result : columns.findIndex((column) => !column.shared && column.right === placeRight.step) }
      : { left: shownColumn, right: shownColumn }
  const column = view.kind === "step" ? columns[view.column] : undefined
  // A new future that broke off can be played again, so nothing should hang on it.
  const canPullFrom = (future: Future | null) => !live && !draft && future !== null && (future.status === "done" || !future.origin)
  const canPull = (future: Future | null, step?: FutureStep) => canPullFrom(future) && (step?.fields?.length ?? 0) > 0 && step?.status !== "running"
  const threads =
    control && !draft
      ? { side: direct!.baseline, from: shared, done: control.results.length, wanted: control.wanted, running: control.status === "running" }
      : null
  const heldSteps = right?.steps.filter((step) => step.status === "held") ?? []
  const open = right ? right.steps.filter((step) => step.unchecked).length + (right.result?.filter((part) => part.unchecked).length ?? 0) : 0

  return (
    <div data-slot="two-futures" className={cn("@container min-w-0 text-sm", className)} {...props}>
      <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
        <div className="mr-auto min-w-0">
          <h2 className="text-2xl/8 font-semibold tracking-tight text-balance">{title}</h2>
          <p className="mt-0.5 text-muted-foreground">{right && !draft ? "The further apart the lines, the more that step differs." : "Pull a step out of the line to change it, and see what would have happened."}</p>
        </div>
      </div>

      {futures.length > 1 && (
        <div role="group" aria-label="Futures" className="-mx-1 mt-4 flex gap-1.5 overflow-x-auto p-1 [scrollbar-width:none]">
          {futures.map((future) => {
            const active = !draft && (future.id === (right?.id ?? left.id))
            const kids = future.origin ? future.steps.findIndex((step) => step.id === future.origin!.stepId) : 0
            return (
              <button
                key={future.id}
                type="button"
                aria-pressed={active}
                onClick={() => compare(future.id)}
                className={cn(
                  "flex h-11 max-w-72 shrink-0 items-center gap-2.5 rounded-xl border py-1 pr-3.5 pl-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                  active ? "border-foreground/60 bg-card shadow-xs" : "border-transparent text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
                )}
              >
                <Thumb future={future} shared={kids} />
                <span className="min-w-0 truncate text-[0.8125rem]">{future.name}</span>
                {future.status !== "done" && <span className="text-xs text-muted-foreground">{future.status === "running" ? "Playing" : future.status === "failed" ? "Failed" : "Stopped"}</span>}
              </button>
            )
          })}
        </div>
      )}

      <div className="mt-3 rounded-2xl border bg-background">
        <FuturesMap
          columns={columns}
          forked={right !== null}
          names={names}
          resultDistance={resultDistance}
          heads={{ left: placeLeft.head, right: draft ? shared : placeRight.head }}
          moving={playing}
          shown={shown}
          path={path}
          draft={draft !== null}
          threads={threads}
          onSelect={(next) => {
            if (draft || live) return
            setChosenId(null)
            setView(next >= result ? { kind: "result" } : { kind: "step", column: next })
          }}
          pullable={{ left: canPullFrom(left), right: canPullFrom(right) }}
          onPull={pullOut}
        />
        {right && !draft && (
          <div className="flex min-h-13 items-center gap-3 border-t px-2.5 py-1.5">
            {live ? (
              <>
                <button type="button" className={quiet} onClick={() => stop(right.id)}>
                  <Square aria-hidden /> Stop
                </button>
                <span className="mr-auto text-xs text-muted-foreground">Both futures are playing from the changed step.</span>
                <span className="pr-2 text-xs text-muted-foreground tabular-nums">{clock(elapsed)}</span>
              </>
            ) : (
              <>
                <button
                  type="button"
                  aria-label={replaying ? "Pause" : "Play both futures"}
                  className={cn(quiet, "w-9 px-0")}
                  onClick={() => {
                    setChosenId(null)
                    setView(replaying ? { kind: "time", seconds: view.seconds, playing: false } : { kind: "time", seconds: view.kind === "time" ? view.seconds : 0, playing: true })
                  }}
                >
                  {replaying ? <Pause aria-hidden /> : <Play aria-hidden />}
                </button>
                <input
                  type="range"
                  aria-label="Time since the changed step"
                  aria-valuetext={`${duration(Math.min(seconds, length))} of ${duration(length)}`}
                  min={0}
                  max={length}
                  step={length / 200 || 1}
                  value={Math.min(seconds, length)}
                  onChange={(event) => {
                    const next = Number(event.target.value)
                    setChosenId(null)
                    setView(next >= length ? { kind: "result" } : { kind: "time", seconds: next, playing: false })
                  }}
                  className="h-9 min-w-0 flex-1 cursor-pointer accent-foreground"
                />
                <span className="pr-2 text-xs text-muted-foreground tabular-nums">
                  {clock(Math.min(seconds, length))} / {clock(length)}
                </span>
              </>
            )}
          </div>
        )}
      </div>

      {right && !draft && !live && (
        <div className={cn("mt-3 flex min-h-31 flex-col justify-center rounded-2xl border bg-background px-5 py-3.5", chosen && "sticky top-2 z-10 shadow-lift")}>
          {right.status !== "done" ? (
            <div className="flex flex-wrap items-center gap-3">
              <div className="mr-auto min-w-0">
                <div className="text-base/6 font-semibold tracking-tight">{right.status === "failed" ? "This future broke off" : "You stopped this future"}</div>
                <p className="text-muted-foreground">{right.error ?? "It has no result, so there is nothing to compare."}</p>
              </div>
              <button type="button" className={outlined} onClick={() => again(right)}>
                Play it again
              </button>
            </div>
          ) : chosen ? (
            <DifferenceDetail
              key={chosen.id}
              difference={chosen}
              verdict={verdicts.get(chosen.id)!}
              direct={direct !== undefined}
              position={`${(differences?.indexOf(chosen) ?? 0) + 1} of ${differences?.length}`}
              path={path?.map((id) => changedSide!.steps.find((step) => step.id === id)!) ?? null}
              onStep={(id) => {
                const at = columns.findIndex((entry) => entry.left?.id === id || entry.right?.id === id)
                if (at >= 0) setView({ kind: "step", column: at })
              }}
              onMove={move}
              onClose={() => setChosenId(null)}
            />
          ) : (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
              <div className="mr-auto min-w-0">
                <div className="flex min-h-8 items-center text-base/6 font-semibold tracking-tight">{!differences ? "Nothing to compare" : differences.length === 0 ? "Both futures end the same" : count(differences.length, "difference") + " in the result"}</div>
                {differences && differences.length > 0 && (control?.results.length ?? 0) > 0 ? (
                  <div role="group" aria-label="Show only" className="-ml-2 flex flex-wrap gap-1">
                    {(["steady", "varies", "unknown"] as const)
                      .filter((kind) => tally[kind] > 0)
                      .map((kind) => (
                        <button
                          key={kind}
                          type="button"
                          aria-pressed={filter === kind}
                          onClick={() => setFilter(filter === kind ? null : kind)}
                          className={cn("rounded-md px-2 py-1 text-[0.8125rem] transition-colors focus-visible:outline-2 focus-visible:outline-ring", filter === kind ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-foreground/6 hover:text-foreground")}
                        >
                          <span className={cn(kind === "varies" && "underline decoration-dashed underline-offset-4")}>{kinds[kind]}</span> <span className="tabular-nums">{tally[kind]}</span>
                        </button>
                      ))}
                  </div>
                ) : differences && differences.length > 0 ? (
                  <NotChecked className="text-[0.8125rem]/5">
                    {direct ? "Not checked if your change caused this. An agent can give something else every time." : "More than one change lies between these futures, so nothing says which one caused what."}
                  </NotChecked>
                ) : !differences ? (
                  <p className="text-muted-foreground">“{left.name}” has no result.</p>
                ) : null}
                {control?.status === "failed" && <NotChecked>{`${count(control.wanted - control.results.length, "unchanged rerun")} broke off and ${control.wanted - control.results.length === 1 ? "is" : "are"} not counted.`}</NotChecked>}
              </div>
              {differences && differences.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {direct &&
                    (control?.status === "running" ? (
                      <button type="button" className={outlined} onClick={() => stop(`${direct.parentId}/${direct.stepId}`)}>
                        <Square aria-hidden /> Stop, {control.results.length} of {control.wanted} done
                      </button>
                    ) : (
                      <button type="button" className={outlined} onClick={() => void check(futures.find((future) => future.id === direct.parentId)!, direct.stepId, checkTimes)}>
                        {control?.results.length ? `Rerun ${checkTimes} more` : `Rerun ${checkTimes} times unchanged`}
                      </button>
                    ))}
                  <button type="button" className={solid} onClick={() => move(1)}>
                    {differences.length === 1 ? "Look at it" : "Go through them"} <ArrowRight aria-hidden />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <div className="mt-3">
        {right && !draft && (
          <div className="mb-2 grid gap-x-14 px-1 text-[0.8125rem] @max-3xl:hidden @3xl:grid-cols-2">
            <div className="flex min-w-0 items-center text-muted-foreground">
              {futures.length > 2 ? (
                <select aria-label="Compare with" value={left.id} disabled={live} onChange={(event) => {
                  setLeftId(event.target.value)
                  setChosenId(null)
                  setFilter(null)
                  setView({ kind: "result" })
                }} className="-ml-1 h-8 max-w-full rounded-md bg-transparent px-1 hover:bg-foreground/5 focus-visible:outline-2 focus-visible:outline-ring">
                  {futures.filter((future) => future.id !== right.id && future.status !== "running").map((future) => (
                    <option key={future.id} value={future.id}>{future.name}</option>
                  ))}
                </select>
              ) : (
                <span className="flex h-8 items-center truncate">{left.name}</span>
              )}
            </div>
            <div className="flex h-8 min-w-0 items-center font-medium"><span className="truncate">{right.name}</span></div>
          </div>
        )}
        {draft && parent ? (
          <div className="grid gap-3 @3xl:grid-cols-2">
            <StepPane step={parent.steps[shared]} side="left" name={parent.name} />
            <StepEditor key={`${draft.parentId}/${draft.stepId}`} step={parent.steps[shared]!} values={draft.values} onValues={(values) => setDraft({ ...draft, values })} onPlay={play} onCancel={() => setDraft(null)} />
          </div>
        ) : right && (live || view.kind === "time") ? (
          <div className="grid gap-3 @3xl:grid-cols-2 @3xl:gap-14">
            <StepPane step={placeLeft.step} other={placeLeft.step?.id === placeRight.step?.id && placeRight.step?.status !== "running" ? placeRight.step : undefined} side="left" name={left.name} named missing={`Finished after ${duration(time.left.ends.at(-1) ?? 0)}`} />
            <StepPane step={placeRight.step} other={placeLeft.step?.id === placeRight.step?.id ? placeLeft.step : undefined} side="right" name={right.name} named missing={`Finished after ${duration(time.right.ends.at(-1) ?? 0)}`} />
          </div>
        ) : column ? (
          column.shared || !right ? (
            <StepPane step={column.left} side="right" name={right ? "Both futures" : left.name} onChange={canPull(left, column.left) ? () => pullOut("left", column.left!) : undefined} />
          ) : (
            <div className="grid gap-3 @3xl:grid-cols-2 @3xl:gap-14">
              <StepPane step={column.left} other={column.right} side="left" name={left.name} named onChange={canPull(left, column.left) ? () => pullOut("left", column.left!) : undefined} missing="This future has no such step" />
              <StepPane step={column.right} other={column.left} side="right" name={right.name} named onChange={canPull(right, column.right) ? () => pullOut("right", column.right!) : undefined} missing="This future has no such step" />
            </div>
          )
        ) : right && left.result && right.result && differences ? (
          <ResultCompare left={left.result} right={right.result} names={names} differences={differences} verdicts={verdicts} chosenId={chosen?.id ?? null} faded={faded} onChoose={(id) => setChosenId(id === chosenId ? null : id)} />
        ) : (left.result ?? right?.result) ? (
          <div className="rounded-2xl border bg-card p-5">
            <div className="mb-3 text-xs text-muted-foreground">{right ? `Result of ${left.result ? left.name : right.name}` : "Result"}</div>
            <ResultView result={(left.result ?? right?.result)!} />
          </div>
        ) : (
          <p className="rounded-2xl border bg-card p-5 text-muted-foreground">This run has no result.</p>
        )}
      </div>

      {onKeep && right && !draft && right.status === "done" && (
        <ApprovalBar
          key={right.id}
          className="mt-5"
          title="Use the new future"
          description={heldSteps.length > 0 ? `These held steps then happen for real: ${heldSteps.map((step) => step.label).join(", ")}.` : right.name}
          warning={open > 0 && `${count(open, "thing")} in it could not be verified.`}
          approveLabel="Use it"
          runningTitle="Switching to the new future"
          doneTitle="Now using the new future"
          onApprove={() => onKeep(right)}
        />
      )}
      <div role="status" className="sr-only">
        {live ? "Both futures are playing" : right?.status === "done" && differences ? `Finished with ${count(differences.length, "difference")}` : ""}
      </div>
    </div>
  )
}
