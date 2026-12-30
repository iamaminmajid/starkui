"use client"

import * as React from "react"
import { ArrowLeft, ArrowRight, Check, CircleHelp, X } from "lucide-react"

import {
  sampleSizeFor,
  spotCheckResult,
  type SpotCheckResult,
  type SpotChecks,
  type SpotVerdict,
} from "@/registry/default/lib/spot-check"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

export type SpotCheckItem = {
  id: string
  title: string
  /** Such as the time or the sender. */
  meta?: string
  /** What the agent was given. */
  input?: React.ReactNode
  /** What the agent did with it. */
  output: React.ReactNode
  /** What a person can compare it with. Use null if there is nothing, and the person is told so. */
  evidence?: React.ReactNode
}

export type SpotCheckProps = Omit<React.ComponentProps<"section">, "title" | "children"> & {
  /** The whole sample, picked at random. The rate means nothing if someone chose these. */
  items: SpotCheckItem[]
  /** How many there are in all, including the sample. */
  total: number
  checks: SpotChecks
  onChecksChange: (checks: SpotChecks) => void
  /** The highest error rate you accept, such as 0.1. */
  limit?: number
  /** What is being checked, as one and as many. */
  noun?: [one: string, many: string]
  /** Stops changes, for example once the result was used. */
  locked?: boolean
}

const verdicts: Record<SpotVerdict, { label: string; group: string; ask: string; icon: React.ReactNode; color: string; mark: string }> = {
  right: { label: "Right", group: "Right", ask: "", icon: <Check />, color: "text-muted-foreground", mark: "bg-foreground/20" },
  wrong: { label: "Wrong", group: "Wrong", ask: "What is wrong?", icon: <X />, color: "text-foreground", mark: "bg-foreground" },
  unsure: {
    label: "Can’t tell",
    group: "Couldn’t tell",
    ask: "What would you need to know?",
    icon: <CircleHelp />,
    color: "text-attention",
    mark: "bg-attention",
  },
}
const buttons: SpotVerdict[] = ["right", "wrong", "unsure"]
const groups: SpotVerdict[] = ["wrong", "unsure", "right"]

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"

const number = (value: number) => value.toLocaleString("en")

/** Rounds away from the middle of the range, so it never looks more certain than it is. */
function percent(share: number, round: (value: number) => number = Math.round) {
  const step = share < 0.1 ? 10 : 1
  // Takes out noise such as 7.000000000000001 before rounding.
  return `${round(Number((share * 100 * step).toFixed(6))) / step}%`
}

function headline({ open, size, verdict, fewest, most, total }: SpotCheckResult, limit?: number) {
  if (size === 0) return "Nothing to check"
  if (verdict === "below") return `Fewer than ${percent(limit!)} are wrong`
  if (verdict === "above") return `More than ${percent(limit!)} are wrong`
  if (open > 0) return `${open} left to check`
  if (verdict === "unclear") return `Can’t tell if fewer than ${percent(limit!)} are wrong`
  return fewest === most ? `${percent(most / total)} are wrong` : `${percent(fewest / total, Math.floor)} to ${percent(most / total, Math.ceil)} are wrong`
}

/** Where the real error rate can be. Blue is the part that is only there because something was not checked. */
function Scale({ result, limit }: { result: SpotCheckResult; limit?: number }) {
  const { fewest, most, mostIfRight, total, rate } = result
  const needed = Math.max(most / total, (limit ?? 0) * 1.3)
  const end = [0.05, 0.1, 0.25, 0.5].find((step) => step >= needed) ?? 1
  const at = (share: number) => `${(share / end) * 100}%`
  const slide = "transition-[left,width] duration-500 ease-out motion-reduce:transition-none"

  return (
    // The text above says the same.
    <div aria-hidden data-slot="spot-check-scale" className="mt-6 text-xs/4 text-muted-foreground tabular-nums">
      <div className="relative h-5">
        {limit !== undefined && limit <= end && (
          <span className={cn("absolute -translate-x-1/2 whitespace-nowrap", slide)} style={{ left: `clamp(2rem, ${at(limit)}, 100% - 2rem)` }}>
            Limit {percent(limit)}
          </span>
        )}
      </div>
      <div className="relative h-3 rounded-full bg-muted inset-ring inset-ring-border">
        <span
          data-part="unchecked"
          className={cn("absolute inset-y-0 rounded-full bg-attention/70", slide)}
          style={{ left: at(fewest / total), width: at((most - fewest) / total) }}
        />
        <span
          className={cn("absolute inset-y-0 min-w-1 rounded-full bg-[color-mix(in_oklab,var(--foreground)_38%,var(--background))]", slide)}
          style={{ left: at(fewest / total), width: at((mostIfRight - fewest) / total) }}
        />
        {rate !== null && rate <= end && (
          <span
            className={cn("absolute top-1/2 size-3.5 -translate-1/2 rounded-full border-2 border-background bg-foreground", slide)}
            style={{ left: at(rate) }}
          />
        )}
        {limit !== undefined && limit <= end && (
          <span className={cn("absolute -inset-y-1.5 w-0.5 -translate-x-1/2 rounded-full bg-foreground", slide)} style={{ left: at(limit) }} />
        )}
      </div>
      <div className="mt-1.5 flex justify-between">
        <span>0%</span>
        <span>{percent(end)} wrong</span>
      </div>
    </div>
  )
}

