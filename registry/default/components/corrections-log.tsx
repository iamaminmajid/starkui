"use client"

import * as React from "react"
import { ArrowRight, Check, ChevronDown, LoaderCircle, TriangleAlert } from "lucide-react"

import {
  countRuns,
  inPeriod,
  isAfterFix,
  mistakeTime,
  summarizeMistakes,
  type Correction,
  type DateValue,
  type Mistake,
  type MistakeState,
  type MistakeSummary,
} from "@/registry/default/lib/corrections"
import { cn } from "@/lib/utils"

const button =
  "inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-[transform,background-color,opacity] active:scale-97 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none [&_svg]:size-3.5"

const heading = "text-[0.8125rem] font-medium text-muted-foreground"

const dayFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" })
const formatDay = (value: DateValue) => dayFormat.format(new Date(value))
const count = (amount: number, one: string, many = `${one}s`) => `${amount.toLocaleString("en")} ${amount === 1 ? one : many}`

/** Expects the corrections in order of time. */
function groupByDay(corrections: Correction[]) {
  const days: Correction[][] = []
  for (const correction of corrections) {
    const day = days.at(-1)
    if (day && new Date(day[0]!.at).toDateString() === new Date(correction.at).toDateString()) day.push(correction)
    else days.push([correction])
  }
  return days
}

const needsPerson: MistakeState[] = ["back", "maybe-back", "repeats", "untested"]

function describe({ state, runs, runsSinceFix, mistake }: MistakeSummary) {
  switch (state) {
    case "back":
      return `Came back in ${count(runsSinceFix, "run")} after the fix`
    case "maybe-back":
      return "May be back after the fix. Not checked"
    case "repeats":
      return `In ${count(runs, "run")}, and no fix yet`
    case "untested":
      return "Fixed, but not checked since"
    case "holding":
      return `Not seen in ${count(mistake.fix!.checkedSince!, "run")} checked since the fix`
    case "few":
      return `In ${count(runs, "run")} so far`
  }
}

type Period = { from: DateValue; to: DateValue }

/** One dot for each correction, on a line from the start to the end of the period. */
function Timeline({ summary, from, to }: Period & { summary: MistakeSummary }) {
  const start = new Date(from).getTime()
  const length = new Date(to).getTime() - start
  const place = (at: number) => (length > 0 ? Math.min(100, Math.max(0, ((at - start) / length) * 100)) : 100)
  const { fix } = summary.mistake
  const fixedAt = fix && new Date(fix.at).getTime()

  return (
    <span aria-hidden className="relative mx-1.5 block h-5">
      <span className="absolute inset-x-0 top-1/2 h-px bg-border" />
      {fixedAt !== undefined && fixedAt >= start && (
        <span className="absolute inset-y-0 w-0.5 -translate-x-1/2 rounded-full bg-foreground" style={{ left: `${place(fixedAt)}%` }} />
      )}
      {summary.corrections.map((correction) => (
        <span
          key={correction.id}
          title={`${formatDay(mistakeTime(correction))}: ${correction.run.title}`}
          className={cn(
            "absolute top-1/2 size-2 -translate-1/2 rounded-full ring-2 ring-background",
            isAfterFix(correction, fix) ? "bg-attention" : "bg-muted-foreground"
          )}
          style={{ left: `${place(mistakeTime(correction))}%` }}
        />
      ))}
    </span>
  )
}

type RowProps = {
  correction: Correction
  mistakes: Mistake[]
  showDay?: boolean
  onSort?: (correction: Correction, mistakeId: string | null, row: HTMLElement) => void
}

