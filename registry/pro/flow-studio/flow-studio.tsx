"use client"

import * as React from "react"
import { Redo2, Undo2 } from "lucide-react"

import {
  addStep,
  connect,
  editsBetween,
  groupResults,
  kindOf,
  missingIn,
  moveStep,
  pastAnswers,
  reachable,
  removeStep,
  renameStep,
  setSetting,
  stepAt,
  testFlow,
  traceWork,
  untriedSteps,
  verdictOn,
  waysOf,
  START,
  type Flow,
  type FlowEdit,
  type PastWork,
  type Result,
  type StepKind,
  type StepResult,
  type Trace,
  type Verdicts,
} from "@/registry/pro/flow-studio/flow"
import { FlowCanvas, type Picked } from "@/registry/pro/flow-studio/canvas"
import { GroupRow, PublishPane, StepPane, WayPane, WorkPane, type OpenPoint } from "@/registry/pro/flow-studio/panes"
import { mainButton, plainButton, plural, quietButton, Sample, shine, small } from "@/registry/pro/flow-studio/parts"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

export type Measure = {
  id: string
  label: string
  /** Counts one piece of work. All of them are added up. */
  of: (trace: Trace) => number
  format?: (total: number) => string
}

export type PublishReport = {
  flow: Flow
  /** The version it was tested against. Refuse it on your server if something else was published since. */
  base: Flow
  edits: FlowEdit[]
  results: Result[]
  verdicts: Verdicts
  /** Everything the person was told that the test could not check. */
  open: string[]
}

export type FlowStudioProps = Omit<React.ComponentProps<"section">, "children"> & {
  /** The version that runs right now. */
  published: Flow
  /** Where the person left off. Only read once. */
  defaultDraft?: Flow
  onDraftChange?: (draft: Flow) => void
  /** The steps people can use. Keep it outside of your component, so it stays the same object. */
  kinds: StepKind[]
  icons?: Record<string, React.ReactNode>
  /** Real work from before, that both versions are tested with. Keep it the same object while nothing changes. */
  work: PastWork[]
  /** Such as "Refund requests from 28 December". */
  workLabel: string
  measures?: Measure[]
  /** Shows what came in, such as the customer's message. */
  renderWork?: (item: PastWork) => React.ReactNode
  /** Leave it out if this person may not publish. Return a promise to show progress. If it rejects, nothing changes. */
  onPublish?: (report: PublishReport) => void | Promise<unknown>
}

const atOnce = 4
const makeId = () => `step-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`

/** Keeps every version of the draft, so that edits can be undone. */
function useDraft(start: Flow, onChange?: (flow: Flow) => void) {
  const [state, setState] = React.useState({ past: [] as Flow[], now: start, next: [] as Flow[] })
  const last = React.useRef({ tag: "", at: 0 })
  const tell = React.useRef(onChange)
  React.useEffect(() => void (tell.current = onChange))
  const first = React.useRef(true)
  React.useEffect(() => {
    if (!first.current) tell.current?.(state.now)
    first.current = false
  }, [state.now])

  /** Edits with the same tag in a row, such as one pull at a slider, are undone together. */
  const edit = (change: (flow: Flow) => Flow, tag = "") => {
    const joined = tag !== "" && last.current.tag === tag && Date.now() - last.current.at < 1200
    last.current = { tag, at: Date.now() }
    setState((old) => {
      const now = change(old.now)
      if (now === old.now) return old
      return { past: joined && old.past.length ? old.past : [...old.past, old.now], now, next: [] }
    })
  }
  const undo = () => {
    last.current.tag = ""
    setState((old) => (old.past.length ? { past: old.past.slice(0, -1), now: old.past.at(-1)!, next: [old.now, ...old.next] } : old))
  }
  const redo = () => {
    last.current.tag = ""
    setState((old) => (old.next.length ? { past: [...old.past, old.now], now: old.next[0]!, next: old.next.slice(1) } : old))
  }
  return { draft: state.now, edit, undo, redo, canUndo: state.past.length > 0, canRedo: state.next.length > 0 }
}

