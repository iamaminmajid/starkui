"use client"

import * as React from "react"
import { Check, ChevronDown, CircleDashed, Copy, LoaderCircle, PencilLine, TriangleAlert, X } from "lucide-react"

import {
  handoffToText,
  isChecked,
  noQuestions,
  outcomeText,
  sortQuestions,
  unknownChanges,
  type Handoff,
  type HandoffAnswers,
  type HandoffFact,
  type HandoffQuestion,
  type HandoffTry,
} from "@/registry/default/lib/human-handoff"
import { cn } from "@/lib/utils"

export type HandoffStatus = "waiting" | "taken" | "returned" | "solved"

export type HandoffResult = {
  answers: HandoffAnswers
  /** Questions the person left without an answer. */
  unanswered: HandoffQuestion[]
}

export type HumanHandoffProps = Omit<React.ComponentProps<"article">, "title" | "children"> & {
  handoff: Handoff
  /** Small line above the title, such as "Stopped 12 min ago". */
  meta?: string
  /** Name of a colleague who already has this. The note is then read-only. */
  takenBy?: string
  /** For each action: return a promise to show progress. If it rejects, nothing moves on and the person can try again. */
  onTakeOver?: () => void | Promise<unknown>
  /** The agent tries again with these answers. Leave it out if it can't, and the button is hidden. */
  onGiveBack?: (result: HandoffResult) => void | Promise<unknown>
  onSolved?: (result: HandoffResult) => void | Promise<unknown>
  /** Status and answers to start with, for example when the person comes back to this page. */
  defaultStatus?: HandoffStatus
  defaultAnswers?: HandoffAnswers
  onStatusChange?: (status: HandoffStatus) => void
  /** Called on every keystroke. Use it to keep a draft. */
  onAnswersChange?: (answers: HandoffAnswers) => void
}

const button =
  "inline-flex h-9 items-center gap-2 rounded-lg px-3.5 text-sm font-medium transition-[transform,background-color,opacity] active:scale-97 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none [&_svg]:size-4 [&_svg]:stroke-[1.75]"

const row = "grid grid-cols-[1rem_minmax(0,1fr)] gap-3 py-3"
const rowIcon = "mt-0.5 [&_svg]:size-4 [&_svg]:stroke-[1.75]"
const small = "text-[0.8125rem]/5 text-muted-foreground"

type SectionProps = { title: string; note?: React.ReactNode; order: number; children: React.ReactNode }

function Section({ title, note, order, children }: SectionProps) {
  const id = React.useId()
  return (
    <section
      aria-labelledby={id}
      className="animate-agent-in motion-reduce:animate-none"
      style={{ animationDelay: `${order * 90}ms` }}
    >
      <div className="flex items-baseline justify-between gap-3 border-b pb-2 text-[0.8125rem]">
        <h3 id={id} className="font-medium text-muted-foreground">
          {title}
        </h3>
        {note}
      </div>
      {children}
    </section>
  )
}

function Unknown({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex gap-3 py-3 text-foreground [&>svg]:text-attention">
      <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75]" />
      {children}
    </p>
  )
}

type QuestionProps = {
  item: HandoffQuestion
  answer: string
  editable: boolean
  disabled: boolean
  onAnswer: (answer: string) => void
}

function Question({ item, answer, editable, disabled, onAnswer }: QuestionProps) {
  const id = React.useId()
  const answered = answer.trim() !== ""

  return (
    <li className={row}>
      <span aria-hidden className="flex h-5 items-center justify-center">
        {answered ? (
          <Check className="size-4 stroke-[2.5] text-success" />
        ) : (
          <span className="size-2 rounded-full bg-attention" />
        )}
      </span>
      <div className="min-w-0">
        <div id={id} className="font-medium">
          {item.question}
          <span className="sr-only">{answered ? " (answered)" : " (still open)"}</span>
        </div>
        {item.why && <div className={small}>{item.why}</div>}
        {item.who && (
          <div className={small}>
            Ask <span className="text-foreground">{item.who}</span>
          </div>
        )}
        {editable ? (
          <textarea
            rows={1}
            aria-labelledby={id}
            placeholder="What did you find out?"
            value={answer}
            disabled={disabled}
            onChange={(event) => onAnswer(event.target.value)}
            // 16px on phones, or iOS zooms the page when the field gets focus.
            className="mt-2 field-sizing-content block max-h-48 min-h-9 w-full animate-agent-in resize-none rounded-lg border border-input bg-background px-3 py-2 text-base/5 placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-60 motion-reduce:animate-none md:text-sm/4.5"
          />
        ) : (
          answered && <p className="mt-2 rounded-lg bg-muted px-3 py-2 whitespace-pre-wrap wrap-anywhere">{answer.trim()}</p>
        )}
      </div>
    </li>
  )
}

