"use client"

import * as React from "react"
import { ArrowRight, Check, RotateCcw, X } from "lucide-react"

import {
  checkStep,
  readInputs,
  stepState,
  traceMistake,
  type MistakeCause,
  type MistakeStep,
  type MistakeTrace as Trace,
  type StepCheck,
  type StepState,
} from "@/registry/default/lib/mistake-trace"
import { layoutTrace } from "@/registry/default/lib/mistake-trace-layout"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

export type MistakeTraceProps = Omit<React.ComponentProps<"section">, "title" | "children"> & {
  title?: string
  /** Every step of the run, in the order they ran, and what later used their results. */
  steps: MistakeStep[]
  /** The id of the answer or result that turned out to be wrong. */
  wrong: string
  /** Lets the person say if a step was right or wrong. You get the full list back. Left out: read only. */
  onStepsChange?: (steps: MistakeStep[]) => void
  /** The name written next to a check the person makes. */
  person?: string
}

const small =
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-[transform,background-color,color] active:scale-97 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none [&_svg]:size-3.5 [&_svg]:stroke-[1.75]"

/** Milliseconds between one step and the next while the line is drawn. */
const HOP = 480

const quote = (step: MistakeStep) => `“${step.label}”`
const joinNames = (steps: MistakeStep[]) =>
  steps.length < 3
    ? steps.map(quote).join(" and ")
    : `${steps.slice(0, -1).map(quote).join(", ")} and ${quote(steps.at(-1)!)}`
const count = (n: number) => `${n} ${n === 1 ? "step" : "steps"}`

function useWidth() {
  const ref = React.useRef<HTMLDivElement>(null)
  const [width, setWidth] = React.useState(860)
  React.useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const measure = () => element.clientWidth > 0 && setWidth(element.clientWidth)
    measure()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

/** When each step gets its turn: first back from the answer, then forward to everything else. */
function timing(steps: MistakeStep[], trace: Trace) {
  const inputs = readInputs(steps)
  const doubted = new Set([...trace.path, ...trace.unchecked.map((step) => step.id)])
  const turns = new Map([[trace.start.id, 0]])
  for (const { id } of [...steps].reverse()) {
    const turn = turns.get(id)
    if (turn === undefined) continue
    for (const input of inputs.get(id)!.ids)
      if (doubted.has(input)) turns.set(input, Math.max(turns.get(input) ?? 0, turn + 1))
  }
  const back = Math.max(0, ...turns.values())
  const reached = new Set(trace.reached.map(({ step }) => step.id))
  for (const { id } of steps) {
    if (!reached.has(id)) continue
    const before = inputs.get(id)!.ids.filter((input) => reached.has(input)).map((input) => turns.get(input)!)
    turns.set(id, Math.max(back, ...before) + 1)
  }
  return { turns, reached, doubted, length: (Math.max(0, ...turns.values()) + 1) * HOP + 600 }
}

const stateNames: Record<StepState, string> = { right: "right", wrong: "wrong", unchecked: "not checked" }

function StateMark({ state, className }: { state: StepState; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-4 shrink-0 place-items-center rounded-[5px] text-[0.625rem] leading-none font-bold [&_svg]:size-3 [&_svg]:stroke-[2.5]",
        state === "right" && "text-success",
        state === "wrong" && "bg-foreground text-background",
        state === "unchecked" && "bg-attention-soft text-attention",
        className
      )}
    >
      {state === "right" ? <Check /> : state === "wrong" ? <X /> : "?"}
    </span>
  )
}

function headline(trace: Trace) {
  const { causes, unchecked } = trace
  const earlier = new Set(causes.flatMap((cause) => cause.unchecked.map((step) => step.id)))
  const onTheWay = unchecked.filter((step) => !earlier.has(step.id)).length
  const certain = causes.every((cause) => cause.certain)
  const names = joinNames(causes.map((cause) => cause.step))
  const doubts = [
    earlier.size > 0 && `${count(earlier.size)} before it not checked`,
    causes.some((cause) => cause.unrecorded) && "not everything was recorded",
    onTheWay > 0 && `${count(onTheWay)} on the way not checked`,
  ].filter(Boolean)
  return { certain, text: `${certain ? "Started" : "Probably started"} at ${names}`, doubts: doubts.join(", ") }
}

