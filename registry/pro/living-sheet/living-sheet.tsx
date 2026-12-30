"use client"

import * as React from "react"
import { Pause, Play, Redo2, Undo2 } from "lucide-react"

import { cn } from "@/lib/utils"
import { AskView, button, count, DraftView, focus, type Applied, type DraftEdit } from "./agent-panel"
import { addressOf, cornersOf, errorTexts, isError, isFormula, moveFormula, placeOf, readFormula, type Place } from "./formula"
import { rangeOf, SheetGrid, type Selection } from "./grid"
import { applyEdits, calculate, cellsIn, doubtsBehind, findings, inWords, nameOf, namesOf, pathTo, showCell, showValue, trace, type SheetCells, type SheetEdit, type SheetProposal } from "./ripple"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const needsPerson =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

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
  /** The least number of columns and rows. The sheet grows with what is in it. */
  columns?: number
  rows?: number
  /** Column widths in pixels, such as { A: 180 }. */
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
    <button type="button" onClick={onShow} data-slot="living-sheet-figure" className={cn("min-w-40 flex-1 px-4 py-2.5 text-left transition-colors hover:bg-muted sm:px-5", focus, "focus-visible:-outline-offset-2")}>
      <span className="block truncate text-xs/4.5 text-muted-foreground">{label}</span>
      <span className="flex items-baseline gap-2">
        <span className={cn("shrink-0 text-xl/7 font-semibold tracking-tight", flagged && "text-attention")}>{text || "–"}</span>
        {was !== null && (
          <span className="min-w-0 truncate text-xs text-muted-foreground">
            <span className="sr-only">was </span>
            <s>{was || "empty"}</s>
          </span>
        )}
      </span>
      {/* Always there, so nothing jumps when a preview opens. */}
      <span className="block h-4.5 truncate text-xs/4.5 text-attention">{doubts.length > 0 && `${count(doubts.length, "number")} not checked`}</span>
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
  const [answer, setAnswer] = React.useState<{ text: string; failed: boolean } | null>(null)
  const [draft, setDraft] = React.useState<{ proposals: SheetProposal[]; current: string } | null>(null)
  const [choices, setChoices] = React.useState<Record<string, Choice>>({})
  const [applied, setApplied] = React.useState<(Applied & { move: Move }) | null>(null)
  const stop = React.useRef<AbortController | null>(null)
  React.useEffect(() => () => stop.current?.abort(), [])

  // The sheet and the preview

  const calculated = React.useMemo(() => calculate(cells), [cells])
  const proposal = draft?.proposals.find((item) => item.id === draft.current) ?? null
  const choice = (proposal && choices[proposal.id]) || noChoice

  const filled = [...Object.keys(cells), ...(proposal?.edits.map((edit) => edit.cell) ?? [])].flatMap((address) => placeOf(address) ?? [])
  // A small sheet. Far-off cells would draw thousands of empty ones.
  const columns = Math.min(52, Math.max(leastColumns, ...filled.map(({ column }) => column + 1)))
  const rows = Math.min(500, Math.max(leastRows, ...filled.map(({ row }) => row + 3)))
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
    if (applied?.move === move) {
      setApplied(null)
      setAnswer({ text: "Taken back. The sheet is as it was before.", failed: false })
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
  const select = (place: Place, extend = false) => setSelection((current) => (extend ? { from: current.from, to: within(place) } : { from: within(place), to: within(place) }))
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
    else if (key === "Escape") select(selection.from)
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
    setAnswer(null)
    setApplied(null)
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
      if (proposals.length === 0) return setAnswer({ text: typeof result === "string" ? result : "The agent found nothing to change.", failed: false })
      setChoices({})
      setDraft({ proposals, current: proposals[0]!.id })
      // On a phone the sheet is above the question. Bring it back, so the ripple isn't missed.
      root.current?.scrollIntoView?.({ block: "start", behavior: calm() ? "auto" : "smooth" })
    } catch {
      if (!control.signal.aborted) setAnswer({ text: "That didn’t work. Your sheet is as it was. Try again.", failed: true })
    } finally {
      if (stop.current === control) setWork(null)
    }
  }
  const halt = () => {
    stop.current?.abort()
    stop.current = null
    setWork(null)
    setAnswer({ text: "Stopped. Nothing was changed.", failed: false })
  }
  const discard = () => {
    setDraft(null)
    setAnswer({ text: "Discarded. Nothing was changed.", failed: false })
    grid.current?.focus({ preventScroll: true })
  }
  const apply = () => {
    if (!proposal || !ripple) return
    const going = live.filter((edit) => ripple.edited.includes(edit.cell))
    const move = commit(ripple.after)
    setApplied({
      title: proposal.title,
      edits: going.length,
      followed: ripple.level.size - ripple.edited.length,
      doubts: going.flatMap((edit) => (edit.unsure ? [`${nameOf(edit.cell, ripple.after)}: ${edit.unsure}`] : [])),
      unchecked: proposal.unchecked ?? [],
      move,
    })
    setDraft(null)
    onApply?.(proposal, going.map(({ off: _, yours: __, ...edit }) => edit))
    grid.current?.focus({ preventScroll: true })
  }

  // What the bars say

  const changedNow = ripple?.level.has(active) && isNew(active)
  const unsure = (isNew(active) ? ripple!.after : cells)[active]?.unsure
  const error = isError(activeValue) ? errorTexts[activeValue.error] : null
  const note = changedNow ? (
    path && path.edits.length > 0 ? (
      <>
        was {showCell(active, cells, calculated.values) || "empty"}. It follows from {inWords(path.edits.map((cell) => nameOf(cell, cellsNow)))}.
      </>
    ) : (
      <>was {showCell(active, cells, calculated.values) || "empty"}.</>
    )
  ) : ripple?.steady.includes(active) ? (
    "stays the same, although something it reads changes."
  ) : activeFormula && !isError(activeFormula) && activeFormula.reads.length > 0 ? (
    <>comes from {inWords([...new Set(activeFormula.reads.map((read) => (read.includes(":") ? (namesOf(read.split(":")[0]!, cellsNow).row ?? read) : nameOf(read, cellsNow))))])}.</>
  ) : null

  const numbers = range === active ? [] : cellsIn(range).flatMap((cell) => ((value) => (typeof value === "number" ? [value] : []))((isNew(cell) ? ripple!.now : calculated).values.get(cell)))
  const sum = numbers.reduce((total, value) => total + value, 0)
  const selectedFormat = cellsNow[range === active ? active : (cellsIn(range).find((cell) => typeof calculated.values.get(cell) === "number") ?? active)]?.format

  const perLevel = ripple ? Array.from({ length: ripple.last + 1 }, (_, level) => [...ripple.level.values()].filter((at) => at === level).length) : []
  const most = Math.max(1, ...perLevel)
  const smallButton = cn("grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-35 [&_svg]:size-4 [&_svg]:stroke-[1.75]", focus)

  return (
    <section
      ref={root}
      aria-label={title}
      data-slot="living-sheet"
      data-preview={proposal ? "" : undefined}
      className={cn("@container min-w-0 scroll-mt-2 overflow-hidden rounded-2xl border bg-card text-sm text-card-foreground shadow-lift", className)}
      {...props}
    >
      <div className="flex h-full min-h-0 flex-col @3xl:flex-row">
        <div className="flex min-h-0 min-w-0 flex-col @max-3xl:h-[min(38rem,78dvh)] @3xl:flex-1">
          {watch.length > 0 && (
            <div className="relative flex shrink-0 divide-x overflow-x-auto border-b">
              {watch.map(({ cell, label }) => {
                const fresh = isNew(cell)
                const source = fresh ? ripple!.after : cells
                const from = fresh ? ripple!.now : calculated
                return (
                  <Figure
                    key={cell}
                    cell={cell}
                    label={label ?? nameOf(cell, cells)}
                    cells={source}
                    values={from.values}
                    was={fresh ? showCell(cell, cells, calculated.values) : null}
                    doubts={doubtsBehind(cell, source, from.reads)}
                    flagged={isError(from.values.get(cell)) || (fresh && flagged.has(cell))}
                    onShow={() => show(cell)}
                  />
                )
              })}
            </div>
          )}

          <div className="shrink-0 border-b">
            <div className="flex items-stretch">
              <span className="grid min-w-14 shrink-0 place-items-center border-r px-2 text-xs font-medium text-muted-foreground">{range}</span>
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
            </div>
            <div className="flex min-h-8 items-center gap-2 border-t bg-muted/60 px-3 py-1 text-xs/4.5">
              <p data-slot="living-sheet-note" className="mr-auto min-w-0 text-pretty text-muted-foreground @3xl:truncate">
                <span className="font-medium text-foreground">{typeof activeValue === "string" && !activeFormula ? "Text" : activeInput ? nameOf(active, cellsNow) : "Empty"}</span> {note}
                {error && <span className={needsPerson}> {error}</span>}
                {unsure && <span className="text-foreground"> <span className="font-medium text-attention">Not checked.</span> {unsure}</span>}
              </p>
              {unsure && !proposal && (
                <button
                  type="button"
                  className={cn("shrink-0 rounded-md px-1.5 py-0.5 font-medium hover:bg-foreground/7", focus)}
                  onClick={() => {
                    const { unsure: _, ...rest } = cells[active]!
                    commit({ ...cells, [active]: rest })
                    grid.current?.focus({ preventScroll: true })
                  }}
                >
                  I checked this
                </button>
              )}
            </div>
          </div>

          <SheetGrid
            id={id}
            label={title}
            cells={cells}
            values={calculated.values}
            preview={preview}
            columns={columns}
            rows={rows}
            widths={widths}
            defaultWidth={defaultWidth}
            freeze={freeze}
            selection={selection}
            reads={!proposal && !work && activeFormula && !isError(activeFormula) ? activeFormula.reads : []}
            reading={work?.reading ?? null}
            trail={path?.cells ?? null}
            gridRef={grid}
            editor={editing?.place === "cell" ? { ref: input, text: editing.text, onChange: (text) => edit({ text, place: "cell" }), onKeyDown: onEditorKey, onBlur: () => finish() } : null}
            onPress={(place, event) => {
              if (point(place)) return
              if (editing) finish()
              select(place, event.shiftKey)
            }}
            onDrag={(place) => !editing && select(place, true)}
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

          <div className="flex h-13 shrink-0 items-center gap-1 border-t px-2">
            {ripple ? (
              <>
                <button type="button" onClick={play.toggle} aria-label={play.playing ? "Pause" : "Play the changes"} className={cn(button, "size-9 bg-primary px-0 text-primary-foreground hover:opacity-90")}>
                  {play.playing ? <Pause aria-hidden className="fill-current" /> : <Play aria-hidden className="translate-x-px fill-current" />}
                </button>
                <div className="relative mx-2 h-8 min-w-0 flex-1">
                  {/* One piece for each step, as high as the number of cells that change in it. The first is the sheet as it was. */}
                  <div aria-hidden className="flex h-full items-end gap-1">
                    {[0, ...perLevel].map((cellsHere, index) => (
                      <span
                        key={index}
                        style={{ height: `${index === 0 ? 14 : 22 + (cellsHere / most) * 78}%` }}
                        className={cn("min-w-0.5 flex-1 rounded-[3px] transition-[background-color,height] duration-300 motion-reduce:transition-none", index - 1 <= play.step ? "bg-foreground" : "bg-foreground/15")}
                      />
                    ))}
                  </div>
                  <input
                    type="range"
                    min={-1}
                    max={ripple.last}
                    value={play.step}
                    onChange={(event) => play.go(Number(event.target.value))}
                    aria-label="Step through the changes"
                    aria-valuetext={play.step < 0 ? "Before" : `Step ${play.step + 1} of ${ripple.last + 1}`}
                    className={cn("absolute inset-0 size-full cursor-ew-resize appearance-none rounded-md bg-transparent opacity-0 focus-visible:opacity-100", "[&::-moz-range-thumb]:opacity-0 [&::-webkit-slider-thumb]:opacity-0", focus)}
                  />
                </div>
                <span className="w-32 shrink-0 pr-1 text-right text-xs text-muted-foreground max-sm:w-20">
                  {play.step < 0 ? "Before" : play.front === null ? `${count(ripple.level.size, "cell")} changed` : `${count(perLevel[play.step] ?? 0, "cell")}`}
                  {play.step >= 0 && play.front !== null && <span className="max-sm:hidden">, step {play.step + 1} of {ripple.last + 1}</span>}
                </span>
              </>
            ) : (
              <>
                <button type="button" aria-label="Undo" disabled={!canUndo} onClick={undo} className={smallButton}>
                  <Undo2 aria-hidden />
                </button>
                <button type="button" aria-label="Redo" disabled={!canRedo} onClick={redo} className={smallButton}>
                  <Redo2 aria-hidden />
                </button>
                {hidden > 0 && <p className={cn("truncate px-2 text-xs", needsPerson)}>{count(hidden, "cell")} further out can’t be shown, but {hidden === 1 ? "it counts" : "they count"}.</p>}
                {numbers.length > 1 && (
                  <p className="ml-auto truncate px-2 text-xs text-muted-foreground">
                    Sum <span className="font-medium text-foreground">{showValue(sum, selectedFormat)}</span>
                    <span className="ml-3">
                      Average <span className="font-medium text-foreground">{showValue(sum / numbers.length, { style: "number", digits: 2, ...selectedFormat })}</span>
                    </span>
                    <span className="ml-3 max-sm:hidden">{count(numbers.length, "number")}</span>
                  </p>
                )}
              </>
            )}
          </div>
        </div>

        <aside aria-label="Agent" className="flex min-h-0 flex-col border-t @3xl:w-84 @3xl:shrink-0 @3xl:border-t-0 @3xl:border-l">
          {proposal && ripple ? (
            <DraftView
              proposals={draft!.proposals}
              current={proposal}
              onPick={(current) => setDraft({ ...draft!, current })}
              edits={edits}
              lost={proposal.edits.filter((edit) => !inSheet(edit.cell)).map((edit) => edit.cell)}
              cells={cells}
              ripple={ripple}
              found={found}
              onToggle={(cell) => setChoices({ ...choices, [proposal.id]: { ...choice, off: choice.off.includes(cell) ? choice.off.filter((item) => item !== cell) : [...choice.off, cell] } })}
              onType={(cell, text) => change({ [cell]: text })}
              onShow={show}
              onApply={apply}
              onDiscard={discard}
            />
          ) : (
            <AskView
              onAsk={(text) => void ask(text)}
              onStop={halt}
              request={work?.request ?? lastRequest}
              doing={work?.doing ?? null}
              answer={answer}
              applied={applied}
              canUndo={applied !== null && done.past.at(-1) === applied.move && canUndo}
              onUndo={undo}
              suggestions={suggestions}
              selected={cellsNow[active]?.input ? nameOf(active, cellsNow) : null}
            />
          )}
        </aside>
      </div>
      <p role="status" className="sr-only">
        {proposal && ripple && play.front === null && `${proposal.title}. ${count(ripple.edited.length, "edit")}, ${count(ripple.level.size - ripple.edited.length, "formula follows", "formulas follow")}. Nothing is changed yet.`}
      </p>
    </section>
  )
}