function Fact({ fact }: { fact: HandoffFact }) {
  const id = React.useId()
  const [open, setOpen] = React.useState(false)
  const checked = isChecked(fact)
  const { source } = fact
  const tag = cn(
    "inline-flex min-h-5.5 items-center gap-1 rounded-md px-2 text-xs font-medium",
    checked ? "bg-muted text-muted-foreground inset-ring inset-ring-border" : "bg-attention-soft text-attention"
  )
  const label = checked ? source?.title : "Not checked"

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5">
        <span className="min-w-0 flex-1 basis-64">{fact.text}</span>
        {source?.excerpt ? (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={id}
            onClick={() => setOpen(!open)}
            className={cn(tag, "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring")}
          >
            {label}
            <ChevronDown
              aria-hidden
              className={cn("size-3 transition-transform duration-250 motion-reduce:transition-none", open && "rotate-180")}
            />
          </button>
        ) : (
          <span className={tag}>{label}</span>
        )}
      </div>
      {source?.excerpt && (
        <div
          id={id}
          inert={!open}
          className={cn(
            "grid transition-[grid-template-rows] duration-400 ease-out motion-reduce:transition-none",
            open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
          )}
        >
          <div className="min-h-0 overflow-hidden">
            <div className={cn(small, "mt-2 rounded-lg bg-muted px-3 py-2")}>
              <span className="font-medium text-foreground">
                {source.title}
                {source.meta && `, ${source.meta}`}
              </span>
              <br />
              {source.excerpt}
            </div>
          </div>
        </div>
      )}
    </li>
  )
}

// Gray on purpose: a failed try is history. Blue stays on what the person has to do.
const outcomeIcons: Record<HandoffTry["outcome"], React.ReactNode> = {
  worked: <Check />,
  failed: <X />,
  unfinished: <CircleDashed />,
}

