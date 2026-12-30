"use client"

import * as React from "react"
import { Check, LoaderCircle, TriangleAlert } from "lucide-react"

import { cn } from "@/lib/utils"

export type AgentQuestionStep = {
  label: string
  /** True if the agent will stop again and ask before this step. */
  asksFirst?: boolean
}

export type AgentQuestionOption = {
  id: string
  /** The answer in a few words, such as "Send a new parcel". */
  label: string
  /** The result in one line. Always visible, so answers can be compared before choosing. */
  outcome: React.ReactNode
  /** What the agent does next, in order. Shown once this answer is picked. */
  steps?: AgentQuestionStep[]
  /** What the agent could not check about this answer. Always visible. */
  unchecked?: React.ReactNode
  /** Marks this as the agent's suggestion and says why. It is never picked for the person. */
  suggestedBecause?: string
}

export type AgentAnswer = {
  /** The picked option, or null if the person wrote their own answer. */
  optionId: string | null
  /** The label of the option, or the person's own words. */
  text: string
}

export type AgentQuestionStatus = "waiting" | "sending" | "answered" | "failed"

export type AgentQuestionProps = Omit<React.ComponentProps<"form">, "children" | "onSubmit"> & {
  question: string
  /** Why the agent can't decide this alone. Can contain source tags. */
  reason?: React.ReactNode
  /** Two to four answers work best. */
  options: AgentQuestionOption[]
  /** Lets the person answer in their own words. */
  allowOwnAnswer?: boolean
  ownAnswerLabel?: string
  /** Say what happens with a free answer, because its result can't be shown in advance. */
  ownAnswerOutcome?: React.ReactNode
  /** What happens until someone answers, such as "The parcel stays on hold." */
  untilAnswered?: React.ReactNode
  submitLabel?: string
  /** Return a promise to show progress. If it rejects, the choice stays and the person can try again. */
  onAnswer: (answer: AgentAnswer) => void | Promise<unknown>
  /** The earlier answer, for showing a question that was already answered. */
  defaultAnswer?: AgentAnswer
  onStatusChange?: (status: AgentQuestionStatus) => void
}

/** Opens and closes without unmounting, so a half-written answer is kept. */
function Fold({ open, children }: { open: boolean; children: React.ReactNode }) {
  return (
    <div
      inert={!open}
      className={cn(
        "grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none",
        open ? "grid-rows-[1fr]" : "grid-rows-[0fr] opacity-0"
      )}
    >
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  )
}

function Steps({ steps }: { steps: AgentQuestionStep[] }) {
  return (
    <>
      <div className="mb-1 text-xs text-muted-foreground">The agent will</div>
      <ol className="text-[0.8125rem]/5">
        {steps.map((step, index) => (
          <li
            key={index}
            className="relative py-1 pl-4.5 not-last:before:absolute not-last:before:top-3.5 not-last:before:-bottom-3.5 not-last:before:left-[2.5px] not-last:before:border-l not-last:before:border-border"
          >
            <span
              aria-hidden
              className={cn(
                "absolute top-[11px] left-0 size-1.5 rounded-full",
                step.asksFirst ? "bg-attention" : "bg-muted-foreground"
              )}
            />
            {step.label}
            {step.asksFirst && <span className="text-attention"> (asks you first)</span>}
          </li>
        ))}
      </ol>
    </>
  )
}

type ChoiceProps = {
  name: string
  label: string
  tag?: string
  outcome: React.ReactNode
  unchecked?: React.ReactNode
  picked: boolean
  onPick: () => void
  onLabelClick?: (event: React.MouseEvent) => void
  /** Shown while picked. */
  children?: React.ReactNode
}

