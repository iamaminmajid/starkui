"use client"

import * as React from "react"
import { Check, ChevronRight, Redo2, Undo2 } from "lucide-react"

import { cn } from "@/lib/utils"
import { AskBar, chip, count, Dot, DoubtMark, DraftBar, focus, icon, More, surface, WorkBar, type DraftEdit, type Message } from "@/registry/default/components/living-sheet/agent-bar"
import { CellCard } from "@/registry/default/components/living-sheet/cell-card"
import { addressOf, columnName, cornersOf, errorTexts, isError, isFormula, moveFormula, placeOf, readFormula, type Place } from "@/registry/default/lib/living-sheet/formula"
import { headWidth, rangeOf, rowHeight, SheetGrid, type Selection } from "@/registry/default/components/living-sheet/grid"
import { applyEdits, calculate, cellsIn, doubtsBehind, findings, inWords, nameOf, namesOf, pathTo, showCell, showValue, trace, type SheetCells, type SheetEdit, type SheetProposal } from "@/registry/default/lib/living-sheet/ripple"

export type SheetRequest = {
  text: string
  /** The sheet when the person asked. Use `sheetAsText` to give it to a model. */
  cells: SheetCells
  /** What the person had selected, such as "B4" or "B8:G11". */
  selection: string
  /** Aborted when the person presses Stop. */
  signal: AbortSignal
  /** Tells the person what the agent does now, and which cells it looks at. */
  show: (progress: { doing?: string; reading?: string }) => void
}

/** One change, several ways to do it, or a text when there is nothing to change. */
export type SheetAnswer = SheetProposal | SheetProposal[] | string

export type LivingSheetProps = Omit<React.ComponentProps<"section">, "title" | "children"> & {
  title: string
  cells: SheetCells
  /**
   * Called for what a person types, and for an agent's edits only after the person applies them.
   * Pass the same object back as `cells`: undo stops where the cells were changed from outside.
   */
  onCellsChange: (cells: SheetCells) => void
  /** Asks your agent. Nothing it returns touches the sheet until the person applies it. Reject if it failed. */
  onAsk: (request: SheetRequest) => Promise<SheetAnswer>
  /** Results to keep an eye on, shown large above the sheet. */
  watch?: { cell: string; label?: string }[]
  suggestions?: string[]
  /** A short note about what this shows, behind a small "i" next to the title. */
  about?: React.ReactNode
  /** The least number of columns and rows. The sheet grows with what is in it. */
  columns?: number
  rows?: number
  /** Column widths in pixels, such as { A: 180 }. On a wide screen, all columns grow a little to fill it. */
  widths?: Record<string, number>
  defaultWidth?: number
  /** How many columns stay in view while scrolling sideways. */
  freeze?: number
  /** Called when a person applied an agent's change. `edits` is what really went in, with their own corrections. */
  onApply?: (proposal: SheetProposal, edits: SheetEdit[]) => void
}

type Choice = { off: string[]; yours: Record<string, string> }
const noChoice: Choice = { off: [], yours: {} }

const calm = () => typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)

/** Moves through the levels of a ripple. Starts over when `run` changes, faster if it is the same change with a small difference. */
function useRipplePlay(run: string | null, last: number) {
  const [state, setState] = React.useState({ run, step: -1, playing: false, fast: false })
  let now = state
  if (state.run !== run) {
    const still = run === null || calm()
    now = { run, step: still ? last : -1, playing: !still, fast: Boolean(run && state.run && run.split("\n")[0] === state.run.split("\n")[0]) }
    setState(now)
  }
  const { step, playing, fast } = now
  const beat = fast ? Math.min(220, Math.max(80, 1300 / (last + 2))) : Math.min(480, Math.max(150, 3400 / (last + 2)))
  React.useEffect(() => {
    if (!playing) return
    const timer = setTimeout(() => setState((current) => (current.step >= last ? { ...current, playing: false } : { ...current, step: current.step + 1 })), beat)
    return () => clearTimeout(timer)
  }, [playing, step, last, beat])
  return {
    // Turning an edit off can shorten the ripple.
    step: Math.min(step, last),
    front: playing || step < last ? Math.min(step, last) : null,
    playing,
    go: (to: number) => setState((current) => ({ ...current, step: to, playing: false })),
    toggle: () => setState((current) => (current.playing ? { ...current, playing: false } : { ...current, playing: true, fast: false, step: current.step >= last ? -1 : current.step })),
  }
}