/** What an agent leaves behind when it gives up: what is open, what it changed, what it knows and what it tried. */
export function HumanHandoff({
  handoff,
  meta,
  takenBy,
  onTakeOver,
  onGiveBack,
  onSolved,
  defaultStatus = "waiting",
  defaultAnswers = {},
  onStatusChange,
  onAnswersChange,
  className,
  ...props
}: HumanHandoffProps) {
  const titleId = React.useId()
  const bar = React.useRef<HTMLDivElement>(null)
  const [status, setStatus] = React.useState<HandoffStatus>(defaultStatus)
  const [answers, setAnswers] = React.useState(defaultAnswers)
  const [busy, setBusy] = React.useState<HandoffStatus | null>(null)
  const [failed, setFailed] = React.useState(false)
  const [copied, setCopied] = React.useState<"yes" | "no" | null>(null)

  const { answered, unanswered } = sortQuestions(handoff, answers)
  const unchecked = handoff.known.filter((fact) => !isChecked(fact)).length
  const finished = status === "returned" || status === "solved"
  const editable = status === "taken" && !takenBy
  // Without anything new, the agent would only get stuck in the same place.
  const nothingNew = handoff.open.length > 0 && answered.length === 0

  React.useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(null), 2500)
    return () => clearTimeout(timer)
  }, [copied])

  const move = async (next: HandoffStatus, action?: () => void | Promise<unknown>) => {
    setBusy(next)
    setFailed(false)
    try {
      await action?.()
      // The pressed button is about to disappear. Keep focus here, but not on another button.
      if (bar.current?.contains(document.activeElement) || document.activeElement === document.body) bar.current?.focus()
      setStatus(next)
      onStatusChange?.(next)
    } catch {
      setFailed(true)
    } finally {
      setBusy(null)
    }
  }

  const answer = (id: string, text: string) => {
    const next = { ...answers, [id]: text }
    setAnswers(next)
    onAnswersChange?.(next)
  }

  const result = (): HandoffResult => ({
    answers: Object.fromEntries(answered.map(({ id }) => [id, answers[id]!.trim()])),
    unanswered,
  })

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(handoffToText(handoff, answers))
      setCopied("yes")
    } catch {
      setCopied("no")
    }
  }

  const points = (count: number) => `${count} ${count === 1 ? "question" : "questions"}`
  const stillOpen = unanswered.length > 0 && `${points(unanswered.length)} still open`

  const barTitle = finished
    ? status === "solved"
      ? "Solved by you"
      : "Given back to the agent"
    : takenBy
      ? `${takenBy} has this`
      : status === "taken"
        ? "You have this"
        : "Waiting for a person"
  const barText = failed
    ? "That didn’t work. Try again."
    : stillOpen || (handoff.open.length > 0 ? "All questions answered" : "")

  return (
    <article data-slot="human-handoff" data-status={status} aria-labelledby={titleId} className={cn("text-sm", className)} {...props}>
      <header className="mb-7 animate-agent-in motion-reduce:animate-none">
        <div className="mb-1 flex min-h-8 items-center justify-between gap-3">
          <div className="text-xs text-muted-foreground">{meta}</div>
          <button
            type="button"
            className={cn(button, "-mr-2 h-8 px-2 text-[0.8125rem] text-muted-foreground hover:bg-muted hover:text-foreground")}
            onClick={copy}
          >
            {copied === "yes" ? <Check aria-hidden /> : <Copy aria-hidden />}
            {copied === "yes" ? "Copied" : copied === "no" ? "Couldn’t copy" : "Copy"}
          </button>
        </div>
        <h2 id={titleId} className="text-xl/7 font-semibold tracking-tight text-balance">
          {handoff.title}
        </h2>
        <p className="mt-1 text-pretty text-muted-foreground">{handoff.reason}</p>
      </header>

      <div className="space-y-7">
        <Section title="Still open" order={1}>
          {handoff.open.length === 0 ? (
            <Unknown>{noQuestions}</Unknown>
          ) : (
            <ul className="divide-y">
              {handoff.open.map((item) => (
                <Question
                  key={item.id}
                  item={item}
                  answer={answers[item.id] ?? ""}
                  editable={editable}
                  disabled={busy !== null}
                  onAnswer={(text) => answer(item.id, text)}
                />
              ))}
            </ul>
          )}
        </Section>

        <Section title="Already changed" order={2}>
          {handoff.changes === undefined ? (
            <Unknown>{unknownChanges}</Unknown>
          ) : handoff.changes.length === 0 ? (
            <p className="py-3 text-muted-foreground">Nothing was changed.</p>
          ) : (
            <ul className="divide-y">
              {handoff.changes.map((change) => (
                <li key={change.id} className={row}>
                  <span aria-hidden className={cn(rowIcon, "text-muted-foreground")}>
                    <PencilLine />
                  </span>
                  <div className="min-w-0">
                    {change.label}
                    {change.detail && <div className={small}>{change.detail}</div>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Section>

        {handoff.known.length > 0 && (
          <Section
            title="What the agent knows"
            order={3}
            note={unchecked > 0 && <span className="shrink-0 text-attention">{unchecked} not checked</span>}
          >
            <ul className="divide-y">
              {handoff.known.map((fact) => (
                <Fact key={fact.id} fact={fact} />
              ))}
            </ul>
          </Section>
        )}

        {handoff.tried.length > 0 && (
          <Section title="What it tried" order={4}>
            <ol className="divide-y">
              {handoff.tried.map((item) => (
                <li key={item.id} className={row}>
                  <span aria-hidden className={cn(rowIcon, "text-muted-foreground")}>
                    {outcomeIcons[item.outcome]}
                  </span>
                  <div className="min-w-0">
                    {item.label}
                    <div className={small}>
                      {outcomeText[item.outcome]}. {item.result}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </Section>
        )}
      </div>

      {/* The fade keeps text from showing below the bar while it sticks to the bottom. */}
      <div className="sticky bottom-0 z-10 mt-3 bg-linear-to-t from-background from-50% pt-4 pb-3 md:-mx-3 md:pb-5">
        <div
          ref={bar}
          role="group"
          aria-label="Handoff"
          tabIndex={-1}
          data-slot="human-handoff-bar"
          className="flex animate-agent-rise flex-wrap items-center gap-2 rounded-2xl border bg-card p-3.5 pl-4.5 text-card-foreground shadow-lift outline-none motion-reduce:animate-none"
        >
          <div className="mr-auto min-w-0">
            <div className="text-base/6 font-semibold tracking-tight">{barTitle}</div>
            {barText && (
              <div className={cn("text-[0.8125rem]/5 text-balance", failed || stillOpen ? "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden" : "text-muted-foreground")}>
                {barText}
                {editable && onGiveBack && nothingNew && !failed && (
                  <span className="text-muted-foreground">. Answer one to give it back.</span>
                )}
              </div>
            )}
          </div>
          <div className="flex items-center gap-2 empty:hidden max-sm:w-full max-sm:*:flex-1 max-sm:*:justify-center">
            {status === "waiting" && !takenBy && (
              <button
                type="button"
                disabled={busy !== null}
                className={cn(button, "bg-primary text-primary-foreground shadow-xs hover:opacity-90")}
                onClick={() => move("taken", onTakeOver)}
              >
                {busy === "taken" && <LoaderCircle aria-hidden className="animate-spin" />}
                Take over
              </button>
            )}
            {editable && (
              <>
                {onGiveBack && (
                  <button
                    type="button"
                    disabled={busy !== null || nothingNew}
                    className={cn(button, "hover:bg-muted")}
                    onClick={() => move("returned", () => onGiveBack(result()))}
                  >
                    {busy === "returned" && <LoaderCircle aria-hidden className="animate-spin" />}
                    Give back
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy !== null}
                  className={cn(button, "bg-primary text-primary-foreground shadow-xs hover:opacity-90")}
                  onClick={() => move("solved", () => onSolved?.(result()))}
                >
                  {busy === "solved" && <LoaderCircle aria-hidden className="animate-spin" />}
                  Mark as solved
                </button>
              </>
            )}
          </div>
          <div role="status" className="sr-only">
            {failed
              ? barText
              : copied === "yes"
                ? "Copied"
                : copied === "no"
                  ? "Could not copy"
                  : status !== "waiting" && barTitle}
          </div>
        </div>
      </div>
    </article>
  )
}
