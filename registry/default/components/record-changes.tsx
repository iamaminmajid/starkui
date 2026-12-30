"use client"

import * as React from "react"
import { ArrowRight, Check, TriangleAlert, X } from "lucide-react"

import {
  acceptChecked,
  countDecisions,
  decide,
  findDecision,
  isOutdated,
  realChanges,
  splitDifference,
  valueNow,
  type ChangedRecord,
  type FieldChange,
  type RecordDecision,
  type RecordDecisions,
  type RecordValue,
  type SplitText,
} from "@/registry/default/lib/record-changes"
import { cn } from "@/lib/utils"

export type RecordChange = FieldChange & {
  /** Where the new value comes from, such as "Email from Anke Vogt, today". */
  reason?: React.ReactNode
}

export type RecordChangesProps = Omit<React.ComponentProps<"section">, "title" | "children"> & {
  /** What is about to change, such as "Customer records". */
  title: string
  records: ChangedRecord<RecordChange>[]
  /** Start with an empty object. Nothing is accepted until the person does it. */
  decisions: RecordDecisions
  onDecisionsChange: (decisions: RecordDecisions) => void
  /** Turns a stored value into text, for example to add a currency. Empty values never get here. */
  formatValue?: (value: NonNullable<RecordValue>, change: RecordChange) => string
  /** Stops changing decisions. Turn it on as soon as the person approves, so nothing changes after that. */
  locked?: boolean
}

