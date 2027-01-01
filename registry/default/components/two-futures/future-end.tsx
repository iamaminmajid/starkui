"use client"

import * as React from "react"

import { alignRows, compareText, showValue, type Difference, type ResultPart, type RowsPart, type Verdict } from "@/registry/default/lib/two-futures/two-futures-lib"
import type { Side } from "@/registry/default/lib/two-futures/futures-layout"
import { cn } from "@/lib/utils"

export const DoubtMark = ({ children }: { children?: string }) => (
  <span role="img" aria-label={children ? `Not checked: ${children}` : "Not checked"} title={children} className="inline-grid size-3.5 shrink-0 place-items-center rounded-full bg-attention align-[-2px] text-[0.5625rem]/none font-bold text-attention-foreground">
    ?
  </span>
)

const sayDifference = ({ label, kind, before, after }: Difference) =>
  `${label}: ${kind === "added" ? "only in the new future" : kind === "removed" ? "not in the new future" : before === undefined ? "different" : `${before} became ${after}`}`

export type EndMarks = {
  verdicts: Map<string, Verdict>
  chosenId: string | null
  /** Differences that a filter leaves out are toned down. */
  faded: Set<string>
  onChoose: (id: string) => void
}

function Mark({ id, label, side, marks, children, className }: { id: string | undefined; label: string; side: Side; marks: EndMarks; children: React.ReactNode; className?: string }) {
  if (id === undefined) return <span className={className}>{children}</span>
  const chosen = marks.chosenId === id
  return (
    <button
      type="button"
      aria-pressed={chosen}
      aria-label={label}
      data-mark={id}
      data-side={side}
      // Both sides open the same difference, so the keyboard stops at it once.
      tabIndex={side === "right" ? 0 : -1}
      onClick={() => marks.onChoose(id)}
      className={cn(
        "-mx-1 rounded-[5px] px-1 text-left transition-[background-color,color,opacity] duration-200 hover:bg-foreground/8 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none",
        marks.verdicts.get(id)?.kind === "varies" && "underline decoration-foreground/50 decoration-dashed decoration-1 underline-offset-4",
        marks.faded.has(id) && !chosen && "opacity-30",
        chosen && "bg-foreground text-background no-underline hover:bg-foreground",
        className
      )}
    >
      {children}
    </button>
  )
}

type EndProps = { result: ResultPart[]; /** The result at the end of the other line. Only what differs is shown then. */ other?: ResultPart[]; side: Side; differences: Difference[]; marks: EndMarks }

/** The result at the end of a line, as short as it can be. */
export function FutureEnd({ result, other, side, differences, marks }: EndProps) {
  const byId = new Map(differences.map((difference) => [difference.id, difference]))
  const say = (id: string) => {
    const difference = byId.get(id)
    return difference ? sayDifference(difference) : ""
  }
  const idOf = (id: string) => (byId.has(id) ? id : undefined)
  // Both ends keep the same order and the same lines, so your eye can jump between them.
  const all = other ? [...new Set([...(side === "right" ? result : other), ...(side === "right" ? other : result)].map((part) => part.id))] : result.map((part) => part.id)
  const parts = all.flatMap((id) => {
    if (other && !differences.some((difference) => difference.partId === id)) return []
    const [own, theirs] = [result.find((part) => part.id === id), other?.find((part) => part.id === id)]
    return [{ id, own, theirs, part: (own ?? theirs)! }]
  })
  const values = parts.filter(({ part }) => part.type === "value")
  const rest = parts.filter(({ part }) => part.type !== "value")
  const doubt = (part?: ResultPart) => part?.unchecked && <DoubtMark>{part.unchecked}</DoubtMark>

  return (
    <div className="space-y-2">
      {values.length > 0 && (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5">
          {values.map(({ id, own, part }, index) => {
            const first = index === 0
            const change = side === "right" && first ? byId.get(id)?.delta : undefined
            return (
              <div key={id} className={cn("min-w-0", (first || (index === values.length - 1 && index % 2 === 1)) && "col-span-2")}>
                <dt className="flex items-center gap-1 text-xs/4 text-muted-foreground">
                  <span className="truncate">{part.label}</span> {doubt(own)}
                </dt>
                <dd className={cn("flex items-baseline gap-2 font-semibold tracking-tight tabular-nums", first ? "text-2xl/7" : "text-[0.9375rem]/5.5")}>
                  <Mark id={idOf(id)} label={say(id)} side={side} marks={marks} className={cn("max-w-full truncate", !own && "font-normal text-muted-foreground")}>
                    {own?.type === "value" ? showValue(own.value, own.format) : own ? own.label : "None"}
                  </Mark>
                  {change && <span className="text-xs font-normal tracking-normal text-muted-foreground">{change}</span>}
                </dd>
              </div>
            )
          })}
        </dl>
      )}
      {rest.map(({ id, own, theirs, part }) => {
        const whole = idOf(id)
        if (part.type === "rows" && !whole) return <Rows key={id} part={own as RowsPart} other={theirs as RowsPart | undefined} side={side} marks={marks} idOf={idOf} say={say} doubt={doubt(own)} />
        return (
          <div key={id} className="border-t pt-1.5">
            <div className="flex items-center gap-1 text-xs/4 text-muted-foreground">
              <Mark id={whole} label={say(id)} side={side} marks={marks}>
                {part.label}
                {!own && ": none"}
              </Mark>
              {doubt(own)}
            </div>
            {part.type === "text" && !whole && <Page before={side === "right" ? (theirs ?? own) : own} after={side === "right" ? own : (theirs ?? own)} side={side} marks={marks} say={say} />}
          </div>
        )
      })}
      {parts.length === 0 && <p className="text-[0.8125rem]/5 text-muted-foreground">{other ? "The same result" : "An empty result"}</p>}
    </div>
  )
}

