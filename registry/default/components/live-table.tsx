"use client"

import * as React from "react"
import { ArrowUpRight, ChevronLeft, ChevronRight, LoaderCircle, X } from "lucide-react"

import {
  findInExcerpt,
  isPending,
  isSolid,
  moveTo,
  needsLook,
  nextToCheck,
  readCell,
  safeUrl,
  tally,
  weakest,
  type ByCell,
  type CellCorrection,
  type CellPlace,
  type CellSource,
  type CellState,
  type ReadCell,
  type TableCell,
} from "@/registry/default/lib/live-table"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

export type LiveTableRow = {
  id: string
  /** What the row is about, such as a company. */
  label: string
  detail?: string
}

export type LiveTableColumn = {
  id: string
  /** The question as a short heading, such as "Minimum order". */
  label: string
  /** The full question, if the heading leaves something out. */
  question?: string
}

export type LiveTableProps = Omit<React.ComponentProps<"section">, "title" | "children"> & {
  title: string
  /** What the rows are, such as "Supplier". Heads the first column. */
  rowsLabel: string
  rows: LiveTableRow[]
  columns: LiveTableColumn[]
  /** By row id, then column id. Leave a cell out until the agent starts on it. */
  cells: ByCell<TableCell>
  /** True while the agent works on any cell. Once it is false, cells without an answer say that they were not checked. */
  running: boolean
  /** What people entered or confirmed. Start with an empty object. */
  corrections?: ByCell<CellCorrection>
  /** Leave it out to make the values read-only. */
  onCorrectionsChange?: (corrections: ByCell<CellCorrection>) => void
  /** Asks the agent for one cell again. Set that cell to "working" and `running` to true. If it rejects, the person can try again. */
  onAskAgain?: (rowId: string, columnId: string, hint?: string) => void | Promise<unknown>
}

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
const button = cn(
  "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 text-[0.8125rem] font-medium transition-[transform,background-color,opacity] active:scale-97 disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none [&_svg]:size-3.5",
  focus
)
const quiet = cn(button, "border bg-background hover:bg-muted")
const solid = cn(button, "bg-primary text-primary-foreground shadow-xs hover:opacity-90")
const iconButton = cn(
  "grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-35 [&_svg]:size-4.5 [&_svg]:stroke-[1.75]",
  focus
)
const field =
  "h-9 w-full rounded-lg border bg-background px-3 text-sm placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-ring max-md:text-base"
const shine =
  "animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none motion-reduce:bg-none motion-reduce:text-muted-foreground"
const stripes = "bg-[repeating-linear-gradient(135deg,currentColor_0_1px,transparent_1px_6px)]"

const stateNames: Record<CellState, string> = {
  backed: "Has a source",
  yours: "From you",
  unsure: "Unsure",
  missing: "Not found",
  unchecked: "Not checked",
  working: "Working on it",
  waiting: "Not started",
}

const marks: Record<CellState, string> = {
  backed: "bg-foreground/45",
  yours: "bg-foreground",
  unsure: "bg-attention",
  missing: "inset-ring inset-ring-foreground/35",
  unchecked: "inset-ring inset-ring-attention",
  working: "bg-foreground/25 animate-pulse motion-reduce:animate-none",
  waiting: "bg-foreground/10",
}

/** One piece per cell, in the order of the table. Longer lines are grouped by state, so they stay readable. */
function Strip({ states, className }: { states: CellState[]; className?: string }) {
  const order = Object.keys(stateNames)
  const pieces = states.length > 16 ? [...states].sort((a, b) => order.indexOf(a) - order.indexOf(b)) : states
  return (
    <span aria-hidden data-slot="live-table-strip" className={cn("flex h-1.5", states.length > 16 ? "gap-0" : "gap-0.5", className)}>
      {pieces.map((state, index) => (
        <span key={index} data-state={state} className={cn("min-w-0 flex-1 rounded-[2px] transition-colors duration-300 motion-reduce:transition-none", marks[state])} />
      ))}
    </span>
  )
}

