"use client"

import * as React from "react"
import { Check, Pencil, TriangleAlert, Undo2 } from "lucide-react"

import {
  cleanLines,
  compareDraft,
  countChanges,
  isDoubtOpen,
  undoChange,
  type DraftChange,
  type DraftPart,
  type DraftText,
} from "@/registry/default/lib/draft-changes"
import { cn } from "@/lib/utils"

export type DraftField = {
  id: string
  label: string
  /** Allows line breaks and shows the text without its label in front, such as the body of an email. */
  multiline?: boolean
}

/** Something in the draft that the agent could not check. */
export type DraftDoubt = {
  id: string
  fieldId: string
  /** The exact words from the draft. They are marked until the person changes them. */
  text: string
  /** Why it is not certain, such as "The notice gives no deadline." */
  note: React.ReactNode
}

export type DraftReviewProps = Omit<React.ComponentProps<"section">, "title" | "children"> & {
  /** What this is, such as "Email". */
  title: string
  /** Facts the person can't change here, such as who receives it. */
  details?: { label: string; value: React.ReactNode }[]
  fields: DraftField[]
  /** What the agent wrote. Keep this as it is, so changes can be shown and undone. */
  original: DraftText
  /** The text as it is now. This is what you should send. */
  value: DraftText
  onValueChange: (value: DraftText) => void
  doubts?: DraftDoubt[]
  /** Stops editing. Turn it on as soon as the person approves, so nothing changes after that. */
  locked?: boolean
}

const small =
  "inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-[transform,background-color,color] active:scale-97 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none [&_svg]:size-3.5 [&_svg]:stroke-[1.75]"

/** The same for reading and editing, so the text doesn't move. Below 16px, phones zoom in on a text field. */
const textStyle = {
  line: "text-base/6 font-medium wrap-anywhere whitespace-pre-wrap md:text-[0.9375rem]/6",
  body: "text-base/7 wrap-anywhere whitespace-pre-wrap md:text-[0.96875rem]/7",
}

const quote = (text: string) => {
  const short = text.trim().replace(/\s+/g, " ")
  return `“${short.length > 60 ? `${short.slice(0, 60)}…` : short}”`
}

/** Finds where in the text someone clicked, so the cursor lands there when editing starts. */
function clickedOffset({ clientX: x, clientY: y }: React.MouseEvent) {
  const position = document.caretPositionFromPoint?.(x, y)
  const range = position ? null : document.caretRangeFromPoint?.(x, y)
  const node = position?.offsetNode ?? range?.startContainer
  const start = node?.parentElement?.closest<HTMLElement>("[data-start]")?.dataset.start
  return start === undefined ? undefined : Number(start) + (position?.offset ?? range?.startOffset ?? 0)
}

type Range = { from: number; to: number }

/** Current text, with the parts marked that the agent could not check. */
function Text({ text, start, marked }: { text: string; start: number; marked: Range[] }) {
  const edges = marked.flatMap(({ from, to }) => [from, to]).filter((edge) => edge > start && edge < start + text.length)
  const cuts = [...new Set([start, ...edges, start + text.length])].sort((a, b) => a - b)

  return cuts.slice(0, -1).map((from, index) => {
    const isMarked = marked.some((range) => from >= range.from && from < range.to)
    return (
      <span
        key={index}
        data-start={from}
        data-doubt={isMarked || undefined}
        className={cn(
          isMarked &&
            "rounded-sm bg-attention-soft box-decoration-clone py-0.5 underline decoration-attention decoration-dotted decoration-[1.5px] underline-offset-4"
        )}
      >
        {text.slice(from - start, cuts[index + 1]! - start)}
      </span>
    )
  })
}

type ChangeProps = { change: DraftChange; marked: Range[]; onUndo?: () => void }

