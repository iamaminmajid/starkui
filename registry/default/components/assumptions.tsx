"use client"

import * as React from "react"
import { ArrowRight, Check, ChevronDown, CircleDashed, LoaderCircle, PencilLine, TriangleAlert } from "lucide-react"
import type { Components } from "react-markdown"

import { SourceTag } from "@/registry/default/components/sources"
import { StreamingAnswer, type StreamingAnswerProps } from "@/registry/default/components/streaming-answer"
import {
  answerAssumption,
  assumptionStatus,
  compareAnswers,
  confirmAssumption,
  findAnswer,
  sameValue,
  valuesToUse,
  withStatus,
  type Assumption,
  type AssumptionAnswers,
  type AssumptionResult,
  type AssumptionSnapshot,
} from "@/registry/default/lib/assumptions"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

type Progress = "idle" | "updating" | "failed"

type AssumptionsContextValue = {
  assumptions: Assumption[]
  answers: AssumptionAnswers
  results?: AssumptionResult[]
  locked: boolean
  progress: Progress
  /** The last finished update: what was there before, and what was sent. */
  last: { before: AssumptionSnapshot; values: Record<string, string> } | null
  openId: string | null
  setOpenId: (id: string | null) => void
  baseId: string
  format: (value: string, assumption: Assumption) => string
  checkValue?: (value: string, assumption: Assumption) => string | undefined
  change: (assumption: Assumption, value: string) => void
  confirm: (assumption: Assumption) => void
  retry: () => void
}

const AssumptionsContext = React.createContext<AssumptionsContextValue | null>(null)

function useAssumptions() {
  const context = React.useContext(AssumptionsContext)
  if (!context) throw new Error("Assumption components must be used inside <AssumptionsProvider>.")
  return context
}

const defaultFormat = (value: string, { unit }: Assumption) => (unit ? `${value} ${unit}` : value)

export type AssumptionsProviderProps = {
  /** What the shown answer takes for granted, with the values it really uses. Most important first. */
  assumptions: Assumption[]
  /** What the person said so far. Keep it in your state and store it with the answer. */
  answers: AssumptionAnswers
  onAnswersChange: (answers: AssumptionAnswers) => void
  /**
   * Make a new answer that uses exactly these values, then pass its text, assumptions and results.
   * Resolve when it is complete. Stop when the signal aborts, because the person changed something again.
   */
  onUpdate: (values: Record<string, string>, options: { signal: AbortSignal }) => Promise<unknown>
  /** The main results of the shown answer. They are compared after a change. */
  results?: AssumptionResult[]
  /** How a value is shown. The default adds the unit. */
  formatValue?: (value: string, assumption: Assumption) => string
  /** Return what is wrong with a typed value, or nothing if it can be used. */
  checkValue?: (value: string, assumption: Assumption) => string | undefined
  /** Blocks changes, for example once the answer was approved. */
  locked?: boolean
  children: React.ReactNode
}

export function AssumptionsProvider({
  assumptions,
  answers,
  onAnswersChange,
  onUpdate,
  results,
  formatValue = defaultFormat,
  checkValue,
  locked = false,
  children,
}: AssumptionsProviderProps) {
  const baseId = React.useId()
  const [openId, setOpenId] = React.useState<string | null>(null)
  const [progress, setProgress] = React.useState<Progress>("idle")
  const [last, setLast] = React.useState<AssumptionsContextValue["last"]>(null)
  const running = React.useRef<{ controller: AbortController; values: Record<string, string> } | null>(null)
  // The last complete answer. Stays the same while several changes follow each other quickly.
  const before = React.useRef<AssumptionSnapshot | null>(null)

  const stop = () => {
    running.current?.controller.abort()
    running.current = null
  }
  React.useEffect(() => stop, [])

  const update = async (next: AssumptionAnswers) => {
    stop()
    const controller = new AbortController()
    const values = valuesToUse(assumptions, next)
    const snapshot = (before.current ??= { assumptions, results })
    running.current = { controller, values }
    setProgress("updating")
    setLast(null)
    try {
      await onUpdate(values, { signal: controller.signal })
      if (controller.signal.aborted) return
      before.current = null
      setLast({ before: snapshot, values })
      setProgress("idle")
    } catch {
      if (controller.signal.aborted) return
      setProgress("failed")
    }
    running.current = null
  }

  const save = (next: AssumptionAnswers) => {
    onAnswersChange(next)
    const waiting = withStatus(assumptions, next, "waiting")
    const sent = running.current?.values
    if (sent) {
      const values = valuesToUse(assumptions, next)
      const asksMore = waiting.some(({ id }) => !Object.hasOwn(sent, id) || !sameValue(sent[id]!, values[id]!))
      const asksLess = Object.keys(values).some((id) => Object.hasOwn(sent, id) && !sameValue(sent[id]!, values[id]!))
      if (!asksMore && !asksLess) return
    }
    if (waiting.length > 0) return void update(next)
    // Everything is back to what the shown answer uses, so there is nothing left to update.
    if (sent || waiting.length < withStatus(assumptions, answers, "waiting").length) {
      stop()
      before.current = null
      setProgress("idle")
    }
  }

  return (
    <AssumptionsContext
      value={{
        assumptions,
        answers,
        results,
        locked,
        progress,
        last,
        openId,
        setOpenId,
        baseId,
        format: formatValue,
        checkValue,
        change: (assumption, value) => save(answerAssumption(assumption, answers, value)),
        confirm: (assumption) => save(confirmAssumption(assumption, answers)),
        retry: () => void update(answers),
      }}
    >
      {children}
    </AssumptionsContext>
  )
}

