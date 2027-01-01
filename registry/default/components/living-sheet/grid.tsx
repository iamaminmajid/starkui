"use client"

import * as React from "react"
import { Check } from "lucide-react"

import { cn } from "@/lib/utils"
import { placeCard, type Spot } from "@/registry/default/components/living-sheet/cell-card"
import { addressOf, columnName, cornersOf, isError, isFormula, placeOf, type Place } from "@/registry/default/lib/living-sheet/formula"
import { showCell, type Ripple, type SheetCells } from "@/registry/default/lib/living-sheet/ripple"

export const rowHeight = 32
const headHeight = 28
export const headWidth = 40
const cardWidth = 232

export type Selection = { from: Place; to: Place }
export type Preview = {
  ripple: Ripple
  /** Cells up to this level show their new value. -1 is the sheet as it was. */
  step: number
  /** The level that changes right now, if any. */
  front: number | null
  /** Cells that a finding is about. */
  flagged: ReadonlySet<string>
}

export const rangeOf = ({ from, to }: Selection) => {
  const [a, b] = [addressOf(from), addressOf(to)]
  return a === b ? a : `${a}:${b}`
}

/** Where columns and rows are, in pixels. Everything on top of the cells is drawn from this, so nothing has to be measured. */
function useLayout(columns: number, widths: Record<string, number>, defaultWidth: number) {
  return React.useMemo(() => {
    const width = Array.from({ length: columns }, (_, column) => widths[columnName(column)] ?? defaultWidth)
    const left = width.reduce<number[]>((edges, size) => [...edges, edges.at(-1)! + size], [headWidth])
    const box = (from: Place, to: Place) => {
      const last = Math.min(to.column, columns - 1)
      return { left: left[from.column] ?? 0, top: headHeight + from.row * rowHeight, width: left[last + 1]! - (left[from.column] ?? 0), height: (to.row - from.row + 1) * rowHeight }
    }
    return { width, left, box, total: left.at(-1)! }
  }, [columns, widths, defaultWidth])
}
type Layout = ReturnType<typeof useLayout>

/** A thread from a cell to a cell that follows from it. Threads in the same column or row bend around the numbers. */
function thread(from: Place, to: Place, layout: Layout) {
  const a = layout.box(from, from)
  const b = layout.box(to, to)
  const [ay, by] = [a.top + a.height / 2, b.top + b.height / 2]
  if (from.column === to.column) {
    const x = a.left + 14
    // Not further than the edge of the cell, or it would go under a frozen column.
    const bend = Math.min(17, 6 + Math.abs(by - ay) / 8)
    return { path: `M${x} ${ay} C${x - bend} ${ay} ${x - bend} ${by} ${x} ${by}`, end: [x, by] }
  }
  const right = to.column > from.column
  const x1 = right ? a.left + a.width - 6 : a.left + 6
  const x2 = right ? b.left + 8 : b.left + b.width - 8
  if (from.row === to.row) {
    // Over the numbers in between, not through them.
    const rise = Math.min(26, 13 + Math.abs(x2 - x1) / 12)
    return { path: `M${x1} ${ay - 9} C${x1} ${ay - rise} ${x2} ${ay - rise} ${x2} ${by - 9}`, end: [x2, by - 9] }
  }
  const pull = Math.max(24, Math.abs(x2 - x1) / 2) * (right ? 1 : -1)
  return { path: `M${x1} ${ay} C${x1 + pull} ${ay} ${x2 - pull} ${by} ${x2} ${by}`, end: [x2, by] }
}