function CellText({ cell }: { cell: ReadCell }) {
  const { state, value } = cell
  if (state === "waiting") return <span className="sr-only">{stateNames.waiting}</span>
  if (state === "working") return <span className={cn(shine, "text-[0.8125rem]/5")}>{cell.doing ?? stateNames.working}</span>
  if (value === null)
    return (
      <span className={cn("animate-agent-word text-xs/5 motion-reduce:animate-none", state === "unchecked" ? "font-medium text-attention" : "text-muted-foreground")}>
        {stateNames[state]}
      </span>
    )
  const more = cell.sources.length - 1
  return (
    // A new value blurs in again.
    <span key={`${state} ${value}`} className="block animate-agent-word motion-reduce:animate-none">
      <span className="line-clamp-2 leading-5 font-medium wrap-anywhere">{value}</span>
      <span className={cn("block truncate text-xs/4.5", state === "unsure" || cell.newer ? "font-medium text-attention" : "text-muted-foreground")}>
        {state === "unsure"
          ? stateNames.unsure
          : state === "yours"
            ? cell.newer
              ? "From you, agent differs"
              : stateNames.yours
            : `${cell.sources[0]!.title}${more > 0 ? ` +${more}` : ""}`}
      </span>
    </span>
  )
}

function Excerpt({ source, value }: { source: CellSource; value: string | null }) {
  if (!source.excerpt) return <p className="text-muted-foreground">No passage was saved.</p>
  const parts = findInExcerpt(source.excerpt, value)
  return (
    <p className="wrap-anywhere text-muted-foreground">
      {parts ? (
        <>
          {parts[0]}
          <mark className="rounded-sm bg-foreground/10 box-decoration-clone px-0.5 py-0.5 font-medium text-foreground">{parts[1]}</mark>
          {parts[2]}
        </>
      ) : (
        source.excerpt
      )}
    </p>
  )
}

function Sources({ sources, value, title }: { sources: CellSource[]; value: string | null; title: string }) {
  return (
    <div>
      <h4 className="text-xs/5 font-medium text-muted-foreground">{title}</h4>
      <ul className="mt-1 space-y-2.5">
        {sources.map((source) => {
          const url = safeUrl(source.url)
          return (
            <li key={source.id} className="border-l-2 border-foreground/15 pl-3">
              <div className="flex flex-wrap items-baseline gap-x-2">
                {url ? (
                  <a href={url} target="_blank" rel="noreferrer" className={cn("rounded-sm font-medium underline decoration-foreground/25 underline-offset-3 hover:decoration-foreground", focus)}>
                    {source.title}
                    <ArrowUpRight aria-hidden className="ml-0.5 inline size-3.5 stroke-[1.75]" />
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                ) : (
                  <span className="font-medium">{source.title}</span>
                )}
                {source.meta && <span className="text-xs text-muted-foreground">{source.meta}</span>}
              </div>
              <Excerpt source={source} value={value} />
            </li>
          )
        })}
      </ul>
    </div>
  )
}

type DetailProps = {
  row: LiveTableRow
  column: LiveTableColumn
  cell: ReadCell
  onCorrect?: (correction: CellCorrection | null) => void
  onAskAgain?: (hint?: string) => void | Promise<unknown>
  /** Keeps focus in the panel when a pressed button goes away. */
  holdFocus: () => void
}

