"use client"

import * as React from "react"

import { formatOf, write, type Dataset, type Result, type ResultGroup, type Row } from "@/registry/default/lib/self-building-dashboard/data"
import { spring, useEnter } from "@/registry/default/lib/self-building-dashboard/motion"
import { readNote, type Outcome, type Piece } from "@/registry/default/lib/self-building-dashboard/pieces"
import { cn } from "@/lib/utils"

export type ViewProps = {
  piece: Piece
  outcome: Outcome
  /** The number of the period before. Undefined if the piece doesn't compare. */
  before?: number | null
  unchecked: boolean
  /** The big chart. */
  lead: boolean
  /** The room for the view, in pixels. */
  width: number
  height: number
  locale: string
  /** The group that is open next to the dashboard. */
  picked: string | null
  onPick: (key: string | null) => void
}

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
/** Marks numbers and bars that stand for missing data. */
const hatched = "repeating-linear-gradient(-45deg, var(--attention) 0 1.5px, transparent 1.5px 5px)"
/** Blue stays on the dot, and the word stays gray. */
const dotted = "before:mr-1.5 before:inline-block before:size-1.5 before:shrink-0 before:rounded-full before:bg-attention"
const unsureLine = "underline decoration-attention decoration-dashed decoration-[1.5px] underline-offset-[0.2em]"

/** Opens the card that says why nobody can vouch for a number. */
export function NotChecked({ why, onClick, className }: { why: string; onClick?: () => void; className?: string }) {
  const look = cn("grid size-4 shrink-0 place-items-center rounded-full bg-attention text-[0.625rem]/none font-bold tracking-normal text-attention-foreground", className)
  if (!onClick) return <span role="img" aria-label="Not checked" className={look}>?</span>
  return (
    <button type="button" data-key="?" aria-label={`Not checked. ${why}`} title={why} onClick={onClick} className={cn(look, "relative transition-transform before:absolute before:-inset-2.5 hover:scale-115 motion-reduce:transition-none", focusRing)}>
      ?
    </button>
  )
}

export const keyOfGroup = (group: { key: string | null; rest?: boolean }) => (group.rest ? "\u0000rest" : group.key === null ? "\u0000none" : group.key)

export function PieceView(props: ViewProps) {
  const { piece, outcome } = props
  if (piece.view === "note") return <NoteView {...props} />
  if (piece.said) return <NumberView {...props} />
  if (!outcome.dataset || !outcome.result) return <p className="text-muted-foreground">Its data isn’t here anymore.</p>
  const all = { ...props, dataset: outcome.dataset, result: outcome.result }
  if (piece.view === "number") return <NumberView {...props} />
  if (outcome.result.rows.length === 0) return <p className="text-muted-foreground">No {outcome.dataset.many} fit.</p>
  if (piece.view === "line") return <LineView {...all} />
  if (piece.view === "bars") return <BarsView {...all} />
  if (piece.view === "grid") return <GridView {...all} />
  return <TableView {...all} />
}

type Known = ViewProps & { dataset: Dataset; result: Result }

// ---- A number ----

