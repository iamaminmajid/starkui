"use client"

import * as React from "react"
import { Check, Circle, CircleSlash, LoaderCircle, TriangleAlert } from "lucide-react"

import { cn } from "@/lib/utils"
import {
  noteState,
  pointState,
  type SteerNote as Note,
  type SteerNoteState,
  type SteerPoint as Point,
  type SteerPointState,
} from "@/registry/default/lib/steer-notes"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

export type SteerNote = Note<React.ReactNode>
export type SteerPoint = Point<React.ReactNode>

const button =
  "rounded-md font-medium text-foreground underline decoration-muted-foreground/50 underline-offset-3 hover:decoration-current disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"

const shine =
  "animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none"

const noteLabels: Record<SteerNoteState, string> = {
  waiting: "Not read yet",
  open: "Read, working on it",
  followed: "Followed",
  unchecked: "Not checked",
  partly: "Partly followed",
  "not-followed": "Not followed",
  unread: "Never read",
  "no-reply": "No reply",
  settled: "Settled",
}

const noteAttention: SteerNoteState[] = ["unchecked", "partly", "not-followed", "unread", "no-reply"]

const pointIcons: Record<SteerPointState, React.ReactNode> = {
  open: <Circle />,
  followed: <Check className="text-success" />,
  unchecked: <TriangleAlert />,
  "not-followed": <CircleSlash />,
  "no-reply": <TriangleAlert />,
  settled: <Check />,
}

function PointRow({ point, working, onSettle }: { point: SteerPoint; working: boolean; onSettle?: () => void }) {
  const state = pointState(point, working)
  const attention = state === "unchecked" || state === "not-followed" || state === "no-reply"
  const refused = point.status === "not-followed"
  const lead = { unchecked: "Not checked:", "not-followed": "Not followed:", "no-reply": "No reply:" }[state as string]
  const fallback =
    point.status === "open"
      ? "the agent finished without saying what it did."
      : refused
        ? "the agent gave no reason."
        : "the agent says it did this, but nothing shows it."

  return (
    <li
      data-state={state}
      className="grid animate-agent-in grid-cols-[1rem_minmax(0,1fr)] gap-x-3 py-1.5 motion-reduce:animate-none"
    >
      <span
        aria-hidden
        className={cn("mt-0.5 [&_svg]:size-4 [&_svg]:stroke-[1.75]", attention ? "text-attention" : "text-muted-foreground")}
      >
        {pointIcons[state]}
      </span>
      <div className="min-w-0 wrap-anywhere">
        {point.text}
        {state === "open" && <span className="sr-only"> (no result yet)</span>}
        {state === "followed" && (
          <div className="text-[0.8125rem]/5 text-muted-foreground">
            <span className="sr-only">Followed: </span>
            {point.proof}
          </div>
        )}
        {(attention || state === "settled") && (
          <div className={cn("text-[0.8125rem]/5", attention ? "text-foreground" : "text-muted-foreground")}>
            {lead && <span className="font-medium text-attention">{lead} </span>}
            {point.detail ?? fallback}
          </div>
        )}
        {state === "settled" && (
          <div className="text-[0.8125rem]/5 text-muted-foreground">
            {point.status === "followed" ? "Checked" : "Accepted"} by {point.settledBy}
          </div>
        )}
        {attention && onSettle && (
          <button type="button" onClick={onSettle} className={cn(button, "mt-0.5 text-[0.8125rem]/5")}>
            {point.status === "followed" ? "I checked it" : "That’s fine"}
            <span className="sr-only">: {point.text}</span>
          </button>
        )}
      </div>
    </li>
  )
}

type NoteCardProps = {
  note: SteerNote
  working: boolean
  onTakeBack?: (note: SteerNote) => void | Promise<unknown>
  onSettle?: (note: SteerNote, point?: SteerPoint) => void
}

function NoteCard({ note, working, onTakeBack, onSettle }: NoteCardProps) {
  const root = React.useRef<HTMLLIElement>(null)
  const [takeBack, setTakeBack] = React.useState<"idle" | "pending" | "failed">("idle")
  const state = noteState(note, working)
  const attention = noteAttention.includes(state)
  const points = note.read ? (note.points ?? []) : []
  // The pressed button is about to go away. Keep focus on the note instead of losing it.
  const keepFocus = () => root.current?.focus({ preventScroll: true })

  const settle = (point?: SteerPoint) => {
    keepFocus()
    onSettle?.(note, point)
  }

  const undo = async () => {
    keepFocus()
    setTakeBack("pending")
    try {
      await onTakeBack?.(note)
      setTakeBack("idle")
    } catch {
      setTakeBack("failed")
    }
  }

  return (
    <li
      ref={root}
      tabIndex={-1}
      data-slot="steer-note"
      data-state={state}
      className="relative animate-agent-in rounded-2xl border bg-card px-4.5 py-3.5 text-card-foreground shadow-xs outline-none motion-reduce:animate-none"
    >
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3 text-xs/5 text-muted-foreground">
        <span>
          Your note{note.when && <>, {note.when}</>}
        </span>
        <span role="status" className={cn("font-medium", attention && "text-attention")}>
          <span className="sr-only">Your note: </span>
          <span className={cn((state === "waiting" || state === "open") && shine)}>{noteLabels[state]}</span>
        </span>
      </div>
      <p className="font-medium wrap-anywhere whitespace-pre-wrap">{note.text}</p>

      {points.length > 0 && (
        <div className="mt-3 border-t pt-2.5">
          <div className="text-xs text-muted-foreground">What the agent understood</div>
          <ul className="mt-1">
            {points.map((point) => (
              <PointRow
                key={point.id}
                point={point}
                working={working}
                onSettle={onSettle && (() => settle(point))}
              />
            ))}
          </ul>
        </div>
      )}

      {points.length === 0 && !working && (
        <div className={cn("mt-1 text-[0.8125rem]/5", attention ? flagged : "text-muted-foreground")}>
          {note.read
            ? "The agent read this, but never said what it did with it."
            : "The agent finished before it read this. Nothing was changed because of it."}
          {note.settledBy ? (
            <div>Accepted by {note.settledBy}</div>
          ) : (
            onSettle && (
              <div>
                <button type="button" onClick={() => settle()} className={button}>
                  That’s fine
                </button>
              </div>
            )
          )}
        </div>
      )}

      {state === "waiting" && onTakeBack && (
        <div className="mt-1 text-[0.8125rem]/5">
          <button type="button" disabled={takeBack === "pending"} onClick={() => void undo()} className={button}>
            Take back
          </button>
        </div>
      )}
      <div role="alert" className={cn("text-[0.8125rem]/5", flagged)}>
        {takeBack === "failed" && "Could not take this back. The agent may already have it."}
      </div>
    </li>
  )
}