/** Why the trace says what it says about this step. */
function explain(step: MistakeStep, trace: Trace, cause: MistakeCause | undefined, state: StepState): { text: string; doubt?: boolean } {
  if (cause?.certain)
    return { text: step.from?.length === 0 ? "It used no earlier step, so the mistake started here." : "Everything it was given is right, so the mistake started here." }
  if (cause) {
    const open = cause.unchecked
    if (open.length > 0)
      return {
        text: `Nobody checked ${joinNames(open)}. The mistake may have started there instead.`,
        doubt: true,
      }
    return { text: "It was not recorded what this step was given, so the mistake may be older.", doubt: true }
  }
  if (trace.path.has(step.id) && state === "wrong")
    return { text: "It was given something wrong, so it may have done nothing wrong itself." }
  if (trace.reached.some((item) => item.step.id === step.id))
    return state === "wrong"
      ? { text: "The mistake got here too." }
      : { text: "It used something wrong, and nobody checked what came out.", doubt: true }
  if (trace.unharmed.includes(step)) return { text: "It was given something wrong, but what came out is right." }
  if (trace.unchecked.includes(step))
    return trace.path.has(step.id)
      ? { text: "It lies between the mistake and the answer, but nobody checked it.", doubt: true }
      : { text: "Nobody checked this. If it is wrong, the mistake started here or earlier.", doubt: true }
  if (trace.mayReach.includes(step)) return { text: "It is only affected if the mistake started earlier than it seems.", doubt: true }
  if (state === "right") return { text: "This is right, so the mistake did not come from here." }
  if (state === "wrong") return { text: "This is wrong too, but it has nothing to do with this answer." }
  return { text: "It did not use anything that is wrong. Nobody checked it.", doubt: true }
}