function Detail({ row, column, cell, onCorrect, onAskAgain, holdFocus }: DetailProps) {
  const id = React.useId()
  const [mode, setMode] = React.useState<"look" | "correct" | "ask">("look")
  const [text, setText] = React.useState("")
  const [from, setFrom] = React.useState("")
  // What the agent had when the person started to type. If it finds something else meanwhile, they should hear about it.
  const [was, setWas] = React.useState<string | null>(null)
  const [asking, setAsking] = React.useState<"no" | "busy" | "failed">("no")
  // The person may have moved on by the time the agent answers.
  const here = React.useRef(false)
  React.useEffect(() => {
    here.current = true
    return () => void (here.current = false)
  }, [])
  const { state, value, correction } = cell
  const agentValue = correction ? (cell.newer ?? correction.was) : value

  const open = (next: "correct" | "ask") => {
    setMode(next)
    setText(next === "correct" ? (value ?? "") : "")
    setFrom(correction?.from ?? "")
    setWas(agentValue)
    setAsking("no")
  }
  const close = () => {
    holdFocus()
    setMode("look")
  }
  const save = (event: React.FormEvent) => {
    event.preventDefault()
    if (!text.trim()) return
    onCorrect?.({ value: text.trim(), was, ...(from.trim() && { from: from.trim() }) })
    close()
  }
  const ask = async (event: React.FormEvent) => {
    event.preventDefault()
    if (asking === "busy") return
    setAsking("busy")
    try {
      await onAskAgain?.(text.trim() || undefined)
      if (!here.current) return
      setAsking("no")
      close()
    } catch {
      setAsking("failed")
    }
  }

  const evidence =
    cell.sources.length > 0 ? (
      <Sources sources={cell.sources} value={agentValue} title={correction ? "What the agent had" : "Where it was found"} />
    ) : state === "missing" ? (
      cell.looked.length > 0 ? (
        <div>
          <h4 className="text-xs/5 font-medium text-muted-foreground">Looked in</h4>
          <ul className="mt-1 space-y-0.5">
            {cell.looked.map((place) => (
              <li key={place}>{place}</li>
            ))}
          </ul>
        </div>
      ) : (
        <p className={flagged}>The agent didn’t say where it looked.</p>
      )
    ) : null

  return (
    <div className="grid gap-x-8 gap-y-3.5 @2xl:grid-cols-2">
      <div className="min-w-0">
        <p className="pr-10 text-[0.8125rem]/5 text-muted-foreground @xl:pr-0">
          <span className="text-foreground">{row.label}</span>, {column.question ?? column.label}
        </p>
        <p className={cn("text-lg/7 font-semibold tracking-tight wrap-anywhere", value === null && "text-muted-foreground")}>
          {state === "working" ? <span className={shine}>{cell.doing ?? stateNames.working}</span> : (value ?? stateNames[state])}
        </p>
        <div className="text-pretty">
          {cell.doubt && !correction && (
            <p className="text-foreground">
              <span className="font-medium text-attention">Unsure.</span> {cell.doubt}
            </p>
          )}
          {state === "missing" && <p>{cell.note ?? "The agent found nothing, so it left this empty."}</p>}
          {state === "unchecked" && <p className={flagged}>The agent stopped before it got to this.</p>}
          {state === "waiting" && <p className="text-muted-foreground">The agent gets to this later.</p>}
          {correction && (
            <p className="text-muted-foreground">
              {correction.value === correction.was ? "You confirmed this." : correction.was === null ? "You filled this in." : `You changed this from “${correction.was}”.`}
              {correction.from && ` Source: ${correction.from}`}
            </p>
          )}
          {cell.newer && (
            <p className="text-foreground">
              <span className="font-medium text-attention">The agent now says “{cell.newer}”.</span> Yours stays until you take it back.
            </p>
          )}
        </div>

        {mode === "correct" && onCorrect ? (
          <form onSubmit={save} className="mt-3 space-y-2.5">
            <div>
              <label htmlFor={`${id}-value`} className="mb-1 block text-[0.8125rem]/5 font-medium">
                {column.label}
              </label>
              <input id={`${id}-value`} autoFocus autoComplete="off" value={text} onChange={(event) => setText(event.target.value)} className={field} />
            </div>
            <div>
              <label htmlFor={`${id}-from`} className="mb-1 block text-[0.8125rem]/5 font-medium">
                Where is it from? <span className="font-normal text-muted-foreground">Optional</span>
              </label>
              <input id={`${id}-from`} autoComplete="off" value={from} onChange={(event) => setFrom(event.target.value)} className={field} />
            </div>
            <div className="flex gap-2">
              <button type="submit" disabled={!text.trim()} className={solid}>
                Save
              </button>
              <button type="button" onClick={close} className={quiet}>
                Cancel
              </button>
            </div>
          </form>
        ) : mode === "ask" && onAskAgain ? (
          <form onSubmit={ask} className="mt-3 space-y-2.5">
            <div>
              <label htmlFor={`${id}-hint`} className="mb-1 block text-[0.8125rem]/5 font-medium">
                Where should it look? <span className="font-normal text-muted-foreground">Optional</span>
              </label>
              <input id={`${id}-hint`} autoFocus autoComplete="off" value={text} onChange={(event) => setText(event.target.value)} className={field} />
            </div>
            {asking === "failed" && (
              <p role="alert" className={flagged}>
                That didn’t reach the agent. Try again.
              </p>
            )}
            <div className="flex gap-2">
              <button type="submit" disabled={asking === "busy"} className={solid}>
                {asking === "busy" && <LoaderCircle aria-hidden className="animate-spin" />}
                Look again
              </button>
              <button type="button" onClick={close} className={quiet}>
                Cancel
              </button>
            </div>
          </form>
        ) : (
          !isPending(state) && (
            <div className="mt-3 flex flex-wrap gap-2 empty:hidden">
              {onCorrect && state === "unsure" && (
                <button
                  type="button"
                  className={quiet}
                  onClick={() => {
                    holdFocus()
                    onCorrect({ value: value!, was: value })
                  }}
                >
                  It’s right
                </button>
              )}
              {onCorrect && (
                <button type="button" className={quiet} onClick={() => open("correct")}>
                  {value === null ? "Fill in" : "Correct"}
                </button>
              )}
              {onCorrect && correction && (
                <button
                  type="button"
                  className={quiet}
                  onClick={() => {
                    holdFocus()
                    onCorrect(null)
                  }}
                >
                  Take back
                </button>
              )}
              {onAskAgain && !correction && (
                <button type="button" className={quiet} onClick={() => open("ask")}>
                  Look again
                </button>
              )}
            </div>
          )
        )}
      </div>
      {evidence && <div className="min-w-0 text-pretty">{evidence}</div>}
    </div>
  )
}

