"use client"

import * as React from "react"
import { ArrowDown, ArrowRight, ArrowUp, Check, ChevronRight, CircleHelp, LoaderCircle, X } from "lucide-react"

import {
  averageOf,
  compareVersions,
  outcomeOf,
  verdictOf,
  type Comparison,
  type Grades,
  type Outcome,
  type TestResult,
  type Verdict,
} from "@/registry/default/lib/test-results"
import { cn } from "@/lib/utils"

export type TestAnswer = TestResult & {
  /** What this version answered. Leave it out if there was no answer, and say why in `note`. */
  answer?: React.ReactNode
}

export type TestCase = {
  id: string
  title: string
  /** What both versions were asked. */
  input?: React.ReactNode
  /** What a right answer has to do. */
  expected?: React.ReactNode
  before: TestAnswer
  after: TestAnswer
}

export type TestVersion = {
  /** Such as "Prompt 12". */
  name: string
  /** What is different, such as the model. */
  detail?: string
}

export type TestResultsProps = Omit<React.ComponentProps<"section">, "title" | "children"> & {
  before: TestVersion
  after: TestVersion
  cases: TestCase[]
  /** What a person decided. It wins over the automatic check. */
  grades?: Grades
  /** Leave it out to only show the results. */
  onGradesChange?: (grades: Grades) => void
  /** How many cases of a group to show before "Show more". */
  limit?: number
  formatCost?: (cost: number) => string
}

const outcomes: Record<Outcome, { label: string; icon: React.ReactNode; color: string; cell: string }> = {
  worse: { label: "Got worse", icon: <ArrowDown />, color: "text-foreground", cell: "bg-foreground" },
  unchecked: { label: "Not checked", icon: <CircleHelp />, color: "text-attention", cell: "bg-attention" },
  better: { label: "Got better", icon: <ArrowUp />, color: "text-success", cell: "bg-success" },
  wrong: { label: "Still wrong", icon: <X />, color: "text-muted-foreground", cell: "bg-foreground/35" },
  right: { label: "Still right", icon: <Check />, color: "text-muted-foreground", cell: "bg-foreground/12" },
  waiting: { label: "Waiting", icon: <LoaderCircle className="animate-spin" />, color: "text-muted-foreground", cell: "" },
}

