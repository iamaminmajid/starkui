"use client"

import * as React from "react"
import { Check, Pencil, Plus, TriangleAlert, X } from "lucide-react"

import {
  countEdits,
  finalPlan,
  isChanged,
  missingSteps,
  noEdits,
  planCounts,
  putBack,
  type PlanEdits,
  type PlanStep,
} from "@/registry/default/lib/plan-review"
import { cn } from "@/lib/utils"

export type PlanReviewProps = Omit<React.ComponentProps<"section">, "title" | "children"> & {
  /** What the agent wants to get done. */
  title: string
  /** How the agent understood the request, so a misunderstanding shows before the start. */
  goal?: React.ReactNode
  /** What the agent plans, in order. Keep it as the agent wrote it, so changes can be shown and undone. */
  steps: PlanStep[]
  edits: PlanEdits
  onEditsChange: (edits: PlanEdits) => void
  /** True while the agent is still writing the plan. Nothing can be changed until it is complete. */
  planning?: boolean
  /** Stops all changes. Turn it on as soon as the person starts the run. */
  locked?: boolean
}

const link =
  "rounded-sm font-medium text-foreground underline decoration-muted-foreground/50 underline-offset-3 hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"

const iconButton =
  "relative grid size-8 place-items-center rounded-lg text-muted-foreground transition-[transform,background-color,color] before:absolute before:-inset-y-1.5 hover:bg-muted hover:text-foreground active:scale-97 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none [&_svg]:size-4 [&_svg]:stroke-[1.75]"

/** Without the item, or with it if it wasn't there. */
const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id])

function without<T>(record: Record<string, T>, id: string) {
  const { [id]: _, ...rest } = record
  return rest
}

/** "step 2", "steps 2 and 3" or "steps 1, 2 and 3". */
function stepNames(numbers: number[]) {
  const last = numbers.at(-1)
  return numbers.length < 2 ? `step ${last}` : `steps ${numbers.slice(0, -1).join(", ")} and ${last}`
}

/** The buttons in a row can disappear when pressed. The row stays, so focus goes there instead of getting lost. */
function keepFocus(event: React.SyntheticEvent<HTMLElement>) {
  event.currentTarget.closest("li")?.focus({ preventScroll: true })
}

function Unchecked({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-1 flex gap-1.5 text-foreground [&>svg]:text-attention">
      <TriangleAlert aria-hidden className="mt-[3px] size-3.5 shrink-0 stroke-[1.75]" />
      <span className="min-w-0">
        <span className="font-medium text-attention">Not checked:</span> {children}
      </span>
    </p>
  )
}

type StepProps = {
  step: PlanStep
  number: number
  /** Step numbers by id. */
  numbers: Map<string, number>
  edits: PlanEdits
  editable: boolean
  onEdit: (edits: PlanEdits, message: string) => void
}