/** A table an agent researches cell by cell. Every cell says what it rests on, and a person can correct it or send the agent back. */
export function LiveTable({
  title,
  rowsLabel,
  rows,
  columns,
  cells,
  running,
  corrections = {},
  onCorrectionsChange,
  onAskAgain,
  className,
  ...props
}: LiveTableProps) {
  const id = React.useId()
  const grid = React.useRef<HTMLTableElement>(null)
  const panel = React.useRef<HTMLDivElement>(null)
  // The cell that Tab goes to. On a phone, its column is the one that shows.
  const [active, setActive] = React.useState<CellPlace>({ row: 0, column: 0 })
  const [opened, setOpened] = React.useState(false)
  const [only, setOnly] = React.useState<CellState | null>(null)
  const [moves, setMoves] = React.useState(0)
  const [asked, setAsked] = React.useState<{ row: string; column: string } | null>(null)

  const read = rows.map((row) => columns.map((column) => readCell(cells[row.id]?.[column.id], corrections[row.id]?.[column.id], running)))
  const states = read.map((line) => line.map((cell) => cell.state))
  const statesOf = (column: number) => states.map((line) => line[column]!)
  const count = tally(states.flat())
  const place = { row: Math.max(0, Math.min(active.row, rows.length - 1)), column: Math.max(0, Math.min(active.column, columns.length - 1)) }
  const cell = read[place.row]?.[place.column]
  const pending = count.working + count.waiting
  const open = count.unsure + count.missing + count.unchecked
  const weakColumns = weakest(columns.map((_, index) => statesOf(index)))
  const weakRows = weakest(states)

  const cellAt = ({ row, column }: CellPlace) => grid.current?.querySelector<HTMLElement>(`[data-place="${row}-${column}"]`)
  const select = (to: CellPlace) => {
    setActive(to)
    setOpened(true)
  }
  const go = (to: CellPlace) => {
    select(to)
    setMoves((all) => all + 1)
  }

  // On a phone the column has to show first, so focus moves after rendering.
  React.useLayoutEffect(() => {
    if (moves > 0) cellAt(place)?.focus()
  }, [moves])
  // The panel covers the bottom on a phone. This brings the cell back above it.
  React.useEffect(() => {
    if (opened) cellAt(place)?.scrollIntoView?.({ block: "nearest", inline: "nearest" })
  }, [opened, place.row, place.column])

  const closePanel = () => {
    setOpened(false)
    setMoves((all) => all + 1)
  }

  const holdFocus = () => panel.current?.focus({ preventScroll: true })

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.altKey || event.shiftKey) return
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault()
      setOpened(true)
      holdFocus()
      return
    }
    const to = moveTo(event.key, event.ctrlKey || event.metaKey, place, rows.length, columns.length)
    if (!to) return
    event.preventDefault()
    go(to)
  }

  const correct = (row: string, column: string, correction: CellCorrection | null) => {
    const line = { ...corrections[row] }
    if (correction) line[column] = correction
    else delete line[column]
    setAsked(null)
    onCorrectionsChange?.({ ...corrections, [row]: line })
  }

  // Only the cell the person asked for is read out. The whole table would never stop talking.
  const answer = asked && read[rows.findIndex((row) => row.id === asked.row)]?.[columns.findIndex((column) => column.id === asked.column)]
  const spoken = answer
    ? answer.state === "working"
      ? "The agent looks again."
      : isPending(answer.state)
        ? ""
        : `New answer: ${answer.value ? `${answer.value}, ` : ""}${stateNames[answer.state].toLowerCase()}.`
    : !running && count.total > 0
      ? `The agent has stopped. ${open} of ${count.total} cells need a look.`
      : ""

  const next = nextToCheck(states, opened ? place : null)
  const names = (found: { index: number }[], all: { label: string }[]) => {
    const labels = found.map(({ index }) => all[index]!.label)
    return labels.length > 2 ? `${labels.length} ${all === rows ? "rows" : "columns"}` : labels.join(" and ")
  }
  const firstOpen = (lines: CellPlace[]) => lines.find(({ row, column }) => needsLook(states[row]![column]!)) ?? lines[0]!
  const weak = [
    weakColumns[0] && {
      name: "Weakest column",
      label: names(weakColumns, columns),
      ...weakColumns[0],
      to: firstOpen(rows.map((_, row) => ({ row, column: weakColumns[0]!.index }))),
    },
    weakRows[0] && {
      name: "Weakest row",
      label: names(weakRows, rows),
      ...weakRows[0],
      to: firstOpen(columns.map((_, column) => ({ row: weakRows[0]!.index, column }))),
    },
  ].filter((item) => item !== undefined)

  const isWeakColumn = (index: number) => weakColumns.some((line) => line.index === index)
  const isWeakRow = (index: number) => weakRows.some((line) => line.index === index)
  const solidOf = (line: CellState[]) => `${line.filter(isSolid).length}/${line.length}`

  return (
    <section
      aria-labelledby={`${id}-title`}
      data-slot="live-table"
      data-running={running || undefined}
      className={cn("@container relative rounded-2xl border bg-card text-sm text-card-foreground shadow-xs", className)}
      {...props}
    >
      <header className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4.5 pt-3.5 pb-3">
        <div className="min-w-0 flex-1 basis-40">
          <h3 id={`${id}-title`} className="text-base/6 font-semibold tracking-tight">
            {title}
          </h3>
          <p className="text-[0.8125rem]/5 text-muted-foreground tabular-nums">
            {pending > 0 ? (
              `${count.total - pending} of ${count.total} cells done`
            ) : (
              <>
                {count.backed + count.yours} of {count.total} cells backed
                {open > 0 && <span className="font-medium text-attention">, {open} to check</span>}
              </>
            )}
          </p>
        </div>
        {next && (
          <button type="button" onClick={() => go(next)} className={quiet}>
            Next to check
          </button>
        )}
      </header>

      {/* Explains the marks, counts them, and finds them in the table. */}
      <div role="group" aria-label="Highlight" className="flex flex-wrap gap-1.5 px-4.5 pb-3.5">
        {(Object.keys(stateNames) as CellState[])
          .filter((state) => count[state] > 0 || only === state)
          .map((state) => (
            <button
              key={state}
              type="button"
              aria-label={`${stateNames[state]}, ${count[state]}`}
              aria-pressed={only === state}
              onClick={() => setOnly(only === state ? null : state)}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-lg px-2 text-xs transition-colors hover:bg-muted motion-reduce:transition-none",
                focus,
                only === state ? "bg-muted font-medium inset-ring inset-ring-foreground/40" : "text-muted-foreground inset-ring inset-ring-border"
              )}
            >
              <span aria-hidden className={cn("h-1.5 w-3 rounded-[2px]", marks[state])} />
              {stateNames[state]}
              <span className="font-medium text-foreground tabular-nums">{count[state]}</span>
            </button>
          ))}
      </div>

      {/* On a phone the table shows one question at a time. */}
      {columns.length > 0 && (
        <div className="flex items-center gap-1 border-t px-2 py-2 @xl:hidden">
          <button type="button" aria-label="Previous column" disabled={place.column === 0} onClick={() => setActive({ ...place, column: place.column - 1 })} className={iconButton}>
            <ChevronLeft />
          </button>
          <div aria-live="polite" className="min-w-0 flex-1 text-center">
            <div className="truncate font-medium">{columns[place.column]!.label}</div>
            <div className={cn("text-xs/4.5 tabular-nums", isWeakColumn(place.column) ? "font-medium text-attention" : "text-muted-foreground")}>
              {isWeakColumn(place.column) && "Weakest, "}
              {solidOf(statesOf(place.column))} backed
            </div>
            <Strip states={statesOf(place.column)} className="mx-auto mt-1 max-w-44" />
          </div>
          <button
            type="button"
            aria-label="Next column"
            disabled={place.column === columns.length - 1}
            onClick={() => setActive({ ...place, column: place.column + 1 })}
            className={iconButton}
          >
            <ChevronRight />
          </button>
        </div>
      )}

      <div className="border-t @xl:max-h-[46rem] @xl:scroll-pt-18 @xl:scroll-pl-48 @xl:overflow-auto">
        <table
          ref={grid}
          role="grid"
          aria-labelledby={`${id}-title`}
          aria-describedby={`${id}-strength`}
          aria-rowcount={rows.length + 1}
          aria-colcount={columns.length + 1}
          onKeyDown={onKeyDown}
          className="w-full table-fixed border-separate border-spacing-0 text-left"
        >
          <thead className="@max-xl:sr-only">
            <tr aria-rowindex={1}>
              <th scope="col" aria-colindex={1} className="sticky top-0 left-0 z-30 w-48 border-r border-b bg-card px-4.5 py-2.5 align-bottom text-xs font-medium text-muted-foreground">
                {rowsLabel}
              </th>
              {columns.map((column, index) => (
                <th
                  key={column.id}
                  scope="col"
                  aria-colindex={index + 2}
                  aria-label={column.label}
                  title={column.question}
                  className="sticky top-0 z-20 w-36 border-b bg-card px-3 py-2.5 align-bottom font-medium"
                >
                  <span className="flex items-end justify-between gap-2">
                    <span className="min-w-0 text-[0.8125rem]/4.5 text-balance">{column.label}</span>
                    <span className={cn("text-xs/4.5 tabular-nums", isWeakColumn(index) ? "text-attention" : "font-normal text-muted-foreground")}>{solidOf(statesOf(index))}</span>
                  </span>
                  <Strip states={statesOf(index)} className="mt-1.5" />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={row.id} aria-rowindex={rowIndex + 2} className="group">
                <th
                  scope="row"
                  aria-colindex={1}
                  aria-label={row.label}
                  className="sticky left-0 z-10 border-b bg-card px-4.5 py-2 align-middle font-normal group-last:border-b-0 @xl:border-r"
                >
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0 leading-5 font-medium wrap-anywhere">{row.label}</span>
                    <span className={cn("text-xs tabular-nums", isWeakRow(rowIndex) ? "font-medium text-attention" : "text-muted-foreground")}>{solidOf(states[rowIndex]!)}</span>
                  </span>
                  {row.detail && <span className="block truncate text-xs/4.5 text-muted-foreground">{row.detail}</span>}
                  <Strip states={states[rowIndex]!} className="mt-1" />
                </th>
                {columns.map((column, columnIndex) => {
                  const item = read[rowIndex]![columnIndex]!
                  const current = place.row === rowIndex && place.column === columnIndex
                  const selected = opened && current
                  return (
                    <td
                      key={column.id}
                      role="gridcell"
                      aria-colindex={columnIndex + 2}
                      aria-selected={selected}
                      data-place={`${rowIndex}-${columnIndex}`}
                      data-state={item.state}
                      tabIndex={current ? 0 : -1}
                      onFocus={() => setActive({ row: rowIndex, column: columnIndex })}
                      onClick={() => select({ row: rowIndex, column: columnIndex })}
                      className={cn(
                        "relative h-15 cursor-default border-b px-3 py-2 align-middle outline-none transition-[background-color,opacity] duration-200 group-last:border-b-0 hover:bg-muted motion-reduce:transition-none @max-xl:scroll-mb-80",
                        columnIndex < columns.length - 1 && "@xl:border-r",
                        columnIndex !== place.column && "@max-xl:hidden",
                        item.state === "unsure" && "bg-attention-soft hover:bg-attention-soft",
                        // The ring is inside the cell, so the scroll area never cuts it off.
                        selected && "after:pointer-events-none after:absolute after:inset-0 after:rounded-[5px] after:border-2 after:border-foreground",
                        "focus-visible:after:pointer-events-none focus-visible:after:absolute focus-visible:after:inset-0 focus-visible:after:rounded-[5px] focus-visible:after:border-2 focus-visible:after:border-ring"
                      )}
                    >
                      {item.state === "missing" && <span aria-hidden className={cn(stripes, "pointer-events-none absolute inset-0 text-foreground/6")} />}
                      <span className={cn("relative block transition-opacity duration-200 motion-reduce:transition-none", only && only !== item.state && "opacity-20")}>
                        <CellText cell={item} />
                        {item.state === "backed" && <span className="sr-only">, {stateNames.backed.toLowerCase()}</span>}
                      </span>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {weak.length > 0 && (
        <div className="flex flex-wrap gap-x-6 gap-y-1 border-t px-4.5 py-2.5 text-[0.8125rem]/5">
          {weak.map((line) => (
            <button key={line.name} type="button" onClick={() => go(line.to)} className={cn("group/weak rounded-md text-left", focus)}>
              <span className="text-muted-foreground">{line.name}: </span>
              <span className="font-medium underline decoration-foreground/25 underline-offset-3 group-hover/weak:decoration-foreground">{line.label}</span>
              <span className="text-attention tabular-nums">
                , {line.solid} of {line.total} backed
              </span>
            </button>
          ))}
        </div>
      )}

      <div
        ref={panel}
        role="region"
        aria-label="Selected cell"
        tabIndex={-1}
        data-slot="live-table-detail"
        onKeyDown={(event) => {
          if (event.key !== "Escape") return
          event.stopPropagation()
          setMoves((all) => all + 1)
        }}
        className={cn(
          "relative rounded-b-2xl border-t bg-card px-4.5 py-4 text-[0.8125rem]/5 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
          "@max-xl:sticky @max-xl:bottom-0 @max-xl:z-40 @max-xl:max-h-[60dvh] @max-xl:overflow-auto @max-xl:rounded-2xl @max-xl:border @max-xl:shadow-lift",
          opened ? "@xl:min-h-44" : "@max-xl:hidden"
        )}
      >
        {opened && cell ? (
          <>
            <button type="button" aria-label="Close" onClick={closePanel} className={cn(iconButton, "absolute top-2 right-2 @xl:hidden")}>
              <X />
            </button>
            <Detail
              // Another cell starts fresh, so half a correction never lands in the wrong place.
              key={`${rows[place.row]!.id} ${columns[place.column]!.id}`}
              row={rows[place.row]!}
              column={columns[place.column]!}
              cell={cell}
              holdFocus={holdFocus}
              onCorrect={onCorrectionsChange && ((correction) => correct(rows[place.row]!.id, columns[place.column]!.id, correction))}
              onAskAgain={
                onAskAgain &&
                (async (hint) => {
                  const [row, column] = [rows[place.row]!.id, columns[place.column]!.id]
                  await onAskAgain(row, column, hint)
                  setAsked({ row, column })
                })
              }
            />
          </>
        ) : (
          <p className="text-muted-foreground">Select a cell to see where it comes from.</p>
        )}
      </div>

      <div id={`${id}-strength`} className="sr-only">
        Backed by a source or by you: {columns.map((column, index) => `${column.label} ${solidOf(statesOf(index)).replace("/", " of ")}`).join(", ")}.
      </div>
      <div role="status" className="sr-only">
        {spoken}
      </div>
    </section>
  )
}
