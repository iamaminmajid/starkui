"use client"

import { cn } from "@/lib/utils"
import { Dot, DoubtMark, outlined, small, surface, type DraftEdit } from "@/registry/default/components/living-sheet/agent-bar"
import { isFormula } from "@/registry/default/lib/living-sheet/formula"

export type Box = { left: number; top: number; width: number; height: number }
export type Spot = { left: number; top: number; /** From the cell to the card. */ line: [number, number, number, number] }

const gap = 12
const stride = 32
const hits = (a: Box, b: Box) => a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height

/**
 * Finds a place for a card near a cell where it covers the fewest numbers.
 * `view` is the part of the sheet that can be seen. `full` are the cells with something in them, and how much covering each one hurts.
 */
export function placeCard(cell: Box, size: { width: number; height: number }, view: Box, full: { box: Box; weight: number }[]): Spot {
  const [right, bottom] = [view.left + view.width, view.top + view.height]
  const keep = (value: number, least: number, most: number) => Math.max(least, Math.min(value, most))
  const across = keep(cell.left, view.left, right - size.width)
  const down = keep(cell.top, view.top, bottom - size.height)
  // Beside a cell, the card can also reach up, to where there is less to cover.
  const beside = [down, keep(cell.top + cell.height - size.height, view.top, bottom - size.height)]
  let best: { spot: Spot; cost: number } | null = null
  for (let far = 0; far < 9; far++) {
    const away = gap + far * stride
    const x = cell.left + 10
    const y = cell.top + cell.height / 2
    const spots: [Spot, number][] = [
      ...beside.map((top): [Spot, number] => [{ left: cell.left + cell.width + away, top, line: [cell.left + cell.width, y, cell.left + cell.width + away, y] }, 1]),
      [{ left: across, top: cell.top + cell.height + away, line: [x, cell.top + cell.height, x, cell.top + cell.height + away] }, 0.5],
      [{ left: across, top: cell.top - away - size.height, line: [x, cell.top, x, cell.top - away] }, 0.5],
      ...beside.map((top): [Spot, number] => [{ left: cell.left - away - size.width, top, line: [cell.left, y, cell.left - away, y] }, 1]),
    ]
    for (const [spot, perStep] of spots) {
      if (spot.left < view.left || spot.top < view.top || spot.left + size.width > right || spot.top + size.height > bottom) continue
      const cost = far * perStep + full.reduce((sum, { box, weight }) => sum + (hits({ ...spot, ...size }, box) ? weight : 0), 0)
      if (!best || cost < best.cost) best = { spot, cost }
    }
  }
  return best?.spot ?? { left: across, top: keep(cell.top + cell.height + gap, view.top, Math.max(view.top, bottom - size.height)), line: [0, 0, 0, 0] }
}

export type CellCardProps = {
  name: string
  value: string
  was: string | null
  edit: DraftEdit | null
  unsure?: string
  /** What else a person would want to know about this cell. */
  alerts: string[]
  onToggle: () => void
  onChange: () => void
  /** Left out when there is nothing to check yet. */
  onChecked?: () => void
}

/** The few words behind a mark on a cell. */
export function CellCard({ name, value, was, edit, unsure, alerts, onToggle, onChange, onChecked }: CellCardProps) {
  const reason = edit && !edit.yours && [edit.why, edit.basis && `From ${edit.basis}.`].filter(Boolean).join(" ")
  return (
    <div role="group" aria-label={name} data-slot="living-sheet-card" className={cn(surface, "animate-agent-in p-3 text-left text-xs/4.5 whitespace-normal select-text motion-reduce:animate-none")}>
      <p className="flex items-baseline gap-2 text-muted-foreground">
        <span className="mr-auto min-w-0 truncate">{name}</span>
        {edit?.yours && <span className="shrink-0">Yours</span>}
        {edit?.off && <span className="shrink-0">Left out</span>}
      </p>
      <p className="mt-0.5 flex items-baseline gap-2">
        <span className="min-w-0 truncate text-xl/7 font-semibold tracking-tight tabular-nums">{value || "empty"}</span>
        {was !== null && was !== value && <s className="truncate text-muted-foreground tabular-nums">{was || "empty"}</s>}
      </p>
      {edit && isFormula(edit.input) && <p className="truncate text-muted-foreground tabular-nums">{edit.input}</p>}
      {alerts.map((text) => (
        <p key={text} className="mt-1.5 flex gap-2 text-pretty"><span className="mt-1.25 flex shrink-0"><Dot /></span>{text}</p>
      ))}
      {unsure && <p className="mt-1.5 flex gap-1.5 text-pretty"><DoubtMark label="Not checked" />{unsure}</p>}
      {reason && <p className="mt-1.5 text-pretty text-muted-foreground">{reason}</p>}
      {edit && !edit.yours && !reason && !unsure && <p className="mt-1.5 flex gap-2"><span className="mt-1.25 flex shrink-0"><Dot /></span>The agent didn’t say why.</p>}
      {edit ? (
        <div className="mt-2.5 flex gap-1.5">
          <button type="button" onClick={onChange} className={outlined}>Change</button>
          <button type="button" onClick={onToggle} className={cn(small, "text-muted-foreground hover:bg-muted hover:text-foreground")}>{edit.off ? "Put back" : "Leave out"}</button>
        </div>
      ) : (
        onChecked && <button type="button" onClick={onChecked} className={cn(outlined, "mt-2.5")}>I checked this</button>
      )}
    </div>
  )
}