function NumberView({ piece, outcome, before, unchecked, width, height, locale, onPick }: ViewProps) {
  const { dataset, result } = outcome
  const text = piece.said
    ? typeof piece.said.value === "number"
      ? write(piece.said.value, piece.said.format ?? {}, locale)
      : piece.said.value
    : dataset && result && piece.query
      ? write(result.value, formatOf(dataset, piece.query.measure), locale)
      : "–"
  const line = result && result.groups.length > 1 ? result.groups : null
  const compares = before !== undefined
  // As big as the card allows, so the size of a card says how much it matters.
  const size = Math.max(20, Math.min(72, (width / Math.max(3, text.length)) * 1.62, (height - (compares ? 24 : 0)) * (line && height > 120 ? 0.52 : 0.8)))
  const percent = dataset && piece.query ? formatOf(dataset, piece.query.measure).style === "percent" : false
  // From 50% to 55% is 5 points more. "10% more" would be easy to read as 60%.
  const change = before == null || result?.value == null ? null : percent ? Math.round((result.value - before) * 100) : before === 0 ? null : (result.value - before) / Math.abs(before)
  const room = height - size * 1.1 - (compares ? 22 : 0) - 8

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start gap-1.5 leading-[1.1] font-semibold tracking-tight whitespace-nowrap [font-variant-numeric:proportional-nums]" style={{ fontSize: size }}>
        <button type="button" data-key="" aria-label={`${piece.title}: ${text}`} onClick={() => onPick(null)} className={cn("-mx-1 rounded-md px-1 transition-colors hover:bg-foreground/5", focusRing)}>
          {text}
        </button>
        {unchecked && <NotChecked why={outcome.doubts[0]?.text ?? ""} onClick={() => onPick("?")} />}
      </div>
      {compares && (
        <div title={change === null ? undefined : `Compared with the ${piece.query!.period!.days} days before`} className="mt-0.5 truncate text-xs/5 text-muted-foreground">
          {change === null ? (
            "Nothing earlier"
          ) : (
            <>
              <span className="font-medium text-foreground">{write(change, { ...(!percent && { style: "percent" }), maximumFractionDigits: 0, signDisplay: "exceptZero" }, locale)}
                {percent && (Math.abs(change) === 1 ? " point" : " points")}
              </span>{" "}
              {width > 165 && `vs ${piece.query!.period!.days} days before`}
            </>
          )}
        </div>
      )}
      {line && room > 18 && (
        <div className="mt-auto -mx-4 -mb-3">
          <Spark key={line.length} groups={line} width={width + 32} height={Math.min(72, room + 12)} />
        </div>
      )}
    </div>
  )
}

function Spark({ groups, width, height }: { groups: ResultGroup[]; width: number; height: number }) {
  const ref = useEnter<SVGSVGElement>([{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }], { duration: 900, delay: 200, easing: "ease-out" })
  // A week that isn't over would look like a drop.
  const whole = groups.filter((group) => !group.partial)
  const { points } = plot(whole, width, height - 4, 3, false)
  return (
    <svg ref={ref} aria-hidden width={width} height={height} className="block">
      <path d={areaOf(points, height)} className="fill-foreground/6" />
      <path d={lineOf(points)} fill="none" className="stroke-foreground/45" strokeWidth={1.5} strokeLinejoin="round" />
    </svg>
  )
}

// ---- A line ----

type Point = { x: number; y: number | null }

function niceStep(span: number, parts: number) {
  const rough = span / parts || 1
  const power = 10 ** Math.floor(Math.log10(rough))
  return ([1, 2, 2.5, 5, 10].find((step) => step * power >= rough * 0.999) ?? 10) * power
}

function plot(groups: ResultGroup[], width: number, height: number, top: number, zero: boolean, left = 0) {
  const values = groups.flatMap((group) => (group.value === null ? [] : [group.value]))
  let [low, high] = [Math.min(...values), Math.max(...values)]
  if (values.length === 0) [low, high] = [0, 1]
  if (zero || (low > 0 && low < high * 0.5)) low = Math.min(0, low)
  if (high === low) high = low + (Math.abs(low) || 1)
  const step = niceStep(high - low, 3)
  const [from, to] = [Math.floor(low / step) * step, Math.ceil(high / step) * step]
  const y = (value: number) => top + (height - top) * (1 - (value - from) / (to - from))
  const x = (index: number) => left + (groups.length < 2 ? (width - left) / 2 : ((width - left) * index) / (groups.length - 1))
  const ticks = Array.from({ length: Math.round((to - from) / step) + 1 }, (_, index) => from + index * step)
  return { points: groups.map((group, index): Point => ({ x: x(index), y: group.value === null ? null : y(group.value) })), ticks, y, step }
}

const at = ({ x, y }: Point) => `${x.toFixed(1)} ${y!.toFixed(1)}`
/** A missing value leaves a hole in the line. */
const lineOf = (points: Point[]) => points.map((point, index) => (point.y === null ? "" : `${index > 0 && points[index - 1]!.y !== null ? "L" : "M"}${at(point)}`)).join("")
function areaOf(points: Point[], bottom: number) {
  const parts: Point[][] = [[]]
  for (const point of points) point.y === null ? parts.push([]) : parts.at(-1)!.push(point)
  return parts.filter((part) => part.length > 1).map((part) => `${lineOf(part)}L${part.at(-1)!.x.toFixed(1)} ${bottom}L${part[0]!.x.toFixed(1)} ${bottom}Z`).join("")
}

