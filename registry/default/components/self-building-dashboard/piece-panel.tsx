"use client"

import * as React from "react"
import { Check, ChevronRight, Pin, SlidersHorizontal, Table2, Trash2, X } from "lucide-react"

import { fieldOf, filterInWords, formatOf, measureInWords, queryInWords, write, type Dataset, type DateStep, type Filter, type Group, type Measure, type Query } from "@/registry/default/lib/self-building-dashboard/data"
import { CellText, keyOfGroup, NotChecked, NoteText, rangeName, sortRows } from "@/registry/default/components/self-building-dashboard/piece-views"
import { readPiece, type Check as CheckMark, type Outcome, type Piece, type Placed, type Standing, type View } from "@/registry/default/lib/self-building-dashboard/pieces"
import { cn } from "@/lib/utils"

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
export const button = cn("inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 text-[0.8125rem] font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:stroke-[1.75]", focusRing)
export const outlined = cn(button, "border bg-background hover:bg-muted")
export const solid = cn(button, "bg-primary text-primary-foreground hover:bg-primary/85")
const field = cn("h-9 w-full min-w-0 rounded-lg border bg-background px-2 text-[0.8125rem] max-md:text-base", focusRing)

export type PanelProps = {
  piece: Placed
  outcome: Outcome
  standing: Standing
  check?: CheckMark
  datasets: Dataset[]
  only: Filter | null
  locale: string
  /** What was clicked: a bar, a cell, a week, "?" for the mark, or null for the whole piece. */
  picked: string | null
  building: boolean
  /** Goes through everything that needs a person. */
  walk?: { at: number; of: number; onNext: () => void }
  onChange: (piece: Piece) => void
  onCheck: (checked: boolean) => void
  onOnly: (filter: Filter) => void
  onPin: () => void
  onRemove: () => void
  onWish: (use: boolean) => void
  onClose: () => void
  /** The card got bigger or smaller. */
  onResize: () => void
}

const icon = cn("grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground aria-pressed:bg-muted aria-pressed:text-foreground pointer-coarse:size-10 [&_svg]:size-4 [&_svg]:stroke-[1.75]", focusRing)