/** Counts from the old number to the new one. */
function useRolling(target: number | null): number | null {
  const [shown, setShown] = React.useState(target)
  const latest = React.useRef(target)
  React.useEffect(() => {
    const from = latest.current
    if (from === target) return
    if (from === null || target === null || calm()) {
      latest.current = target
      return setShown(target)
    }
    const start = performance.now()
    let frame = requestAnimationFrame(function roll(time) {
      const part = Math.min(1, Math.max(0, (time - start) / 420))
      latest.current = part === 1 ? target : from + (target - from) * (1 - (1 - part) ** 3)
      setShown(latest.current)
      if (part < 1) frame = requestAnimationFrame(roll)
    })
    return () => cancelAnimationFrame(frame)
  }, [target])
  return target === null ? null : shown
}

type FigureProps = { label: string; cell: string; cells: SheetCells; values: Map<string, ReturnType<typeof readValue>>; was: string | null; doubts: string[]; flagged: boolean; onShow: () => void }
const readValue = (address: string, values: ReturnType<typeof calculate>["values"]) => values.get(address) ?? null

function Figure({ label, cell, cells, values, was, doubts, flagged, onShow }: FigureProps) {
  const value = values.get(cell) ?? null
  const rolling = useRolling(typeof value === "number" ? value : null)
  const text = rolling !== null && rolling !== value ? showValue(rolling, cells[cell]?.format) : showCell(cell, cells, values)
  return (
    <button type="button" onClick={onShow} data-slot="living-sheet-figure" className={cn("shrink-0 rounded-lg px-2 py-0.5 text-left transition-colors hover:bg-muted", focus)}>
      <span className="block text-xs/4.5 text-muted-foreground">{label}</span>
      <span className="flex items-center gap-2 tabular-nums">
        <span className={cn("text-2xl/7 font-semibold tracking-tight", flagged && "text-attention")}>{text || "–"}</span>
        {doubts.length > 0 && <DoubtMark label={`${count(doubts.length, "number")} not checked`} />}
        {was !== null && (
          <span className="self-end text-xs/6 text-muted-foreground">
            <span className="sr-only">was </span>
            <s>{was || "empty"}</s>
          </span>
        )}
      </span>
    </button>
  )
}

type Move = { before: SheetCells; after: SheetCells }