function LineView({ piece, outcome, dataset, result, unchecked, lead, width, height, locale, picked, onPick }: Known) {
  const { groups } = result
  const [hovered, setHovered] = React.useState<number | null>(null)
  const measure = piece.query!.measure
  const format = formatOf(dataset, measure)
  const short = { ...format, notation: "compact" as const, maximumFractionDigits: 1 }
  const big = lead && width > 500
  const [head, foot] = [big ? 84 : 40, 20]
  const bottom = height - head - foot
  const left = 44
  const { points, ticks, y } = plot(groups, width - 6, bottom, 8, measure.how === "sum" || measure.how === "count", left)
  const chosen = picked === null ? -1 : groups.findIndex((group) => keyOfGroup(group) === picked)
  const active = hovered ?? (chosen >= 0 ? chosen : null)
  const group = active === null ? undefined : groups[active]
  const reveal = useEnter<SVGGElement>([{ clipPath: "inset(-10px 100% -10px 0)" }, { clipPath: "inset(-10px -10px -10px 0)" }], { duration: 1100, delay: 150, easing: "ease-out" })

  // The first and the last week can be cut off by the period. They are dashed, because they aren't comparable yet.
  const solid = points.map((point, index) => (groups[index]!.partial ? { ...point, y: null } : point))
  const loose = points.slice(1).flatMap((point, index) => (groups[index]!.partial || groups[index + 1]!.partial ? [lineOf([points[index]!, point])] : []))
  const last = groups.findLastIndex((entry) => !entry.partial && entry.value !== null)
  const step = groups.length < 2 ? 1 : (width - 6 - left) / (groups.length - 1)
  const labels = groups.length < 3 ? groups.map((_, index) => index) : [0, Math.floor((groups.length - 1) / 2), groups.length - 1]
  const move = (by: number) => setHovered((old) => Math.min(groups.length - 1, Math.max(0, (old ?? (by > 0 ? -1 : groups.length)) + by)))

  return (
    <div>
      <div className={cn("flex", big ? "items-start gap-3" : "items-baseline gap-2")} style={{ height: head }}>
        <span className={cn("font-semibold tracking-tight [font-variant-numeric:proportional-nums]", big ? "text-6xl/16" : "text-2xl/8")}>{write(group ? group.value : result.value, format, locale)}</span>
        {unchecked && <NotChecked why={outcome.doubts[0]?.text ?? ""} onClick={() => onPick("?")} className={cn(big ? "mt-2" : "self-start mt-1")} />}
        <span className={cn("min-w-0 truncate text-muted-foreground", big ? "mt-10 text-sm" : "text-xs")}>{group ? `${rangeName(piece, group.label)}${group.partial ? ", not complete" : ""}` : piece.query!.period ? `${piece.query!.period.days} days` : ""}</span>
      </div>
      <button
        type="button"
        aria-label={`${piece.title}. ${groups.length} points. Use the arrow keys to read them, and Enter to open one.`}
        className={cn("relative block w-full cursor-crosshair rounded-md text-left", focusRing)}
        onPointerMove={(event) => setHovered(Math.min(groups.length - 1, Math.max(0, Math.round((event.clientX - event.currentTarget.getBoundingClientRect().left - left) / step))))}
        onPointerLeave={() => setHovered(null)}
        onBlur={() => setHovered(null)}
        onKeyDown={(event) => {
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return
          event.preventDefault()
          move(event.key === "ArrowLeft" ? -1 : 1)
        }}
        onClick={() => onPick(hovered === null ? null : keyOfGroup(groups[hovered]!))}
      >
        <svg aria-hidden width={width} height={bottom + foot} className="block overflow-visible">
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={left} x2={width} y1={y(tick)} y2={y(tick)} className="stroke-border" />
              <text x={left - 8} y={y(tick)} dy="0.32em" textAnchor="end" className="fill-muted-foreground text-[0.6875rem]">
                {write(tick, short, locale)}
              </text>
            </g>
          ))}
          <g ref={reveal}>
            <path d={areaOf(solid, bottom)} className="fill-foreground/6" />
            {loose.map((d, index) => (
              <path key={index} d={d} fill="none" strokeDasharray="3 5" strokeWidth={2} strokeLinecap="round" className="stroke-foreground/35" />
            ))}
            <path d={lineOf(solid)} fill="none" strokeWidth={big ? 2.5 : 2} strokeLinejoin="round" strokeLinecap="round" className="stroke-foreground" />
            {active === null && last >= 0 && <circle cx={points[last]!.x} cy={points[last]!.y!} r={4} strokeWidth={2} className="fill-foreground stroke-card" />}
          </g>
          {active !== null && points[active] && (
            <g>
              <line x1={points[active].x} x2={points[active].x} y1={0} y2={bottom} className="stroke-foreground/40" />
              {points[active].y !== null && <circle cx={points[active].x} cy={points[active].y} r={4.5} strokeWidth={2} className="fill-foreground stroke-card" />}
            </g>
          )}
          {labels.map((index) => (
            <text key={index} x={points[index]!.x} y={bottom + 15} textAnchor={index === 0 ? "start" : index === groups.length - 1 ? "end" : "middle"} className="fill-muted-foreground text-[0.6875rem]">
              {groups[index]!.label}
            </text>
          ))}
        </svg>
        {chosen >= 0 && points[chosen]!.y !== null && <span data-key={picked!} className="absolute size-0" style={{ left: points[chosen]!.x, top: points[chosen]!.y! }} />}
        <span aria-live="polite" className="sr-only">
          {hovered !== null && group ? `${rangeName(piece, group.label)}: ${write(group.value, format, locale)}` : ""}
        </span>
      </button>
    </div>
  )
}