/** The card that floats next to what was clicked. It starts small. The rows and the recipe are one click further. */
export function PieceCard(props: PanelProps) {
  const { piece, outcome, standing, check, locale, picked, onClose, onResize } = props
  const root = React.useRef<HTMLDivElement>(null)
  const [side, setSide] = React.useState<"rows" | "recipe" | null>(null)
  React.useEffect(() => root.current?.focus({ preventScroll: true }), [piece.id, picked])
  React.useLayoutEffect(onResize, [side])
  const { dataset, result } = outcome
  const part = result && picked !== null ? partOf(outcome, piece, picked, locale) : null
  const format = dataset && piece.query ? formatOf(dataset, piece.query.measure) : {}
  const [name, setName] = React.useState(piece.title)
  React.useEffect(() => setName(piece.title), [piece.title, piece.id])
  const rename = () => (name.trim() && name.trim() !== piece.title ? props.onChange({ ...content(piece), title: name.trim() }) : setName(piece.title))
  const used = result ? (part ? part.rows.filter((row) => result.rows.includes(row)) : result.rows) : []
  const number = result && dataset && piece.view !== "table" ? write(part ? part.value : result.value, format, locale) : piece.said ? (typeof piece.said.value === "number" ? write(piece.said.value, piece.said.format ?? {}, locale) : piece.said.value) : null
  const hasRecipe = Boolean((piece.query && dataset) || (outcome.values && Object.keys(outcome.values).length > 0))
  const open = (next: "rows" | "recipe") => setSide(side === next ? null : next)

  return (
    <div
      ref={root}
      tabIndex={-1}
      role="dialog"
      data-more={side === null ? undefined : side}
      aria-label={`Behind “${piece.title}”`}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return
        event.stopPropagation()
        onClose()
      }}
      className="flex max-h-full min-h-0 flex-col text-sm outline-none"
    >
      <div className="flex items-center gap-1 pt-2 pr-2 pl-4">
        {side === "recipe" ? (
          <input aria-label="Title" value={name} disabled={props.building} onChange={(event) => setName(event.target.value)} onBlur={rename} onKeyDown={(event) => event.key === "Enter" && rename()} className={cn("-ml-2 h-8 min-w-0 flex-1 rounded-lg bg-muted px-2 text-[0.8125rem] font-medium max-md:text-base", focusRing)} />
        ) : (
          <span className="min-w-0 flex-1 truncate text-[0.8125rem] text-muted-foreground">{part?.label ?? piece.title}</span>
        )}
        {props.walk && props.walk.of > 1 && (
          <button type="button" aria-label={`Next, ${props.walk.at} of ${props.walk.of}`} onClick={props.walk.onNext} className={cn("flex h-8 shrink-0 items-center gap-0.5 rounded-lg px-2 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground", focusRing)}>
            {props.walk.at}/{props.walk.of} <ChevronRight aria-hidden className="size-3.5" />
          </button>
        )}
        <button type="button" aria-label="Close" onClick={onClose} className={icon}>
          <X aria-hidden />
        </button>
      </div>

      <div className="min-h-0 overflow-y-auto overscroll-contain px-4 pb-1">
        {number !== null && <div className="truncate text-3xl/9 font-semibold tracking-tight [font-variant-numeric:proportional-nums]">{number}</div>}
        {piece.view === "note" && side === null && (
          <p className="text-pretty">
            <NoteText text={piece.text ?? ""} values={outcome.values} locale={locale} />
          </p>
        )}
        {piece.wish && (
          <div className="mt-2 border-t pt-2.5">
            <h3 className="flex items-center gap-2 font-medium">
              <span aria-hidden className="size-2 rounded-full bg-attention" />
              {"remove" in piece.wish ? "Agent would remove it" : "Agent suggests"}
            </h3>
            {"piece" in piece.wish && <WishDiff before={piece} after={piece.wish.piece} datasets={props.datasets} />}
          </div>
        )}
        {outcome.doubts.length > 0 && (
          <ul className="mt-2 space-y-1.5 border-t pt-2.5">
            {outcome.doubts.map((doubt) => (
              <li key={doubt.text} className="flex gap-2 text-[0.8125rem]/5">
                {standing === "checked" ? <Check aria-label="Checked" className="mt-0.5 size-4 shrink-0 stroke-[1.75] text-muted-foreground" /> : <NotChecked why="" className="mt-0.5" />}
                <span className="min-w-0">{doubt.text}</span>
              </li>
            ))}
          </ul>
        )}
        {standing === "checked" && (
          <p title="It counts for these exact numbers. If one changes, the check is gone." className="mt-1.5 text-xs text-muted-foreground">
            Checked by {check?.by ?? "you"}
          </p>
        )}
        {side === "recipe" && piece.query && dataset && <Recipe {...props} query={piece.query} dataset={dataset} />}
        {side === "recipe" && piece.view === "note" && outcome.values && (
          <dl className="mt-3 divide-y border-t">
            {Object.entries(outcome.values).map(([key, value]) => (
              <div key={key} className="flex items-baseline gap-4 py-2">
                <dt className="mr-auto min-w-0">{queryInWords(value.dataset, value.query)}</dt>
                <dd className="font-medium">{write(value.result.value, formatOf(value.dataset, value.query.measure), locale)}</dd>
              </div>
            ))}
          </dl>
        )}
        {side === "rows" && result && dataset && <Rows key={`${piece.id}/${picked}`} {...props} dataset={dataset} used={used} filtered={part !== null} />}
      </div>

      <div className={cn("flex items-center gap-1.5 p-2 pl-4", piece.wish && "flex-wrap")}>
        {piece.wish ? (
          <>
            <button type="button" className={cn(solid, "h-8")} onClick={() => props.onWish(true)}>
              {"remove" in piece.wish ? "Remove" : "Use it"}
            </button>
            <button type="button" className={cn(outlined, "h-8")} onClick={() => props.onWish(false)}>
              Keep mine
            </button>
          </>
        ) : part?.filter ? (
          <button type="button" className={cn(outlined, "h-8 min-w-0 shrink shadow-xs")} onClick={() => props.onOnly(part.filter!)}>
            <span className="truncate">Only {String(part.filter.value)}</span>
          </button>
        ) : standing === "unchecked" && outcome.seen !== "" ? (
          <button type="button" className={cn(outlined, "h-8 shadow-xs")} onClick={() => props.onCheck(true)}>
            I checked it
          </button>
        ) : standing === "checked" ? (
          <button type="button" className={cn(outlined, "h-8 shadow-xs")} onClick={() => props.onCheck(false)}>
            Undo check
          </button>
        ) : null}
        <span className="ml-auto flex shrink-0">
          {result && dataset && (
            <button type="button" aria-pressed={side === "rows"} aria-label={`${used.length.toLocaleString(locale)} ${used.length === 1 ? dataset.one : dataset.many} behind it`} title={`${used.length.toLocaleString(locale)} ${used.length === 1 ? dataset.one : dataset.many}`} onClick={() => open("rows")} className={icon}>
              <Table2 aria-hidden />
            </button>
          )}
          {hasRecipe && (
            <button type="button" aria-pressed={side === "recipe"} aria-label="How it is made" title="How it is made" onClick={() => open("recipe")} className={icon}>
              <SlidersHorizontal aria-hidden />
            </button>
          )}
          <button type="button" aria-pressed={piece.pin !== undefined} aria-label={piece.pin ? "Unpin" : "Pin"} title={piece.pin ? "Unpin" : "Pin"} onClick={props.onPin} className={cn(icon, "aria-pressed:bg-transparent")}>
            <Pin aria-hidden className={cn(piece.pin && "fill-current")} />
          </button>
          <button type="button" aria-label="Remove piece" title="Remove" onClick={props.onRemove} className={icon}>
            <Trash2 aria-hidden />
          </button>
        </span>
      </div>
    </div>
  )
}