export function LivingSheet({
  title,
  cells,
  onCellsChange,
  onAsk,
  watch = [],
  suggestions = [],
  about,
  columns: leastColumns = 12,
  rows: leastRows = 24,
  widths = {},
  defaultWidth = 96,
  freeze = 0,
  onApply,
  className,
  ...props
}: LivingSheetProps) {
  const id = React.useId()
  const root = React.useRef<HTMLElement>(null)
  const grid = React.useRef<HTMLDivElement>(null)
  const input = React.useRef<HTMLInputElement>(null)
  const bar = React.useRef<HTMLInputElement>(null)

  const [selection, setSelection] = React.useState<Selection>({ from: { column: 0, row: 0 }, to: { column: 0, row: 0 } })
  const [editing, setEditing] = React.useState<{ text: string; place: "cell" | "bar" } | null>(null)
  // Closing a field moves the focus, which fires its blur before React has rendered again. This keeps it from saving twice, or after Escape.
  const isEditing = React.useRef(false)
  const pointed = React.useRef(false)
  const edit = (next: { text: string; place: "cell" | "bar" }) => {
    isEditing.current = true
    setEditing(next)
  }
  const [done, setDone] = React.useState<{ past: Move[]; next: Move[] }>({ past: [], next: [] })
  const copied = React.useRef<{ text: string; from: Place; inputs: string[][] } | null>(null)

  const [work, setWork] = React.useState<{ request: string; doing: string; reading: string | null } | null>(null)
  const [lastRequest, setLastRequest] = React.useState<string | null>(null)
  const [message, setMessage] = React.useState<Message | null>(null)
  const [draft, setDraft] = React.useState<{ proposals: SheetProposal[]; current: string } | null>(null)
  const [choices, setChoices] = React.useState<Record<string, Choice>>({})
  const [applied, setApplied] = React.useState<Move | null>(null)
  /** What the agent couldn't check about changes that are in the sheet. Stays until a person checked it. */
  const [notes, setNotes] = React.useState<{ text: string; move: Move }[]>([])
  const [listing, setListing] = React.useState(false)
  /** Whether the selected cell shows its card. */
  const [details, setDetails] = React.useState(false)
  const nextLook = React.useRef(0)
  const stop = React.useRef<AbortController | null>(null)
  React.useEffect(() => () => stop.current?.abort(), [])

  const [view, setView] = React.useState({ width: 0, height: 0 })
  React.useLayoutEffect(() => {
    const element = grid.current
    if (!element || typeof ResizeObserver === "undefined") return
    const measure = () => setView((now) => (now.width === element.clientWidth && now.height === element.clientHeight ? now : { width: element.clientWidth, height: element.clientHeight }))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  const narrow = view.width > 0 && view.width < 640

  // The sheet and the preview

  const calculated = React.useMemo(() => calculate(cells), [cells])
  const proposal = draft?.proposals.find((item) => item.id === draft.current) ?? null
  const choice = (proposal && choices[proposal.id]) || noChoice

  const filled = [...Object.keys(cells), ...(proposal?.edits.map((edit) => edit.cell) ?? [])].flatMap((address) => placeOf(address) ?? [])
  // A small sheet. Far-off cells would draw thousands of empty ones.
  const lastColumn = Math.max(0, ...filled.map(({ column }) => column + 1))
  // On a wide screen the filled columns grow. Empty ones fill what is left.
  const natural = Array.from({ length: lastColumn }, (_, column) => widths[columnName(column)] ?? defaultWidth).reduce((sum, width) => sum + width, 0)
  const stretch = natural > 0 ? Math.min(1.5, Math.max(1, (view.width - headWidth) / natural)) : 1
  const wide = Math.floor(defaultWidth * stretch)
  const wideColumns = Object.fromEntries(Object.entries(widths).map(([column, width]) => [column, Math.floor(width * stretch)]))
  const columns = Math.min(52, Math.max(leastColumns, lastColumn, lastColumn + Math.ceil((view.width - headWidth - natural * stretch) / wide)))
  const rows = Math.min(500, Math.max(leastRows, Math.ceil(view.height / rowHeight), ...filled.map(({ row }) => row + 3)))
  const hidden = Object.keys(cells).filter((address) => ((place) => place && (place.column >= columns || place.row >= rows))(placeOf(address))).length
  const inSheet = (address: string) => {
    const place = placeOf(address)
    return place !== null && place.column < columns && place.row < rows
  }

  const edits: DraftEdit[] = proposal
    ? [
        ...proposal.edits
          .filter((edit) => inSheet(edit.cell))
          .map((edit) => {
            const typed = choice.yours[edit.cell]
            const off = choice.off.includes(edit.cell)
            return typed === undefined || typed === edit.input ? { ...edit, off, yours: false } : { cell: edit.cell, input: typed, off, yours: true }
          }),
        ...Object.entries(choice.yours)
          .filter(([cell]) => !proposal.edits.some((edit) => edit.cell === cell))
          .map(([cell, typed]) => ({ cell, input: typed, off: choice.off.includes(cell), yours: true })),
      ]
    : []
  const run = proposal && `${proposal.id}\n${JSON.stringify(edits.filter((edit) => !edit.off).map(({ cell, input }) => [cell, input]))}`
  const live = edits.filter((edit) => !edit.off)
  // `run` stands for the edits, which are a new list on every render.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ripple = React.useMemo(() => (run ? trace(cells, live, calculated) : null), [run, cells, calculated])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const found = React.useMemo(() => (ripple ? findings(cells, ripple, live) : []), [ripple])
  const flagged = React.useMemo(() => new Set(found.filter(({ kind }) => kind === "below-zero" || kind === "error").flatMap((item) => item.cells)), [found])
  const play = useRipplePlay(run, ripple?.last ?? 0)
  const preview = ripple && { ripple, step: play.step, front: play.front, flagged }

  const isNew = (address: string) => Boolean(ripple && (ripple.level.get(address) ?? Infinity) <= play.step)
  const cellsNow = ripple && play.step >= 0 ? ripple.after : cells
  const active = addressOf(selection.from)
  const range = rangeOf(selection)
  const activeInput = (isNew(active) ? ripple!.after : cells)[active]?.input ?? ""
  const activeValue = (isNew(active) ? ripple!.now : calculated).values.get(active) ?? null
  const activeFormula = isFormula(activeInput) ? readFormula(activeInput) : null
  const path = React.useMemo(() => (ripple?.level.has(active) ? pathTo(active, ripple) : null), [ripple, active])

  // Changing cells

  const commit = (next: SheetCells) => {
    const move = { before: cells, after: next }
    // A host can also change the cells itself. Then the steps from before no longer fit.
    setNotes((now) => now.filter((note) => !done.next.includes(note.move)))
    setDone(({ past }) => ({ past: [...(past.at(-1)?.after === cells ? past : []), move].slice(-100), next: [] }))
    onCellsChange(next)
    return move
  }
  const change = (inputs: Record<string, string>) => {
    if (proposal) {
      const yours = { ...choice.yours }
      // Typed again moves to the end, so undo takes back the latest one.
      for (const [cell, text] of Object.entries(inputs)) (delete yours[cell], (yours[cell] = text))
      setChoices({ ...choices, [proposal.id]: { off: choice.off.filter((cell) => !(cell in inputs)), yours } })
      return
    }
    const next = applyEdits(cells, Object.entries(inputs).map(([cell, text]) => ({ cell, input: text })))
    for (const cell of Object.keys(inputs)) if (!next[cell]!.input && !next[cell]!.format && !next[cell]!.strong) delete next[cell]
    commit(next)
  }
  const canUndo = proposal ? Object.keys(choice.yours).length > 0 : done.past.at(-1)?.after === cells
  const canRedo = !proposal && done.next[0]?.before === cells
  const undo = () => {
    if (!canUndo) return
    if (proposal) {
      const yours = { ...choice.yours }
      delete yours[Object.keys(yours).at(-1)!]
      return setChoices({ ...choices, [proposal.id]: { ...choice, yours } })
    }
    const move = done.past.at(-1)!
    setDone({ past: done.past.slice(0, -1), next: [move, ...done.next] })
    if (applied === move) {
      setApplied(null)
      setMessage({ text: "Taken back", kind: "note" })
    }
    onCellsChange(move.before)
  }
  const redo = () => {
    if (!canRedo) return
    const [move, ...next] = done.next
    setDone({ past: [...done.past, move!], next })
    onCellsChange(move!.after)
  }

  // Moving around

  const within = ({ column, row }: Place): Place => ({ column: Math.min(columns - 1, Math.max(0, column)), row: Math.min(rows - 1, Math.max(0, row)) })
  const select = (place: Place, extend = false) => {
    setDetails(!extend)
    setSelection((current) => (extend ? { from: current.from, to: within(place) } : { from: within(place), to: within(place) }))
  }
  const show = (address: string) => {
    const place = placeOf(address)
    if (!place) return
    select(place)
    if (ripple && !isNew(address)) play.go(ripple.last)
    root.current?.scrollIntoView?.({ block: "nearest", behavior: calm() ? "auto" : "smooth" })
  }

  const open = (text = activeInput) => edit({ text, place: "cell" })
  React.useEffect(() => {
    if (editing?.place !== "cell") return
    input.current?.focus({ preventScroll: true })
    const end = input.current?.value.length ?? 0
    input.current?.setSelectionRange(end, end)
  }, [editing?.place])

  const finish = (step?: Place) => {
    if (!editing || !isEditing.current) return
    isEditing.current = false
    setEditing(null)
    if (editing.text !== activeInput) change({ [active]: editing.text })
    if (step) {
      grid.current?.focus({ preventScroll: true })
      select({ column: selection.from.column + step.column, row: selection.from.row + step.row })
    }
  }
  const cancel = () => {
    isEditing.current = false
    setEditing(null)
    grid.current?.focus({ preventScroll: true })
  }
  const onEditorKey = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return
    if (event.key === "Enter") (event.preventDefault(), finish({ column: 0, row: event.shiftKey ? -1 : 1 }))
    else if (event.key === "Tab") (event.preventDefault(), finish({ column: event.shiftKey ? -1 : 1, row: 0 }))
    else if (event.key === "Escape") (event.preventDefault(), cancel())
  }

  /** While a formula waits for a cell, pressing one writes its address, as in any sheet. */
  const point = (place: Place) => {
    if (!editing?.text.startsWith("=")) return false
    const field = editing.place === "cell" ? input.current : bar.current
    const at = field?.selectionStart ?? editing.text.length
    if (!/[=+\-*/^&<>(,;:]\s*$/.test(editing.text.slice(0, at))) return false
    pointed.current = true
    const address = addressOf(place)
    edit({ ...editing, text: editing.text.slice(0, at) + address + editing.text.slice(field?.selectionEnd ?? at) })
    requestAnimationFrame(() => field?.setSelectionRange(at + address.length, at + address.length))
    return true
  }

  const onGridKey = (event: React.KeyboardEvent) => {
    const { key, shiftKey: extend } = event
    const command = event.metaKey || event.ctrlKey
    const from = extend ? selection.to : selection.from
    const step = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[key]
    const take = () => event.preventDefault()
    if (step) {
      take()
      let next = { column: from.column + step[0]!, row: from.row + step[1]! }
      if (command) {
        // Jumps to the edge of the filled part, or to the next filled cell.
        const full = ({ column, row }: Place) => Boolean(cellsNow[addressOf({ column, row })]?.input)
        const inside = ({ column, row }: Place) => column >= 0 && row >= 0 && column < columns && row < rows
        const along = full(from) && full(next)
        while (inside(next)) {
          const after = { column: next.column + step[0]!, row: next.row + step[1]! }
          if (!inside(after) || (along ? !full(after) : full(next))) break
          next = after
        }
      }
      select(next, extend)
    } else if (command) {
      const lower = key.toLowerCase()
      if (lower === "z") (take(), extend ? redo() : undo())
      else if (lower === "y") (take(), redo())
      else if (lower === "a") (take(), setSelection({ from: { column: 0, row: 0 }, to: { column: columns - 1, row: rows - 1 } }))
      else if (key === "Home") (take(), select({ column: 0, row: 0 }, extend))
    } else if (key === "Tab") {
      // At the edge of the sheet, Tab leaves it, so nobody gets stuck.
      const next = selection.from.column + (extend ? -1 : 1)
      if (next >= 0 && next < columns) (take(), select({ ...selection.from, column: next }))
    } else if (key === "Enter" || key === "F2") (take(), open())
    else if (key === "Escape") (select(selection.from), setDetails(false))
    else if (key === " " && edits.some((item) => item.cell === active)) (take(), toggle(active))
    else if (key === "Home") (take(), select({ ...from, column: 0 }, extend))
    else if (key === "PageDown" || key === "PageUp") (take(), select({ ...from, row: from.row + (key === "PageDown" ? 12 : -12) }, extend))
    else if (key === "Delete" || key === "Backspace") {
      take()
      const full = cellsIn(range).filter((cell) => cellsNow[cell]?.input)
      if (full.length) change(Object.fromEntries(full.map((cell) => [cell, ""])))
    } else if (key.length === 1 && !event.altKey) (take(), open(key))
  }

  const table = () => {
    const [a, b] = cornersOf(range)!
    return Array.from({ length: b.row - a.row + 1 }, (_, row) => Array.from({ length: b.column - a.column + 1 }, (_, column) => addressOf({ column: a.column + column, row: a.row + row })))
  }
  const copy = (event: React.ClipboardEvent) => {
    event.preventDefault()
    const addresses = table()
    const text = addresses.map((row) => row.map((cell) => showCell(cell, isNew(cell) ? ripple!.after : cells, isNew(cell) ? ripple!.now.values : calculated.values)).join("\t")).join("\n")
    event.clipboardData.setData("text/plain", text)
    // Other programs get what the cells show. Pasting here brings the formulas along.
    copied.current = { text, from: cornersOf(range)![0], inputs: addresses.map((row) => row.map((cell) => (isNew(cell) ? ripple!.after : cells)[cell]?.input ?? "")) }
  }
  const paste = (event: React.ClipboardEvent) => {
    event.preventDefault()
    const text = event.clipboardData.getData("text/plain").replace(/\r\n?/g, "\n").replace(/\n$/, "")
    if (!text) return
    const [corner, end] = cornersOf(range)!
    const own = copied.current?.text === text ? copied.current : null
    const block = own?.inputs ?? text.split("\n").map((line) => line.split("\t"))
    // One copied cell fills the whole selection.
    const one = block.length === 1 && block[0]!.length === 1
    const height = one ? end.row - corner.row + 1 : block.length
    const width = one ? end.column - corner.column + 1 : Math.max(...block.map((row) => row.length))
    const inputs: Record<string, string> = {}
    for (let row = 0; row < height; row++)
      for (let column = 0; column < width; column++) {
        const value = one ? block[0]![0]! : block[row]![column]
        const place = { column: corner.column + column, row: corner.row + row }
        if (value === undefined || place.column >= 52 || place.row >= 500) continue
        const from = own && { column: own.from.column + (one ? 0 : column), row: own.from.row + (one ? 0 : row) }
        inputs[addressOf(place)] = from ? moveFormula(value, place.column - from.column, place.row - from.row) : value
      }
    change(inputs)
    if (!one) setSelection({ from: corner, to: { column: corner.column + width - 1, row: corner.row + height - 1 } })
  }

  // The agent

  const ask = async (text: string) => {
    if (work || !text.trim()) return
    const control = new AbortController()
    stop.current = control
    setMessage(null)
    setApplied(null)
    setDetails(false)
    setListing(false)
    setLastRequest(text)
    setWork({ request: text, doing: "Reading the sheet", reading: null })
    try {
      const result = await onAsk({
        text,
        cells,
        selection: range,
        signal: control.signal,
        show: ({ doing, reading }) => !control.signal.aborted && setWork((current) => current && { ...current, doing: doing ?? current.doing, reading: reading ?? current.reading }),
      })
      if (control.signal.aborted) return
      const proposals = typeof result === "string" ? [] : [result].flat().filter((item) => item.edits.length > 0)
      if (proposals.length === 0) return setMessage({ text: typeof result === "string" ? result : "Nothing to change.", kind: "answer" })
      setChoices({})
      setDraft({ proposals, current: proposals[0]!.id })
      setDetails(false)
      nextLook.current = 0
    } catch {
      if (!control.signal.aborted) setMessage({ text: "That didn’t work. Your sheet is as it was.", kind: "failed" })
    } finally {
      if (stop.current === control) setWork(null)
    }
  }
  const halt = () => {
    stop.current?.abort()
    stop.current = null
    setWork(null)
    setMessage({ text: "Stopped. Nothing was changed.", kind: "note" })
  }
  const discard = () => {
    setDraft(null)
    setDetails(false)
    setListing(false)
    setMessage({ text: "Discarded. Nothing was changed.", kind: "note" })
    grid.current?.focus({ preventScroll: true })
  }
  const lost = proposal ? proposal.edits.filter((item) => !inSheet(item.cell)).map((item) => item.cell) : []
  /** What the agent couldn't check, beyond single cells. */
  const unlisted = proposal ? [...(proposal.unchecked ?? []), ...(lost.length ? [`The agent also wanted to change ${inWords(lost)}, outside this sheet. That was left out.`] : [])] : []
  const toggle = (cell: string) => proposal && setChoices({ ...choices, [proposal.id]: { ...choice, off: choice.off.includes(cell) ? choice.off.filter((item) => item !== cell) : [...choice.off, cell] } })
  const apply = () => {
    if (!proposal || !ripple) return
    const going = live.filter((edit) => ripple.edited.includes(edit.cell))
    const move = commit(ripple.after)
    setApplied(move)
    setNotes((now) => [...now, ...unlisted.map((text) => ({ text, move }))])
    setDetails(false)
    setMessage({ text: `${count(going.length, "edit")} applied, ${count(ripple.level.size - ripple.edited.length, "formula")} followed`, kind: "done" })
    setDraft(null)
    onApply?.(proposal, going.map(({ off: _, yours: __, ...edit }) => edit))
    grid.current?.focus({ preventScroll: true })
  }

  // What needs a person

  const doubtful = Object.keys(ripple?.after ?? cells).filter((cell) => (ripple?.after ?? cells)[cell]!.unsure)
  const openNotes = notes.filter((note) => !done.next.includes(note.move))
  const uncheckedCount = doubtful.length + unlisted.length + openNotes.length + (hidden > 0 ? 1 : 0)
  const lookNext = () => {
    const finding = found[nextLook.current % found.length]
    nextLook.current++
    if (finding) show(finding.cells[0]!)
  }

  // The words for the selected cell

  const name = nameOf(active, cellsNow)
  const unsure = (isNew(active) ? ripple!.after : cells)[active]?.unsure
  const error = isError(activeValue) ? errorTexts[activeValue.error] : null
  const from = path ? path.edits : activeFormula && !isError(activeFormula) ? activeFormula.reads : []
  const sources = [...new Set(from.map((read) => (read.includes(":") ? (namesOf(read.split(":")[0]!, cellsNow).row ?? read) : nameOf(read, cellsNow))))]

  const activeEdit = edits.find((item) => item.cell === active) ?? null
  const alerts = [...found.filter((finding) => finding.cells.includes(active)).map((finding) => finding.text), ...(error ? [error] : [])]
  const card = details && range === active && !editing && (activeEdit || unsure || alerts.length > 0) && (
    <CellCard
      key={active}
      name={name}
      value={showCell(active, isNew(active) ? ripple!.after : cells, isNew(active) ? ripple!.now.values : calculated.values)}
      was={isNew(active) ? showCell(active, cells, calculated.values) : null}
      edit={activeEdit}
      unsure={activeEdit?.off ? activeEdit.unsure : unsure}
      alerts={alerts}
      onToggle={() => toggle(active)}
      onChange={() => open()}
      onChecked={
        unsure && !proposal
          ? () => {
              const { unsure: _, ...rest } = cells[active]!
              commit({ ...cells, [active]: rest })
              grid.current?.focus({ preventScroll: true })
            }
          : undefined
      }
    />
  )

  const numbers = range === active ? [] : cellsIn(range).flatMap((cell) => ((value) => (typeof value === "number" ? [value] : []))((isNew(cell) ? ripple!.now : calculated).values.get(cell)))
  const sum = numbers.reduce((total, value) => total + value, 0)
  const selectedFormat = cellsNow[range === active ? active : (cellsIn(range).find((cell) => typeof calculated.values.get(cell) === "number") ?? active)]?.format

  // The bar changes when the agent starts or finishes. If that took the focus away, the sheet gets it.
  const stage = proposal ? "draft" : work ? "work" : "ask"
  const before = React.useRef(stage)
  React.useEffect(() => {
    if (before.current !== stage && document.activeElement === document.body) grid.current?.focus({ preventScroll: true })
    before.current = stage
  }, [stage])

  return (
    <section
      ref={root}
      aria-label={title}
      data-slot="living-sheet"
      data-preview={proposal ? "" : undefined}
      className={cn("@container relative flex h-[46rem] min-h-[30rem] w-full min-w-0 flex-col overflow-hidden bg-card text-sm text-card-foreground", className)}
      {...props}
    >
      <header className="flex shrink-0 flex-wrap items-center gap-x-6 gap-y-2 px-3 pt-3 pb-2.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-0.5 @6xl:max-w-56">
          <h2 className="truncate text-base font-semibold">{title}</h2>
          {about && <More label="About this">{about}</More>}
        </div>
        {watch.length > 0 && (
          <div className="relative -mx-2 flex min-w-0 gap-3 overflow-x-auto [scrollbar-width:none] @max-6xl:order-last @max-6xl:basis-full @6xl:flex-1 @6xl:gap-5 [&::-webkit-scrollbar]:hidden">
            {watch.map(({ cell, label }) => {
              const fresh = isNew(cell)
              const source = fresh ? ripple!.after : cells
              const result = fresh ? ripple!.now : calculated
              return (
                <Figure
                  key={cell}
                  cell={cell}
                  label={label ?? nameOf(cell, cells)}
                  cells={source}
                  values={result.values}
                  was={fresh ? showCell(cell, cells, calculated.values) : null}
                  doubts={doubtsBehind(cell, source, result.reads)}
                  flagged={isError(result.values.get(cell)) || (fresh && flagged.has(cell))}
                  onShow={() => show(cell)}
                />
              )
            })}
          </div>
        )}
        <div className="ml-auto flex min-h-8 shrink-0 gap-2">
          {found.length > 0 && (
            <button type="button" onClick={lookNext} aria-label={`${count(found.length, "result needs", "results need")} a look, show the next`} className={chip}>
              <Dot />
              {found.length} to look at
              <ChevronRight aria-hidden className="-mr-1 text-muted-foreground" />
            </button>
          )}
          {uncheckedCount > 0 && (
            <button type="button" aria-expanded={listing} onClick={() => setListing(!listing)} className={cn(chip, listing && "bg-muted")}>
              <DoubtMark />
              {uncheckedCount} not checked
            </button>
          )}
        </div>
      </header>

      <div className="flex shrink-0 flex-wrap items-center border-y">
        <span className="grid min-w-14 shrink-0 place-items-center self-stretch border-r px-2 text-xs font-medium text-muted-foreground tabular-nums">{range}</span>
        <input
          ref={bar}
          aria-label={`Content of ${active}`}
          value={editing ? editing.text : activeInput}
          autoComplete="off"
          spellCheck={false}
          onFocus={() => !editing && edit({ text: activeInput, place: "bar" })}
          onChange={(event) => edit({ text: event.target.value, place: "bar" })}
          onKeyDown={onEditorKey}
          onBlur={() => editing?.place === "bar" && finish()}
          className="h-9 min-w-0 flex-1 bg-transparent px-3 text-[0.8125rem] outline-none focus-visible:inset-ring focus-visible:inset-ring-foreground/30 max-md:text-base"
        />
        <p data-slot="living-sheet-note" className="min-w-0 truncate text-xs/4.5 text-muted-foreground tabular-nums @max-3xl:order-last @max-3xl:h-7 @max-3xl:basis-full @max-3xl:border-t @max-3xl:px-3 @max-3xl:py-1 @3xl:max-w-1/2 @3xl:px-2">
          {numbers.length > 1 ? (
            <>
              Sum <span className="font-medium text-foreground">{showValue(sum, selectedFormat)}</span>
              <span className="ml-3">
                Average <span className="font-medium text-foreground">{showValue(sum / numbers.length, { style: "number", digits: 2, ...selectedFormat })}</span>
              </span>
              <span className="ml-3">{count(numbers.length, "number")}</span>
            </>
          ) : (
            !activeInput || (typeof activeValue === "string" && !activeFormula) ? (
              // Holds the line on a phone, so the sheet doesn't jump.
              <span className="@3xl:hidden">{activeInput ? "Text" : "Empty"}</span>
            ) : (
              <>
                <span className="font-medium text-foreground">{name}</span>
                {sources.length > 0 && <> <span aria-hidden>←</span><span className="sr-only">follows from</span> {inWords(sources)}</>}
                {ripple?.steady.includes(active) && ", stays the same"}
              </>
            )
          )}
        </p>
        <button type="button" aria-label="Undo" disabled={!canUndo} onClick={undo} className={icon}>
          <Undo2 aria-hidden />
        </button>
        <button type="button" aria-label="Redo" disabled={!canRedo} onClick={redo} className={cn(icon, "mr-1 sm:mr-3")}>
          <Redo2 aria-hidden />
        </button>
      </div>

      <SheetGrid
        id={id}
        label={title}
        cells={cells}
        values={calculated.values}
        preview={preview}
        columns={columns}
        rows={rows}
        widths={wideColumns}
        defaultWidth={wide}
        freeze={freeze}
        selection={selection}
        reads={!proposal && !work && activeFormula && !isError(activeFormula) ? activeFormula.reads : []}
        reading={work?.reading ?? null}
        trail={path?.cells ?? null}
        picks={new Map(edits.map((item) => [item.cell, !item.off]))}
        nameOf={(address) => nameOf(address, cells)}
        onToggle={toggle}
        card={narrow ? null : card}
        covered={narrow && proposal ? 128 : 84}
        gridRef={grid}
        editor={editing?.place === "cell" ? { ref: input, text: editing.text, onChange: (text) => edit({ text, place: "cell" }), onKeyDown: onEditorKey, onBlur: () => finish() } : null}
        onPress={(place, event) => {
          if (point(place)) return
          if (editing) finish()
          if (message && message.kind !== "answer" && message.kind !== "failed") setMessage(null)
          setListing(false)
          select(place, event.shiftKey)
        }}
        onDrag={(place) => !editing && select(place, addressOf(place) !== active)}
        onOpen={() => open()}
        // The field keeps the focus while people point at cells for their formula.
        onMouseDown={(event) => {
          if (pointed.current) event.preventDefault()
          pointed.current = false
        }}
        onKeyDown={onGridKey}
        onCopy={copy}
        onCut={(event) => {
          copy(event)
          const full = cellsIn(range).filter((cell) => cellsNow[cell]?.input)
          if (full.length) change(Object.fromEntries(full.map((cell) => [cell, ""])))
        }}
        onPaste={paste}
      />

      {listing && uncheckedCount > 0 && (
        <div data-slot="living-sheet-unchecked" className={cn(surface, "absolute top-14 right-3 z-50 max-h-[calc(100%-10rem)] w-80 max-w-[calc(100%-1.5rem)] animate-agent-in overflow-y-auto p-1.5 text-xs/4.5 motion-reduce:animate-none sm:right-5")}>
          <ul aria-label="Not checked">
            {doubtful.map((cell) => (
              <li key={cell}>
                <button type="button" onClick={() => (setListing(false), show(cell))} className={cn("flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-muted", focus)}>
                  <span className="min-w-0 truncate font-medium">{nameOf(cell, ripple?.after ?? cells)}</span>
                  <span className="mr-auto tabular-nums">{showCell(cell, ripple?.after ?? cells, (ripple?.now ?? calculated).values)}</span>
                  <ChevronRight aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
                </button>
              </li>
            ))}
            {unlisted.map((text) => <li key={text} className="px-2 py-1.5 text-pretty">{text}</li>)}
            {openNotes.map((note) => (
              <li key={note.text} className="flex items-start gap-2 py-1.5 pr-1 pl-2">
                <span className="mr-auto min-w-0 text-pretty">{note.text}</span>
                <button type="button" aria-label={`I checked this: ${note.text}`} title="I checked this" onClick={() => setNotes(notes.filter((item) => item !== note))} className={cn(icon, "size-7 border")}>
                  <Check aria-hidden />
                </button>
              </li>
            ))}
            {hidden > 0 && <li className="px-2 py-1.5 text-pretty">{count(hidden, "cell")} further out can’t be shown, but {hidden === 1 ? "it counts" : "they count"}.</li>}
          </ul>
        </div>
      )}

      <div className="pointer-events-none absolute inset-x-3 bottom-3 z-40 mx-auto max-w-[52rem] *:pointer-events-auto sm:bottom-4">
        {narrow && card && <div data-slot="living-sheet-sheet" className="mb-2 max-h-64 overflow-y-auto rounded-2xl shadow-lift">{card}</div>}
        {proposal && ripple ? (
          <DraftBar
            proposals={draft!.proposals}
            current={proposal}
            onPick={(current) => {
              setDetails(false)
              setListing(false)
              nextLook.current = 0
              setDraft({ ...draft!, current })
            }}
            request={lastRequest}
            ripple={ripple}
            play={play}
            onApply={apply}
            onDiscard={discard}
          />
        ) : work ? (
          <WorkBar doing={work.doing} onStop={halt} />
        ) : (
          !(narrow && card) && (
            <AskBar
              onAsk={(text) => void ask(text)}
              message={message}
              onClose={() => setMessage(null)}
              onUndo={message?.kind === "done" && applied !== null && done.past.at(-1) === applied && canUndo ? undo : undefined}
              onRetry={message?.kind === "failed" && lastRequest ? () => void ask(lastRequest) : undefined}
              suggestions={suggestions}
              selected={!activeInput ? null : typeof activeValue === "string" && !activeFormula ? activeValue : name}
            />
          )
        )}
      </div>
      <p role="status" className="sr-only">
        {proposal && ripple && play.front === null && `${proposal.title}. ${count(ripple.edited.length, "edit")}, ${count(ripple.level.size - ripple.edited.length, "formula follows", "formulas follow")}. Nothing is changed yet.`}
      </p>
    </section>
  )
}
