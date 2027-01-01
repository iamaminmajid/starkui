"use client"

import * as React from "react"
import { diffWordsWithSpace } from "diff"
import { Check, ChevronLeft, ChevronRight, Undo2, X } from "lucide-react"

import type { Change, ShownLine } from "@/registry/default/lib/change-walkthrough/walkthrough"
import { cn } from "@/lib/utils"

export type Decision = "keep" | "take-out"

export const small =
  "inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-[transform,background-color,color] active:scale-97 aria-disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none [&_svg]:size-3.5 [&_svg]:stroke-[1.75]"
export const outlined = "border bg-background shadow-xs hover:bg-muted dark:bg-foreground/5 dark:hover:bg-foreground/10"
export const iconButton = cn(small, "size-8 justify-center px-0 text-muted-foreground hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40 [&_svg]:size-4")
/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
export const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

/** Longer blocks open with this many lines, so one new file can't bury the rest of a step. */
const shortLength = 22

export const plural = (count: number, word: string) => `${count.toLocaleString("en")} ${word}${count === 1 ? "" : "s"}`

type Piece = { text: string; strong: boolean }

/** Pairs each removed line with the added line that replaced it, and finds the words that differ. */
function findWords(lines: ShownLine[]) {
  const words = new Map<ShownLine, Piece[]>()
  for (let at = 0; at < lines.length; at++) {
    if (lines[at]!.type !== "del") continue
    let [dels, adds] = [at, 0]
    while (lines[dels]?.type === "del") dels++
    while (lines[dels + adds]?.type === "add") adds++
    const count = dels - at
    // With different numbers of lines there is no telling which one replaced which.
    if (count === adds)
      for (let pair = 0; pair < count; pair++) {
        const [before, after] = [lines[at + pair]!, lines[dels + pair]!]
        if (before.text.length + after.text.length > 600) continue
        const parts = diffWordsWithSpace(before.text, after.text)
        const same = parts.filter((part) => !part.added && !part.removed).reduce((sum, part) => sum + part.value.trim().length, 0)
        if (same < Math.max(before.text.trim().length, after.text.trim().length) * 0.35) continue
        words.set(before, parts.filter((part) => !part.added).map((part) => ({ text: part.value, strong: !!part.removed })))
        words.set(after, parts.filter((part) => !part.removed).map((part) => ({ text: part.value, strong: !!part.added })))
      }
    at = dels + adds - 1
  }
  return words
}

function CodeLine({ line, pieces }: { line: ShownLine; pieces?: Piece[] }) {
  const [add, del] = [line.type === "add", line.type === "del"]
  const text = line.text.replace(/\r$/, "")
  const indent = text.length - text.trimStart().length
  const width = text.slice(0, indent).replace(/\t/g, "  ").length
  // The indent becomes padding, so a wrapped line lines up below itself, also on a phone.
  let skip = indent
  const words = (pieces ?? [{ text, strong: false }]).map((piece) => {
    const rest = piece.text.slice(skip)
    skip = Math.max(0, skip - piece.text.length)
    return { ...piece, text: rest }
  })
  return (
    <div
      data-line={line.type}
      className={cn(
        "grid grid-cols-[2.75rem_1.25rem_minmax(0,1fr)] pr-3",
        add ? "bg-foreground/7" : "text-muted-foreground",
        del && "bg-foreground/3"
      )}
    >
      <span aria-hidden className="pr-2 text-right text-muted-foreground/80 select-none">
        {line.new ?? line.old}
      </span>
      <span aria-hidden className="text-center select-none">
        {add ? "+" : del ? "−" : ""}
      </span>
      <span className="-indent-[2ch] wrap-anywhere whitespace-pre-wrap" style={{ paddingLeft: `${width + 2}ch` }}>
        {add && <span className="sr-only">Added: </span>}
        {del && <span className="sr-only">Removed: </span>}
        <span className={cn(del && !pieces && "line-through decoration-muted-foreground/60 decoration-1")}>
          {words.map((piece, at) =>
            piece.strong ? (
              <span key={at} className={cn("rounded-[3px] box-decoration-clone", add ? "bg-foreground/14 py-px" : "line-through decoration-1")}>
                {piece.text}
              </span>
            ) : (
              piece.text
            )
          )}
        </span>
      </span>
    </div>
  )
}

/** "src/pay.ts, line 4" */
export function whereOf(change: Change) {
  const line = change.lines.find((entry) => entry.type !== "same")
  const place = line?.new ?? line?.old
  return `${change.file.path}${place ? `, line ${place}` : ""}`
}

/** For lines that are gone, undoing means they come back. */
export const undoWords = (change: Change) => (change.added === 0 && change.removed > 0 ? "Put it back" : "Take it out")
export const undoLabel = (change: Change) => `${undoWords(change) === "Put it back" ? "Put back what was removed" : "Take out the change"} in ${whereOf(change)}`

export function Counts({ change }: { change: Change }) {
  if (change.added + change.removed === 0) return null
  return (
    <span className="shrink-0 text-muted-foreground tabular-nums">
      <span className="sr-only">
        {change.added} added, {change.removed} removed
      </span>
      <span aria-hidden>
        {change.added > 0 && `+${change.added}`} {change.removed > 0 && `−${change.removed}`}
      </span>
    </span>
  )
}