export type SteerNotesProps = Omit<React.ComponentProps<"ul">, "children"> & {
  /** Oldest first. */
  notes: SteerNote[]
  /** True until the run has ended, also while it is paused. After that, notes without a reply are marked. */
  working: boolean
  /** Lets the person take back a note the agent has not read. Reject if the agent already has it. */
  onTakeBack?: (note: SteerNote) => void | Promise<unknown>
  /** The person checked a point, or accepts it as it is. Without a point it is about the whole note. */
  onSettle?: (note: SteerNote, point?: SteerPoint) => void
}

/** What the person told the agent during the run, and what shows that it was followed. */
export function SteerNotes({ notes, working, onTakeBack, onSettle, className, ...props }: SteerNotesProps) {
  if (notes.length === 0) return null
  return (
    <ul data-slot="steer-notes" aria-label="Your notes" className={cn("space-y-2.5 text-sm", className)} {...props}>
      {notes.map((note) => (
        <NoteCard key={note.id} note={note} working={working} onTakeBack={onTakeBack} onSettle={onSettle} />
      ))}
    </ul>
  )
}

export type SteerBarProps = Omit<React.ComponentProps<"form">, "children" | "onSubmit"> & {
  /** True until the run has ended, also while it is paused. */
  working: boolean
  /** Return a promise. The text stays until it resolves, and also if it rejects. */
  onSend: (text: string) => void | Promise<unknown>
  /** When the agent will read the note. */
  hint?: React.ReactNode
  endedText?: React.ReactNode
  placeholder?: string
  sendLabel?: string
}

/** Tells the agent something without stopping it. */
export function SteerBar({
  working,
  onSend,
  hint = "The agent reads it before its next step.",
  endedText = "The agent has finished, so it can’t read new notes.",
  placeholder = "Add a note or correct the agent",
  sendLabel = "Send note",
  className,
  ...props
}: SteerBarProps) {
  const id = React.useId()
  const busy = React.useRef(false)
  const [text, setText] = React.useState("")
  const [status, setStatus] = React.useState<"idle" | "sending" | "failed">("idle")
  const sending = status === "sending"

  const send = async () => {
    const note = text.trim()
    if (!note || !working || busy.current) return
    busy.current = true
    setStatus("sending")
    try {
      await onSend(note)
      setText("")
      setStatus("idle")
    } catch {
      setStatus("failed")
    } finally {
      busy.current = false
    }
  }

  return (
    <form
      data-slot="steer-bar"
      data-status={working ? status : "ended"}
      onSubmit={(event) => {
        event.preventDefault()
        void send()
      }}
      className={cn("rounded-2xl border bg-card text-sm text-card-foreground shadow-lift transition-colors has-[textarea:focus]:border-foreground/50", className)}
      {...props}
    >
      {/* Text that was never sent stays, so the person can still copy it. */}
      {(working || text) && (
        <div className="grid max-h-40 overflow-y-auto rounded-t-2xl text-base/6 md:text-sm/5.5">
          {/* The hidden copy gives the text field its height. Below 16px, phones zoom in on a text field. */}
          <div aria-hidden className="invisible px-4.5 pt-3.5 pb-1.5 wrap-anywhere whitespace-pre-wrap [grid-area:1/1]">
            {text}{" "}
          </div>
          <textarea
            aria-label={placeholder}
            aria-describedby={`${id}-hint`}
            placeholder={placeholder}
            rows={1}
            value={text}
            readOnly={sending || !working}
            onChange={(event) => {
              setText(event.target.value)
              if (status === "failed") setStatus("idle")
            }}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return
              event.preventDefault()
              if (!event.repeat) void send()
            }}
            className="size-full resize-none overflow-hidden bg-transparent px-4.5 pt-3.5 pb-1.5 wrap-anywhere outline-none placeholder:text-muted-foreground [grid-area:1/1]"
          />
        </div>
      )}
      <div className="flex items-center gap-3 py-2.5 pr-2.5 pl-4.5">
        <div id={`${id}-hint`} role="status" className="mr-auto min-w-0 text-[0.8125rem]/5 text-muted-foreground">
          {!working ? (
            <>
              {text && "This was not sent. "}
              {endedText}
            </>
          ) : status === "failed" ? (
            <span className={flagged}>Your note may not have arrived. Try again.</span>
          ) : (
            hint
          )}
        </div>
        {working && (
          <button
            type="submit"
            disabled={!text.trim() || sending}
            className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-3.5 text-sm font-medium text-primary-foreground shadow-xs transition-[transform,opacity] hover:opacity-90 active:scale-97 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
          >
            {sending && <LoaderCircle aria-hidden className="size-4 animate-spin" />}
            {sendLabel}
          </button>
        )}
      </div>
    </form>
  )
}