function Choice({ name, label, tag, outcome, unchecked, picked, onPick, onLabelClick, children }: ChoiceProps) {
  const id = React.useId()
  return (
    <div
      data-picked={picked || undefined}
      className={cn(
        "rounded-xl border border-transparent transition-[background-color,border-color,box-shadow] duration-200 motion-reduce:transition-none",
        picked ? "border-border bg-background shadow-lift dark:bg-foreground/5" : "hover:bg-muted"
      )}
    >
      <label
        onClick={onLabelClick}
        className="grid cursor-pointer grid-cols-[1rem_minmax(0,1fr)] gap-x-3 rounded-xl px-3 py-2.5 has-focus-visible:outline-2 has-focus-visible:outline-ring in-disabled:cursor-default"
      >
        <input
          type="radio"
          name={name}
          checked={picked}
          onChange={onPick}
          aria-labelledby={`${id}-label`}
          aria-describedby={`${id}-more`}
          className="mt-0.5 grid size-4 cursor-[inherit] appearance-none place-items-center rounded-full border border-muted-foreground/60 outline-none transition-colors before:size-1.5 before:scale-0 before:rounded-full before:bg-primary-foreground before:transition-transform before:duration-250 before:ease-spring checked:border-primary checked:bg-primary checked:before:scale-100 motion-reduce:before:transition-none"
        />
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span id={`${id}-label`} className="font-medium">
            {label}
          </span>
          {tag && (
            <span className="rounded-md bg-muted px-1.5 text-xs/5 text-muted-foreground inset-ring inset-ring-border">{tag}</span>
          )}
        </span>
        <span id={`${id}-more`} className="col-start-2 text-[0.8125rem]/5 text-muted-foreground">
          {tag && <span className="sr-only">{tag}. </span>}
          <span className="block">{outcome}</span>
          {unchecked && (
            <span className="mt-0.5 flex gap-1.5 text-foreground [&>svg]:text-attention">
              <TriangleAlert aria-hidden className="mt-[3px] size-3.5 shrink-0 stroke-[1.75]" />
              <span>
                <span className="font-medium text-attention">Not checked:</span> {unchecked}
              </span>
            </span>
          )}
        </span>
      </label>
      {children && (
        <Fold open={picked}>
          <div className="pr-3 pb-3 pl-10">{children}</div>
        </Fold>
      )}
    </div>
  )
}