export const rangeName = (piece: Piece, label: string) => (piece.query?.by?.step === "week" ? `week of ${label}` : label)

// ---- Bars ----

function BarsView({ piece, dataset, result, lead, width, height, locale, picked, onPick }: Known) {
  const format = formatOf(dataset, piece.query!.measure)
  const least = 28
  const fits = Math.max(1, Math.floor(height / least))
  const cut = result.groups.length > fits ? fits - 1 : result.groups.length
  const shown = result.groups.slice(0, cut)
  const most = Math.max(...result.groups.map((group) => Math.abs(group.value ?? 0)), 0)
  const row = Math.min(lead ? 72 : 44, height / (cut + (cut < result.groups.length ? 1 : 0)))
  return (
    <div>
      <ul className="-mx-2">
        {shown.map((group, index) => {
          const key = keyOfGroup(group)
          return (
            <li key={key} style={{ height: row }}>
              <button type="button" data-key={key} aria-pressed={picked === key} onClick={() => onPick(key)} className={cn("group/bar flex h-full w-full items-center gap-3 rounded-lg px-2 text-left text-[0.8125rem] transition-colors hover:bg-foreground/5 aria-pressed:bg-foreground/8", focusRing)}>
                <span className={cn("shrink-0 truncate", group.key === null && "text-muted-foreground")} style={{ width: Math.min(170, width * 0.36) }}>
                  {group.label}
                </span>
                <span className="min-w-0 flex-1">
                  <Bar missing={group.key === null} rest={group.rest} part={most > 0 ? Math.abs(group.value ?? 0) / most : 0} thick={Math.min(lead ? 28 : 18, row * 0.46)} index={index} />
                </span>
                <span className="shrink-0 text-right">{write(group.value, format, locale)}</span>
              </button>
            </li>
          )
        })}
      </ul>
      {cut < result.groups.length && (
        <button type="button" onClick={() => onPick(null)} className={cn("flex items-center rounded-md text-xs text-muted-foreground hover:text-foreground", focusRing)} style={{ height: row }}>
          {result.groups.length - cut} more
        </button>
      )}
    </div>
  )
}