function Threads({ preview, trail, layout, height }: { preview: Preview; trail: ReadonlySet<string> | null; layout: Layout; height: number }) {
  const { ripple, step, front } = preview
  // While it runs: the threads into the cells that change now, and the ones before them on their way out.
  // At rest: only what leads to the selected cell.
  const targets = [...ripple.causes.keys()].filter((cell) => {
    const level = ripple.level.get(cell)!
    return front !== null ? level === front || level === front - 1 : level <= step && trail?.has(cell)
  })
  return (
    <svg
      aria-hidden
      width={layout.total}
      height={height}
      fill="none"
      // Out of the flow also without any styles, or the sheet would grow with its own threads.
      style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none" }}
      className="z-10 stroke-foreground"
    >
      {targets.flatMap((cell) => {
        const leaving = front !== null && ripple.level.get(cell) !== front
        return ripple.causes.get(cell)!.map((cause) => {
          const { path, end } = thread(placeOf(cause)!, placeOf(cell)!, layout)
          return (
            <g key={`${cause} ${cell}`} data-slot="living-sheet-thread" className={cn("transition-opacity duration-500 motion-reduce:transition-none", leaving ? "opacity-15" : front !== null ? "opacity-80" : "opacity-45")}>
              <path d={path} pathLength={1} strokeDasharray={1} className="stroke-[1.5] transition-[stroke-dashoffset] duration-300 ease-out [stroke-dashoffset:0] motion-reduce:transition-none starting:[stroke-dashoffset:1]" />
              <circle cx={end[0]} cy={end[1]} r={2.5} className="fill-foreground stroke-none" />
            </g>
          )
        })
      })}
    </svg>
  )
}

type CellProps = {
  id: string
  address: string
  /** What a person would call the cell. Only needed with `pick`. */
  name?: string
  text: string
  was: string | null
  look: "plain" | "front" | "changed" | "edited"
  align: "left" | "right" | "center"
  width: number
  /** How far text may run over the empty cells next to it. */
  room: number
  frozen: number | null
  strong: boolean
  doubt: boolean
  flagged: boolean
  selected: boolean
  column: number
  /** One of the agent's edits: in, or left out by the person. */
  pick: "in" | "out" | null
}

const Cell = React.memo(function Cell({ id, address, name, text, was, look, align, width, room, frozen, strong, doubt, flagged, selected, column, pick }: CellProps) {
  const front = look === "front"
  return (
    <div
      id={id}
      role="gridcell"
      aria-colindex={column + 2}
      aria-selected={selected}
      data-cell={address}
      data-look={look}
      data-doubt={doubt || undefined}
      style={{ width, ...(frozen !== null && { left: frozen }) }}
      className={cn("relative h-full shrink-0 border-r border-b border-foreground/7 bg-card", frozen !== null && "sticky z-20")}
    >
      <span
        aria-hidden
        className={cn(
          "absolute inset-0 transition-[background-color,box-shadow] motion-reduce:transition-none",
          front ? "bg-foreground duration-75" : "duration-250",
          look === "changed" && "bg-foreground/6",
          look === "edited" && "bg-foreground/6 inset-ring-[1.5px] inset-ring-foreground",
          pick === "out" && "border border-dashed border-foreground/50"
        )}
      />
      {pick && !front && (
        <button
          type="button"
          role="checkbox"
          aria-checked={pick === "in"}
          aria-label={`Include ${name}`}
          // The sheet is one stop for the keyboard. Space does the same there.
          tabIndex={-1}
          data-pick={address}
          className="group absolute inset-y-0 left-0 z-3 grid w-7 cursor-pointer place-items-center"
        >
          <span className={cn("grid size-3.5 place-items-center rounded-[4px] border transition-colors", pick === "in" ? "border-transparent bg-foreground text-background group-hover:bg-foreground/75" : "border-foreground/40 bg-card group-hover:border-foreground")}>
            {pick === "in" && <Check aria-hidden className="size-2.5 stroke-[3.5]" />}
          </span>
        </button>
      )}
      {doubt && <span aria-hidden className="absolute top-0 right-0 z-1 border-t-8 border-l-8 border-t-attention border-l-transparent" />}
      {text !== "" && (
        <span
          style={{ width: room }}
          className={cn(
            "absolute inset-y-0 left-0 z-1 flex flex-col justify-center px-2.5 leading-3.75 whitespace-nowrap",
            align === "right" ? "items-end" : align === "center" ? "items-center" : "items-start",
            pick && "pl-7",
            room > width && "z-2",
            strong && "font-semibold",
            front ? "text-background" : flagged ? "font-medium text-attention" : ""
          )}
        >
          <span className="max-w-full truncate">{text}</span>
          {was !== null && was !== text && (
            <span className={cn("max-w-full truncate text-[0.6875rem]/3 font-normal", front ? "text-background/65" : "text-muted-foreground")}>
              <span className="sr-only">, was </span>
              <s aria-hidden={was === "" || undefined}>{was || "empty"}</s>
            </span>
          )}
        </span>
      )}
      {doubt && <span className="sr-only">, not checked</span>}
    </div>
  )
})