function Change({ change, marked, onUndo }: ChangeProps) {
  const { before, after, start } = change
  // Keeps the undo button next to the words, and not on the empty line below them.
  const words = after.trimEnd()
  const lineBreakOnly = !before.trim() && !words && (before + after).includes("\n")

  return (
    <>
      {before.trim() && (
        <del className="mr-1 text-muted-foreground decoration-muted-foreground/70 select-none">
          <span className="sr-only">Removed: </span>
          {before.trimEnd()}
        </del>
      )}
      {words && (
        <>
          {/* Outside the mark, so a line break after it can't leave an empty gray box. */}
          <span className="sr-only select-none">Added: </span>
          <ins className="rounded-sm bg-foreground/9 box-decoration-clone px-0.5 py-0.5 no-underline">
            <Text text={words} start={start} marked={marked} />
          </ins>
        </>
      )}
      {lineBreakOnly && (
        <span className="text-muted-foreground select-none">
          <span aria-hidden>¶</span>
          <span className="sr-only">Line break {after ? "added" : "removed"}</span>
        </span>
      )}
      {onUndo && (
        <button
          type="button"
          title="Undo this change"
          aria-label={
            before.trim() ? `Undo: put back ${quote(before)}` : words ? `Undo: remove ${quote(words)}` : "Undo this spacing change"
          }
          onClick={onUndo}
          className="relative mr-0.5 ml-1 inline-grid size-5.5 place-items-center rounded-md bg-background align-[-4px] text-muted-foreground inset-ring inset-ring-border transition-colors select-none before:absolute before:-inset-2 hover:bg-primary hover:text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <Undo2 aria-hidden className="size-3.5 stroke-[1.75]" />
        </button>
      )}
      <span data-start={start + words.length}>{after.slice(words.length)}</span>
    </>
  )
}