const content = ({ pin: _pin, wish: _wish, ...piece }: Placed): Piece => piece

/** The rows behind one bar, one week or one cell. */
function partOf(outcome: Outcome, piece: Piece, picked: string, locale: string) {
  const { dataset, result } = outcome
  const by = piece.query?.by
  if (!dataset || !result || !by) return null
  const isDate = fieldOf(dataset, by.field)?.type === "date"
  const cell = piece.view === "grid" ? result.groups.flatMap((group) => result.across.map((column) => ({ group, column, key: `${keyOfGroup(group)}|${keyOfGroup(column)}` }))).find(({ key }) => key === picked) : undefined
  if (cell) {
    const { value, rows } = result.cells.get(`${cell.group.key}|${cell.column.key}`)!
    return { label: `${cell.group.label}, ${cell.column.label}`, value, rows, filter: cell.group.key === null || isDate ? null : ({ field: by.field, op: "is", value: cell.group.key } as Filter) }
  }
  const group = result.groups.find((other) => keyOfGroup(other) === picked)
  if (!group) return null
  const filter: Filter | null = group.key === null || group.rest || isDate ? null : { field: by.field, op: "is", value: group.key }
  return { label: `${rangeName(piece, group.label)[0]!.toLocaleUpperCase(locale)}${rangeName(piece, group.label).slice(1)}`, value: group.value, rows: group.rows, filter }
}

function WishDiff({ before, after, datasets }: { before: Piece; after: Piece; datasets: Dataset[] }) {
  const words = (piece: Piece) => {
    const dataset = datasets.find(({ id }) => id === piece.query?.data)
    return dataset && piece.query ? queryInWords(dataset, piece.query) : piece.said ? `Its own number, ${piece.said.value}` : (piece.text ?? piece.title)
  }
  const lines = [
    [before.title, after.title],
    [words(before), words(after)],
    [viewNames[before.view], viewNames[after.view]],
    [before.unsure ?? "No assumption", after.unsure ?? "No assumption"],
  ].filter(([a, b]) => a !== b)
  return (
    <dl className="mt-2 space-y-2">
      {lines.length === 0 && <dd className="text-muted-foreground">Only its size or its settings would change.</dd>}
      {lines.map(([a, b]) => (
        <div key={a}>
          <dt className="text-muted-foreground line-through decoration-foreground/40">{a}</dt>
          <dd>{b}</dd>
        </div>
      ))}
    </dl>
  )
}

// ---- The recipe, which a person can change ----

const viewNames: Record<View, string> = { number: "Number", line: "Line", bars: "Bars", grid: "Grid", table: "Rows", note: "Note" }
const steps: Record<DateStep, string> = { day: "Day", week: "Week", month: "Month", weekday: "Day of the week" }