export type GridProps = {
  id: string
  label: string
  /** The sheet as it is without the preview. */
  cells: SheetCells
  values: Ripple["before"]["values"]
  preview: Preview | null
  columns: number
  rows: number
  widths: Record<string, number>
  defaultWidth: number
  freeze: number
  selection: Selection
  /** Cells and ranges that the selected formula reads. */
  reads: string[]
  /** What the agent looks at right now, such as "B8:G11". */
  reading: string | null
  trail: ReadonlySet<string> | null
  /** The agent's edits, and whether each one is in. */
  picks: ReadonlyMap<string, boolean>
  nameOf: (address: string) => string
  onToggle: (address: string) => void
  /** Floats beside the selected cell, where it covers the fewest numbers. */
  card: React.ReactNode
  /** How much of the bottom is behind a floating bar, in pixels. The last rows can be scrolled above it. */
  covered: number
  editor: { text: string; onChange: (text: string) => void; onKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => void; onBlur: () => void; ref: React.Ref<HTMLInputElement> } | null
  gridRef: React.RefObject<HTMLDivElement | null>
  onPress: (place: Place, event: React.PointerEvent) => void
  onDrag: (place: Place) => void
  onOpen: () => void
} & Pick<React.ComponentProps<"div">, "onKeyDown" | "onMouseDown" | "onCopy" | "onCut" | "onPaste">