function CorrectionRow({ correction, mistakes, showDay, onSort }: RowProps) {
  const { field, before, after, note, person, run, mistakeId, sortedBy } = correction
  const row = React.useRef<HTMLLIElement>(null)
  const select = React.useRef<HTMLSelectElement>(null)
  const unchecked = sortedBy === "agent"
  const worked = formatDay(mistakeTime(correction))
  const label = mistakes.find((mistake) => mistake.id === mistakeId)?.label ?? "One-off"

  return (
    <li ref={row} data-slot="correction" className="relative py-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <span className="font-medium">{field}</span>
        <span className="text-xs/5 text-muted-foreground">
          {person}
          {showDay && `, ${formatDay(correction.at)}`}
          {worked !== formatDay(correction.at) && `, for work from ${worked}`}
        </span>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 leading-6 wrap-anywhere whitespace-pre-wrap">
        {before.trim() ? (
          <del className="text-muted-foreground decoration-muted-foreground/70">
            <span className="sr-only">The agent wrote: </span>
            {before}
          </del>
        ) : (
          <span className="text-muted-foreground">Missing</span>
        )}
        <ArrowRight aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
        {after.trim() ? (
          <ins className="rounded-sm bg-foreground/9 box-decoration-clone px-1 no-underline">
            <span className="sr-only">Changed to: </span>
            {after}
          </ins>
        ) : (
          <span className="text-muted-foreground">Removed</span>
        )}
      </div>
      {note && <p className="mt-1 text-[0.8125rem]/5 text-muted-foreground">“{note}”</p>}
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-[0.8125rem]/5">
        {run.href ? (
          <a
            href={run.href}
            className="mr-auto rounded-sm text-muted-foreground underline decoration-muted-foreground/50 underline-offset-3 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            {run.title}
          </a>
        ) : (
          <span className="mr-auto text-muted-foreground">{run.title}</span>
        )}
        <span
          className={cn(
            "flex max-w-full flex-wrap items-center gap-2",
            // Without its border, the field lines up by its text.
            onSort && !unchecked && "-mr-2 -ml-2.5 max-w-[calc(100%+1.125rem)]"
          )}
        >
          {unchecked && <span className="font-medium text-attention">Not checked</span>}
          {onSort ? (
            <>
              <span className="relative inline-flex max-w-full min-w-0 items-center">
                <select
                  ref={select}
                  aria-label={`Kind of mistake: ${field}, ${run.title}`}
                  value={mistakeId ?? ""}
                  onChange={(event) => onSort(correction, event.target.value || null, row.current!)}
                  className={cn(
                    // Below 16px, phones zoom in on a field.
                    "field-sizing-content h-8 max-w-full min-w-0 cursor-pointer appearance-none truncate rounded-lg border bg-background pr-7 pl-2.5 text-base transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring md:text-[0.8125rem]",
                    unchecked ? "border-attention/50" : "border-transparent text-muted-foreground hover:text-foreground"
                  )}
                >
                  {mistakes.map((mistake) => (
                    <option key={mistake.id} value={mistake.id}>
                      {mistake.label}
                    </option>
                  ))}
                  <option value="">One-off</option>
                </select>
                <ChevronDown aria-hidden className="pointer-events-none absolute right-2 size-3.5 text-muted-foreground" />
              </span>
              {unchecked && (
                <button
                  type="button"
                  aria-label={`Confirm: ${field} is “${label}”`}
                  className={cn(button, "border hover:bg-muted")}
                  onClick={() => {
                    // This button is about to disappear. Keep focus on the same row.
                    select.current?.focus({ preventScroll: true })
                    onSort(correction, mistakeId, row.current!)
                  }}
                >
                  <Check aria-hidden /> Confirm
                </button>
              )}
            </>
          ) : (
            <span>{label}</span>
          )}
        </span>
      </div>
    </li>
  )
}

type FixFormProps = {
  label: string
  start: string
  onSave: (text: string) => void | Promise<unknown>
  onSaved: () => void
  onCancel: () => void
}