function Recipe({ piece, query, dataset, datasets, building, onChange }: PanelProps & { query: Query; dataset: Dataset }) {
  const id = React.useId()
  const [problem, setProblem] = React.useState<string | null>(null)
  // The same check as for the agent, so a person can't build something that doesn't exist either.
  const change = (next: Piece) => {
    const read = readPiece(next, datasets)
    if ("problem" in read) return setProblem(read.problem)
    setProblem(null)
    onChange(read.piece)
  }
  const set = (part: Partial<Query>) => change({ ...content(piece), query: { ...query, ...part } })
  const numbers = dataset.fields.filter((entry) => entry.type === "number")
  const measures: Measure[] = [{ how: "count" }, ...numbers.flatMap((entry) => (["sum", "average", "highest", "lowest"] as const).map((how) => ({ how, field: entry.id })))]
  // The agent can use a calculation that isn't in the list, such as a share.
  if (!measures.some((entry) => JSON.stringify(entry) === JSON.stringify(query.measure))) measures.unshift(query.measure)
  const groups: Group[] = dataset.fields.flatMap((entry) => (entry.type === "date" ? (["day", "week", "month", "weekday"] as const).map((step) => ({ field: entry.id, step })) : entry.type === "text" ? [{ field: entry.id }] : []))
  const nameOf = (group: Group) => {
    const { label } = fieldOf(dataset, group.field)!
    return group.step ? steps[group.step] : label[0]!.toUpperCase() + label.slice(1)
  }
  const date = dataset.fields.find((entry) => entry.type === "date")
  const days = [...new Set([7, 30, 90, 365, ...(query.period ? [query.period.days] : [])])].sort((a, b) => a - b)

  const changeView = (view: View) => {
    const isDay = query.by && fieldOf(dataset, query.by.field)?.type === "date" && query.by.step !== "weekday"
    const by = view === "line" ? (isDay ? query.by : date && { field: date.id, step: "week" as const }) : (view === "bars" || view === "grid") && !query.by ? groups.find((group) => !group.step) ?? groups[0] : query.by
    const across = view === "grid" ? (query.across ?? groups.find((group) => group.field !== by?.field)) : undefined
    change({ ...content(piece), view, size: piece.pin ?? piece.size, query: { ...query, by, across } })
  }

  const row = "grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-2"
  return (
    <section aria-label="How it is made" className="mt-2">
      <fieldset disabled={building} className="mt-3 space-y-2 disabled:opacity-60">
        <div className={row}>
          <label htmlFor={`${id}-view`} className="text-muted-foreground">
            Show as
          </label>
          <select id={`${id}-view`} value={piece.view} onChange={(event) => changeView(event.target.value as View)} className={field}>
            {(["number", "line", "bars", "grid", "table"] as const).map((view) => (
              <option key={view} value={view}>
                {viewNames[view]}
              </option>
            ))}
          </select>
        </div>
        {piece.view !== "table" && (
          <div className={row}>
            <label htmlFor={`${id}-measure`} className="text-muted-foreground">
              Calculate
            </label>
            <select id={`${id}-measure`} value={JSON.stringify(query.measure)} onChange={(event) => set({ measure: JSON.parse(event.target.value) as Measure })} className={field}>
              {measures.map((entry) => (
                <option key={JSON.stringify(entry)} value={JSON.stringify(entry)}>
                  {measureInWords(dataset, entry)}
                </option>
              ))}
            </select>
          </div>
        )}
        {(["by", "across"] as const)
          .filter((side) => (side === "by" ? piece.view !== "table" && piece.view !== "number" : piece.view === "grid"))
          .map((side) => (
            <div key={side} className={row}>
              <label htmlFor={`${id}-${side}`} className="text-muted-foreground">
                {side === "by" ? "For each" : "And each"}
              </label>
              <select id={`${id}-${side}`} value={JSON.stringify(query[side])} onChange={(event) => set({ [side]: JSON.parse(event.target.value) })} className={field}>
                {groups
                  .filter((group) => piece.view !== "line" || (group.step !== undefined && group.step !== "weekday"))
                  .map((group) => (
                    <option key={JSON.stringify(group)} value={JSON.stringify(group)}>
                      {nameOf(group)}
                    </option>
                  ))}
              </select>
            </div>
          ))}
        {date && (
          <div className={row}>
            <label htmlFor={`${id}-period`} className="text-muted-foreground">
              Period
            </label>
            <select id={`${id}-period`} value={query.period?.days ?? ""} onChange={(event) => set({ period: event.target.value ? { field: query.period?.field ?? date.id, days: Number(event.target.value) } : undefined })} className={field}>
              {days.map((entry) => (
                <option key={entry} value={entry}>
                  Last {entry} days
                </option>
              ))}
              <option value="">Everything</option>
            </select>
          </div>
        )}
        {query.where && query.where.length > 0 && (
          <div className={cn(row, "items-start")}>
            <span className="py-2 text-muted-foreground">Only where</span>
            <ul className="space-y-1">
              {query.where.map((filter, index) => (
                <li key={index} className="flex min-h-9 items-center gap-1 rounded-lg bg-muted pl-2.5">
                  <span className="mr-auto min-w-0 py-1">{filterInWords(dataset, filter)}</span>
                  <button type="button" aria-label={`Remove the filter: ${filterInWords(dataset, filter)}`} onClick={() => set({ where: query.where!.filter((_, other) => other !== index) })} className={cn("grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:text-foreground", focusRing)}>
                    <X aria-hidden className="size-4 stroke-[1.75]" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </fieldset>
      {problem && (
        <p role="alert" className="mt-2 text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden">
          {problem}
        </p>
      )}
    </section>
  )
}

// ---- The rows behind a number ----

const limit = 25

function Rows({ piece, outcome, dataset, used, filtered, locale }: PanelProps & { dataset: Dataset; used: number[]; filtered: boolean }) {
  const left = [...new Set(filtered ? [] : outcome.result!.gaps.filter((gap) => gap.why !== "group").flatMap((gap) => gap.rows))]
  const [tab, setTab] = React.useState<"used" | "left">("used")
  const [all, setAll] = React.useState(false)
  const query = piece.query!
  // The fields that matter for this number come first.
  const measured = query.measure.how === "count" ? [] : query.measure.how === "share" ? query.measure.where.map((filter) => filter.field) : query.measure.how === "ratio" ? [query.measure.field, query.measure.per] : [query.measure.field]
  const date = dataset.fields.find((entry) => entry.type === "date")?.id
  const needed = [...new Set([...(date ? [date] : []), ...(piece.view === "table" ? (piece.columns ?? []) : [...(query.by ? [query.by.field] : []), ...(query.across ? [query.across.field] : []), ...measured, ...(query.where ?? []).map((filter) => filter.field)])])]
  const columns = [...new Set([...needed, ...dataset.fields.map((entry) => entry.id)])].slice(0, Math.min(4, Math.max(3, needed.length)))
  const rows = React.useMemo(() => sortRows(dataset, tab === "used" ? used : left, piece.sort ?? (date ? { field: date, down: true } : undefined)), [dataset, tab, used.join(), left.join(), piece.sort, date])
  const shown = all ? rows.slice(0, 500) : rows.slice(0, limit)
  const isNumber = (id: string) => fieldOf(dataset, id)?.type === "number"
  const tabs = [
    { id: "used" as const, label: `${used.length.toLocaleString(locale)} ${used.length === 1 ? dataset.one : dataset.many} counted` },
    ...(left.length > 0 ? [{ id: "left" as const, label: `${left.length.toLocaleString(locale)} not counted` }] : []),
  ]
  return (
    <section className="mt-2">
      <div className="flex gap-1" role="group" aria-label="Rows">
        {tabs.map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)} className={cn("h-8 rounded-lg px-2.5 text-[0.8125rem] font-medium text-muted-foreground transition-colors first:-ml-2.5 hover:text-foreground aria-pressed:text-foreground", tabs.length > 1 && "first:ml-0 aria-pressed:bg-muted", id === "left" && "before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden", focusRing)}>
            {label}
          </button>
        ))}
      </div>
      <table className="mt-1 w-full table-fixed text-left text-[0.8125rem]">
        <thead>
          <tr className="text-xs text-muted-foreground">
            {columns.map((id) => (
              <th key={id} scope="col" className={cn("truncate py-1.5 pr-3 font-normal first-letter:uppercase last:pr-0", isNumber(id) && "text-right")}>
                {fieldOf(dataset, id)?.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((index) => (
            <tr key={index} className="border-t">
              {columns.map((id) => (
                <td key={id} className={cn("truncate py-1.5 pr-3 last:pr-0", isNumber(id) && "text-right")}>
                  <CellText dataset={dataset} row={dataset.rows[index]!} field={id} locale={locale} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!all && rows.length > limit && (
        <button type="button" className={cn(outlined, "mt-3")} onClick={() => setAll(true)}>
          Show {Math.min(500, rows.length) - limit} more
        </button>
      )}
      {all && rows.length > 500 && <p className="mt-3 text-muted-foreground">Showing the first 500.</p>}
    </section>
  )
}

