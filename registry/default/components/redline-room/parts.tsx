"use client"

import * as React from "react"

import { compareWordings, type Member } from "@/registry/default/lib/redline-room/contract"
import { cn } from "@/lib/utils"

export const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"

/** People are round and agents are square. Your side is filled in, the other side is only an outline. */
export function Mark({ kind, yours, className }: { kind: Member["kind"]; yours: boolean; className?: string }) {
  const look = { fill: yours ? "currentColor" : "none", stroke: "currentColor", strokeWidth: 1.6 }
  return (
    <svg aria-hidden viewBox="0 0 12 12" className={cn("size-2.5 shrink-0", className)}>
      {kind === "person" ? <circle cx={6} cy={6} r={4.6} {...look} /> : <rect x={1.6} y={1.6} width={8.8} height={8.8} rx={1.2} {...look} />}
    </svg>
  )
}

/** Marks the words that lean on another clause. */
export function Marked({ text, words }: { text: string; words: string[] }) {
  const known = words.filter((word) => word && text.includes(word)).sort((a, b) => b.length - a.length)
  if (known.length === 0) return text
  const pattern = new RegExp(`(${known.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`)
  return text.split(pattern).map((part, index) =>
    known.includes(part) ? (
      <mark key={index} className="rounded-sm bg-attention-soft text-foreground underline decoration-attention decoration-dotted decoration-2 underline-offset-4">
        {part}
      </mark>
    ) : (
      part
    )
  )
}

/** Tracked changes from one wording to another. */
export function Redline({ before, after, words = [], className }: { before: string; after: string; words?: string[]; className?: string }) {
  return (
    <span className={cn("whitespace-pre-wrap", className)}>
      {compareWordings(before, after).map((piece, index) =>
        piece.type === "same" ? (
          <Marked key={index} text={piece.text} words={words} />
        ) : (
          <React.Fragment key={index}>
            {piece.before && <del className="text-muted-foreground decoration-foreground/60">{piece.before}</del>}
            {piece.before && piece.after && !/^\s/.test(piece.after) && " "}
            {piece.after && <ins className="box-decoration-clone rounded-sm bg-foreground/8 px-0.5 font-medium decoration-2 underline-offset-4">{piece.after.trimEnd()}</ins>}
            {/* The space after it stays outside, or the line would run on past the last word. */}
            {piece.after.slice(piece.after.trimEnd().length)}
          </React.Fragment>
        )
      )}
    </span>
  )
}

/** One sentence that splits into two where the sides want different words. Theirs is above, yours is below. */
export function Fork({ theirs, yours, theirName, words = [] }: { theirs: string; yours: string; theirName: string; words?: string[] }) {
  return (
    <span className="whitespace-pre-wrap">
      {compareWordings(theirs, yours).map((piece, index) => {
        if (piece.type === "same") return <Marked key={index} text={piece.text} words={words} />
        const [top, bottom] = [piece.before.trim(), piece.after.trim()]
        const short = top.length <= 28 && bottom.length <= 28
        const lead = /^\s/.test(piece.before) || /^\s/.test(piece.after) ? " " : ""
        const tail = /\s$/.test(piece.before) || /\s$/.test(piece.after) ? " " : ""
        if (top && bottom && short) {
          return (
            <React.Fragment key={index}>
              {lead}
              <span data-slot="redline-room-fork" className="mx-0.5 my-1 inline-flex flex-col overflow-hidden rounded-md border border-foreground/70 text-center align-middle text-[0.875em]/[1.5] font-medium whitespace-nowrap">
                <span className="px-1.5">
                  <span className="sr-only">{theirName}: </span>
                  {top}
                </span>
                <span className="bg-foreground px-1.5 text-background">
                  <span className="sr-only">. You: </span>
                  {bottom}
                  <span className="sr-only">. </span>
                </span>
              </span>
              {tail}
            </React.Fragment>
          )
        }
        return (
          <React.Fragment key={index}>
            {lead}
            {top && (
              <span data-slot="redline-room-theirs" className="box-decoration-clone rounded-sm px-1 py-0.5 ring-1 ring-foreground/45">
                <span className="sr-only">{theirName}: </span>
                {top}
              </span>
            )}
            {top && bottom && " "}
            {bottom && (
              <span data-slot="redline-room-yours" className="box-decoration-clone rounded-sm bg-foreground px-1 py-0.5 text-background">
                <span className="sr-only">You: </span>
                {bottom}
              </span>
            )}
            {tail}
          </React.Fragment>
        )
      })}
    </span>
  )
}

/** Only the words that changed, for when there is no room for the whole clause. */
export function Changes({ before, after }: { before: string; after: string }) {
  const changes = compareWordings(before, after).filter((piece) => piece.type === "change")
  return changes.map((piece, index) => (
    <React.Fragment key={index}>
      {index > 0 && <span className="text-muted-foreground"> … </span>}
      {piece.before.trim() && <del className="text-muted-foreground decoration-foreground/60">{piece.before.trim()}</del>}
      {piece.before.trim() && piece.after.trim() && " "}
      {piece.after.trim() && <ins className="font-medium no-underline">{piece.after.trim()}</ins>}
    </React.Fragment>
  ))
}

/** The mark for something nobody verified. */
export const DoubtMark = ({ label }: { label?: string }) => (
  <span role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} className="grid size-4 shrink-0 place-items-center rounded-full bg-attention text-[0.625rem] font-bold text-attention-foreground">
    ?
  </span>
)