type RowsProps = { part: RowsPart; other?: RowsPart; side: Side; marks: EndMarks; idOf: (id: string) => string | undefined; say: (id: string) => string; doubt: React.ReactNode }

function Rows({ part, other, side, marks, idOf, say, doubt }: RowsProps) {
  const lines = (other ? (side === "left" ? alignRows(part, other) : alignRows(other, part)) : part.rows.map((row) => ({ id: row.id, old: row, now: row }))).filter(
    ({ id }) => !other || idOf(`${part.id}/${id}`) || part.columns.some((column) => idOf(`${part.id}/${id}/${column.id}`))
  )
  const [first, ...columns] = part.columns
  // The first number is drawn too, on one scale for both futures.
  const drawn = columns.find((column) => lines.some(({ old, now }) => typeof (now ?? old)?.cells[column.id] === "number"))
  const numberOf = (row?: RowsPart["rows"][number]) => (drawn && typeof row?.cells[drawn.id] === "number" ? Math.max(0, row.cells[drawn.id] as number) : 0)
  const most = Math.max(1, ...lines.flatMap(({ old, now }) => [numberOf(old), numberOf(now)]))
  return (
    <div className="border-t pt-1.5">
      <table className="w-full table-fixed text-xs/5">
        <caption className={cn("text-left text-xs/4 text-muted-foreground", !doubt && "sr-only")}>
          {part.label} {doubt}
        </caption>
        <colgroup>
          <col className="w-[39%]" />
          {drawn && <col />}
          {columns.map((column) => <col key={column.id} className="w-[19%]" />)}
        </colgroup>
        <thead className="sr-only">
          <tr>
            <th scope="col">{first?.label}</th>
            {drawn && <td />}
            {columns.map((column) => <th key={column.id} scope="col">{column.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {lines.map(({ id, old, now }) => {
            const [own, theirs] = side === "left" ? [old, now] : [now, old]
            const row = (own ?? theirs)!
            const whole = `${part.id}/${id}`
            const ids = [whole, ...part.columns.map((column) => `${whole}/${column.id}`)].filter((entry) => idOf(entry))
            const out = ids.length > 0 && ids.every((entry) => marks.faded.has(entry) && marks.chosenId !== entry)
            return (
              <tr key={id} data-out={out || undefined} className="transition-opacity duration-200 data-out:opacity-30 motion-reduce:transition-none [&[data-out]_button]:opacity-100">
                <th scope="row" className="truncate pr-2 pl-1 text-left font-normal">
                  <Mark id={idOf(whole)} label={say(whole)} side={side} marks={marks} className={cn("max-w-full truncate align-top", !own && "text-muted-foreground line-through")}>
                    {showValue(row.cells[first?.id ?? ""]) || id}
                  </Mark>
                </th>
                {drawn && (
                  <td aria-hidden>
                    <span className="relative flex h-1.5 items-center">
                      {other && theirs && <span className="absolute inset-y-0 left-0 rounded-full ring-1 ring-foreground/20 ring-inset" style={{ width: `${(numberOf(theirs) / most) * 100}%` }} />}
                      {own && <span className={cn("relative h-full rounded-full", side === "left" && other ? "bg-muted-foreground" : "bg-foreground")} style={{ width: `${(numberOf(own) / most) * 100}%` }} />}
                    </span>
                  </td>
                )}
                {columns.map((column) => {
                  const cell = `${whole}/${column.id}`
                  return (
                    <td key={column.id} className="truncate pr-1 text-right tabular-nums">
                      {own ? <Mark id={idOf(cell)} label={say(cell)} side={side} marks={marks}>{showValue(own.cells[column.id], column.format)}</Mark> : <span className="text-muted-foreground">–</span>}
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/** A text as a tiny page, with the changed words dark. The words themselves open with a click. */
function Page({ before, after, side, marks, say }: { before?: ResultPart; after?: ResultPart; side: Side; marks: EndMarks; say: (id: string) => string }) {
  if (before?.type !== "text" || after?.type !== "text") return null
  if (before === after) return <p className="mt-0.5 line-clamp-3 text-[0.8125rem]/5">{after.text}</p>
  return (
    <p className="mt-1 text-[5px]/[10px] text-transparent select-none">
      {compareText(before.text, after.text)[side].map((piece, index) => {
        const id = `${after.id}#${piece.hunk}`
        const change = piece.hunk !== undefined
        const chosen = change && marks.chosenId === id
        if (!piece.text.trim() && !change) return piece.text
        const varies = change && marks.verdicts.get(id)?.kind === "varies"
        return (
          <span
            key={index}
            {...(change && { role: "button", tabIndex: side === "right" ? 0 : -1, "aria-label": say(id), "aria-pressed": chosen, "data-mark": id, "data-side": side, onClick: () => marks.onChoose(id) })}
            onKeyDown={(event) => {
              if (!change || (event.key !== "Enter" && event.key !== " ")) return
              event.preventDefault()
              marks.onChoose(id)
            }}
            aria-hidden={!change || undefined}
            className={cn(
              "rounded-[2px] box-decoration-clone transition-[background-color,box-shadow] duration-200 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none",
              !change ? "bg-foreground/10" : varies ? "cursor-pointer bg-foreground/30" : side === "left" ? "cursor-pointer bg-muted-foreground" : "cursor-pointer bg-foreground/80",
              change && marks.faded.has(id) && !chosen && "opacity-30",
              chosen && "bg-foreground shadow-[0_0_0_2px_var(--card),0_0_0_3.5px_var(--foreground)]"
            )}
          >
            {piece.text.trim() || "····"}
          </span>
        )
      })}
    </p>
  )
}

/** Every difference below each other, for a narrow screen where the ends don't fit next to the lines. */
export function EndTable({ differences, names, marks }: { differences: Difference[]; names: { left: string; right: string }; marks: EndMarks }) {
  return (
    <table className="w-full table-fixed text-[0.8125rem]/5">
      <thead>
        <tr className="text-left text-xs text-muted-foreground">
          <th scope="col" className="w-1/2 truncate px-4 py-2.5 font-normal">{names.left}</th>
          <th scope="col" className="truncate border-l px-4 py-2.5 font-medium text-foreground">{names.right}</th>
        </tr>
      </thead>
      <tbody>
        {differences.map((difference) => {
          const say = sayDifference(difference)
          const own = (side: Side) => {
            const text = side === "left" ? difference.before : difference.after
            const missing = difference.kind === (side === "left" ? "added" : "removed")
            return (
              <Mark id={difference.id} label={say} side={side} marks={marks} className={cn("line-clamp-2 max-w-full", side === "right" && "font-medium", (missing || text === "") && "font-normal text-muted-foreground")}>
                {missing || text === "" ? "None" : (text ?? (difference.kind === "changed" ? "Different" : "Included"))}
              </Mark>
            )
          }
          return (
            <tr key={difference.id} className="border-t align-top">
              <td className="px-4 pt-2 pb-2.5">
                <span className="flex items-center gap-1 text-xs/4.5 text-muted-foreground"><span className="truncate">{difference.label}</span> {difference.unchecked && <DoubtMark>{difference.unchecked}</DoubtMark>}</span>
                {own("left")}
              </td>
              <td className="border-l px-4 pt-6.5 pb-2.5">{own("right")}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