type SummaryProps = { result: SpotCheckResult; limit?: number; noun: [string, string]; headingRef: React.Ref<HTMLHeadingElement> }

function Summary({ result, limit, noun, headingRef }: SummaryProps) {
  const { size, total, right, wrong, unsure, open, fewest, most, verdict } = result
  const judged = right + wrong
  const many = total === 1 ? noun[0] : noun[1]
  const pending = [open > 0 && `${open} not checked yet`, unsure > 0 && `${unsure} nobody could judge`].filter(Boolean)
  const enough =
    verdict === "unclear" && size > 0 && pending.length === 0 && limit !== undefined ? sampleSizeFor(total, limit, wrong / size) : null

  return (
    <header>
      <p className="text-[0.8125rem]/5 text-muted-foreground">
        {size === total ? `All ${number(total)} ${many}` : `${number(size)} of ${number(total)} ${many}, picked at random`}
      </p>
      <h2 ref={headingRef} tabIndex={-1} className="mt-1 text-xl/7 font-semibold tracking-tight text-balance outline-none">
        <span role="status">{headline(result, limit)}</span>
      </h2>
      {size > 0 && (
        <>
          <p className="mt-1 max-w-prose text-sm/5.5 text-muted-foreground">
            {judged > 0 && `${wrong} wrong out of ${judged} judged. `}
            {fewest === most ? (
              `In all, ${number(most)} of ${number(total)} are wrong.`
            ) : (
              <>
                For all {number(total)}, that means{" "}
                <span className="font-medium text-foreground">
                  {percent(fewest / total, Math.floor)} to {percent(most / total, Math.ceil)}
                </span>{" "}
                are wrong, or {number(fewest)} to {number(most)} {many}
                {size < total && ", with 95% confidence"}.
              </>
            )}{" "}
            {pending.length > 0 && (
              <span className={flagged}>
                The colored part comes from {pending.join(" and ")}.
              </span>
            )}
            {enough !== null && enough > size && `At this rate, a new sample of about ${number(enough)} could tell.`}
          </p>
          <Scale result={result} limit={limit} />
        </>
      )}
    </header>
  )
}

type CardProps = {
  item: SpotCheckItem
  position: string
  check?: SpotChecks[string]
  locked: boolean
  headingRef: React.Ref<HTMLHeadingElement>
  noteRef: React.Ref<HTMLInputElement>
  onVerdict: (verdict: SpotVerdict) => void
  onNote: (note: string) => void
  onStep?: (by: -1 | 1) => void
  /** Goes to the next one that is not checked, or closes the card if there is none. */
  onContinue: () => void
  last: boolean
}