type ChangeBlockProps = {
  change: Change
  decision?: Decision
  onDecide: (decision: Decision | undefined) => void
  onClose: () => void
  /** Where this one is among the changes you can step through. */
  position?: { at: number; count: number; onStep: (by: 1 | -1) => void }
  /** Who explained it, or that nobody did. */
  note?: React.ReactNode
}

/** The real code of one change, with what you decide about it. */
export function ChangeBlock({ change, decision, onDecide, onClose, position, note }: ChangeBlockProps) {
  const { file, lines, told, notices } = change
  // Moved, reformatted and generated lines are real changes, but reading them line by line rarely helps.
  const skippable = change.generated || change.movedOnly || change.spacingOnly
  const [open, setOpen] = React.useState(false)
  const id = React.useId()
  const words = React.useMemo(() => findWords(lines), [lines])

  const shown = open ? lines : skippable ? [] : lines.length > shortLength + 4 ? lines.slice(0, shortLength) : lines
  const hidden = lines.length - shown.length
  const folder = file.path.slice(0, file.path.lastIndexOf("/") + 1)
  const name = file.path.slice(folder.length)
  const where = whereOf(change)
  const takeOut = decision === "take-out"
  const from = lines.find((line) => line.moved)?.moved

  const facts = [
    change.fileNote,
    !change.fileNote && file.status === "added" && "New file",
    change.generated && "Written by a tool",
    change.movedOnly && (change.added ? (from === file.path ? "Moved within the file, word for word" : `Moved from ${from}, word for word`) : `Moved to ${from}, word for word`),
    change.spacingOnly && "Only spacing changed",
  ].filter(Boolean)
  const needsYou = told !== "told"

  return (
    <article aria-label={`Change in ${where}`} data-slot="change" data-told={told} data-decision={decision} className="flex max-h-[inherit] flex-col text-[0.8125rem]/5">
      <header className="flex items-start gap-x-2 py-2 pr-2 pl-3.5">
        <div className="min-w-0 flex-1 py-1.5">
          <div className="font-medium wrap-anywhere">
            <span className="text-muted-foreground">{folder}</span>
            {name}
          </div>
          {notices.length > 0 && <div className="wrap-anywhere">{notices.map((notice) => notice.text).join(". ")}</div>}
          {(note || facts.length > 0) && (
            <div className="wrap-anywhere text-muted-foreground">
              {note}
              {note && facts.length > 0 && ". "}
              {facts.join(". ")}
            </div>
          )}
        </div>
        <span className="py-1.5">
          <Counts change={change} />
        </span>
        <button type="button" aria-label="Close" onClick={onClose} className={iconButton}>
          <X aria-hidden />
        </button>
      </header>

      {(shown.length > 0 || hidden > 0) && (
        <div
          tabIndex={0}
          role="group"
          aria-label={`Code in ${where}`}
          className={cn("min-h-0 overflow-y-auto border-t bg-background transition-opacity [scrollbar-width:thin] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none", takeOut && "opacity-45")}
        >
          <div id={id} className={cn("font-mono text-xs/5", shown.length > 0 && "py-1.5")}>
            {shown.map((line, at) => (
              <CodeLine key={at} line={line} pieces={words.get(line)} />
            ))}
          </div>
          {(hidden > 0 || open) && (
            <button
              type="button"
              aria-expanded={open}
              aria-controls={id}
              onClick={() => setOpen(!open)}
              className={cn(
                "block min-h-9 w-full px-3.5 text-left font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none",
                shown.length > 0 && "border-t"
              )}
            >
              {open ? "Show less" : `Show ${plural(hidden, shown.length ? "more line" : "line")}`}
            </button>
          )}
        </div>
      )}

      <footer className="flex shrink-0 flex-wrap items-center gap-2 border-t p-2 pl-3.5">
        {decision ? (
          <>
            <span className="inline-flex min-h-8 items-center gap-1.5 font-medium">
              {takeOut ? <Undo2 aria-hidden className="size-3.5" /> : <Check aria-hidden className="size-3.5" />}
              {takeOut ? (undoWords(change) === "Put it back" ? "Will be put back" : "Will be taken out") : "You keep this"}
            </span>
            <button type="button" aria-label={`Undo your decision on ${where}`} onClick={() => onDecide(undefined)} className={cn(small, "text-muted-foreground hover:bg-muted hover:text-foreground")}>
              Undo
            </button>
          </>
        ) : (
          <>
            {needsYou && (
              <button type="button" aria-label={`Keep the change in ${where}`} onClick={() => onDecide("keep")} className={cn(small, outlined, "-ml-1.5")}>
                Keep it
              </button>
            )}
            <button
              type="button"
              aria-label={undoLabel(change)}
              onClick={() => onDecide("take-out")}
              className={cn(small, needsYou ? outlined : "-ml-2.5 text-muted-foreground hover:bg-muted hover:text-foreground")}
            >
              {undoWords(change)}
            </button>
          </>
        )}
        {position && position.count > 1 && (
          <div className="ml-auto flex items-center text-muted-foreground tabular-nums">
            <button type="button" aria-label="Previous change" onClick={() => position.onStep(-1)} className={iconButton}>
              <ChevronLeft aria-hidden />
            </button>
            <span>
              {position.at + 1} of {position.count}
            </span>
            <button type="button" aria-label="Next change" onClick={() => position.onStep(1)} className={iconButton}>
              <ChevronRight aria-hidden />
            </button>
          </div>
        )}
      </footer>
    </article>
  )
}