const order: Outcome[] = ["worse", "unchecked", "better", "wrong", "right"]

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`

const formatSeconds = (seconds: number) => `${seconds.toFixed(seconds < 10 ? 1 : 0)}s`
const formatDollars = (cost: number) =>
  cost.toLocaleString("en", { style: "currency", currency: "USD", maximumSignificantDigits: 2 })

function headline({ winner, settled, compared }: Comparison, after: string) {
  if (winner === "none") return "Nothing to compare yet"
  if (winner === "unclear") return compared < 6 ? "Too few cases to tell" : "Too close to tell"
  return `${after} is ${winner === "after" ? "better" : "worse"}${settled ? "" : " so far"}`
}

function Summary({ before, after, cases, result, formatCost }: {
  before: TestVersion
  after: TestVersion
  cases: TestCase[]
  result: Comparison
  formatCost: (cost: number) => string
}) {
  const { counts, compared, rightBefore, rightAfter, winner, settled } = result
  const running = counts.waiting > 0
  const seconds = averageOf(cases, "seconds")
  const cost = averageOf(cases, "cost")
  const facts = [
    { label: "Right answers", from: `${rightBefore}`, to: `${rightAfter} of ${compared}`, show: compared > 0 },
    { label: "Time per answer", from: seconds && formatSeconds(seconds.before), to: seconds && formatSeconds(seconds.after), show: seconds },
    { label: "Cost per answer", from: cost && formatCost(cost.before), to: cost && formatCost(cost.after), show: cost },
  ]

  return (
    <header>
      <div className="flex flex-wrap items-center gap-x-1.5 text-[0.8125rem]/5 text-muted-foreground">
        <span>{[before.name, before.detail].filter(Boolean).join(", ")}</span>
        <ArrowRight aria-label="compared with" className="size-3.5" />
        <span className="font-medium text-foreground">{[after.name, after.detail].filter(Boolean).join(", ")}</span>
      </div>
      <h2 className="mt-1 text-xl/7 font-semibold tracking-tight">
        <span role="status">
          {running ? (
            <span className="animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none">
              Testing {plural(cases.length, "case")}
            </span>
          ) : (
            headline(result, after.name)
          )}
        </span>
      </h2>
      <p className="mt-1 max-w-prose text-sm/5.5 text-muted-foreground">
        {running ? (
          `${cases.length - counts.waiting} done, ${counts.waiting} to go.`
        ) : (
          <>
            {counts.better} got better and {counts.worse} got worse.{" "}
            {winner === "unclear" && counts.better + counts.worse > 0 && "A difference this small can be chance. "}
            {counts.unchecked > 0 && (
              <span className="text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden">
                {plural(counts.unchecked, "case was", "cases were")} not checked
                {winner !== "none" && !settled ? " and could change this." : ", so not counted."}
              </span>
            )}
          </>
        )}
      </p>

      {/* One mark per case. The same numbers are in the list below, so screen readers skip it. */}
      <div aria-hidden className={cn("mt-4 flex h-4", cases.length <= 80 ? "gap-0.75" : "gap-px")}>
        {(running ? cases.map((item) => outcomeOf(item)) : order.flatMap((outcome) => Array<Outcome>(counts[outcome]).fill(outcome))).map(
          (outcome, index) => (
            <span
              key={index}
              data-outcome={outcome}
              className={cn(
                "min-w-0 flex-1 rounded-[3px] transition-colors duration-500 motion-reduce:transition-none",
                outcome === "waiting" ? "animate-pulse bg-muted inset-ring inset-ring-border motion-reduce:animate-none" : outcomes[outcome].cell
              )}
            />
          )
        )}
      </div>

      <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-2.5 text-sm">
        {facts.map(
          ({ label, from, to, show }) =>
            show && (
              <div key={label}>
                <dt className="text-xs/5 text-muted-foreground">{label}</dt>
                <dd className="flex items-center gap-1.5 font-medium tabular-nums">
                  <span className="font-normal text-muted-foreground">{from}</span>
                  <ArrowRight aria-label="to" className="size-3.5 text-muted-foreground" />
                  {to}
                </dd>
              </div>
            )
        )}
      </dl>
    </header>
  )
}

type AnswerProps = {
  version: TestVersion
  result: TestAnswer
  grade?: Verdict
  onGrade?: (verdict: Verdict | undefined) => void
  formatCost: (cost: number) => string
}

function Answer({ version, result, grade, onGrade, formatCost }: AnswerProps) {
  const id = React.useId()
  const verdict = grade ?? result.verdict
  const waiting = verdict === undefined
  const unchecked = !waiting && verdict !== "right" && verdict !== "wrong"
  const answered = result.answer !== undefined && result.answer !== null
  const overruled = grade && result.verdict && grade !== result.verdict
  const facts = [
    result.seconds !== undefined && formatSeconds(result.seconds),
    result.cost !== undefined && formatCost(result.cost),
  ].filter(Boolean)

  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col p-3.5 sm:p-4">
      <div className="mb-2 flex items-baseline justify-between gap-3 text-xs/5 text-muted-foreground">
        <h5 id={id} className="truncate font-medium">{version.name}</h5>
        <span className="shrink-0 tabular-nums">{facts.join(", ")}</span>
      </div>
      <div className={cn("mb-4 text-sm/5.5 wrap-anywhere whitespace-pre-wrap", !answered && "text-muted-foreground")}>
        {answered ? result.answer : waiting ? "Still running" : "No answer"}
      </div>
      {!waiting && (
        <div className="mt-auto flex flex-wrap items-end justify-between gap-x-4 gap-y-2.5 border-t pt-3">
          <div className="min-w-0 flex-1 basis-40 text-[0.8125rem]/5">
            <div className={cn("flex items-center gap-1.5 font-medium", unchecked && "text-attention")}>
              <span aria-hidden className="[&_svg]:size-3.5 [&_svg]:stroke-[2.25]">
                {unchecked ? <CircleHelp /> : verdict === "right" ? <Check className="text-success" /> : <X />}
              </span>
              {unchecked ? "Not checked" : verdict === "right" ? "Right" : "Wrong"}
              <span className="font-normal text-muted-foreground">{grade ? "You" : unchecked ? null : result.checkedBy}</span>
            </div>
            {overruled ? (
              <p className="text-muted-foreground">
                {result.checkedBy ?? "The automatic check"} said {result.verdict}
                {result.note ? `: ${result.note}` : "."}
              </p>
            ) : (
              result.note && <p className="text-muted-foreground">{result.note}</p>
            )}
          </div>
          {onGrade && answered && (
            <div role="group" aria-label={`Your check of ${version.name}`} className="flex gap-1">
              {(["right", "wrong"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={grade === option}
                  // Pressing it again goes back to the automatic check.
                  onClick={() => onGrade(grade === option ? undefined : option)}
                  className={cn(
                    "h-8 rounded-lg border px-2.5 text-[0.8125rem] font-medium transition-[transform,background-color,color] active:scale-97 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none max-sm:h-10 max-sm:px-4",
                    grade === option ? "border-transparent bg-primary text-primary-foreground" : "bg-background hover:bg-muted"
                  )}
                >
                  {option === "right" ? "Right" : "Wrong"}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  )
}

type CaseRowProps = Pick<TestResultsProps, "before" | "after" | "grades" | "onGradesChange"> & {
  item: TestCase
  outcome: Outcome
  /** The group it is listed under. Differs from the outcome when the person just changed it. */
  listedAs: Outcome
  open: boolean
  onToggle: () => void
  formatCost: (cost: number) => string
}

/** The note that explains the outcome best. */
function reason(item: TestCase, outcome: Outcome, grades: Grades) {
  if (outcome !== "unchecked") return item.after.note
  const open = verdictOf(item, "after", grades) === null ? item.after : item.before
  return open.note
}

function CaseRow({ item, outcome, listedAs, open, onToggle, before, after, grades = {}, onGradesChange, formatCost }: CaseRowProps) {
  const id = React.useId()
  const { icon, color, label } = outcomes[outcome]
  // The automatic note no longer explains the outcome once a person has decided.
  const note = grades[item.id] && outcome !== "unchecked" ? "Checked by you" : reason(item, outcome, grades)

  const grade = (side: "before" | "after") => (verdict: Verdict | undefined) => {
    const { [item.id]: own, ...others } = grades
    const next = { ...own, [side]: verdict }
    if (!verdict) delete next[side]
    onGradesChange?.(Object.keys(next).length > 0 ? { ...others, [item.id]: next } : others)
  }

  return (
    <li
      className={cn(
        "rounded-xl border border-transparent transition-[background-color,border-color,box-shadow] duration-200",
        open && "my-1.5 border-border bg-card text-card-foreground shadow-lift"
      )}
    >
      <h4>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={onToggle}
          className={cn(
            "grid w-full grid-cols-[1rem_minmax(0,1fr)_auto] items-start gap-x-3 rounded-xl px-3 py-2.5 text-left text-sm/5 transition-colors focus-visible:outline-2 focus-visible:outline-ring",
            !open && "hover:bg-muted"
          )}
        >
          <span aria-hidden className={cn("mt-0.5 [&_svg]:size-4 [&_svg]:stroke-2", color)}>{icon}</span>
          <span className="min-w-0">
            <span className="font-medium">{item.title}</span>
            {outcome !== listedAs && <span className={cn("ml-2 text-xs", color)}>Now: {label.toLowerCase()}</span>}
            {!open && note && <span className="block truncate text-[0.8125rem]/5 text-muted-foreground">{note}</span>}
          </span>
          <ChevronRight
            aria-hidden
            className={cn("mt-0.5 size-4 text-muted-foreground transition-transform duration-250 motion-reduce:transition-none", open && "rotate-90")}
          />
        </button>
      </h4>
      <div
        id={id}
        inert={!open}
        className={cn(
          "grid transition-[grid-template-rows] duration-400 ease-out motion-reduce:transition-none",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        )}
      >
        <div className="min-h-0 overflow-hidden">
          {(item.input || item.expected) && (
            <dl className="space-y-1.5 px-3.5 pt-1 pb-4 text-sm/5.5 sm:pl-10">
              {item.input && (
                <div>
                  <dt className="text-xs/5 text-muted-foreground">Asked</dt>
                  <dd className="wrap-anywhere whitespace-pre-wrap">{item.input}</dd>
                </div>
              )}
              {item.expected && (
                <div>
                  <dt className="text-xs/5 text-muted-foreground">A right answer</dt>
                  <dd className="wrap-anywhere whitespace-pre-wrap">{item.expected}</dd>
                </div>
              )}
            </dl>
          )}
          <div className="grid divide-y border-t sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            {(["before", "after"] as const).map((side) => (
              <Answer
                key={side}
                version={side === "before" ? before : after}
                result={item[side]}
                grade={grades[item.id]?.[side]}
                onGrade={onGradesChange && grade(side)}
                formatCost={formatCost}
              />
            ))}
          </div>
        </div>
      </div>
    </li>
  )
}

/** Shows whether a new prompt or model is better, case by case. Never counts what could not be checked. */
export function TestResults({
  before,
  after,
  cases,
  grades = {},
  onGradesChange,
  limit = 8,
  formatCost = formatDollars,
  className,
  ...props
}: TestResultsProps) {
  const baseId = React.useId()
  // The open case stays in the group where it was opened, so it doesn't jump away while the person is checking it.
  const [opened, setOpened] = React.useState<{ id: string; group: Outcome } | null>(null)
  const [expanded, setExpanded] = React.useState<Outcome[]>([])
  const result = compareVersions(cases, grades)
  const groupOf = (item: TestCase) => (opened?.id === item.id ? opened.group : outcomeOf(item, grades))

  return (
    <section data-slot="test-results" aria-label={`${before.name} compared with ${after.name}`} className={cn("text-sm", className)} {...props}>
      <Summary before={before} after={after} cases={cases} result={result} formatCost={formatCost} />
      <div className="mt-8 space-y-6">
        {order.map((group) => {
          const items = cases.filter((item) => groupOf(item) === group)
          if (items.length === 0) return null
          const all = expanded.includes(group)
          // Cases that stayed right are rarely worth reading, so they start folded.
          // A button to show one or two more is not worth it.
          const folded = group === "right" ? 0 : items.length <= limit + 2 ? items.length : limit
          const visible = all ? items : items.slice(0, folded)
          const headingId = `${baseId}-${group}`
          return (
            <section key={group} aria-labelledby={headingId}>
              <div className="flex items-center justify-between gap-3 border-b px-3 pb-2 text-[0.8125rem]/5">
                <h3 id={headingId} className="font-medium text-muted-foreground">
                  {outcomes[group].label} <span className="ml-1 font-normal tabular-nums">{items.length}</span>
                </h3>
                {folded < items.length && (
                  <button
                    type="button"
                    aria-expanded={all}
                    aria-label={`${all ? "Show fewer" : "Show all"}: ${outcomes[group].label}`}
                    onClick={() => {
                      setExpanded((groups) => (all ? groups.filter((entry) => entry !== group) : [...groups, group]))
                      if (all && opened?.group === group) setOpened(null)
                    }}
                    className="rounded-md font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    {all ? "Show fewer" : "Show all"}
                  </button>
                )}
              </div>
              {visible.length > 0 && (
                <ul className="pt-1">
                  {visible.map((item) => {
                    const open = opened?.id === item.id
                    return (
                      <CaseRow
                        key={item.id}
                        item={item}
                        outcome={outcomeOf(item, grades)}
                        listedAs={group}
                        open={open}
                        onToggle={() => setOpened(open ? null : { id: item.id, group })}
                        before={before}
                        after={after}
                        grades={grades}
                        onGradesChange={onGradesChange}
                        formatCost={formatCost}
                      />
                    )
                  })}
                </ul>
              )}
            </section>
          )
        })}
      </div>
    </section>
  )
}
