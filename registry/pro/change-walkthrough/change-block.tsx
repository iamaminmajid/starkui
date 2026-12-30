"use client"

import * as React from "react"
import { diffWordsWithSpace } from "diff"
import { Check, Undo2 } from "lucide-react"

import type { Change, ShownLine } from "./walkthrough"
import { cn } from "@/lib/utils"

export type Decision = "keep" | "take-out"

export const small =
  "inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-[transform,background-color,color] active:scale-97 aria-disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none [&_svg]:size-3.5 [&_svg]:stroke-[1.75]"
export const outlined = "border bg-background shadow-xs hover:bg-muted dark:bg-foreground/5 dark:hover:bg-foreground/10"
export const link =
  "rounded-sm font-medium text-foreground underline decoration-muted-foreground/50 underline-offset-3 hover:decoration-current focus-visible:outline-2 focus-visible:outline-ring"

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

type ChangeBlockProps = {
  change: Change
  pointed: boolean
  onPoint: (key: string | null) => void
  decision?: Decision
  onDecide: (decision: Decision | undefined) => void
}

export function ChangeBlock({ change, pointed, onPoint, decision, onDecide }: ChangeBlockProps) {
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
  const own = lines.filter((line) => line.type !== "same")
  const place = own[0]?.new ?? own[0]?.old
  const where = `${file.path}${place ? `, line ${place}` : ""}`
  const takeOut = decision === "take-out"
  // For lines that are gone, undoing means they come back.
  const restores = change.added === 0 && change.removed > 0
  const undoWords = restores ? "Put it back" : "Take it out"
  const from = own.find((line) => line.moved)?.moved

  const facts = [
    change.fileNote,
    !change.fileNote && file.status === "added" && "New file",
    change.generated && "Written by a tool",
    change.movedOnly && (change.added ? (from === file.path ? "Moved within the file, word for word" : `Moved from ${from}, word for word`) : `Moved to ${from}, word for word`),
    change.spacingOnly && "Only spacing changed",
  ].filter(Boolean)
  const needsYou = told !== "told"

  const takeOutButton = (look: string) => (
    <button type="button" aria-label={`${restores ? "Put back what was removed" : "Take out the change"} in ${where}`} onClick={() => onDecide("take-out")} className={cn(small, look)}>
      {undoWords}
    </button>
  )

  return (
    <article
      id={`change-${change.key}`}
      aria-label={`Change in ${where}`}
      data-slot="change"
      data-told={told}
      data-decision={decision}
      tabIndex={-1}
      onPointerEnter={() => onPoint(change.key)}
      onPointerLeave={() => onPoint(null)}
      className={cn(
        "scroll-mt-4 @2xl:scroll-mt-52 overflow-hidden rounded-xl border bg-card transition-[border-color] motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-ring",
        pointed && "border-foreground/30"
      )}
    >
      <header className="flex items-start gap-x-3 px-3.5 py-2.5">
        <div className="min-w-0 flex-1">
          <div className="font-medium wrap-anywhere">
            <span className="text-muted-foreground">{folder}</span>
            {name}
          </div>
          {facts.length > 0 && <div className="wrap-anywhere text-muted-foreground">{facts.join(". ")}</div>}
          {notices.length > 0 && <div className="font-medium wrap-anywhere">{notices.map((notice) => notice.text).join(". ")}</div>}
          {told === "loosely" && <div className="text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden">The agent names this file, but not this change</div>}
        </div>
        {own.length > 0 && (
          <span className="text-muted-foreground">
            <span className="sr-only">
              {change.added} added, {change.removed} removed
            </span>
            <span aria-hidden>
              {change.added > 0 && `+${change.added}`} {change.removed > 0 && `−${change.removed}`}
            </span>
          </span>
        )}
        {!needsYou && !decision && takeOutButton("-my-1.5 -mr-2 text-muted-foreground hover:bg-muted hover:text-foreground")}
      </header>

      {(shown.length > 0 || hidden > 0) && (
        <div className={cn("border-t bg-background transition-opacity motion-reduce:transition-none", takeOut && "opacity-45")}>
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
              aria-label={`${open ? "Show less" : `Show ${plural(hidden, shown.length ? "more line" : "line")}`} of ${where}`}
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

      {(needsYou || decision) && <footer className="flex min-h-12 flex-wrap items-center gap-2 border-t px-3.5 py-2">
        {decision ? (
          <>
            <span className="mr-auto inline-flex items-center gap-1.5 font-medium">
              {takeOut ? <Undo2 aria-hidden className="size-3.5" /> : <Check aria-hidden className="size-3.5" />}
              {takeOut ? (restores ? "Will be put back" : "Will be taken out") : "You keep this"}
            </span>
            <button type="button" aria-label={`Undo your decision on ${where}`} onClick={() => onDecide(undefined)} className={cn(small, "hover:bg-muted")}>
              Undo
            </button>
          </>
        ) : (
          <>
            <button type="button" aria-label={`Keep the change in ${where}`} onClick={() => onDecide("keep")} className={cn(small, outlined)}>
              Keep it
            </button>
            {takeOutButton(outlined)}
          </>
        )}
      </footer>}
    </article>
  )
}
