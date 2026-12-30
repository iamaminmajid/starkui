"use client"

import * as React from "react"
import { Check, Pin, PinOff, Trash2, X } from "lucide-react"

import { fieldOf, filterInWords, formatOf, measureInWords, queryInWords, write, type Dataset, type DateStep, type Filter, type Group, type Measure, type Query } from "@/registry/pro/self-building-dashboard/data"
import { CellText, keyOfGroup, NoteText, rangeName, sortRows } from "@/registry/pro/self-building-dashboard/piece-views"
import { readPiece, type Check as CheckMark, type Outcome, type Piece, type Placed, type Standing, type View } from "@/registry/pro/self-building-dashboard/pieces"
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
  picked: string | null
  building: boolean
  onPick: (key: string | null) => void
  onChange: (piece: Piece) => void
  onCheck: (checked: boolean) => void
  onOnly: (filter: Filter) => void
  onPin: () => void
  onRemove: () => void
  onWish: (use: boolean) => void
  onClose: () => void
}

export function PiecePanel(props: PanelProps) {
  const { piece, outcome, standing, check, only, locale, picked, onClose } = props
  const root = React.useRef<HTMLElement>(null)
  React.useEffect(() => root.current?.focus({ preventScroll: true }), [piece.id])
  const { dataset, result } = outcome
  const part = result && picked !== null ? partOf(outcome, piece, picked, locale) : null
  const format = dataset && piece.query ? formatOf(dataset, piece.query.measure) : {}
  const [name, setName] = React.useState(piece.title)
  React.useEffect(() => setName(piece.title), [piece.title, piece.id])
  const rename = () => (name.trim() && name.trim() !== piece.title ? props.onChange({ ...content(piece), title: name.trim() }) : setName(piece.title))

  return (
    <aside
      ref={root}
      tabIndex={-1}
      role="dialog"
      aria-label={`Behind “${piece.title}”`}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return
        event.stopPropagation()
        onClose()
      }}
      className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border bg-card text-sm shadow-lift outline-none"
    >
      <div className="flex items-center gap-1 border-b py-2 pr-2 pl-3">
        <input
          aria-label="Title"
          value={name}
          disabled={props.building}
          onChange={(event) => setName(event.target.value)}
          onBlur={rename}
          onKeyDown={(event) => event.key === "Enter" && rename()}
          className={cn("h-9 min-w-0 flex-1 rounded-lg bg-transparent px-2 font-semibold hover:bg-muted max-md:text-base", focusRing)}
        />
        <button type="button" aria-label="Close" onClick={onClose} className={cn(button, "w-9 px-0 text-muted-foreground hover:bg-muted hover:text-foreground")}>
          <X aria-hidden />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5">
        {piece.wish && (
          <section className="mt-4 rounded-xl border border-attention/40 p-3">
            <h3 className="font-medium">{"remove" in piece.wish ? "The agent wants to take this away" : "The agent wants to change this"}</h3>
            {"piece" in piece.wish && <WishDiff before={piece} after={piece.wish.piece} datasets={props.datasets} />}
            <div className="mt-3 flex gap-2">
              <button type="button" className={solid} onClick={() => props.onWish(true)}>
                {"remove" in piece.wish ? "Take it away" : "Use the change"}
              </button>
              <button type="button" className={outlined} onClick={() => props.onWish(false)}>
                Keep mine
              </button>
            </div>
          </section>
        )}

        {result && dataset && piece.view !== "table" && (
          <div className="mt-5">
            <div className="text-xs text-muted-foreground">{part ? part.label : piece.query?.by && piece.view !== "number" ? "All together" : "Result"}</div>
            <div className="text-3xl/10 font-semibold tracking-tight [font-variant-numeric:proportional-nums]">{write(part ? part.value : result.value, format, locale)}</div>
          </div>
        )}
        {piece.view === "note" && (
          <p className="mt-5 text-base/7 text-pretty">
            <NoteText text={piece.text ?? ""} values={outcome.values} locale={locale} />
          </p>
        )}

        {part && (
          <div className="mt-2 flex flex-wrap gap-2">
            {part.filter && (
              <button type="button" className={outlined} onClick={() => props.onOnly(part.filter!)}>
                Show only {String(part.filter.value)} everywhere
              </button>
            )}
            <button type="button" className={cn(button, "text-muted-foreground hover:bg-muted hover:text-foreground")} onClick={() => props.onPick(null)}>
              Show all
            </button>
          </div>
        )}

        <section className="mt-5">
          {standing === "calculated" ? (
            <p className="text-muted-foreground">Calculated here from your data. Whether it answers your question is yours to judge.</p>
          ) : (
            <>
              <h3 className={cn("font-medium", standing === "unchecked" && "text-attention")}>{standing === "checked" ? `Checked by ${check?.by ?? "you"}` : "Nobody checked this"}</h3>
              <ul className="mt-1 space-y-1">
                {outcome.doubts.map((doubt) => (
                  <li key={doubt.text}>
                    {doubt.kind === "unsure" && <span className="text-muted-foreground">The agent assumed: </span>}
                    {doubt.text}
                  </li>
                ))}
              </ul>
            </>
          )}
          {standing === "unchecked" && outcome.seen !== "" && (
            <button type="button" className={cn(outlined, "mt-3")} onClick={() => props.onCheck(true)}>
              <Check aria-hidden /> I checked this
            </button>
          )}
          {standing === "checked" && (
            <button type="button" className={cn(outlined, "mt-3")} onClick={() => props.onCheck(false)}>
              Take my check back
            </button>
          )}
          {standing === "checked" && <p className="mt-2 text-xs/5 text-muted-foreground">It counts for these exact numbers. If one of them changes, the check is gone.</p>}
        </section>

        {piece.query && dataset && <Recipe {...props} query={piece.query} dataset={dataset} />}
        {piece.view === "note" && outcome.values && Object.keys(outcome.values).length > 0 && (
          <section className="mt-6">
            <h3 className="font-medium">How the numbers are made</h3>
            <dl className="mt-2 divide-y">
              {Object.entries(outcome.values).map(([key, value]) => (
                <div key={key} className="flex items-baseline gap-4 py-2">
                  <dt className="mr-auto min-w-0">{queryInWords(value.dataset, value.query)}</dt>
                  <dd className="font-medium">{write(value.result.value, formatOf(value.dataset, value.query.measure), locale)}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
        {result && dataset && <Rows key={`${piece.id}/${picked}`} {...props} dataset={dataset} used={part ? part.rows.filter((row) => result.rows.includes(row)) : result.rows} filtered={part !== null} />}
        {only && outcome.unfiltered && <p className="mt-4 text-muted-foreground">The filter on the dashboard doesn’t work here, because this has no such field.</p>}
      </div>

      <div className="flex gap-2 border-t p-3">
        <button type="button" className={cn(outlined, "mr-auto")} onClick={props.onPin}>
          {piece.pin ? <PinOff aria-hidden /> : <Pin aria-hidden />} {piece.pin ? "Unpin" : "Pin"}
        </button>
        <button type="button" className={cn(button, "text-muted-foreground hover:bg-muted hover:text-foreground")} onClick={props.onRemove}>
          <Trash2 aria-hidden /> Remove
        </button>
      </div>
    </aside>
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

  const row = "grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-2"
  return (
    <section className="mt-6">
      <h3 className="font-medium">How it is made</h3>
      <p className="mt-0.5 text-muted-foreground">{piece.view === "table" ? `Rows of ${dataset.many}` : queryInWords(dataset, piece.view === "number" ? { ...query, by: undefined } : query)}.</p>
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
      <p className="mt-2 text-xs/5 text-muted-foreground">If you change it, it is pinned, and the agent leaves it alone.</p>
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
    <section className="mt-6">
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