function Card({ item, position, check, locked, headingRef, noteRef, onVerdict, onNote, onStep, onContinue, last }: CardProps) {
  const id = React.useId()
  const part = (label: string, content: React.ReactNode, strong = false) => (
    <div>
      <dt className="text-xs/5 text-muted-foreground">{label}</dt>
      <dd className={cn("wrap-anywhere whitespace-pre-wrap", strong && "font-medium")}>{content}</dd>
    </div>
  )

  return (
    <article
      aria-labelledby={id}
      data-slot="spot-check-card"
      // Only works while the focus is inside, so it can't clash with the rest of your page.
      onKeyDown={(event) => {
        if (locked || event.repeat || event.metaKey || event.ctrlKey || event.altKey || event.target instanceof HTMLInputElement) return
        const verdict = buttons[Number(event.key) - 1]
        if (!verdict) return
        event.preventDefault()
        onVerdict(verdict)
      }}
      className="rounded-xl border bg-card text-card-foreground shadow-lift"
    >
      <div className="flex items-center gap-1 border-b py-1.5 pr-1.5 pl-4 text-[0.8125rem]/5 text-muted-foreground">
        <span className="mr-auto tabular-nums">{position}</span>
        {onStep &&
          ([-1, 1] as const).map((by) => (
            <button
              key={by}
              type="button"
              aria-label={by === 1 ? "Next in the sample" : "Previous in the sample"}
              onClick={() => onStep(by)}
              className={cn("grid size-8 place-items-center rounded-lg transition-colors hover:bg-muted hover:text-foreground max-sm:size-10 [&_svg]:size-4", focusRing)}
            >
              {by === 1 ? <ArrowRight aria-hidden /> : <ArrowLeft aria-hidden />}
            </button>
          ))}
      </div>
      <div key={item.id} className="animate-agent-in px-4 pt-3.5 pb-4 motion-reduce:animate-none">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h3 id={id} ref={headingRef} tabIndex={-1} className="font-semibold outline-none">{item.title}</h3>
          {item.meta && <span className="text-xs/5 text-muted-foreground">{item.meta}</span>}
        </div>
        <dl className="mt-3 space-y-3 text-sm/5.5">
          {item.input && part("What came in", item.input)}
          {part("What the agent did", item.output, true)}
          {item.evidence !== undefined &&
            part("Compare with", item.evidence ?? <span className={flagged}>Nothing. The agent left no evidence for this one.</span>)}
        </dl>
      </div>
      {(!locked || check) && (
        <div className="border-t px-4 py-3">
          {locked ? (
            <p>
              <span className={cn("font-medium", verdicts[check!.verdict].color)}>{verdicts[check!.verdict].group}</span>
              {check!.note && <span className="text-muted-foreground">: {check!.note}</span>}
            </p>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <div role="group" aria-label={`Your check of ${item.title}`} className="flex gap-1.5 max-sm:w-full">
                {buttons.map((verdict, index) => (
                  <button
                    key={verdict}
                    type="button"
                    aria-pressed={check?.verdict === verdict}
                    aria-keyshortcuts={`${index + 1}`}
                    onClick={() => onVerdict(verdict)}
                    className={cn(
                      "inline-flex h-9 items-center justify-center gap-2 rounded-lg border px-3 text-sm font-medium transition-[transform,background-color,color] active:scale-97 motion-reduce:transition-none max-sm:h-11 max-sm:flex-1",
                      focusRing,
                      check?.verdict === verdict ? "border-transparent bg-primary text-primary-foreground" : "bg-background hover:bg-muted"
                    )}
                  >
                    {verdicts[verdict].label}
                    <kbd aria-hidden className="font-sans text-xs font-normal opacity-60 max-sm:hidden">{index + 1}</kbd>
                  </button>
                ))}
              </div>
              {check && check.verdict !== "right" && (
                <input
                  key={check.verdict}
                  ref={noteRef}
                  aria-label={verdicts[check.verdict].ask}
                  placeholder={`${verdicts[check.verdict].ask} (optional)`}
                  value={check.note ?? ""}
                  onChange={(event) => onNote(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter" || event.repeat || event.nativeEvent.isComposing) return
                    event.preventDefault()
                    onContinue()
                  }}
                  className={cn("h-9 min-w-0 flex-1 basis-56 animate-agent-in rounded-lg border bg-background px-3 text-sm placeholder:text-muted-foreground motion-reduce:animate-none max-sm:h-11 max-sm:text-base", focusRing)}
                />
              )}
              {check && (
                <button
                  type="button"
                  onClick={onContinue}
                  className={cn("ml-auto h-9 rounded-lg px-3 text-sm font-medium transition-colors hover:bg-muted max-sm:h-11", focusRing)}
                >
                  {last ? "Close" : "Next"}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  )
}

/** A person checks a random sample of what the agent did, and sees what that says about all of it. */
export function SpotCheck({
  items,
  total,
  checks,
  onChecksChange,
  limit,
  noun = ["item", "items"],
  locked = false,
  className,
  ...props
}: SpotCheckProps) {
  const baseId = React.useId()
  const nextOpen = (from: number, all: SpotChecks) =>
    [...items.slice(from + 1), ...items.slice(0, from + 1)].find((item) => !all[item.id])?.id ?? null
  // Undefined until the person moves. Until then it is the first one that was open.
  const [pickedId, setPickedId] = React.useState<string | null>()
  const [showRight, setShowRight] = React.useState(false)
  // The item on screen stays put when it is checked, so there is time to add a note.
  const [startId] = React.useState(() => (locked ? null : nextOpen(-1, checks)))
  const currentId = pickedId === undefined ? startId : pickedId
  const index = items.findIndex((item) => item.id === currentId)
  const current = items[index]
  const result = spotCheckResult(items.map((item) => item.id), total, checks, limit)

  const cardHeading = React.useRef<HTMLHeadingElement>(null)
  const mainHeading = React.useRef<HTMLHeadingElement>(null)
  const note = React.useRef<HTMLInputElement>(null)
  const moved = React.useRef(false)
  const asksNote = React.useRef(false)
  // The pressed button is gone or belongs to another item now. The heading gets the focus and not a button,
  // so a held Enter key can't check everything.
  React.useEffect(() => {
    if (!moved.current) return
    moved.current = false
    ;(cardHeading.current ?? mainHeading.current)?.focus()
  }, [currentId])
  React.useEffect(() => {
    if (asksNote.current) note.current?.focus()
    asksNote.current = false
  }, [checks])

  const show = (id: string | null) => {
    moved.current = id !== currentId
    setPickedId(id)
  }

  const decide = (verdict: SpotVerdict) => {
    if (!current) return
    const { [current.id]: before, ...rest } = checks
    // Pressing it again takes the check back.
    if (before?.verdict === verdict) return onChecksChange(rest)
    // A note about what is wrong no longer fits another verdict.
    const next: SpotChecks = { ...rest, [current.id]: { verdict } }
    onChecksChange(next)
    if (verdict === "right") show(nextOpen(index, next))
    else asksNote.current = true
  }

  const setNote = (text: string) => {
    const check = current && checks[current.id]
    if (check) onChecksChange({ ...checks, [current.id]: { verdict: check.verdict, ...(text && { note: text }) } })
  }

  return (
    <section data-slot="spot-check" aria-label={`Spot check of ${noun[1]}`} className={cn("text-sm", className)} {...props}>
      <Summary result={result} limit={limit} noun={noun} headingRef={mainHeading} />

      {items.length > 0 && (
        // One mark per item. The counts are in the text and the lists, so screen readers skip it.
        <div aria-hidden className={cn("mt-7 mb-3 flex h-4", items.length <= 40 ? "gap-0.75" : items.length <= 120 && "gap-px sm:gap-0.5")}>
          {items.map((item) => {
            const verdict = checks[item.id]?.verdict
            return (
              <span
                key={item.id}
                data-verdict={verdict ?? "open"}
                className={cn(
                  "min-w-0 flex-1 rounded-[2px] transition-[background-color,transform] duration-300 motion-reduce:transition-none",
                  verdict ? verdicts[verdict].mark : "bg-muted inset-ring inset-ring-border",
                  item.id === currentId && "scale-y-150",
                  item.id === currentId && !verdict && "bg-foreground/10 inset-ring-foreground"
                )}
              />
            )
          })}
        </div>
      )}

      {current && (
        <Card
          item={current}
          position={`${noun[0].charAt(0).toUpperCase()}${noun[0].slice(1)} ${index + 1} of ${items.length}`}
          check={checks[current.id]}
          locked={locked}
          headingRef={cardHeading}
          noteRef={note}
          onVerdict={decide}
          onNote={setNote}
          onStep={items.length > 1 ? (by) => setPickedId(items[(index + by + items.length) % items.length]!.id) : undefined}
          onContinue={() => show(nextOpen(index, checks))}
          last={nextOpen(index, checks) === null}
        />
      )}
      {!current && !locked && result.open > 0 && (
        <button type="button" onClick={() => show(nextOpen(-1, checks))} className={cn("h-9 rounded-lg border px-3.5 font-medium transition-colors hover:bg-muted", focusRing)}>
          Continue checking
        </button>
      )}

      <div className="mt-7 space-y-6">
        {groups.map((group) => {
          const listed = items.filter((item) => checks[item.id]?.verdict === group)
          if (listed.length === 0) return null
          // What was right is rarely worth reading again, so it starts folded.
          const folded = group === "right" && !showRight
          const headingId = `${baseId}-${group}`
          return (
            <section key={group} aria-labelledby={headingId}>
              <div className="flex items-center justify-between gap-3 border-b px-3 pb-2 text-[0.8125rem]/5">
                <h3 id={headingId} className="font-medium text-muted-foreground">
                  {verdicts[group].group} <span className="ml-1 font-normal tabular-nums">{listed.length}</span>
                </h3>
                {group === "right" && (
                  <button
                    type="button"
                    aria-expanded={!folded}
                    aria-label={folded ? "Show the right ones" : "Hide the right ones"}
                    onClick={() => setShowRight(folded)}
                    className={cn("rounded-md font-medium text-muted-foreground transition-colors hover:text-foreground", focusRing)}
                  >
                    {folded ? "Show" : "Hide"}
                  </button>
                )}
              </div>
              {!folded && (
                <ul className="pt-1">
                  {listed.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        aria-current={item.id === currentId || undefined}
                        onClick={() => show(item.id)}
                        className={cn(
                          "grid w-full grid-cols-[1rem_minmax(0,1fr)] gap-x-3 rounded-xl px-3 py-2.5 text-left text-sm/5 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring",
                          item.id === currentId && "bg-muted"
                        )}
                      >
                        <span aria-hidden className={cn("mt-0.5 [&_svg]:size-4 [&_svg]:stroke-2", verdicts[group].color)}>{verdicts[group].icon}</span>
                        <span className="min-w-0">
                          <span className="font-medium">{item.title}</span>
                          {checks[item.id]!.note && <span className="block text-[0.8125rem]/5 wrap-anywhere text-muted-foreground">{checks[item.id]!.note}</span>}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )
        })}
      </div>
    </section>
  )
}