export type AssumptionTagProps = Omit<React.ComponentProps<"button">, "id" | "children"> & { assumptionId: string }

/** Small inline tag with the value a claim depends on. Opens it in the list. Renders nothing for an unknown id. */
export function AssumptionTag({ assumptionId, className, ...props }: AssumptionTagProps) {
  const { assumptions, answers, openId, setOpenId, baseId, format } = useAssumptions()
  const assumption = assumptions.find((item) => item.id === assumptionId)
  if (!assumption) return null

  const status = assumptionStatus(assumption, answers)
  const unchecked = status === "assumed" || status === "waiting"
  const active = openId === assumptionId
  const value = format(assumption.value, assumption)

  return (
    <button
      type="button"
      data-slot="assumption-tag"
      aria-label={`${unchecked ? "Assumed, not checked" : status === "changed" ? "Set by you" : "Checked by you"}: ${assumption.label} ${value}`}
      onClick={() => {
        setOpenId(assumptionId)
        const row = document.getElementById(`${baseId}-${assumptionId}`)
        row?.focus({ preventScroll: true })
        row?.scrollIntoView?.({ block: "center", behavior: "smooth" })
      }}
      className={cn(
        "inline-flex h-5.5 items-center rounded-md px-2 align-[1.5px] text-xs leading-none font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        unchecked ? "bg-attention-soft text-attention" : "bg-muted text-muted-foreground inset-ring inset-ring-border",
        active && (unchecked ? "bg-attention text-attention-foreground" : "bg-primary text-primary-foreground"),
        className
      )}
      {...props}
    >
      <span className="max-w-44 truncate leading-normal">
        {unchecked && "Assumed: "}
        {value}
      </span>
    </button>
  )
}

const prefix = "assume:"
const tags = {
  "source-tag": ({ sourceId }: { sourceId: string }) =>
    sourceId.startsWith(prefix) ? <AssumptionTag assumptionId={sourceId.slice(prefix.length)} /> : <SourceTag sourceId={sourceId} />,
} as Components

const shine =
  "animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none"

/** Streaming answer that knows when it is out of date. Write [[assume:id]] after a claim that depends on an assumption. */
export function AssumedAnswer({ components, className, ...props }: StreamingAnswerProps) {
  const { assumptions, answers, progress, format } = useAssumptions()
  const merged = React.useMemo(() => ({ ...tags, ...components }), [components])
  const waiting = withStatus(assumptions, answers, "waiting")
  const old = waiting.length > 0 && !props.streaming
  const first = waiting[0]
  const updating = progress === "updating"

  const root = React.useRef<HTMLDivElement>(null)
  const [height, setHeight] = React.useState<number>()
  React.useLayoutEffect(() => {
    // A new answer starts empty. Keeping the old height stops the list below from jumping away under the pointer.
    setHeight(updating ? root.current?.offsetHeight : undefined)
  }, [updating])

  return (
    <div ref={root} data-slot="assumed-answer" data-out-of-date={old || undefined} style={{ minHeight: height }} className={className}>
      {old && first && !updating && (
        <div className={cn("mb-2 animate-agent-in text-[0.8125rem]/5 motion-reduce:animate-none", flagged)}>
          Out of date. {first.label}: this still uses {format(first.value, first)}
          {waiting.length > 1 && `, and ${waiting.length - 1} more`}.
        </div>
      )}
      <StreamingAnswer
        components={merged}
        className={cn("transition-opacity duration-300 motion-reduce:transition-none", old && "opacity-55")}
        {...props}
      />
    </div>
  )
}