function Step({ step, number, numbers, edits, editable, onEdit }: StepProps) {
  const id = React.useId()
  const field = React.useRef<HTMLTextAreaElement>(null)
  // The text from before this round of typing, for Escape. Null while nobody is typing.
  const [before, setBefore] = React.useState<string | null>(null)
  const canceled = React.useRef(false)

  const removed = edits.removed.includes(step.id)
  const changed = isChanged(step, edits)
  const text = edits.labels[step.id] ?? step.label
  const typing = editable && !removed && before !== null
  const missing = missingSteps(step, edits)
  const accepted = (step.needs ?? []).filter((need) => edits.removed.includes(need) && !missing.includes(need))
  const uses = (step.needs ?? []).filter((need) => numbers.has(need) && !edits.removed.includes(need))
  const lost = (step.needs ?? []).some((need) => !numbers.has(need))
  const asks = step.asksFirst === true || edits.askFirst.includes(step.id)
  const reads = step.changes === null && !changed
  const names = (ids: string[]) => stepNames(ids.map((item) => numbers.get(item)!))
  const extra = asks && !step.asksFirst

  React.useLayoutEffect(() => {
    if (!typing) return
    canceled.current = false
    field.current?.focus()
    field.current?.setSelectionRange(field.current.value.length, field.current.value.length)
  }, [typing])

  const setLabel = (label: string) => ({ ...edits, labels: { ...edits.labels, [step.id]: label } })
  const original = { ...edits, labels: without(edits.labels, step.id) }

  const stopTyping = () => {
    setBefore(null)
    if (canceled.current) return
    // An empty step means nothing, so it goes back to what the agent wrote.
    if (edits.labels[step.id] !== undefined && (!text.trim() || !changed)) onEdit(original, "")
  }

  return (
    <li
      tabIndex={-1}
      data-removed={removed || undefined}
      data-blocked={missing.length > 0 || undefined}
      aria-label={`Step ${number}${removed ? ", removed" : ""}`}
      className={cn(
        "relative grid animate-agent-in grid-cols-[1.375rem_minmax(0,1fr)_auto] gap-x-3 px-4.5 py-3 outline-none motion-reduce:animate-none",
        "not-last:before:absolute not-last:before:top-9.5 not-last:before:-bottom-2 not-last:before:left-[28.5px] not-last:before:border-l not-last:before:border-border"
      )}
    >
      <span
        aria-hidden
        className={cn(
          "grid size-5.5 place-items-center rounded-full border bg-card text-xs font-medium text-muted-foreground transition-colors motion-reduce:transition-none",
          removed && "border-dashed opacity-60",
          missing.length > 0 && "border-attention text-attention"
        )}
      >
        {number}
      </span>

      <div className="min-w-0 pt-px text-[0.8125rem]/5">
        {typing ? (
          <>
            {/* Takes exactly the room of the text it replaces. If rows moved when typing ends, a click below would miss.
                The hidden copy gives the text field its height. Below 16px, phones zoom in on a text field. */}
            <div className="-mx-2 -my-1 grid rounded-lg bg-background text-base/5 font-medium inset-ring inset-ring-foreground md:text-sm/5">
              <div aria-hidden className="invisible px-2 py-1 wrap-anywhere whitespace-pre-wrap [grid-area:1/1]">
                {text}{" "}
              </div>
              <textarea
                ref={field}
                rows={1}
                aria-label={`What step ${number} should do`}
                aria-describedby={`${id}-keys`}
                value={text}
                onChange={(event) => onEdit(setLabel(event.target.value.replace(/\n/g, " ")), "")}
                onBlur={stopTyping}
                onKeyDown={(event) => {
                  // While someone picks a character from a list, Enter and Escape belong to that list.
                  if (event.nativeEvent.isComposing) return
                  if (event.key === "Enter") {
                    event.preventDefault()
                    keepFocus(event)
                  } else if (event.key === "Escape") {
                    event.preventDefault()
                    event.stopPropagation()
                    canceled.current = true
                    onEdit(before === step.label ? original : setLabel(before), "")
                    keepFocus(event)
                  }
                }}
                className="size-full resize-none overflow-hidden bg-transparent px-2 py-1 wrap-anywhere outline-none [grid-area:1/1]"
              />
            </div>
            <span id={`${id}-keys`} className="sr-only">
              Enter to keep, Escape to go back
            </span>
          </>
        ) : (
          <p
            className={cn(
              "text-sm/5 font-medium wrap-anywhere transition-colors motion-reduce:transition-none",
              removed && "font-normal text-muted-foreground line-through"
            )}
          >
            {text}
          </p>
        )}

        {removed ? (
          <p className="mt-1 animate-agent-in text-muted-foreground motion-reduce:animate-none">
            Won’t run.{step.ifRemoved && ` ${step.ifRemoved}`}
          </p>
        ) : (
          <>
            {changed && (
              <p className="mt-1 text-muted-foreground">
                The agent wrote: “{step.label}”{" "}
                {editable && (
                  <button
                    type="button"
                    className={link}
                    aria-label={`Undo your change to step ${number}`}
                    onClick={(event) => {
                      keepFocus(event)
                      onEdit(original, `Step ${number} is back to what the agent wrote.`)
                    }}
                  >
                    Undo
                  </button>
                )}
              </p>
            )}
            {((!changed && step.changes !== undefined) || uses.length > 0) && (
              <p className="mt-1 text-muted-foreground">
                {!changed && (step.changes === null ? "Only reads, changes nothing. " : step.changes)}
                {!changed && typeof step.changes === "string" && step.canUndo === false && (
                  <span className="font-medium text-foreground"> Can’t be undone.</span>
                )}
                {uses.length > 0 && ` Uses ${names(uses)}.`}
              </p>
            )}
            {accepted.length > 0 && (
              <p className="text-muted-foreground">
                Runs without {names(accepted)}.{" "}
                {editable && (
                  <button
                    type="button"
                    className={link}
                    aria-label={`Undo running step ${number} without ${names(accepted)}`}
                    onClick={(event) => {
                      keepFocus(event)
                      onEdit({ ...edits, without: without(edits.without, step.id) }, `Step ${number} needs ${names(accepted)}.`)
                    }}
                  >
                    Undo
                  </button>
                )}
              </p>
            )}

            {changed && <Unchecked>what your version changes, and if it can be undone.</Unchecked>}
            {!changed && step.changes === undefined && <Unchecked>if this changes anything. The agent didn’t say.</Unchecked>}
            {!changed && typeof step.changes === "string" && step.canUndo === undefined && (
              <Unchecked>if this can be undone. The agent didn’t say.</Unchecked>
            )}
            {step.unchecked && <Unchecked>{step.unchecked}</Unchecked>}
            {lost && <Unchecked>where part of its input comes from. It uses a step that isn’t in this plan.</Unchecked>}

            {missing.length > 0 && (
              <div className="mt-2 animate-agent-in rounded-lg bg-attention-soft px-3 py-2 motion-reduce:animate-none">
                <p className="text-foreground">
                  <span className="font-medium text-attention">Needs you:</span> this uses {names(missing)}, which you removed.
                </p>
                {editable && (
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1.5">
                    <button
                      type="button"
                      className={link}
                      onClick={(event) => {
                        keepFocus(event)
                        onEdit(putBack(edits, missing), `Put back ${names(missing)}.`)
                      }}
                    >
                      Put {names(missing)} back
                    </button>
                    <button
                      type="button"
                      className={link}
                      onClick={(event) => {
                        keepFocus(event)
                        onEdit({ ...edits, removed: [...edits.removed, step.id] }, `Step ${number} removed.`)
                      }}
                    >
                      Remove this too
                    </button>
                    <button
                      type="button"
                      className={link}
                      onClick={(event) => {
                        keepFocus(event)
                        onEdit(
                          { ...edits, without: { ...edits.without, [step.id]: [...accepted, ...missing] } },
                          `Step ${number} runs without ${names(missing)}.`
                        )
                      }}
                    >
                      Run it without
                    </button>
                  </div>
                )}
              </div>
            )}

            {(asks || (editable && !reads)) && (
              <div className="mt-1.5">
                {editable && !step.asksFirst ? (
                  <button
                    type="button"
                    aria-pressed={extra}
                    aria-label={`Ask me before step ${number}`}
                    onClick={() =>
                      onEdit(
                        { ...edits, askFirst: toggle(edits.askFirst, step.id) },
                        extra ? `Step ${number} runs without asking.` : `The agent asks you before step ${number}.`
                      )
                    }
                    className={cn(
                      "relative inline-flex h-6.5 items-center gap-1.5 rounded-md border px-2 text-xs font-medium transition-[transform,background-color,color] before:absolute before:-inset-y-1.5 before:inset-x-0 active:scale-97 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none",
                      extra ? "border-transparent bg-attention-soft text-attention" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    )}
                  >
                    {extra && <Check aria-hidden className="size-3.5 stroke-2" />}
                    {extra ? "Asks you first" : "Ask me first"}
                  </button>
                ) : (
                  <span className="inline-flex h-6.5 items-center rounded-md bg-attention-soft px-2 text-xs font-medium text-attention">
                    Asks you first
                  </span>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {editable && (
        <div className="-mt-1.5 -mr-2 flex">
          {!removed && !typing && (
            <button type="button" title="Change" aria-label={`Change step ${number}`} className={iconButton} onClick={() => setBefore(text)}>
              <Pencil aria-hidden />
            </button>
          )}
          {/* One button for both, so it keeps focus and a second press takes the first one back. */}
          <button
            type="button"
            title={removed ? "Put back" : "Remove"}
            aria-label={removed ? `Put step ${number} back` : `Remove step ${number}`}
            className={iconButton}
            onClick={() => {
              setBefore(null)
              const next = removed ? putBack(edits, [step.id]) : { ...edits, removed: [...edits.removed, step.id] }
              onEdit(next, removed ? `Step ${number} is back.` : `Step ${number} removed.`)
            }}
          >
            {removed ? <Plus aria-hidden /> : <X aria-hidden />}
          </button>
        </div>
      )}
    </li>
  )
}

/** Shows what the agent intends to do. The person changes or removes steps before anything happens. */
export function PlanReview({
  title,
  goal,
  steps,
  edits,
  onEditsChange,
  planning = false,
  locked = false,
  className,
  ...props
}: PlanReviewProps) {
  const id = React.useId()
  const heading = React.useRef<HTMLHeadingElement>(null)
  const [message, setMessage] = React.useState("")
  const numbers = new Map(steps.map((step, index) => [step.id, index + 1]))
  const plan = finalPlan(steps, edits)
  const counts = planCounts(plan)
  const changes = countEdits(steps, edits)
  const editable = !planning && !locked

  const edit = (next: PlanEdits, text: string) => {
    onEditsChange(next)
    if (!text) return
    const stuck = steps.filter((step) => missingSteps(step, next).length > 0 && missingSteps(step, edits).length === 0)
    const need = stuck.length > 0 && ` Needs you: ${stepNames(stuck.map((step) => numbers.get(step.id)!))} used it.`
    setMessage(text + (need || ""))
  }

  return (
    <section
      aria-labelledby={`${id}-title`}
      aria-busy={planning}
      data-slot="plan-review"
      className={cn(
        "relative animate-agent-in rounded-2xl border bg-card text-sm text-card-foreground shadow-xs motion-reduce:animate-none",
        className
      )}
      {...props}
    >
      <header className="border-b px-4.5 pt-4 pb-3.5">
        <h2 ref={heading} tabIndex={-1} id={`${id}-title`} className="text-base/6 font-semibold tracking-tight text-pretty outline-none">
          {title}
        </h2>
        {goal && <div className="mt-1 text-[0.8125rem]/5 text-pretty text-muted-foreground">{goal}</div>}
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.8125rem]/5 text-muted-foreground tabular-nums">
          {planning ? (
            <span className="animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text font-medium text-transparent motion-reduce:animate-none">
              Writing the plan
            </span>
          ) : (
            <>
              <span>
                <span className="font-medium text-foreground">
                  {counts.steps === 0 ? "No steps left" : `${counts.steps} ${counts.steps === 1 ? "step" : "steps"}`}
                </span>
                {counts.acting > 0 && `, ${counts.acting} ${counts.acting === 1 ? "changes" : "change"} something`}
                {counts.permanent > 0 && `, ${counts.permanent} can’t be undone`}
                {counts.unclear > 0 && (
                  <>
                    , <span className="text-attention">{counts.unclear} unclear</span>
                  </>
                )}
              </span>
              {changes > 0 && (
                <span className="ml-auto">
                  {changes} changed by you
                  {editable && (
                    <>
                      {" "}
                      <button
                        type="button"
                        className={cn(link, "ml-1")}
                        onClick={() => {
                          heading.current?.focus({ preventScroll: true })
                          edit(noEdits, "All your changes are undone.")
                        }}
                      >
                        Undo all
                      </button>
                    </>
                  )}
                </span>
              )}
            </>
          )}
        </div>
      </header>
      <ol className="py-1.5">
        {steps.map((step, index) => (
          <Step
            key={step.id}
            step={step}
            number={index + 1}
            numbers={numbers}
            edits={edits}
            editable={editable}
            onEdit={edit}
          />
        ))}
      </ol>
      <div role="status" className="sr-only">
        {planning ? "The agent is writing the plan" : message}
      </div>
    </section>
  )
}