/** The agent stops and asks. Shows what each answer leads to before the person picks one. */
export function AgentQuestion({
  question,
  reason,
  options,
  allowOwnAnswer = true,
  ownAnswerLabel = "Something else",
  ownAnswerOutcome = "Say it in your own words. The result can’t be shown in advance.",
  untilAnswered,
  submitLabel = "Continue",
  onAnswer,
  defaultAnswer,
  onStatusChange,
  className,
  ...props
}: AgentQuestionProps) {
  const id = React.useId()
  const root = React.useRef<HTMLFormElement>(null)
  const field = React.useRef<HTMLTextAreaElement>(null)
  const focusField = React.useRef(false)
  const [status, setStatus] = React.useState<AgentQuestionStatus>(defaultAnswer ? "answered" : "waiting")
  const [picked, setPicked] = React.useState<{ optionId: string | null } | null>(null)
  const [ownText, setOwnText] = React.useState("")
  const [answer, setAnswer] = React.useState(defaultAnswer)

  const own = picked !== null && picked.optionId === null
  // The agent may replace its options while the person is reading. An answer that is gone is no longer picked.
  const option = options.find((item) => item.id === picked?.optionId)
  const next: AgentAnswer | null = option
    ? { optionId: option.id, text: option.label }
    : own && allowOwnAnswer && ownText.trim()
      ? { optionId: null, text: ownText.trim() }
      : null

  React.useLayoutEffect(() => {
    if (own && focusField.current) field.current?.focus()
    focusField.current = false
  }, [own])

  const change = (to: AgentQuestionStatus) => {
    setStatus(to)
    onStatusChange?.(to)
  }

  const pick = (optionId: string | null) => {
    setPicked({ optionId })
    if (status === "failed") change("waiting")
  }

  const send = async () => {
    if (!next || status === "sending" || status === "answered") return
    // The pressed button is about to be disabled or removed. Keep focus here instead of losing it.
    if (root.current?.contains(document.activeElement)) root.current.focus({ preventScroll: true })
    change("sending")
    try {
      await onAnswer(next)
      setAnswer(next)
      change("answered")
    } catch {
      change("failed")
    }
  }

  const sending = status === "sending"

  return (
    <form
      ref={root}
      tabIndex={-1}
      aria-labelledby={`${id}-question`}
      data-slot="agent-question"
      data-status={status}
      onSubmit={(event) => {
        event.preventDefault()
        void send()
      }}
      className={cn(
        "animate-agent-in rounded-2xl border bg-card text-sm text-card-foreground shadow-xs outline-none motion-reduce:animate-none",
        className
      )}
      {...props}
    >
      <div className={cn("px-4.5", status === "answered" ? "py-3.5" : "pt-4 pb-3")}>
        {status !== "answered" && (
          <div className="mb-1.5 flex items-center gap-2 text-xs font-medium text-attention">
            <span aria-hidden className="size-1.5 rounded-full bg-attention" /> Needs your answer
          </div>
        )}
        <h2
          id={`${id}-question`}
          className={cn(
            "text-pretty",
            status === "answered" ? "text-[0.8125rem]/5 text-muted-foreground" : "text-base/6 font-semibold tracking-tight"
          )}
        >
          {question}
        </h2>
        {status === "answered" ? (
          <div className="mt-1 flex gap-2">
            <Check aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[2.5] text-success" />
            <div className="min-w-0 font-medium wrap-anywhere whitespace-pre-wrap">
              <span className="sr-only">Your answer: </span>
              {answer?.text}
            </div>
          </div>
        ) : (
          reason && <div className="mt-1 text-[0.8125rem]/5 text-pretty text-muted-foreground">{reason}</div>
        )}
      </div>

      {status !== "answered" && (
        <>
          <fieldset disabled={sending} className="min-w-0 space-y-0.5 px-1.5 pb-1.5 transition-opacity disabled:opacity-60">
            <legend className="sr-only">Answers</legend>
            {options.map((item) => (
              <Choice
                key={item.id}
                name={id}
                label={item.label}
                tag={item.suggestedBecause ? "Agent suggests" : undefined}
                outcome={item.outcome}
                unchecked={item.unchecked}
                picked={item === option}
                onPick={() => pick(item.id)}
              >
                {(item.steps?.length || item.suggestedBecause) && (
                  <>
                    {item.steps && item.steps.length > 0 && <Steps steps={item.steps} />}
                    {item.suggestedBecause && (
                      <p className="mt-2 border-t pt-2 text-[0.8125rem]/5 text-muted-foreground">
                        Suggested because {item.suggestedBecause}
                      </p>
                    )}
                  </>
                )}
              </Choice>
            ))}
            {allowOwnAnswer && (
              <Choice
                name={id}
                label={ownAnswerLabel}
                outcome={ownAnswerOutcome}
                picked={own}
                onPick={() => pick(null)}
                onLabelClick={(event) => {
                  // Only for a real click. With arrow keys the person may still be moving through the answers.
                  if (event.detail === 0) return
                  if (own) field.current?.focus()
                  else focusField.current = true
                }}
              >
                {/* The hidden copy gives the text field its height. Below 16px, phones zoom in on a text field. */}
                <div className="grid rounded-lg border bg-card text-base/6 transition-colors focus-within:border-foreground md:text-sm/5.5">
                  <div aria-hidden className="invisible min-h-18 px-3 py-2 wrap-anywhere whitespace-pre-wrap [grid-area:1/1]">
                    {ownText}{" "}
                  </div>
                  <textarea
                    ref={field}
                    aria-label="Your answer"
                    rows={1}
                    value={ownText}
                    onChange={(event) => setOwnText(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey) || event.repeat) return
                      event.preventDefault()
                      void send()
                    }}
                    className="size-full resize-none overflow-hidden bg-transparent px-3 py-2 wrap-anywhere outline-none [grid-area:1/1]"
                  />
                </div>
              </Choice>
            )}
          </fieldset>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t py-3 pr-3.5 pl-4.5">
            <div className="mr-auto min-w-0 flex-1 basis-48 text-[0.8125rem]/5 text-muted-foreground">
              {status === "failed" ? (
                <span className="text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden">Your answer may not have arrived. Try again.</span>
              ) : (
                untilAnswered
              )}
            </div>
            <button
              type="submit"
              disabled={!next || sending}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-primary px-3.5 text-sm font-medium text-primary-foreground shadow-xs transition-[transform,opacity] max-sm:w-full hover:opacity-90 active:scale-97 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
            >
              {sending && <LoaderCircle aria-hidden className="size-4 animate-spin" />}
              {submitLabel}
            </button>
          </div>
        </>
      )}
      <div role="status" className="sr-only">
        {status === "sending" && "Sending your answer"}
        {status === "answered" && !defaultAnswer && "Answer sent"}
        {status === "failed" && "Your answer may not have arrived"}
      </div>
    </form>
  )
}