function FixForm({ label, start, onSave, onSaved, onCancel }: FixFormProps) {
  const id = React.useId()
  const [text, setText] = React.useState(start)
  const [status, setStatus] = React.useState<"idle" | "saving" | "failed">("idle")
  const saving = status === "saving"
  const ready = text.trim() !== "" && text.trim() !== start.trim()

  return (
    <form
      aria-label={`Fix: ${label}`}
      className="rounded-xl border bg-card p-3"
      onSubmit={async (event) => {
        event.preventDefault()
        if (!ready || saving) return
        setStatus("saving")
        try {
          await onSave(text.trim())
          onSaved()
        } catch {
          setStatus("failed")
        }
      }}
    >
      <label htmlFor={id} className="text-[0.8125rem] font-medium">
        What should the agent do instead?
      </label>
      <textarea
        id={id}
        autoFocus
        rows={2}
        value={text}
        readOnly={saving}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || event.nativeEvent.isComposing || saving) return
          event.stopPropagation()
          onCancel()
        }}
        className="mt-1.5 block field-sizing-content min-h-16 w-full resize-none rounded-lg border bg-background px-2.5 py-2 text-base/6 focus-visible:outline-2 focus-visible:outline-ring md:text-sm/5.5"
      />
      <div className="mt-2.5 flex flex-wrap items-center justify-end gap-2">
        <span role="status" className="mr-auto text-[0.8125rem] text-attention">
          {status === "failed" && "Not saved. Try again."}
        </span>
        <button type="button" disabled={saving} className={cn(button, "hover:bg-muted")} onClick={onCancel}>
          Cancel
        </button>
        <button
          type="submit"
          disabled={!ready || saving}
          className={cn(button, "bg-primary text-primary-foreground shadow-xs hover:opacity-90")}
        >
          {saving && <LoaderCircle aria-hidden className="animate-spin" />}
          Save fix
        </button>
      </div>
    </form>
  )
}

export type CorrectionsLogProps = Omit<React.ComponentProps<"div">, "children"> &
  Period & {
    corrections: Correction[]
    mistakes: Mistake[]
    /** How the period reads in a sentence, such as "in the last 30 days". */
    periodLabel?: string
    /**
     * How many runs there were in the period, and how many of them a person checked.
     * Mistakes in unchecked work can't show up here, so the log says how much that is.
     */
    coverage?: { checked: number; total: number }
    /** From how many runs a mistake without a fix counts as one that keeps coming back. */
    repeatsFrom?: number
    /** Store the kind of mistake and set `sortedBy` to "person". Leave it out to make the log read-only. */
    onSort?: (correctionId: string, mistakeId: string | null) => void
    /** Give this to the agent, then pass it back as `fix`. If it rejects, the text stays and the person can try again. */
    onSaveFix?: (mistakeId: string, text: string) => void | Promise<unknown>
    /** The mistake that is open at the start. */
    defaultOpenId?: string
  }