/** Follows a wrong answer back to the step it started in, and shows what else that mistake reached. */
export function MistakeTrace({
  title = "Where it went wrong",
  steps,
  wrong,
  onStepsChange,
  person = "you",
  className,
  ...props
}: MistakeTraceProps) {
  const [ref, width] = useWidth()
  const panelId = React.useId()
  const [picked, setPicked] = React.useState<string | null>(null)
  const [plays, setPlays] = React.useState(0)
  const [playing, setPlaying] = React.useState(true)

  const trace = React.useMemo(() => traceMistake(steps, wrong), [steps, wrong])
  const layout = React.useMemo(() => layoutTrace(steps, wrong, width), [steps, wrong, width])
  const times = React.useMemo(() => trace && timing(steps, trace), [steps, trace])

  // Delays only belong to the first drawing. A later change shows at once.
  const length = React.useRef(0)
  length.current = times?.length ?? 0
  React.useEffect(() => {
    const timer = setTimeout(() => setPlaying(false), length.current)
    return () => clearTimeout(timer)
  }, [plays])

  if (!trace || !times) {
    return (
      <section aria-label={title} data-slot="mistake-trace" className={cn("rounded-2xl border bg-card px-4.5 py-4 text-sm text-card-foreground shadow-xs", className)} {...props}>
        <div className="font-semibold">{title}</div>
        <p className={flagged}>The steps behind this answer were not recorded, so it can’t be traced.</p>
      </section>
    )
  }

  const inputs = readInputs(steps)
  const byId = new Map(steps.map((step) => [step.id, step]))
  const stateOf = (step: MistakeStep): StepState => (step.id === trace.start.id ? "wrong" : stepState(step))
  const causeOf = (id: string) => trace.causes.find((cause) => cause.step.id === id)
  const spread = new Set([...trace.path, ...times.reached])
  const mayReach = new Set(trace.mayReach.map((step) => step.id))
  const delay = (id: string, early = 0) => (playing ? `${Math.max(0, 250 + (times.turns.get(id) ?? 0) * HOP - early)}ms` : "0ms")

  const active = byId.get(picked ?? "") ?? trace.causes[0]!.step
  const activeState = stateOf(active)
  const activeInputs = inputs.get(active.id)!
  const reason = explain(active, trace, causeOf(active.id), activeState)
  const said = active.agentSays ?? (active.checkedBy?.trim() ? undefined : active.check)
  // The step to check first, because it can move the start of the mistake.
  const next = causeOf(active.id)?.unchecked[0]
  const mine = active.check !== undefined && active.checkedBy === person
  const canCheck = onStepsChange && active.id !== trace.start.id && (activeState === "unchecked" || mine)
  const summary = headline(trace)

  const wrongCount = trace.reached.filter((item) => item.state === "wrong").length
  const openCount = trace.reached.length - wrongCount

  const setCheck = (check: StepCheck) => {
    setPicked(active.id)
    onStepsChange?.(checkStep(steps, active.id, active.check === check && mine ? undefined : check, person))
  }

  const stepRow = (step: MistakeStep, state: StepState) => (
    <li key={step.id}>
      <button
        type="button"
        onClick={() => setPicked(step.id)}
        className="-mx-2 flex w-[calc(100%+1rem)] items-start gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
      >
        <StateMark state={state} className="mt-0.5" />
        <span className="min-w-0 flex-1 wrap-anywhere">
          {step.label}
          {step.value && <span className="text-muted-foreground"> {step.value}</span>}
          <span className="sr-only">, {stateNames[state]}</span>
        </span>
        {state === "unchecked" && <span className="shrink-0 text-xs/5 text-attention">Not checked</span>}
      </button>
    </li>
  )

  return (
    <section
      aria-label={title}
      data-slot="mistake-trace"
      data-certain={summary.certain}
      className={cn("@container relative rounded-2xl border bg-card text-sm text-card-foreground shadow-xs", className)}
      {...props}
    >
      <header className="flex min-h-13 items-center gap-3 border-b py-2 pr-2.5 pl-4.5">
        <div className="mr-auto min-w-0">
          <div className="font-semibold">{title}</div>
          <div role="status" className="text-xs/4.5 text-muted-foreground">
            {summary.text}
            {summary.doubts && <span className="text-attention">, {summary.doubts}</span>}
          </div>
        </div>
        <button
          type="button"
          aria-label="Follow it back again"
          onClick={() => {
            setPlaying(true)
            setPlays(plays + 1)
          }}
          className={cn(small, "text-muted-foreground hover:bg-muted hover:text-foreground")}
        >
          <RotateCcw aria-hidden />
          <span className="@max-md:hidden">Follow it again</span>
        </button>
      </header>

      <div className="px-4.5 py-5">
        <div ref={ref} key={plays} data-upright={layout.upright} className="relative" style={{ height: layout.height }}>
          <svg aria-hidden width={layout.width} height={layout.height} fill="none" className="absolute inset-0 overflow-visible">
            {layout.lines.map(({ from, to, d }) => {
              const carried = spread.has(from) && spread.has(to)
              const open = !carried && times.doubted.has(from) && times.doubted.has(to)
              const sure = carried && stateOf(byId.get(from)!) === "wrong" && stateOf(byId.get(to)!) === "wrong"
              // On the way back the line grows toward the earlier step, after that toward the later one.
              const backward = times.doubted.has(from) && times.doubted.has(to)
              return (
                <g key={`${from}/${to}`} data-slot="mistake-trace-line" data-kind={sure ? "wrong" : carried || open ? "unchecked" : "plain"}>
                  <path d={d} strokeWidth={1.5} className="stroke-border" />
                  {sure ? (
                    <path
                      d={d}
                      pathLength={1}
                      strokeWidth={3}
                      strokeDasharray="1 1"
                      className={cn(
                        "stroke-foreground transition-[stroke-dashoffset] duration-[480ms] ease-in-out [stroke-dashoffset:0] motion-reduce:transition-none",
                        backward ? "starting:[stroke-dashoffset:-1]" : "starting:[stroke-dashoffset:1]"
                      )}
                      style={{ transitionDelay: delay(backward ? from : to, HOP) }}
                    />
                  ) : (
                    (carried || open) && (
                      <path
                        d={d}
                        strokeWidth={2}
                        strokeDasharray="1 6"
                        strokeLinecap="round"
                        className="stroke-attention transition-opacity duration-500 motion-reduce:transition-none starting:opacity-0"
                        style={{ transitionDelay: delay(backward ? from : to, HOP) }}
                      />
                    )
                  )}
                </g>
              )
            })}
          </svg>

          <ol aria-label="Steps, in the order they ran">
            {steps.map((step) => {
              const box = layout.boxes.get(step.id)!
              const state = stateOf(step)
              const cause = causeOf(step.id)
              const isStart = step.id === trace.start.id
              const involved = spread.has(step.id) || times.doubted.has(step.id)
              const started = cause?.certain
              const tag = isStart && !cause
                ? "Wrong answer"
                : cause
                  ? started ? "Started here" : "Probably here"
                  : times.doubted.has(step.id) && state === "unchecked" ? "Not checked" : null
              return (
                <li
                  key={step.id}
                  className="absolute top-0 left-0"
                  style={{ width: box.width, height: box.height, translate: `${box.x}px ${box.y}px` }}
                >
                  <button
                    type="button"
                    data-slot="mistake-trace-step"
                    data-state={state}
                    data-cause={cause ? (started ? "certain" : "suspected") : undefined}
                    aria-pressed={active.id === step.id}
                    aria-controls={panelId}
                    onClick={() => setPicked(step.id)}
                    style={{ transitionDelay: delay(step.id) }}
                    className={cn(
                      "flex size-full flex-col justify-center gap-0.5 rounded-xl border bg-card px-3 text-left transition-[background-color,color,border-color,box-shadow] duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none",
                      !involved && !mayReach.has(step.id) && "bg-muted text-muted-foreground",
                      involved && state === "wrong" && "border-foreground/70 starting:border-border",
                      involved && state === "unchecked" && "border-dashed border-attention/70 starting:border-border",
                      started && "border-foreground bg-foreground text-background shadow-lift starting:bg-card starting:text-foreground",
                      cause && !started && "border-dashed border-attention shadow-lift",
                      tag && "pt-1.5",
                      active.id === step.id && "ring-2 ring-foreground/25 ring-offset-2 ring-offset-card"
                    )}
                  >
                    <span className={cn("line-clamp-2 text-xs/4", started ? "opacity-75" : "text-muted-foreground")}>{step.label}</span>
                    <span className="flex w-full items-center gap-1.5">
                      <StateMark state={state} className={cn(started && "bg-background text-foreground")} />
                      <span className="truncate text-[0.8125rem]/5 font-medium">{step.value ?? (state === "wrong" ? "Wrong" : state === "right" ? "Right" : "Not checked")}</span>
                    </span>
                    <span className="sr-only">
                      , {stateNames[state]}
                      {tag && tag !== "Not checked" && `, ${tag.toLowerCase()}`}
                    </span>
                  </button>
                  {tag && (
                    <span
                      aria-hidden
                      className={cn(
                        "pointer-events-none absolute -top-2.5 left-2.5 rounded-md border bg-card px-1.5 text-[0.6875rem]/4.5 font-medium transition-opacity duration-300 motion-reduce:transition-none starting:opacity-0",
                        started || tag === "Wrong answer" ? "border-foreground/70 text-foreground" : "border-attention/60 text-attention"
                      )}
                      style={{ transitionDelay: delay(step.id) }}
                    >
                      {tag}
                    </span>
                  )}
                </li>
              )
            })}
          </ol>
        </div>
      </div>

      <div className="grid border-t @2xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div id={panelId} role="region" aria-label={active.label} className="min-w-0 px-4.5 py-4">
          <div className="font-semibold wrap-anywhere">{active.label}</div>
          <p className={cn("mt-0.5", reason.doubt ? flagged : "text-muted-foreground")}>{reason.text}</p>

          {next && (
            <button type="button" onClick={() => setPicked(next.id)} className={cn(small, "mt-2.5 border bg-background shadow-xs hover:bg-muted")}>
              Look at that step
              <ArrowRight aria-hidden />
            </button>
          )}

          <dl className="mt-3.5 grid grid-cols-[6.25rem_minmax(0,1fr)] gap-x-3 gap-y-2.5 text-[0.8125rem]/5 [&_dt]:text-muted-foreground">
            {(activeInputs.ids.length > 0 || activeInputs.unrecorded) && (
              <>
                <dt>It was given</dt>
                <dd>
                  <ul className="-my-1.5">{activeInputs.ids.map((id) => stepRow(byId.get(id)!, stateOf(byId.get(id)!)))}</ul>
                  {activeInputs.unrecorded && (
                    <p className={flagged}>{activeInputs.ids.length > 0 ? "Something else that was not recorded." : "Not recorded."}</p>
                  )}
                </dd>
              </>
            )}
            {active.value && (
              <>
                <dt>Came out</dt>
                <dd className="font-medium wrap-anywhere">
                  {activeState === "wrong" && active.expected ? <s className="decoration-foreground/50">{active.value}</s> : active.value}
                </dd>
              </>
            )}
            {active.expected && activeState === "wrong" && (
              <>
                <dt>Should be</dt>
                <dd className="font-medium wrap-anywhere">{active.expected}</dd>
              </>
            )}
            {active.note && (
              <>
                <dt>What happened</dt>
                <dd className="wrap-anywhere">{active.note}</dd>
              </>
            )}
            {(activeState !== "unchecked" || said) && active.id !== trace.start.id && (
              <>
                <dt>Checked by</dt>
                <dd>
                  {activeState !== "unchecked" ? (
                    active.checkedBy
                  ) : (
                    <span className={flagged}>Nobody. Only the agent says that it is {said}.</span>
                  )}
                </dd>
              </>
            )}
          </dl>

          {canCheck && (
            <div role="group" aria-label={`Is ${quote(active)} right?`} className="mt-4 flex flex-wrap items-center gap-2">
              {(["right", "wrong"] as const).map((check) => {
                const on = mine && active.check === check
                return (
                  <button
                    key={check}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setCheck(check)}
                    className={cn(small, "border shadow-xs", on ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted")}
                  >
                    {check === "right" ? <Check aria-hidden /> : <X aria-hidden />}
                    {check === "right" ? "It’s right" : "It’s wrong"}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <div className="min-w-0 border-t px-4.5 py-4 @2xl:border-t-0 @2xl:border-l">
          <div className="font-semibold">What else it reached</div>
          {trace.reached.length > 0 ? (
            <>
              <p className="mt-0.5 text-muted-foreground">
                {wrongCount > 0 && `${wrongCount} wrong`}
                {wrongCount > 0 && openCount > 0 && ", "}
                {openCount > 0 && <span className="text-attention">{openCount} not checked</span>}
              </p>
              <ul className="mt-2 text-[0.8125rem]/5">{trace.reached.map(({ step, state }) => stepRow(step, state))}</ul>
            </>
          ) : (
            <p className="mt-0.5 text-muted-foreground">No other recorded step used it.</p>
          )}
          {trace.unharmed.length > 0 && (
            <p className="mt-2 text-[0.8125rem]/5 text-muted-foreground">
              {joinNames(trace.unharmed)} used it and {trace.unharmed.length === 1 ? "is" : "are"} still right.
            </p>
          )}
          {trace.mayReach.length > 0 && (
            <p className={cn("mt-2 text-[0.8125rem]/5", flagged)}>
              If it started earlier, {joinNames(trace.mayReach)} may be wrong too.
            </p>
          )}
        </div>
      </div>
    </section>
  )
}