export function SheetGrid({ id, label, cells, values, preview, columns, rows, widths, defaultWidth, freeze, selection, reads, reading, trail, picks, nameOf, onToggle, card, covered, editor, gridRef, onPress, onDrag, onOpen, ...events }: GridProps) {
  const layout = useLayout(columns, widths, defaultWidth)
  const height = headHeight + rows * rowHeight
  const dragging = React.useRef(false)
  const top = { column: Math.min(selection.from.column, selection.to.column), row: Math.min(selection.from.row, selection.to.row) }
  const end = { column: Math.max(selection.from.column, selection.to.column), row: Math.max(selection.from.row, selection.to.row) }
  const active = addressOf(selection.from)
  const frozenWidth = layout.left[Math.min(freeze, columns)]!

  const bring = React.useCallback(
    (from: Place, to: Place = from, smooth = false) => {
      const view = gridRef.current
      if (!view || !view.clientWidth) return
      const box = layout.box(from, to)
      let { scrollLeft: left, scrollTop: up } = view
      if (from.column >= freeze) {
        if (box.left + box.width > left + view.clientWidth) left = box.left + box.width - view.clientWidth + 8
        if (box.left < left + frozenWidth) left = box.left - frozenWidth
      }
      const seen = view.clientHeight - covered
      if (box.top + box.height > up + seen) up = box.top + box.height - seen + 8
      if (box.top < up + headHeight) up = box.top - headHeight
      if (left !== view.scrollLeft || up !== view.scrollTop) view.scrollTo?.({ left, top: up, behavior: smooth ? "smooth" : "auto" })
    },
    [gridRef, layout, freeze, frozenWidth, covered]
  )
  const moving = selection.to
  React.useEffect(() => bring(moving), [bring, moving])

  // Follows the ripple when it runs out of view, as it does on a phone.
  const front = preview?.front ?? null
  const level = preview?.ripple.level
  React.useEffect(() => {
    if (front === null || !level) return
    const places = [...level].filter(([, at]) => at === front).map(([cell]) => placeOf(cell)!)
    if (places.length === 0) return
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    const first = places[0]!
    bring(first, first, !calm)
  }, [front, level, bring])

  // Measured before the browser paints, so the card never shows up in the wrong place first.
  const cardBox = React.useRef<HTMLDivElement>(null)
  const [spot, setSpot] = React.useState<Spot | null>(null)
  const open = Boolean(card)
  React.useLayoutEffect(() => {
    const view = gridRef.current
    if (!open || !view || !cardBox.current) return
    const seen = { left: view.scrollLeft + frozenWidth + 8, top: view.scrollTop + headHeight + 8, width: view.clientWidth - frozenWidth - 16, height: view.clientHeight - headHeight - covered - 16 }
    const changed = preview?.ripple.level
    const full = [...new Set([...Object.keys(cells), ...(changed?.keys() ?? [])])].flatMap((address) => {
      const place = placeOf(address)
      return place && address !== active ? [{ box: layout.box(place, place), weight: changed?.has(address) ? 2 : 1 }] : []
    })
    const next = placeCard(layout.box(selection.from, selection.from), { width: cardWidth, height: cardBox.current.offsetHeight }, seen, full)
    setSpot((now) => (now && now.left === next.left && now.top === next.top && String(now.line) === String(next.line) ? now : next))
    // Only when it opens or its cell changes. While people scroll, it stays with its cell.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, active, layout])

  const eye = reading ? cornersOf(reading) : null
  const shown = preview ? preview.ripple.after : cells

  const placeAt = (event: React.PointerEvent): Place | null => {
    const address = (document.elementFromPoint?.(event.clientX, event.clientY) ?? (event.target as Element)).closest<HTMLElement>("[data-cell]")?.dataset.cell
    return address ? placeOf(address) : null
  }

  return (
    <div
      ref={gridRef}
      role="grid"
      aria-label={label}
      aria-rowcount={rows + 1}
      aria-colcount={columns + 1}
      aria-multiselectable
      aria-activedescendant={`${id}-${active}`}
      tabIndex={0}
      data-slot="living-sheet-grid"
      onPointerDown={(event) => {
        const target = event.target as Element
        if (target.closest("[data-pick], [data-slot=living-sheet-card]")) return
        const address = target.closest<HTMLElement>("[data-cell]")?.dataset.cell
        if (!address || event.button !== 0) return
        dragging.current = event.pointerType === "mouse"
        onPress(placeOf(address)!, event)
      }}
      onPointerMove={(event) => {
        if (!dragging.current || event.buttons !== 1) return void (dragging.current = false)
        const place = placeAt(event)
        if (place) onDrag(place)
      }}
      onPointerUp={() => void (dragging.current = false)}
      onClick={(event) => {
        const pick = (event.target as Element).closest<HTMLElement>("[data-pick]")?.dataset.pick
        if (pick) onToggle(pick)
      }}
      onDoubleClick={(event) => !(event.target as Element).closest("[data-pick]") && (event.target as Element).closest("[data-cell]") && onOpen()}
      className="relative min-h-0 flex-1 overflow-auto overscroll-contain bg-card text-[0.8125rem] outline-none select-none focus-visible:inset-ring focus-visible:inset-ring-foreground/30"
      {...events}
    >
      <div className="relative" style={{ width: layout.total, height: height + covered }}>
        <div role="row" aria-rowindex={1} className="sticky top-0 z-30 flex bg-muted text-xs text-muted-foreground" style={{ height: headHeight }}>
          <div className="sticky left-0 z-1 shrink-0 border-r border-b bg-muted" style={{ width: headWidth }} />
          {layout.width.map((width, column) => (
            <div
              key={column}
              role="columnheader"
              aria-colindex={column + 2}
              style={{ width, ...(column < freeze && { left: layout.left[column] }) }}
              className={cn("grid shrink-0 place-items-center border-r border-b bg-muted", column < freeze && "sticky", column >= top.column && column <= end.column && "font-semibold text-foreground")}
            >
              {columnName(column)}
            </div>
          ))}
        </div>

        {Array.from({ length: rows }, (_, row) => {
          const texts = layout.width.map((_, column) => {
            const address = addressOf({ column, row })
            const level = preview?.ripple.level.get(address)
            const changed = preview !== null && level !== undefined && level <= preview.step
            const before = showCell(address, cells, values)
            return { address, level, changed, before, text: changed ? showCell(address, shown, preview.ripple.now.values) : before }
          })
          return (
            <div key={row} role="row" aria-rowindex={row + 2} className="flex" style={{ height: rowHeight }}>
              <div role="rowheader" className={cn("sticky left-0 z-21 grid shrink-0 place-items-center border-r border-b bg-muted text-xs text-muted-foreground", row >= top.row && row <= end.row && "font-semibold text-foreground")} style={{ width: headWidth }}>
                {row + 1}
              </div>
              {texts.map(({ address, level, changed, before, text }, column) => {
                const value = (changed ? preview!.ripple.now.values : values).get(address) ?? null
                const cell = (changed ? shown : cells)[address]
                const align = cell?.align ?? (typeof value === "number" ? "right" : typeof value === "boolean" || isError(value) ? "center" : "left")
                let room = layout.width[column]!
                // As in any sheet, long text runs on over empty cells. Only text that was typed, not a result.
                if (align === "left" && text && !isFormula(cell?.input ?? "")) for (let next = column + 1; next < columns && !texts[next]!.text; next++) room += layout.width[next]!
                return (
                  <Cell
                    key={address}
                    id={`${id}-${address}`}
                    address={address}
                    column={column}
                    pick={picks.has(address) ? (picks.get(address) ? "in" : "out") : null}
                    name={picks.has(address) ? nameOf(address) : undefined}
                    text={text}
                    was={changed ? before : null}
                    look={!changed ? "plain" : level === preview!.front ? "front" : preview!.ripple.edited.includes(address) ? "edited" : "changed"}
                    align={align}
                    width={layout.width[column]!}
                    room={room}
                    frozen={column < freeze ? layout.left[column]! : null}
                    strong={cell?.strong ?? false}
                    doubt={Boolean(cell?.unsure)}
                    flagged={isError(value) || (changed && preview!.flagged.has(address))}
                    selected={column >= top.column && column <= end.column && row >= top.row && row <= end.row}
                  />
                )
              })}
            </div>
          )
        })}

        {preview && <Threads preview={preview} trail={trail} layout={layout} height={height} />}

        {reads.map((range) => {
          const corners = cornersOf(range)
          if (!corners || corners[0].column >= columns || corners[0].row >= rows) return null
          return <span key={range} aria-hidden data-slot="living-sheet-read" className="pointer-events-none absolute z-10 rounded-sm border border-dashed border-foreground/50 bg-foreground/3" style={layout.box(...corners)} />
        })}

        {eye && (
          <span
            aria-hidden
            data-slot="living-sheet-eye"
            className="pointer-events-none absolute z-22 rounded-md bg-foreground/5 inset-ring-[1.5px] inset-ring-foreground/60 transition-[left,top,width,height] duration-500 ease-spring motion-reduce:transition-none"
            style={layout.box(...eye)}
          />
        )}

        {/* The selection sits above frozen columns only when it is in one, so it can't slide over them. */}
        {top.column >= freeze && <span aria-hidden className="pointer-events-none absolute z-11 border-2 border-foreground bg-foreground/4" style={layout.box(top, end)} />}
        {top.column < freeze && (
          <span aria-hidden className="pointer-events-none absolute left-0 z-22 w-full" style={{ top: layout.box(top, end).top }}>
            <span className="sticky block border-2 border-foreground bg-foreground/4" style={{ left: layout.left[top.column], width: layout.box(top, end).width, height: layout.box(top, end).height }} />
          </span>
        )}

        {card && (
          <>
            {spot && spot.line[2] + spot.line[3] > 0 && (
              <svg aria-hidden width={layout.total} height={height + covered} fill="none" style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none" }} className="z-23 stroke-foreground">
                <path d={`M${spot.line[0]} ${spot.line[1]}L${spot.line[2]} ${spot.line[3]}`} />
                <circle cx={spot.line[0]} cy={spot.line[1]} r={2.5} className="fill-foreground stroke-none" />
              </svg>
            )}
            <div
              ref={cardBox}
              // A key press in the card is not for the sheet, except Escape.
              onKeyDown={(event) => event.key !== "Escape" && event.stopPropagation()}
              onCopy={(event) => event.stopPropagation()}
              onDoubleClick={(event) => event.stopPropagation()}
              className="absolute z-24"
              style={{ width: cardWidth, left: spot?.left ?? 0, top: spot?.top ?? 0 }}
            >
              {card}
            </div>
          </>
        )}

        {editor && (
          <input
            ref={editor.ref}
            aria-label={`Edit ${active}`}
            value={editor.text}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => editor.onChange(event.target.value)}
            onKeyDown={(event) => (event.stopPropagation(), editor.onKeyDown(event))}
            onCopy={(event) => event.stopPropagation()}
            onCut={(event) => event.stopPropagation()}
            onPaste={(event) => event.stopPropagation()}
            onBlur={editor.onBlur}
            onDoubleClick={(event) => event.stopPropagation()}
            style={{ ...layout.box(selection.from, selection.from), width: `max(${layout.width[selection.from.column]}px, ${editor.text.length + 4}ch)` }}
            className="absolute z-40 border-2 border-foreground bg-card px-2 text-[0.8125rem] shadow-lift outline-none select-text"
          />
        )}
      </div>
    </div>
  )
}