const small =
  "inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2.5 py-1 text-left text-[0.8125rem]/5 font-medium transition-[transform,background-color,color,opacity] active:scale-97 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"
const outlined = "border bg-background shadow-xs hover:bg-muted"

function FromTo({ before, after }: { before?: string; after?: string }) {
  return (
    <span className="inline-flex min-w-0 flex-wrap items-center gap-x-2 wrap-anywhere">
      {before !== undefined && (
        <>
          <del className="text-muted-foreground decoration-muted-foreground/60">
            <span className="sr-only">Before: </span>
            {before}
          </del>
          <ArrowRight aria-hidden className="size-3.5 shrink-0 stroke-[1.75] text-muted-foreground" />
        </>
      )}
      <ins className="font-medium no-underline">
        <span className="sr-only">Now: </span>
        {after ?? "Not in the new answer"}
      </ins>
    </span>
  )
}

const names = (items: Assumption[]) => items.map((item) => item.label).join(", ")

/** What the last change did to the answer, including what nobody asked for. */
function LastUpdate() {
  const { assumptions, answers, results, last, format, change, locked } = useAssumptions()
  if (!last) return null
  const update = compareAnswers(last.before, { assumptions, results }, last.values)
  const { asked, removed, lost, moved } = update
  const added = withStatus(update.added, answers, "assumed")
  const only = asked.length === 1 ? asked[0]! : null

  return (
    <section aria-label="What changed" className="animate-agent-in border-t px-4 py-3 text-[0.8125rem]/5 motion-reduce:animate-none">
      <div className="flex items-start gap-3">
        <h4 className="flex-1 font-medium">New answer</h4>
        {only && !locked && (
          <button
            type="button"
            aria-label={`Undo the change to ${only.assumption.label}`}
            onClick={() => change(only.assumption, only.before)}
            className={cn(small, "-my-1.5 -mr-2.5 text-muted-foreground hover:bg-muted hover:text-foreground")}
          >
            Undo
          </button>
        )}
      </div>
      <dl className="mt-1">
        {asked.map(({ assumption, before, after }) => (
          <div key={assumption.id} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-3 py-0.5">
            <dt className="text-muted-foreground">{assumption.label}</dt>
            <dd>
              <FromTo before={format(before, assumption)} after={format(after, assumption)} />
            </dd>
          </div>
        ))}
        {update.results.map(({ label, before, after }) => (
          <div key={`result-${label}`} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-3 py-0.5">
            <dt className="text-muted-foreground">{label}</dt>
            <dd>
              <FromTo before={before} after={after} />
            </dd>
          </div>
        ))}
      </dl>
      <div className="space-y-0.5 text-pretty text-muted-foreground">
        {results && results.length > 0 && update.results.length === 0 && <p>The main results stayed the same.</p>}
        {removed.length > 0 && <p>No longer needed: {names(removed)}</p>}
        {added.length > 0 && <p className="text-foreground"><span className="font-medium text-attention">New, not checked:</span> {names(added)}</p>}
        {moved.map(({ assumption, before, after }) => (
          <p key={assumption.id} className={flagged}>
            The agent also changed {assumption.label} from {format(before, assumption)} to {format(after, assumption)}. You didn’t ask for that.
          </p>
        ))}
        {lost.length > 0 && <p className={flagged}>The new answer doesn’t say if it used your value for {names(lost)}.</p>}
      </div>
    </section>
  )
}