function Bar({ part, thick, missing, rest, index }: { part: number; thick: number; missing: boolean; rest?: boolean; index: number }) {
  const ref = useEnter<HTMLSpanElement>([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: 600, delay: 120 + index * 45, easing: spring })
  return (
    <span
      ref={ref}
      className={cn("block origin-left rounded-r-sm transition-[width] duration-500 motion-reduce:transition-none", missing ? "border border-attention" : rest ? "bg-foreground/35" : "bg-foreground/85")}
      style={{ width: `${Math.max(part * 100, 0.6)}%`, height: thick, ...(missing && { backgroundImage: hatched }) }}
    />
  )
}

// ---- A grid ----

function GridView({ piece, dataset, result, lead, width, height, locale, picked, onPick }: Known) {
  const format = formatOf(dataset, piece.query!.measure)
  const values = [...result.cells.values()].flatMap(({ value }) => (value === null ? [] : [value]))
  const [low, high] = [Math.min(...values), Math.max(...values)]
  const names = Math.min(130, width * 0.28)
  const cell = (width - names) / Math.max(1, result.across.length)
  const row = Math.min(lead ? 90 : 56, (height - 22) / Math.max(1, result.groups.length))
  // Numbers are cut short before they are cut off, and left out if even that doesn't fit.
  const fit = [format, { ...format, notation: "compact" as const, maximumFractionDigits: 0 }].find((entry) => row > 20 && Math.max(...values.map((value) => write(value, entry, locale).length)) * 7 < cell - 6)
  return (
    <div role="group" aria-label={piece.title} className="grid text-[0.8125rem]" style={{ gridTemplateColumns: `${names}px repeat(${result.across.length}, minmax(0, 1fr))` }}>
      <span />
      {result.across.map((column) => (
        <span key={keyOfGroup(column)} aria-hidden className={cn("h-5.5 truncate px-0.5 text-center text-[0.6875rem] text-muted-foreground", column.key === null && dotted)}>
          {column.label}
        </span>
      ))}
      {result.groups.map((group, y) => (
        <React.Fragment key={keyOfGroup(group)}>
          <span className={cn("flex items-center pr-3", group.key === null && dotted)} style={{ height: row }}>
            <span className="truncate">{group.label}</span>
          </span>
          {result.across.map((column, x) => {
            const { value, rows } = result.cells.get(`${group.key}|${column.key}`)!
            const key = `${keyOfGroup(group)}|${keyOfGroup(column)}`
            const strength = value === null ? 0 : high === low ? 0.5 : (value - low) / (high - low)
            return (
              <GridCell key={key} index={x + y} height={row}>
                <button
                  type="button"
                  data-key={key}
                  disabled={rows.length === 0}
                  aria-pressed={picked === key}
                  aria-label={`${group.label}, ${column.label}: ${value === null ? `no ${dataset.many}` : write(value, format, locale)}`}
                  onClick={() => onPick(key)}
                  className={cn(
                    "size-full truncate",
                    lead && row > 44 && fit ? "rounded-lg text-base font-medium" : "rounded-[0.3125rem] text-xs",
                    " transition-[background-color,box-shadow] duration-500 hover:ring-2 hover:ring-foreground/50 aria-pressed:ring-2 aria-pressed:ring-foreground disabled:pointer-events-none",
                    strength > 0.55 ? "text-background" : "text-foreground",
                    focusRing
                  )}
                  style={{ backgroundColor: value === null ? undefined : `color-mix(in oklab, var(--foreground) ${Math.round(5 + strength * 82)}%, var(--card))` }}
                >
                  {value === null ? <span className="text-muted-foreground">–</span> : fit && write(value, fit, locale)}
                </button>
              </GridCell>
            )
          })}
        </React.Fragment>
      ))}
    </div>
  )
}

function GridCell({ index, height, children }: { index: number; height: number; children: React.ReactNode }) {
  const ref = useEnter<HTMLSpanElement>([{ opacity: 0, transform: "scale(0.6)" }, { opacity: 1, transform: "none" }], { duration: 380, delay: 100 + index * 40, easing: spring })
  return (
    <span ref={ref} className="block p-px" style={{ height }}>
      {children}
    </span>
  )
}