/** Runs the steps that have to ask something, such as an AI model. Everything else is worked out at once. */
function useAsking(published: Flow, draft: Flow, kinds: StepKind[], work: PastWork[]) {
  const recorded = React.useMemo(() => pastAnswers(published, kinds, work), [published, kinds, work])
  const [asked, setAsked] = React.useState<ReadonlyMap<string, StepResult>>(() => new Map())
  const answers = React.useMemo(() => new Map([...recorded, ...asked]), [recorded, asked])
  const [asking, setAsking] = React.useState(false)
  const [failed, setFailed] = React.useState(0)
  const latest = React.useRef({ published, draft, kinds, answers })
  React.useEffect(() => void (latest.current = { published, draft, kinds, answers }))
  const round = React.useRef(0)
  React.useEffect(() => () => void round.current++, [])

  const ask = async (items: PastWork[]) => {
    const mine = ++round.current
    const todo = [...items]
    // The state is only up to date after the next render, so the answers of this round are kept here too.
    const fresh = new Map<string, StepResult>()
    let broken = 0
    setAsking(true)
    setFailed(0)
    const worker = async () => {
      for (let item = todo.shift(); item && mine === round.current; item = todo.shift()) {
        const tried = new Set<string>()
        for (;;) {
          if (mine !== round.current) return
          const { published, draft, kinds, answers } = latest.current
          const known = new Map([...answers, ...fresh])
          const [flow, end] = [draft, published].map((flow) => [flow, traceWork(flow, kinds, item!, known).end] as const).find(([, end]) => end.type === "waiting" && !tried.has(end.key!)) ?? []
          if (!flow || !end || end.type !== "waiting") break
          const step = stepAt(flow, end.stepId)!
          tried.add(end.key!)
          try {
            const answer = await kindOf(kinds, step)!.ask!(end.data, step.settings)
            if (mine !== round.current) return
            fresh.set(end.key!, answer)
            setAsked((old) => new Map(old).set(end.key!, answer))
          } catch {
            broken++
          }
        }
      }
    }
    await Promise.all(Array.from({ length: atOnce }, worker))
    if (mine !== round.current) return
    setAsking(false)
    setFailed(broken)
  }
  const stop = () => {
    round.current++
    setAsking(false)
  }
  return { answers, asking, failed, ask, stop }
}