/** Shows exactly what an agent wants to send. The person can change it, sees every change, and can undo each one. */
export function DraftReview({
  title,
  details = [],
  fields,
  original,
  value,
  onValueChange,
  doubts = [],
  locked = false,
  className,
  ...props
}: DraftReviewProps) {
  const baseId = React.useId()
  const root = React.useRef<HTMLElement>(null)
  const editButton = React.useRef<HTMLButtonElement>(null)
  const inputs = React.useRef<Record<string, HTMLTextAreaElement | null>>({})
  const cursor = React.useRef<{ fieldId: string; offset?: number } | null>(null)
  const [editing, setEditing] = React.useState(false)
  const [undone, setUndone] = React.useState<DraftText | null>(null)
  const [message, setMessage] = React.useState("")
  if (locked && editing) setEditing(false)

  const changes = React.useMemo(() => countChanges(original, value), [original, value])
  const summary = changes === 0 ? "Written by the agent" : `${changes} ${changes === 1 ? "change" : "changes"} by you`

  React.useLayoutEffect(() => {
    const target = cursor.current
    const input = target && inputs.current[target.fieldId]
    cursor.current = null
    if (!editing || !input) return
    const offset = target.offset ?? input.value.length
    input.focus({ preventScroll: target.offset !== undefined })
    input.setSelectionRange(offset, offset)
  }, [editing])

  const edit = (fieldId: string, offset?: number) => {
    cursor.current = { fieldId, offset }
    setMessage("")
    setEditing(true)
  }

  const change = (next: DraftText, said: string, redo: DraftText | null) => {
    // The pressed button may disappear. Keep focus in the draft instead of losing it.
    root.current?.focus({ preventScroll: true })
    onValueChange(next)
    setUndone(redo)
    setMessage(said)
  }

  const renderText = (field: DraftField, parts: DraftPart[], current: string) => {
    const marked = doubts.flatMap((doubt): Range[] => {
      const from = doubt.fieldId === field.id && doubt.text ? current.indexOf(cleanLines(doubt.text)) : -1
      return from < 0 ? [] : [{ from, to: from + cleanLines(doubt.text).length }]
    })
    return parts.map((part, index) =>
      part.type === "same" ? (
        <Text key={index} text={part.text} start={part.start} marked={marked} />
      ) : (
        <Change
          key={index}
          change={part}
          marked={marked}
          onUndo={
            locked
              ? undefined
              : () => change({ ...value, [field.id]: undoChange(current, part) }, "Change undone", value)
          }
        />
      )
    )
  }

  return (
    <section
      ref={root}
      tabIndex={-1}
      aria-label={title}
      data-slot="draft-review"
      data-changes={changes}
      className={cn(
        "relative animate-agent-in rounded-2xl border bg-card text-sm text-card-foreground shadow-xs outline-none motion-reduce:animate-none",
        className
      )}
      {...props}
    >
      <header className="flex min-h-13 items-center gap-1 border-b py-2 pr-2.5 pl-4.5">
        <div className="mr-auto min-w-0">
          <div className="font-semibold">{title}</div>
          <div className="text-xs/4.5 text-muted-foreground tabular-nums">{summary}</div>
        </div>
        {!locked && (
          <>
            {changes > 0 ? (
              <button
                type="button"
                className={cn(small, "text-muted-foreground hover:bg-muted hover:text-foreground")}
                onClick={() => change({ ...value, ...original }, "All changes undone", value)}
              >
                Undo all
              </button>
            ) : (
              undone && (
                <button
                  type="button"
                  className={cn(small, "text-muted-foreground hover:bg-muted hover:text-foreground")}
                  onClick={() => change(undone, "Your changes are back", null)}
                >
                  Bring back my changes
                </button>
              )
            )}
            <button
              ref={editButton}
              type="button"
              className={cn(small, "border hover:bg-muted", editing && "border-transparent bg-primary text-primary-foreground hover:bg-primary hover:opacity-90")}
              onClick={() => (editing ? setEditing(false) : edit((fields.find((field) => field.multiline) ?? fields[0])!.id, 0))}
            >
              {editing ? <Check aria-hidden /> : <Pencil aria-hidden />}
              {editing ? "Done" : "Edit"}
            </button>
          </>
        )}
      </header>

      <dl>
        {details.map((detail) => (
          <div key={detail.label} className="flex gap-3 border-b px-4.5 py-2.5">
            <dt className="w-14 shrink-0 text-[0.8125rem]/6 text-muted-foreground">{detail.label}</dt>
            <dd className="min-w-0 leading-6">{detail.value}</dd>
          </div>
        ))}
        {fields.map((field) => {
          const current = cleanLines(value[field.id] ?? "")
          const style = field.multiline ? textStyle.body : textStyle.line
          const empty = !current.trim()
          return (
            <div
              key={field.id}
              className={cn(
                "border-b px-4.5 last:border-b-0",
                field.multiline ? "py-4" : "flex gap-3 py-2.5",
                editing && "bg-muted/60 transition-colors focus-within:bg-transparent"
              )}
            >
              <dt
                id={`${baseId}-${field.id}`}
                className={cn(field.multiline ? "sr-only" : "w-14 shrink-0 text-[0.8125rem]/6 text-muted-foreground")}
              >
                {field.label}
              </dt>
              <dd className="min-w-0 flex-1">
                {editing ? (
                  // The hidden copy gives the text field its height. Works in every browser.
                  <div className={cn("grid", style)}>
                    <div aria-hidden className="invisible [grid-area:1/1]">
                      {current}{" "}
                    </div>
                    <textarea
                      ref={(input) => void (inputs.current[field.id] = input)}
                      aria-labelledby={`${baseId}-${field.id}`}
                      aria-invalid={empty}
                      rows={1}
                      value={current}
                      onChange={(event) => {
                        const text = event.target.value
                        setUndone(null)
                        onValueChange({ ...value, [field.id]: field.multiline ? text : text.replace(/\s*\n\s*/g, " ") })
                      }}
                      onKeyDown={(event) => {
                        // Enter also confirms a word in Japanese, Chinese and Korean keyboards.
                        if (event.nativeEvent.isComposing) return
                        if (event.key === "Enter" && !field.multiline) event.preventDefault()
                        if (event.key === "Escape") {
                          event.stopPropagation()
                          editButton.current?.focus({ preventScroll: true })
                          setEditing(false)
                        }
                      }}
                      className="size-full resize-none overflow-hidden bg-transparent outline-none [grid-area:1/1]"
                    />
                  </div>
                ) : (
                  <div
                    className={cn(style, !locked && "cursor-text")}
                    onClick={(event) => {
                      const onButton = (event.target as HTMLElement).closest("button")
                      // Selecting text to copy it should not start editing.
                      if (locked || onButton || window.getSelection()?.isCollapsed === false) return
                      edit(field.id, clickedOffset(event))
                    }}
                  >
                    {renderText(field, compareDraft(original[field.id] ?? "", current), current)}
                  </div>
                )}
                {empty && <div className="text-[0.8125rem]/5 text-attention">{field.label} is empty</div>}
              </dd>
            </div>
          )
        })}
      </dl>

      {doubts.length > 0 && (
        <ul aria-label="Not checked by the agent" className="space-y-2 border-t px-4.5 py-3 text-[0.8125rem]/5">
          {doubts.map((doubt) => {
            const changed = !isDoubtOpen(doubt, original, value)
            return (
              <li key={doubt.id} className="flex gap-2">
                {changed ? (
                  <Check aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75] text-muted-foreground" />
                ) : (
                  <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75] text-attention" />
                )}
                <div className="min-w-0 text-muted-foreground">
                  <span className={cn("font-medium", !changed && "text-attention")}>
                    {changed ? "You changed this" : "Not checked"}
                  </span>{" "}
                  <span className={cn(!changed && "text-foreground")}>{quote(doubt.text)}</span>{" "}
                  {!changed && doubt.note}
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <div role="status" className="sr-only">
        {message}
      </div>
    </section>
  )
}