function OwnValue({ assumption, onUse }: { assumption: Assumption; onUse: (value: string) => void }) {
  const { checkValue } = useAssumptions()
  const id = React.useId()
  const [text, setText] = React.useState("")
  const [error, setError] = React.useState<string>()

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        const value = text.trim()
        if (!value) return
        const problem = checkValue?.(value, assumption)
        setError(problem)
        if (problem) return
        onUse(value)
        setText("")
      }}
    >
      <div className="flex gap-1.5">
        {/* Below 16px, phones zoom in on a text field. */}
        <div className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-lg border bg-background px-2.5 text-base transition-colors focus-within:border-foreground md:text-[0.8125rem]">
          <input
            aria-label={`Another value for ${assumption.label}`}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? id : undefined}
            placeholder="Another value"
            autoComplete="off"
            value={text}
            onChange={(event) => {
              setText(event.target.value)
              setError(undefined)
            }}
            className="w-full min-w-0 bg-transparent outline-none placeholder:text-muted-foreground"
          />
          {assumption.unit && <span className="shrink-0 text-muted-foreground">{assumption.unit}</span>}
        </div>
        <button type="submit" disabled={!text.trim()} className={cn(small, outlined, "shrink-0 disabled:pointer-events-none disabled:opacity-50")}>
          Use
        </button>
      </div>
      {error && (
        <p id={id} role="alert" className="mt-1 font-medium">
          {error}
        </p>
      )}
    </form>
  )
}