/** A workflow editor that sends real work from the past through every edit, before anything is published. */
export function FlowStudio({ published, defaultDraft, onDraftChange, kinds, icons, work, workLabel, measures = [], renderWork, onPublish, className, ...props }: FlowStudioProps) {
  const { draft, edit, undo, redo, canUndo, canRedo } = useDraft(defaultDraft ?? published, onDraftChange)
  const { answers, asking, failed: notAnswered, ask, stop } = useAsking(published, draft, kinds, work)
  const results = React.useMemo(() => testFlow(published, draft, kinds, work, answers), [published, draft, kinds, work, answers])
  const groups = React.useMemo(() => groupResults(results), [results])
  const edits = React.useMemo(() => editsBetween(published, draft, kinds), [published, draft, kinds])
  const untried = React.useMemo(() => untriedSteps(draft, results), [draft, results])

  const [choice, setPicked] = React.useState<Picked>(() => {
    const id = edits.find((one) => stepAt(draft, one.stepId) && one.what === "changed" && one.stepId !== START)?.stepId ?? draft.first
    return id ? { type: "step", id } : { type: "way", spot: { from: START, way: "next" } }
  })
  const [openGroup, setOpenGroup] = React.useState<string | null>(null)
  const [verdicts, setVerdicts] = React.useState<Verdicts>({})
  const [publishing, setPublishing] = React.useState(false)
  const [publishFailed, setPublishFailed] = React.useState<string | null>(null)
  const detail = React.useRef<HTMLDivElement>(null)
  const headingId = React.useId()

  // An undo can take away what was picked.
  const gone =
    (choice?.type === "step" && !stepAt(draft, choice.id)) ||
    (choice?.type === "way" && choice.spot.from !== START && !waysOf(kinds, stepAt(draft, choice.spot.from) ?? { id: "", kind: "", name: "", settings: {}, next: {} }).some((way) => way.id === choice.spot.way)) ||
    (choice?.type === "way" && choice.spot.from !== START && !stepAt(draft, choice.spot.from)) ||
    (choice?.type === "work" && !results.some((result) => result.item.id === choice.id))
  const picked = gone ? null : choice

  const pick = (next: Picked) => {
    setPicked(next)
    setPublishFailed(null)
    // On a narrow screen the details are below the workflow, out of sight.
    requestAnimationFrame(() => {
      const box = detail.current?.getBoundingClientRect()
      if (box && box.top > window.innerHeight - 160) detail.current!.scrollIntoView?.({ block: "start", behavior: matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })
    })
  }
  const pickStep = (id: string) => pick({ type: "step", id })
  const pickWork = (id: string) => pick({ type: "work", id })
  const judge = (which: Result[], right: boolean | null) =>
    setVerdicts((old) => {
      const next = { ...old }
      for (const result of which) {
        if (right === null) delete next[result.item.id]
        else next[result.item.id] = { right, ending: result.ending }
      }
      return next
    })

  const count = (state: Result["state"]) => results.filter((result) => result.state === state).length
  const [same, different, untested, errors] = [count("same"), count("different"), count("untested"), count("failed")]
  const waiting = results.filter((result) => result.after.end.type === "waiting" || result.before.end.type === "waiting")
  const doubtful = results.filter((result) => result.doubts.length > 0)
  const offRecord = results.filter((result) => result.offRecord)
  const nameOf = (id?: string) => stepAt(draft, id)?.name
  const group = groups.find((one) => one.key === openGroup)
  const lit = React.useMemo(() => new Set(picked?.type === "work" ? [picked.id] : (group?.results.map((result) => result.item.id) ?? [])), [picked, group])

  const inUse = reachable(draft)
  const wrong = results.filter((result) => verdictOn(result, verdicts)?.right === false)
  const unseen = results.filter((result) => (result.state === "different" || result.state === "failed") && !verdictOn(result, verdicts))
  const blockers: OpenPoint[] = [
    ...draft.steps.filter((step) => inUse.has(step.id) && missingIn(kinds, step).length > 0).map((step) => ({ key: step.id, text: `${step.name} is not filled in yet.`, pick: () => pickStep(step.id) })),
    ...wrong.map((result) => ({ key: `wrong-${result.item.id}`, text: `You marked how ${result.item.label} ends as wrong.`, pick: () => pickWork(result.item.id) })),
    ...(asking ? [{ key: "asking", text: "The test is still running." }] : []),
  ]
  const first = (some: Result[]) => () => pickWork(some[0]!.item.id)
  const points: OpenPoint[] = [
    ...groups.filter((one) => one.state === "untested").map((one) => ({ key: one.key, text: `${one.results.length} not tested at ${nameOf(one.stepId) ?? "the published version"}. ${one.title}`, pick: first(one.results) })),
    ...(unseen.length ? [{ key: "unseen", text: `${plural(unseen.length, "different result")} you haven’t looked at.`, pick: first(unseen) }] : []),
    ...(doubtful.length ? [{ key: "doubt", text: `${plural(doubtful.length, "uncertain answer")} on the way.`, pick: first(doubtful) }] : []),
    ...(offRecord.length ? [{ key: "record", text: `${offRecord.length} where the test doesn’t match what really happened, even for the published version.`, pick: first(offRecord) }] : []),
    ...untried.filter((step) => missingIn(kinds, step).length === 0).map((step) => ({ key: `untried-${step.id}`, text: `No past work got through ${step.name}.`, pick: () => pickStep(step.id) })),
    ...[...new Map(draft.steps.filter((step) => inUse.has(step.id)).flatMap((step) => { const blind = kindOf(kinds, step)?.blind; return blind ? [[blind, step.id] as const] : [] })).keys()].map((blind) => ({ key: blind, text: blind })),
  ]

  const publish = async () => {
    setPublishing(true)
    setPublishFailed(null)
    try {
      await onPublish?.({ flow: draft, base: published, edits, results, verdicts, open: points.map((point) => point.text) })
      setVerdicts({})
    } catch (error) {
      setPublishFailed(error instanceof Error && error.message ? `Not published. ${error.message}` : "Not published. Try again.")
    } finally {
      setPublishing(false)
    }
  }

  const onKeyDown = (event: React.KeyboardEvent) => {
    const target = event.target as HTMLElement
    const typing = target.matches("textarea, input:not([type=range])")
    if (typing || !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "z") return
    event.preventDefault()
    if (event.shiftKey) redo()
    else undo()
  }

  const row = "flex items-start gap-2.5 text-sm/5"
  const step = picked?.type === "step" ? stepAt(draft, picked.id) : undefined
  const workResult = picked?.type === "work" ? results.find((result) => result.item.id === picked.id) : undefined

  return (
    <section data-slot="flow-studio" aria-labelledby={headingId} onKeyDown={onKeyDown} className={cn("@container min-w-0 overflow-clip rounded-2xl border bg-card shadow-lift", className)} {...props}>
      <header className="flex items-center gap-1 border-b sm:gap-2 px-4 py-3 sm:px-5">
        <div className="mr-auto min-w-0">
          <h2 id={headingId} className="truncate text-base/6 font-semibold">
            {draft.name}
          </h2>
          <p className={cn(small, "truncate text-muted-foreground")}>{edits.length ? `${plural(edits.length, "step")} changed, not published` : "Same as the published version"}</p>
        </div>
        <button type="button" aria-label="Undo" disabled={!canUndo} onClick={undo} className={quietButton}>
          <Undo2 aria-hidden />
        </button>
        <button type="button" aria-label="Redo" disabled={!canRedo} onClick={redo} className={quietButton}>
          <Redo2 aria-hidden />
        </button>
        {onPublish && (
          <button type="button" aria-expanded={picked?.type === "publish"} onClick={() => pick({ type: "publish" })} className={mainButton}>
            Publish…
          </button>
        )}
      </header>

      <div className="bg-sidebar/60">
        <FlowCanvas
          flow={draft}
          kinds={kinds}
          icons={icons}
          results={results}
          edits={edits}
          untried={new Set(untried.map((one) => one.id))}
          picked={picked}
          lit={lit}
          asking={asking}
          onPick={pick}
          onConnect={(spot, to) => edit((flow) => connect(flow, spot, to))}
          onMove={(id, spot) => edit((flow) => moveStep(flow, kinds, id, spot))}
        />
      </div>

      <div className="grid border-t @4xl:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]">
        <div className="min-w-0 border-b pb-2 @4xl:border-r @4xl:border-b-0">
          <div className="px-4 pt-4 pb-3 sm:px-5 sm:pt-5">
            <p className={cn(small, "text-muted-foreground")}>{workLabel}, tested with your version</p>
            <p role="status" className="mt-1 text-2xl/8 font-semibold tracking-tight text-balance">
              {different + errors === 0 ? (untested ? "No difference found so far" : "Everything ends the same") : `${different + errors} of ${results.length} end differently`}
            </p>
            <ul className="mt-3 space-y-1">
              <li className={row}>
                <span className="flex h-5 items-center">
                  <Sample look="same" />
                </span>
                {same} end the same
              </li>
              {untested > 0 && (
                <li className={cn(row, "text-foreground")}>
                  <span className="flex h-5 items-center">
                    <Sample look="untested" />
                  </span>
                  {untested} could not be tested
                </li>
              )}
            </ul>
            {measures.length > 0 && (
              <dl className="mt-4 space-y-1">
                {measures.map((measure) => {
                  const total = (key: "before" | "after") => results.reduce((sum, result) => (result.state === "untested" ? sum : sum + measure.of(result[key])), 0)
                  const show = (value: number) => measure.format?.(value) ?? String(value)
                  return (
                    <div key={measure.id} className="flex flex-wrap items-baseline gap-x-2 text-sm/5">
                      <dt className="mr-auto text-muted-foreground">{measure.label}</dt>
                      <dd>
                        <span className="text-muted-foreground">{show(total("before"))} →</span> <span className="font-semibold">{show(total("after"))}</span>
                      </dd>
                    </div>
                  )
                })}
                {untested > 0 && <p className={cn("text-xs", flagged)}>Both without the {untested} that could not be tested</p>}
              </dl>
            )}
            {(waiting.length > 0 || asking || notAnswered > 0) && (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {asking ? (
                  <>
                    <span className={cn("text-sm font-medium", shine)}>Asking about {plural(waiting.length, "more", "more")}</span>
                    <button type="button" onClick={stop} className={plainButton}>
                      Stop
                    </button>
                  </>
                ) : (
                  waiting.length > 0 && (
                    <button type="button" onClick={() => void ask(waiting.map((result) => result.item))} className={mainButton}>
                      Ask again about {waiting.length}
                    </button>
                  )
                )}
                {notAnswered > 0 && !asking && <span className={cn(small, flagged)}>{plural(notAnswered, "question")} got no answer.</span>}
              </div>
            )}
          </div>
          {groups.length > 0 && (
            <ul className="divide-y border-t">
              {groups.map((one) => (
                <GroupRow
                  key={one.key}
                  group={one}
                  open={openGroup === one.key}
                  verdicts={verdicts}
                  picked={picked?.type === "work" ? picked.id : null}
                  stepName={one.state === "different" ? undefined : nameOf(one.stepId)}
                  onOpen={() => {
                    setOpenGroup(openGroup === one.key ? null : one.key)
                    if (picked?.type === "work") setPicked(null)
                  }}
                  onPick={pickWork}
                  onVerdict={judge}
                />
              ))}
            </ul>
          )}
          {(offRecord.length > 0 || doubtful.length > 0) && (
            <div className={cn(small, "space-y-1.5 border-t px-4 py-3 text-foreground sm:px-5")}>
              {offRecord.length > 0 && <Note text={`In ${offRecord.length}, the test doesn’t match what really happened`} items={offRecord} onPick={pickWork} />}
              {doubtful.length > 0 && <Note text={`In ${doubtful.length}, an answer on the way is uncertain`} items={doubtful} onPick={pickWork} />}
            </div>
          )}
        </div>

        <div ref={detail} data-slot="flow-studio-detail" className="@container min-w-0 scroll-mt-4">
          {step && (
            <StepPane
              key={step.id}
              flow={draft}
              kinds={kinds}
              step={step}
              results={results}
              edit={edits.find((one) => one.stepId === step.id)}
              untried={untried.some((one) => one.id === step.id)}
              onSetting={(setting, value) => edit((flow) => setSetting(flow, kinds, step.id, setting, value), `${step.id}/${setting}`)}
              onRename={(name) => edit((flow) => renameStep(flow, step.id, name), `${step.id}/name`)}
              onRemove={() => {
                edit((flow) => removeStep(flow, kinds, step.id))
                setPicked(null)
              }}
              onConnect={(spot, to) => edit((flow) => connect(flow, spot, to))}
              onPick={pickWork}
            />
          )}
          {picked?.type === "way" && (
            <WayPane
              flow={draft}
              kinds={kinds}
              icons={icons}
              spot={picked.spot}
              moving={draft.steps.filter((one) => moveStep(draft, kinds, one.id, picked.spot) !== draft)}
              onAdd={(kind) => {
                const id = makeId()
                edit((flow) => addStep(flow, kinds, picked.spot, kind, id))
                setPicked({ type: "step", id })
              }}
              onConnect={(spot, to) => edit((flow) => connect(flow, spot, to))}
              onMove={(id) => {
                edit((flow) => moveStep(flow, kinds, id, picked.spot))
                setPicked({ type: "step", id })
              }}
            />
          )}
          {workResult && <WorkPane published={published} draft={draft} kinds={kinds} result={workResult} verdicts={verdicts} onVerdict={(right) => judge([workResult], right)} renderWork={renderWork} />}
          {picked?.type === "publish" && (
            <PublishPane edits={edits} points={points} blockers={blockers} busy={publishing} failed={publishFailed} canPublish={!!onPublish} onPublish={() => void publish()} onCancel={() => setPicked(null)} />
          )}
          {!picked && <p className="p-5 text-sm text-pretty text-muted-foreground">Pick a step to change it, a line to see what happened to one piece of work, or a plus to add a step.</p>}
        </div>
      </div>
    </section>
  )
}

function Note({ text, items, onPick }: { text: string; items: Result[]; onPick: (id: string) => void }) {
  return (
    <p className={cn("text-pretty", flagged)}>
      {text}:{" "}
      {items.slice(0, 4).map((result, index) => (
        <React.Fragment key={result.item.id}>
          {index > 0 && ", "}
          <button type="button" onClick={() => onPick(result.item.id)} className="rounded-sm underline decoration-current/40 underline-offset-3 hover:decoration-current focus-visible:outline-2 focus-visible:outline-ring">
            {result.item.label}
          </button>
        </React.Fragment>
      ))}
      {items.length > 4 && ` and ${items.length - 4} more`}
    </p>
  )
}