// ---- Rows ----

export function CellText({ dataset, row, field: id, locale }: { dataset: Dataset; row: Row; field: string; locale: string }) {
  const field = dataset.fields.find((other) => other.id === id)
  const cell = row[id]
  if (cell === null || cell === undefined || cell === "") return <span className={cn("text-muted-foreground", dotted)}>Missing</span>
  if (field?.type === "number" && typeof cell === "number") return write(cell, field.format ?? { maximumFractionDigits: 2 }, locale)
  if (field?.type === "date" && /^\d{4}-\d{2}-\d{2}/.test(String(cell))) return new Intl.DateTimeFormat(locale, { timeZone: "UTC", day: "numeric", month: "short" }).format(new Date(`${String(cell).slice(0, 10)}T00:00:00Z`))
  return String(cell)
}

/** Empty cells come last, whichever way it is sorted. */
export function sortRows(dataset: Dataset, rows: number[], sort: Piece["sort"]) {
  if (!sort) return rows
  const empty = (cell: Row[string]) => cell === null || cell === undefined || cell === ""
  return [...rows].sort((a, b) => {
    const [p, q] = [dataset.rows[a]![sort.field], dataset.rows[b]![sort.field]]
    if (empty(p) || empty(q)) return Number(empty(p)) - Number(empty(q))
    const order = typeof p === "number" && typeof q === "number" ? p - q : String(p).localeCompare(String(q))
    return sort.down ? -order : order
  })
}

function TableView({ piece, dataset, result, width, height, locale, onPick }: Known) {
  const columns = (piece.columns ?? []).slice(0, Math.max(2, Math.floor(width / 88)))
  const line = 32
  const fits = Math.max(1, Math.floor((height - 26) / line))
  const rows = sortRows(dataset, result.rows, piece.sort)
  const shown = rows.slice(0, Math.min(fits, piece.query?.limit ?? Infinity))
  const isNumber = (id: string) => dataset.fields.find((field) => field.id === id)?.type === "number"
  return (
    <div onClick={() => onPick(null)} className="cursor-pointer">
      <table className="w-full table-fixed text-left text-[0.8125rem]">
        <thead>
          <tr className="h-6.5 align-top text-xs text-muted-foreground">
            {columns.map((id) => (
              <th key={id} scope="col" aria-sort={piece.sort?.field === id ? (piece.sort.down ? "descending" : "ascending") : undefined} className={cn("truncate pr-3 font-normal first-letter:uppercase last:pr-0", isNumber(id) && "text-right", piece.sort?.field === id && "text-foreground")}>
                {dataset.fields.find((field) => field.id === id)?.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((index) => (
            <tr key={index} className="border-t" style={{ height: line }}>
              {columns.map((id) => (
                <td key={id} className={cn("truncate pr-3 last:pr-0", isNumber(id) && "text-right")}>
                  <CellText dataset={dataset} row={dataset.rows[index]!} field={id} locale={locale} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// ---- A note ----

export function NoteText({ text, values, locale, onPick }: { text: string; values?: Outcome["values"]; locale: string; onPick?: () => void }) {
  return readNote(text).map((part, index) => {
    if (part.type === "text") return part.text
    if (part.type === "loose")
      return (
        <span key={index} title="The agent wrote this number itself" className={unsureLine}>
          {part.text}
        </span>
      )
    const known = values?.[part.name]
    if (!known) return "–"
    const value = write(known.result.value, formatOf(known.dataset, known.query.measure), locale)
    return onPick ? (
      <button key={index} type="button" onClick={onPick} className={cn("rounded-sm font-semibold hover:underline", focusRing)}>
        {value}
      </button>
    ) : (
      <strong key={index} className="font-semibold">
        {value}
      </strong>
    )
  })
}

function NoteView({ piece, outcome, width, locale, onPick }: ViewProps) {
  return (
    <p className={cn("max-h-full overflow-y-auto text-pretty", width > 420 ? "text-base/7" : "text-sm/6")}>
      <NoteText text={piece.text ?? ""} values={outcome.values} locale={locale} onPick={() => onPick(null)} />
    </p>
  )
}