function Row({ assumption, isNew }: { assumption: Assumption; isNew: boolean }) {
  const { answers, openId, setOpenId, baseId, format, change, confirm, locked, progress } = useAssumptions()
  const head = React.useRef<HTMLButtonElement>(null)
  const { id, label, value, reason, affects, whereToCheck } = assumption
  const open = openId === id
  const status = assumptionStatus(assumption, answers)
  const answer = findAnswer(id, answers)
  const wanted = answer?.value ?? value
  const assumed = answer?.assumed ?? value
  const updating = status === "waiting" && progress === "updating"
  const unchecked = status === "assumed" || (status === "waiting" && !updating)

  const likely = assumption.options ?? []
  const options = [...(likely.some((option) => sameValue(option, assumed)) ? [] : [assumed]), ...likely, wanted].filter(
    (option, index, all) => all.findIndex((other) => sameValue(other, option)) === index
  )

  return (
    <li
      data-status={status}
      className={cn(
        "rounded-xl border border-transparent transition-[background-color,border-color,box-shadow] duration-200 motion-reduce:transition-none",
        open && "border-border bg-background shadow-lift dark:bg-foreground/5",
        isNew && "animate-agent-in motion-reduce:animate-none"
      )}
    >
      <button
        ref={head}
        id={`${baseId}-${id}`}
        type="button"
        aria-expanded={open}
        aria-controls={`${baseId}-${id}-more`}
        onClick={() => setOpenId(open ? null : id)}
        className={cn(
          "grid w-full grid-cols-[1rem_minmax(0,1fr)_auto_1rem] items-start gap-x-3 rounded-xl px-2.5 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-ring",
          !open && "hover:bg-muted"
        )}
      >
        <span aria-hidden className={cn("flex h-5 items-center [&_svg]:size-4 [&_svg]:stroke-2", unchecked ? "text-attention" : "text-muted-foreground")}>
          {updating ? (
            <LoaderCircle className="animate-spin" />
          ) : status === "waiting" ? (
            <TriangleAlert />
          ) : status === "assumed" ? (
            <CircleDashed />
          ) : status === "changed" ? (
            <PencilLine />
          ) : (
            <Check className="text-success" />
          )}
        </span>
        <span className="min-w-0 font-medium">
          {label}
          {status === "assumed" && <span className="sr-only">, not checked</span>}
        </span>
        <span className="max-w-36 text-right font-medium wrap-anywhere sm:max-w-56">{format(wanted, assumption)}</span>
        <span aria-hidden className="flex h-5 items-center text-muted-foreground">
          <ChevronDown className={cn("size-4 transition-transform duration-250 motion-reduce:transition-none", open && "rotate-180")} />
        </span>
        <span className="col-span-2 col-start-2 text-[0.8125rem]/5 text-pretty text-muted-foreground">
          {updating ? (
            <span className={shine}>Updating the answer</span>
          ) : status === "waiting" ? (
            <span className={flagged}>The answer still uses {format(value, assumption)}</span>
          ) : status === "changed" ? (
            `You changed this from ${format(assumed, assumption)}`
          ) : status === "confirmed" ? (
            "You said this is right"
          ) : (
            reason
          )}
        </span>
      </button>

      <div
        id={`${baseId}-${id}-more`}
        inert={!open}
        className={cn(
          "grid transition-[grid-template-rows] duration-400 ease-out motion-reduce:transition-none",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="space-y-3 px-2.5 pt-0.5 pb-3 text-[0.8125rem]/5 sm:pl-9.5">
            {((reason && status !== "assumed") || affects || whereToCheck) && (
              <div className="space-y-0.5 text-pretty text-muted-foreground">
                {reason && status !== "assumed" && <p>Why the agent assumed {format(assumed, assumption)}: {reason}</p>}
                {affects && <p>{affects}</p>}
                {whereToCheck && <p>To check: {whereToCheck}</p>}
              </div>
            )}
            {!locked && (
              <>
                <div role="group" aria-label={`Value for ${label}`} className="flex flex-wrap gap-1.5">
                  {options.map((option) => {
                    const current = sameValue(option, wanted)
                    return (
                      <button
                        key={option}
                        type="button"
                        aria-pressed={current}
                        onClick={() => !current && change(assumption, option)}
                        className={cn(small, current ? "border border-primary bg-primary text-primary-foreground" : outlined)}
                      >
                        {format(option, assumption)}
                      </button>
                    )
                  })}
                </div>
                <OwnValue assumption={assumption} onUse={(next) => !sameValue(next, wanted) && change(assumption, next)} />
                {status === "assumed" && (
                  <button
                    type="button"
                    onClick={() => {
                      // The row closes. Keep focus on it instead of losing it.
                      head.current?.focus()
                      confirm(assumption)
                      setOpenId(null)
                    }}
                    className={cn(small, "-ml-2.5 text-muted-foreground hover:bg-muted hover:text-foreground")}
                  >
                    <Check aria-hidden className="size-3.5" /> {format(value, assumption)} is right
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </li>
  )
}

export type AssumptionListProps = Omit<React.ComponentProps<"section">, "children"> & { title?: string }

/** What the agent took for granted. Changing one makes a new answer, and the list says what that changed. */
export function AssumptionList({ title = "What the agent assumed", className, ...props }: AssumptionListProps) {
  const { assumptions, answers, progress, last, retry, locked } = useAssumptions()
  const id = React.useId()
  const waiting = withStatus(assumptions, answers, "waiting")
  const open = withStatus(assumptions, answers, "assumed").length
  const failed = progress === "failed"
  const known = new Set(last?.before.assumptions.map((item) => item.id))

  return (
    <section
      data-slot="assumption-list"
      aria-labelledby={id}
      className={cn("relative animate-agent-in rounded-2xl border bg-card text-sm text-card-foreground shadow-xs motion-reduce:animate-none", className)}
      {...props}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 px-4 pt-3.5 pb-2">
        <h3 id={id} className="font-semibold tracking-tight">
          {title}
        </h3>
        {assumptions.length > 0 && waiting.length === 0 && (
          <span className={cn("text-[0.8125rem]/5", open > 0 ? "text-attention" : "text-muted-foreground")}>
            {open > 0 ? `${open} not checked` : "All checked by you"}
          </span>
        )}
      </div>

      {assumptions.length > 0 && (
        <ul className="space-y-0.5 px-1.5 pb-1.5">
          {assumptions.map((assumption) => (
            <Row key={assumption.id} assumption={assumption} isNew={last !== null && !known.has(assumption.id)} />
          ))}
        </ul>
      )}

      {progress !== "updating" && (failed || waiting.length > 0) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t px-4 py-3 text-[0.8125rem]/5">
          <span className={cn("min-w-0 flex-1 basis-48 text-pretty", flagged)}>
            {waiting.length === 0
              ? "The new answer stopped before it was finished. Don’t rely on it."
              : failed
                ? "No new answer came back. You still see the old one."
                : last
                  ? "The new answer ignored your value."
                  : "The answer doesn’t use your value yet."}
          </span>
          {!locked && (
            <button type="button" onClick={retry} className={cn(small, outlined)}>
              {failed || last ? "Try again" : "Update the answer"}
            </button>
          )}
        </div>
      )}

      <LastUpdate />

      <p className="border-t px-4 py-2.5 text-xs/5 text-pretty text-muted-foreground">
        {assumptions.length > 0
          ? "Only what the agent listed. It may have assumed more."
          : "The agent listed no assumptions. That doesn’t mean it made none."}
      </p>
      <div role="status" className="sr-only">
        {progress === "updating" ? "Updating the answer" : failed ? "The answer was not updated" : last ? "New answer ready" : ""}
      </div>
    </section>
  )
}