/** What people fixed in an agent's work, and which mistakes keep coming back. */
export function CorrectionsLog({
  corrections,
  mistakes,
  from,
  to,
  periodLabel,
  coverage,
  repeatsFrom,
  onSort,
  onSaveFix,
  defaultOpenId,
  className,
  ...props
}: CorrectionsLogProps) {
  const baseId = React.useId()
  const [openId, setOpenId] = React.useState<string | null>(defaultOpenId ?? null)
  const [fixingId, setFixingId] = React.useState<string | null>(null)
  const [onlyUnchecked, setOnlyUnchecked] = React.useState(false)
  const [message, setMessage] = React.useState("")
  const toggles = React.useRef<Record<string, HTMLButtonElement | null>>({})
  const sorted = React.useRef<{ row: HTMLElement; home: HTMLElement | null } | null>(null)

  const all = React.useMemo(() => inPeriod(corrections, from, to), [corrections, from, to])
  const summaries = React.useMemo(() => summarizeMistakes(mistakes, all, repeatsFrom), [mistakes, all, repeatsFrom])
  const unchecked = all.filter((correction) => correction.sortedBy === "agent")
  const filtered = onlyUnchecked && unchecked.length > 0
  const days = groupByDay(filtered ? unchecked : all)
  const notCovered = coverage ? Math.max(0, coverage.total - coverage.checked) : 0

  // A sorted row can move to another list. Keep focus in the list it was in, instead of losing it.
  React.useLayoutEffect(() => {
    const last = sorted.current
    sorted.current = null
    if (last && !last.row.isConnected) last.home?.focus({ preventScroll: true })
  }, [corrections])

  const sort =
    onSort &&
    ((correction: Correction, mistakeId: string | null, row: HTMLElement) => {
      sorted.current = { row, home: row.closest<HTMLElement>("[data-list]") }
      setMessage(`${correction.field}: ${mistakes.find((mistake) => mistake.id === mistakeId)?.label ?? "One-off"}`)
      onSort(correction.id, mistakeId)
    })

  const closeForm = (id: string) => {
    setFixingId(null)
    toggles.current[id]?.focus({ preventScroll: true })
  }

  return (
    <div data-slot="corrections-log" className={cn("@container relative space-y-9 text-sm", className)} {...props}>
      <div>
        <p className="text-lg/7 font-semibold tracking-tight text-balance">
          {count(all.length, "correction")}
          {coverage ? ` in ${countRuns(all).toLocaleString("en")} of ${count(coverage.checked, "checked run")}` : ""}
          {periodLabel && ` ${periodLabel}`}
        </p>
        {notCovered > 0 ? (
          <p className="mt-1 flex gap-2 text-[0.8125rem]/5 text-foreground [&>svg]:text-attention">
            <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75]" />
            <span>
              {count(notCovered, "more run was", "more runs were")} not checked by anyone. Mistakes in {notCovered === 1 ? "it" : "them"} are
              not in this log.
            </span>
          </p>
        ) : (
          !coverage && (
            <p className="mt-1 text-[0.8125rem]/5 text-muted-foreground">Only shows mistakes in work that a person checked.</p>
          )
        )}
      </div>

      {summaries.length > 0 && (
        <section aria-labelledby={`${baseId}-mistakes`}>
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1 border-b pb-2">
            <h2 id={`${baseId}-mistakes`} className={heading}>
              Mistakes, {formatDay(from)} to {formatDay(to)}
            </h2>
            <div aria-hidden className="flex flex-wrap items-center gap-x-3.5 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-muted-foreground" /> Corrected
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-3.5 w-0.5 rounded-full bg-foreground" /> Fix
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-attention" /> After the fix
              </span>
            </div>
          </div>
          <ul className="divide-y">
            {summaries.map((summary) => {
              const { mistake, state } = summary
              const open = openId === mistake.id
              const fixing = fixingId === mistake.id
              const panelId = `${baseId}-panel-${mistake.id}`
              return (
                <li key={mistake.id} data-slot="mistake" data-state={state}>
                  <button
                    ref={(node) => void (toggles.current[mistake.id] = node)}
                    type="button"
                    aria-expanded={open}
                    aria-controls={panelId}
                    onClick={() => {
                      setFixingId(null)
                      setOpenId(open ? null : mistake.id)
                    }}
                    className="-mx-2 grid w-[calc(100%+1rem)] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 rounded-lg px-2 py-3.5 text-left transition-colors hover:bg-foreground/3 focus-visible:outline-2 focus-visible:outline-ring @lg:grid-cols-[minmax(0,1fr)_15rem_auto]"
                  >
                    <span className="min-w-0">
                      <span className="block font-medium">{mistake.label}</span>
                      <span
                        className={cn(
                          "block text-[0.8125rem]/5",
                          needsPerson.includes(state) ? "text-attention" : "text-muted-foreground"
                        )}
                      >
                        {describe(summary)}
                      </span>
                    </span>
                    <span className="@max-lg:order-last @max-lg:col-span-2">
                      <Timeline summary={summary} from={from} to={to} />
                    </span>
                    <ChevronDown
                      aria-hidden
                      className={cn(
                        "size-4 text-muted-foreground transition-transform duration-300 motion-reduce:transition-none",
                        open && "rotate-180"
                      )}
                    />
                  </button>
                  <div
                    id={panelId}
                    inert={!open}
                    className={cn(
                      "grid transition-[grid-template-rows] duration-400 ease-out motion-reduce:transition-none",
                      open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                    )}
                  >
                    <div className="-mx-1 min-h-0 overflow-hidden px-1">
                      <div className="pb-4">
                        {fixing && onSaveFix ? (
                          <FixForm
                            label={mistake.label}
                            start={mistake.fix?.text ?? ""}
                            onSave={(text) => onSaveFix(mistake.id, text)}
                            onSaved={() => {
                              setMessage("Fix saved")
                              closeForm(mistake.id)
                            }}
                            onCancel={() => closeForm(mistake.id)}
                          />
                        ) : (
                          (mistake.fix || onSaveFix) && (
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-muted px-3.5 py-2.5">
                              <div className="min-w-0 flex-1 basis-56 text-[0.8125rem]/5">
                                {mistake.fix ? (
                                  <>
                                    <span className="text-muted-foreground">Told the agent on {formatDay(mistake.fix.at)}: </span>
                                    {mistake.fix.text}
                                  </>
                                ) : (
                                  <span className="text-muted-foreground">The agent has not been told about this.</span>
                                )}
                              </div>
                              {onSaveFix && (
                                <button
                                  type="button"
                                  className={cn(button, "border bg-background hover:bg-foreground/4")}
                                  onClick={() => setFixingId(mistake.id)}
                                >
                                  {mistake.fix ? "Change fix" : "Add a fix"}
                                </button>
                              )}
                            </div>
                          )
                        )}
                        {summary.unchecked > 0 && (
                          <p className="mt-3 text-[0.8125rem]/5 text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden">
                            {summary.unchecked} of {count(summary.corrections.length, "correction")} here{" "}
                            {summary.unchecked === 1 ? "was" : "were"} sorted by the agent, and not checked.
                          </p>
                        )}
                        <ul data-list tabIndex={-1} aria-label={`Corrections: ${mistake.label}`} className="divide-y outline-none">
                          {summary.corrections.map((correction) => (
                            <CorrectionRow key={correction.id} correction={correction} mistakes={mistakes} showDay onSort={sort} />
                          ))}
                        </ul>
                        {summary.corrections.length === 0 && (
                          <p className="mt-3 text-[0.8125rem]/5 text-muted-foreground">No corrections in this period.</p>
                        )}
                      </div>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <section data-list tabIndex={-1} aria-labelledby={`${baseId}-all`} className="outline-none">
        <div className="flex min-h-8 flex-wrap items-center justify-between gap-2 border-b pb-2">
          <h2 id={`${baseId}-all`} className={heading}>
            All corrections
          </h2>
          {unchecked.length > 0 && (
            <button
              type="button"
              aria-pressed={filtered}
              className={cn(button, "-my-1 border", filtered ? "bg-primary text-primary-foreground" : "text-attention hover:bg-muted")}
              onClick={() => setOnlyUnchecked(!filtered)}
            >
              {unchecked.length} not checked
            </button>
          )}
        </div>
        {all.length === 0 && <p className="py-4 text-muted-foreground">No corrections in this period.</p>}
        {days.map((items) => (
          <div key={new Date(items[0]!.at).toDateString()} className="border-b last:border-b-0 @lg:grid @lg:grid-cols-[5.5rem_minmax(0,1fr)]">
            <h3 className="pt-3.5 text-[0.8125rem]/5 text-muted-foreground @max-lg:-mb-1.5">{formatDay(items[0]!.at)}</h3>
            <ul className="divide-y">
              {items.map((correction) => (
                <CorrectionRow key={correction.id} correction={correction} mistakes={mistakes} onSort={sort} />
              ))}
            </ul>
          </div>
        ))}
      </section>
      <div role="status" className="sr-only">
        {message}
      </div>
    </div>
  )
}