const small =
  "inline-flex h-8 items-center justify-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-[transform,background-color,color] active:scale-97 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none [&_svg]:size-4 [&_svg]:stroke-[1.75]"

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`

const defaultFormat = (value: NonNullable<RecordValue>) =>
  typeof value === "boolean" ? (value ? "Yes" : "No") : String(value)

const isEmpty = (value: RecordValue): value is null | "" => value === null || value === ""

type ValueProps = {
  label: string
  empty: boolean
  text: SplitText
  /** kept: will be in the record. dropped: will not. open: not decided yet. */
  state: "kept" | "dropped" | "open"
  isNew?: boolean
}

function Value({ label, empty, text, state, isNew = false }: ValueProps) {
  const strong = state === "kept" || (state === "open" && isNew)
  // Marking everything says nothing. Only mark a part when the rest stayed the same.
  const mark = text.part && (text.start + text.end).trim()
  return (
    <span
      className={cn(
        "min-w-0 wrap-anywhere whitespace-pre-wrap transition-colors duration-200 motion-reduce:transition-none",
        strong ? "text-foreground" : "text-muted-foreground",
        strong && isNew && "font-medium",
        state === "dropped" && !empty && "line-through decoration-muted-foreground/70"
      )}
    >
      <span className="sr-only">{label}: </span>
      {empty ? (
        "Empty"
      ) : (
        <>
          {text.start}
          {mark ? <span className="rounded-sm bg-foreground/9 box-decoration-clone px-0.5 py-0.5">{text.part}</span> : text.part}
          {text.end}
        </>
      )}
    </span>
  )
}

type ChoiceProps = { name: string; decision?: RecordDecision; onDecide: (accepted: boolean | null) => void }

function Choice({ name, decision, onDecide }: ChoiceProps) {
  const option = (accepted: boolean) => {
    const pressed = decision?.accepted === accepted
    const label = accepted ? "Accept" : "Reject"
    return (
      <button
        type="button"
        title={label}
        aria-label={`${label}: ${name}`}
        aria-pressed={pressed}
        // Pressing the same button again takes the decision back.
        onClick={() => onDecide(pressed ? null : accepted)}
        className={cn(
          small,
          "h-9 flex-1 border text-muted-foreground hover:bg-muted hover:text-foreground @xl:size-8 @xl:flex-none @xl:px-0",
          pressed &&
            (accepted
              ? "border-transparent bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground"
              : "border-transparent bg-foreground/12 text-foreground hover:bg-foreground/12")
        )}
      >
        {accepted ? <Check aria-hidden /> : <X aria-hidden />}
        <span className="@xl:hidden">{label}</span>
      </button>
    )
  }
  return (
    <div className="flex gap-1.5">
      {option(false)}
      {option(true)}
    </div>
  )
}

type RowProps = {
  recordTitle: string
  change: RecordChange
  decision?: RecordDecision
  format: (value: RecordValue, change: RecordChange) => string
  locked: boolean
  onDecide: (accepted: boolean | null) => void
}

function Row({ recordTitle, change, decision, format, locked, onDecide }: RowProps) {
  const now = valueNow(change)
  const before = format(now, change)
  const after = format(change.after, change)
  const [oldText, newText] = splitDifference(before, after)
  const look = (text: string) => text.trim().replace(/\s+/g, " ")
  const looksSame = isEmpty(now) === isEmpty(change.after) && look(before) === look(after)
  const rejected = decision?.accepted === false
  // A rejected value is never saved, so what was wrong with it no longer needs attention.
  const warning = cn("flex gap-1.5", rejected ? "text-muted-foreground" : "text-foreground [&>svg]:text-attention")

  return (
    <li
      data-change={change.id}
      data-decision={decision ? (decision.accepted ? "accepted" : "rejected") : "open"}
      className="grid gap-x-4 gap-y-2.5 px-4.5 py-3 @xl:grid-cols-[6.5rem_minmax(0,1fr)_auto]"
    >
      <div className="text-[0.8125rem]/5 text-muted-foreground @xl:leading-6">{change.label}</div>
      <div className="min-w-0">
        <div className="grid grid-cols-[minmax(0,1fr)_1rem_minmax(0,1fr)] gap-x-2.5 leading-6">
          <Value
            label="Now"
            empty={isEmpty(now)}
            text={oldText}
            state={!decision ? "open" : rejected ? "kept" : "dropped"}
          />
          <ArrowRight aria-hidden className="mt-1 size-4 stroke-[1.75] text-muted-foreground" />
          <Value
            isNew
            label="New"
            empty={isEmpty(change.after)}
            text={newText}
            state={!decision ? "open" : rejected ? "dropped" : "kept"}
          />
        </div>
        <div className="mt-1 space-y-1 text-[0.8125rem]/5 text-muted-foreground empty:hidden">
          {change.reason && <div>{change.reason}</div>}
          {looksSame && <div>Looks the same, but the stored value is different.</div>}
          {change.unchecked && (
            <div className={warning}>
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75]" />
              <span>
                <span className={cn("font-medium", !rejected && "text-attention")}>Not checked.</span> {change.unchecked}
              </span>
            </div>
          )}
          {isOutdated(change) && (
            <div className={warning}>
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75]" />
              <span className="min-w-0 wrap-anywhere">
                <span className="font-medium">Changed by someone else.</span>{" "}
                {isEmpty(change.before) ? "It was empty" : `It was “${format(change.before, change)}”`} when the agent read it.
              </span>
            </div>
          )}
        </div>
      </div>
      {locked ? (
        <div className="text-[0.8125rem]/6 text-muted-foreground">
          {decision ? (decision.accepted ? "Accepted" : "Rejected") : "Not decided"}
        </div>
      ) : (
        <Choice name={`${change.label}, ${recordTitle}`} decision={decision} onDecide={onDecide} />
      )}
    </li>
  )
}

/** Shows what an agent wants to change in your records, old next to new. The person accepts or rejects each value. */
export function RecordChanges({
  title,
  records,
  decisions,
  onDecisionsChange,
  formatValue = defaultFormat,
  locked = false,
  className,
  ...props
}: RecordChangesProps) {
  const baseId = React.useId()
  const root = React.useRef<HTMLElement>(null)
  // The changes accepted in one go, so exactly those can be taken back.
  const [together, setTogether] = React.useState<string[]>([])
  const [message, setMessage] = React.useState("")

  const count = countDecisions(records, decisions)
  const shown = records.flatMap((record) => {
    const changes = realChanges([record])
    return changes.length > 0 ? [{ ...record, changes }] : []
  })
  const format = (value: RecordValue, change: RecordChange) => (isEmpty(value) ? "" : formatValue(value as NonNullable<RecordValue>, change))

  const changeTogether = (next: RecordDecisions, ids: string[], said: string) => {
    // The pressed button is about to disappear. Keep focus here instead of losing it.
    root.current?.focus({ preventScroll: true })
    onDecisionsChange(next)
    setTogether(ids)
    setMessage(said)
  }

  const decideOne = (change: RecordChange, accepted: boolean | null) => {
    const next = { ...decisions }
    if (accepted === null) delete next[change.id]
    else next[change.id] = decide(change, accepted)
    setTogether([])
    setMessage("")
    onDecisionsChange(next)
  }

  const acceptAll = () => {
    const next = acceptChecked(records, decisions)
    const ids = Object.keys(next).filter((id) => next[id] !== decisions[id])
    changeTogether(next, ids, `${plural(ids.length, "change")} accepted`)
  }

  const undoTogether = () => {
    const next = { ...decisions }
    for (const id of together) delete next[id]
    changeTogether(next, [], "Undone")
  }

  return (
    <section
      ref={root}
      tabIndex={-1}
      aria-label={title}
      data-slot="record-changes"
      data-open={count.open}
      className={cn(
        "@container relative animate-agent-in rounded-2xl border bg-card text-sm text-card-foreground shadow-xs outline-none motion-reduce:animate-none",
        className
      )}
      {...props}
    >
      <header className="flex min-h-13 items-center gap-2 py-2 pr-2.5 pl-4.5">
        <div className="mr-auto min-w-0">
          <div className="font-semibold">{title}</div>
          <div className="text-xs/4.5 text-muted-foreground tabular-nums">
            {count.total === 0 ? (
              "Nothing to change"
            ) : count.open > 0 ? (
              <>
                {plural(count.total, "change")}
                <span className="hidden @sm:inline"> in {plural(shown.length, "record")}</span>,{" "}
                <span className="font-medium text-attention">{count.open} to decide</span>
              </>
            ) : (
              `${count.accepted} accepted, ${count.rejected} rejected`
            )}
          </div>
        </div>
        {!locked &&
          (count.openChecked > 0 ? (
            <button type="button" className={cn(small, "shrink-0 border hover:bg-muted")} onClick={acceptAll}>
              {count.openChecked === count.total ? "Accept all" : `Accept ${count.openChecked} checked`}
            </button>
          ) : (
            together.length > 0 && (
              <button
                type="button"
                className={cn(small, "shrink-0 text-muted-foreground hover:bg-muted hover:text-foreground")}
                onClick={undoTogether}
              >
                Undo accept {together.length}
              </button>
            )
          ))}
      </header>
      {shown.map((record, index) => (
        <section key={record.id} aria-labelledby={`${baseId}-${index}`} className="border-t">
          <div className="flex flex-wrap items-baseline gap-x-2 border-b bg-muted/60 px-4.5 py-2">
            <h3 id={`${baseId}-${index}`} className="font-medium">
              {record.title}
            </h3>
            {record.detail && <span className="text-xs text-muted-foreground">{record.detail}</span>}
          </div>
          <ul className="divide-y">
            {record.changes.map((change) => (
              <Row
                key={change.id}
                recordTitle={record.title}
                change={change}
                decision={findDecision(change, decisions)}
                format={format}
                locked={locked}
                onDecide={(accepted) => decideOne(change, accepted)}
              />
            ))}
          </ul>
        </section>
      ))}
      <div role="status" className="sr-only">
        {message}
      </div>
    </section>
  )
}
