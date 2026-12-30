"use client"

import * as React from "react"
import { ArrowDown, Check, TriangleAlert } from "lucide-react"

import {
  checkState,
  countDocument,
  editsOf,
  passagesOf,
  placeOf,
  readWith,
  splitText,
  stripOf,
  waitingPassages,
  wordsOf,
  type CheckState,
  type DocumentAction,
  type Passage,
  type Place,
  type SharedText,
  type Suggestion,
  type Writer,
} from "@/registry/default/lib/shared-document"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

export type DocumentCursor = {
  /** Where the writer is. With a suggestion, the cursor stands in its new words. */
  passageId?: string
  suggestionId?: string
  /** Number of characters before the cursor. Defaults to the end of the selected words, or of the text. */
  offset?: number
  /** Words of the passage the writer has selected. */
  select?: string
}

export type DocumentWriter = Writer & {
  /** What the writer does right now, such as "Reading the supplier’s email". */
  doing?: string
  /** Leave it out while the writer is not in the document. */
  cursor?: DocumentCursor
}

export type SharedDocumentProps = Omit<React.ComponentProps<"section">, "children" | "title"> & {
  title: string
  document: SharedText
  /** Everyone who wrote in it, also if they are gone by now. The order decides the shapes, so keep it the same. */
  writers: DocumentWriter[]
  /** Id of the person who looks at it. */
  you: string
  /**
   * Leave it out to only show the document. Return a promise to show progress.
   * If it rejects, the document stays as it is and the person can try again.
   */
  onAction?: (action: DocumentAction) => void | Promise<unknown>
}

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
const button = cn(
  "inline-flex h-8 shrink-0 items-center justify-center rounded-lg px-2.5 text-[0.8125rem] font-medium transition-[transform,background-color,opacity,color] active:scale-97 disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none pointer-coarse:h-10",
  focus
)
const main = cn(button, "bg-primary text-primary-foreground hover:opacity-90")
const quiet = cn(button, "text-muted-foreground hover:bg-foreground/6 hover:text-foreground")
const shine =
  "animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none"
const small = "text-[0.8125rem]/5"

/** From this width on, notes stand in the margin next to their sentence. */
const wideFrom = 720

const shapes = [
  "M2.6 1.6h6.8a1 1 0 0 1 1 1v6.8a1 1 0 0 1-1 1H2.6a1 1 0 0 1-1-1V2.6a1 1 0 0 1 1-1z",
  "M6 1.2 11.2 10.6H.8z",
  "M6 .7 11.3 6 6 11.3.7 6z",
  "M4.2 1h3.6v3.2H11v3.6H7.8V11H4.2V7.8H1V4.2h3.2z",
  "M1.2 10.2V6a4.8 4.8 0 0 1 9.6 0v4.2z",
  "M3.3 1.4h5.4L11.4 6l-2.7 4.6H3.3L.6 6z",
]
const round = "M6 1a5 5 0 1 1 0 10A5 5 0 0 1 6 1z"
/** The shade of a cursor and its flag. */
const shades = [
  { flag: "bg-foreground text-background", caret: "bg-foreground" },
  { flag: "bg-card text-foreground ring-1 ring-foreground", caret: "bg-foreground" },
  { flag: "bg-muted-foreground text-background", caret: "bg-muted-foreground" },
]

type Look = { name: string; person: boolean; path: string; shade: (typeof shades)[number] }

/** Agents get their own shape, people are always round. */
function looksOf(writers: Writer[]) {
  const agents = writers.filter((writer) => writer.kind === "agent")
  return new Map<string, Look>(
    writers.map((writer, index) => {
      const person = writer.kind === "person"
      return [
        writer.id,
        {
          name: writer.name,
          person,
          path: person ? round : shapes[agents.indexOf(writer) % shapes.length]!,
          shade: shades[index % shades.length]!,
        },
      ]
    })
  )
}
const stranger: Look = { name: "Someone unknown", person: false, path: round, shade: shades[2]! }

function Shape({ look, fill = "full", className }: { look: Look; fill?: "full" | "half" | "none"; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 12 12" className={cn("size-3 shrink-0 overflow-visible", className)}>
      <path d={look.path} fill={fill === "full" ? "currentColor" : "none"} stroke="currentColor" strokeWidth={1.4} strokeLinejoin="round" />
      {fill === "half" && <path d={look.path} fill="currentColor" style={{ clipPath: "inset(0 50% 0 0)" }} />}
    </svg>
  )
}

function useWidth(ref: React.RefObject<HTMLElement | null>, onResize: () => void) {
  const [width, setWidth] = React.useState(0)
  const latest = React.useRef(onResize)
  latest.current = onResize
  React.useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const update = () => {
      setWidth(element.clientWidth)
      latest.current()
    }
    update()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(update)
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])
  return width
}

const calmQuery = "(prefers-reduced-motion: reduce)"
function useCalm() {
  return React.useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia?.(calmQuery)
      query?.addEventListener("change", onChange)
      return () => query?.removeEventListener("change", onChange)
    },
    () => window.matchMedia?.(calmQuery).matches ?? false,
    () => false
  )
}

/** Every piece of text knows what it belongs to, so a cursor can find its place in it. */
const inkOf = (cursor: DocumentCursor) => (cursor.suggestionId ? `s:${cursor.suggestionId}` : `p:${cursor.passageId}`)

function findSpot(pieces: HTMLElement[], offset = Infinity): { left: number; top: number; height: number } | null {
  let left = offset
  for (const [index, piece] of pieces.entries()) {
    const length = piece.textContent?.length ?? 0
    if (left > length && index < pieces.length - 1) {
      left -= length
      continue
    }
    const node = piece.firstChild
    if (node?.nodeType === Node.TEXT_NODE) {
      const range = document.createRange()
      range.setStart(node, Math.min(left, length))
      range.collapse(true)
      const rect = range.getClientRects?.()[0]
      if (rect) return rect
    }
    const rect = [...piece.getClientRects()].at(-1)
    return rect ? { left: rect.right, top: rect.top, height: rect.height } : null
  }
  return null
}

function Doubt({ children }: { children: React.ReactNode }) {
  return (
    <p className={cn(small, "text-pretty text-foreground")}>
      <span className="font-medium text-attention">Not checked:</span> {children}
    </p>
  )
}

type EditorProps = { text: string; busy: boolean; onSave: (text: string) => void; onCancel: () => void }

function Editor({ text, busy, onSave, onCancel }: EditorProps) {
  const [value, setValue] = React.useState(text)
  const field = React.useRef<HTMLTextAreaElement>(null)
  React.useEffect(() => {
    field.current?.focus({ preventScroll: true })
    field.current?.setSelectionRange(value.length, value.length)
    field.current?.form?.scrollIntoView?.({ block: "nearest" })
  }, [])
  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault()
        onSave(value)
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") onCancel()
        if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) onSave(value)
      }}
    >
      <textarea
        ref={field}
        aria-label="Your text"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        className="block field-sizing-content min-h-20 w-full resize-none rounded-lg border bg-background px-2.5 py-2 text-sm/5.5 outline-none focus-visible:border-foreground max-md:text-base/6"
      />
      <div className="flex flex-wrap gap-1">
        <button type="submit" disabled={busy} className={main}>
          {value.trim() ? "Save" : "Remove the sentence"}
        </button>
        <button type="button" disabled={busy} onClick={onCancel} className={quiet}>
          Cancel
        </button>
      </div>
    </form>
  )
}

const listNames = (names: string[]) => (names.length < 3 ? names.join(" and ") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`)
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

/** A document that agents and people write at the same time. Shows who wrote each sentence, and what nobody has checked. */
export function SharedDocument({ title, document: doc, writers, you, onAction, className, ...props }: SharedDocumentProps) {
  const headingId = React.useId()
  const scroller = React.useRef<HTMLDivElement>(null)
  const page = React.useRef<HTMLDivElement>(null)
  const cursors = React.useRef(new Map<string, HTMLElement>())
  const scrolledTo = React.useRef<number | null>(null)
  const calm = useCalm()

  const [selected, setSelected] = React.useState<string | null>(null)
  const [pointed, setPointed] = React.useState<string | null>(null)
  const [editing, setEditing] = React.useState<string | null>(null)
  const [following, setFollowing] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState<string | null>(null)
  const [failed, setFailed] = React.useState<string | null>(null)
  const refocus = React.useRef<string | null>(null)

  const looks = React.useMemo(() => looksOf(writers), [writers])
  const lookOf = (id: string) => looks.get(id) ?? stranger
  const nameOf = (id: string) => (id === you ? "you" : lookOf(id).name)
  const others = writers.filter((writer) => writer.id !== you)
  const counts = countDocument(doc, writers)
  const waiting = waitingPassages(doc, writers)
  const strip = stripOf(doc)
  const isWriting = passagesOf(doc).some((passage) => passage.writing) || doc.suggestions.some((item) => item.writing)

  const targetOf = ({ cursor }: DocumentWriter) =>
    cursor?.suggestionId ? doc.suggestions.find((item) => item.id === cursor.suggestionId)?.passageId : cursor?.passageId

  /** Selected words have the cursor at their end. Undefined is the end of the text. */
  const offsetOf = ({ offset, select, passageId }: DocumentCursor) => {
    if (offset !== undefined || !select) return offset
    const from = passagesOf(doc).find((passage) => passage.id === passageId)?.text.indexOf(select) ?? -1
    return from < 0 ? undefined : from + select.length
  }

  const scrollTo = (middle: number) => {
    const view = scroller.current
    if (!view) return
    const top = Math.max(0, Math.min(view.scrollHeight - view.clientHeight, middle - view.clientHeight / 2))
    if (scrolledTo.current !== null && Math.abs(scrolledTo.current - top) < 12) return
    scrolledTo.current = top
    view.scrollTo?.({ top, behavior: calm ? "auto" : "smooth" })
  }

  /** Moves every cursor to its place in the text. Goes past React, because it depends on how the text wraps. */
  const placeCursors = () => {
    const box = page.current?.getBoundingClientRect()
    if (!page.current || !box?.width) return
    const ink = new Map<string, HTMLElement[]>()
    for (const piece of page.current.querySelectorAll<HTMLElement>("[data-ink]")) {
      const key = piece.dataset.ink!
      ink.set(key, [...(ink.get(key) ?? []), piece])
    }
    for (const writer of others) {
      const element = cursors.current.get(writer.id)
      if (!element) continue
      const spot = writer.cursor && findSpot(ink.get(inkOf(writer.cursor)) ?? [], offsetOf(writer.cursor))
      if (!spot) {
        delete element.dataset.placed
        continue
      }
      const x = spot.left - box.left
      const y = spot.top - box.top
      const [oldX, oldY] = [Number(element.dataset.x), Number(element.dataset.y)]
      if (element.dataset.placed && Math.abs(oldX - x) < 0.5 && Math.abs(oldY - y) < 0.5) continue
      // Letter by letter it has to keep up. Across the page it takes its time, so the eye can follow.
      const far = element.dataset.placed ? Math.hypot(x - oldX, y - oldY) : 0
      element.style.transitionDuration = far < 16 ? "0ms" : `${Math.round(Math.min(800, Math.max(90, far * 1.6)))}ms`
      element.style.transform = `translate(${x}px, ${y}px)`
      element.style.height = `${spot.height}px`
      element.toggleAttribute("data-flip", x > box.width - 110)
      Object.assign(element.dataset, { placed: "true", x, y })
    }

    const followed = following && cursors.current.get(following)
    const view = scroller.current
    if (followed && followed.dataset.placed && view) {
      const middle = Number(followed.dataset.y) + (box.top - view.getBoundingClientRect().top + view.scrollTop)
      const inView = (middle - view.scrollTop) / view.clientHeight
      if (inView < 0.2 || inView > 0.75) scrollTo(middle)
    }
  }

  React.useLayoutEffect(placeCursors)
  const wide = useWidth(page, placeCursors) >= wideFrom

  // The pressed button is often gone after a decision. Focus goes to the sentence it was about.
  React.useLayoutEffect(() => {
    const id = refocus.current
    if (!id || busy) return
    refocus.current = null
    const sentence = pieceOf("passage", id)?.getBoundingClientRect()
    const view = scroller.current?.getBoundingClientRect()
    // Without the other versions the text is shorter, so the sentence can end up above the visible part.
    if (sentence && view && (sentence.top < view.top || sentence.bottom > view.bottom)) bring(id)
    if (document.activeElement && document.activeElement !== document.body) return
    markOf(id)?.focus({ preventScroll: true })
  })

  const pieceOf = (attribute: "mark" | "passage", id: string) =>
    [...(page.current?.querySelectorAll<HTMLElement>(`[data-${attribute}]`) ?? [])].find((element) => element.dataset[attribute] === id)
  const markOf = (id: string) => pieceOf("mark", id)

  const bring = (id: string) => {
    const place = pieceOf("passage", id)?.getBoundingClientRect()
    const view = scroller.current
    if (!place || !view) return
    scrolledTo.current = null
    scrollTo(place.top + place.height / 2 - view.getBoundingClientRect().top + view.scrollTop)
    scrolledTo.current = null
  }

  const follow = (id: string | null) => {
    scrolledTo.current = null
    setFollowing(id)
  }
  const stopFollowing = () => following && follow(null)

  const act = async (action: DocumentAction) => {
    if (!onAction || busy) return
    const id = action.passageId
    // Deciding here means looking here, not where the writer goes next.
    follow(null)
    setSelected(id)
    setFailed(null)
    setBusy(id)
    try {
      await onAction(action)
      if (action.type === "edit") setEditing(null)
    } catch {
      setFailed(id)
    }
    refocus.current = id
    setBusy(null)
  }

  const open = (id: string) => {
    follow(null)
    setSelected(id)
    bring(id)
    markOf(id)?.focus({ preventScroll: true })
  }
  const openNext = () => {
    const order = strip.map((part) => part.id)
    const from = selected ? order.indexOf(selected) : -1
    const next = waiting.find((id) => order.indexOf(id) > from) ?? waiting[0]
    if (next) open(next)
  }

  const stateText = (passage: Passage, state: CheckState) => {
    if (passage.writing) return "Still being written."
    if (passage.check && state === "settled" && !passage.by.every((id) => lookOf(id).person)) return `Checked by ${nameOf(passage.check.by)}.`
    if (state === "settled") return "Written by a person."
    if (state === "agent") return `${nameOf(passage.check!.by)} compared it, but no person has checked it.`
    return "Nobody has checked it."
  }
  const failure = <p className={cn(small, flagged)}>That may not have arrived. Try again.</p>

  const editor = (passage: Passage, reject?: string[]) => (
    <Editor
      text={passage.text}
      busy={busy === passage.id}
      onCancel={() => {
        refocus.current = passage.id
        setEditing(null)
      }}
      onSave={(text) => void act({ type: "edit", passageId: passage.id, from: passage.text, text, reject })}
    />
  )

  const noteClass = cn(
    "relative animate-agent-in space-y-1.5 text-left font-sans text-sm font-normal tracking-normal text-foreground motion-reduce:animate-none",
    wide ? "float-right clear-right mb-4 -mr-66 w-58" : "my-3 rounded-xl bg-muted p-3 dark:bg-foreground/5"
  )

  const suggestionNote = (passage: Passage, suggestion: Suggestion, outdated: boolean) => {
    const look = lookOf(suggestion.by)
    const result = readWith(passage, [suggestion])
    const locked = busy === passage.id || passage.writing
    return (
      <aside
        key={suggestion.id}
        data-slot="shared-document-suggestion"
        aria-label={`Edit by ${look.name}`}
        className={noteClass}
        onPointerEnter={() => setPointed(passage.id)}
        onPointerLeave={() => setPointed(null)}
      >
        <p className={cn(small, "flex items-center gap-1.5 font-medium")}>
          <Shape look={look} />
          <span className="min-w-0 truncate">{look.name}</span>
          <span className={cn("shrink-0 font-normal", suggestion.writing ? shine : "text-muted-foreground")}>
            {suggestion.writing ? "is editing" : outdated ? "came too late" : suggestion.text === "" ? "wants to remove this" : "wants to change this"}
          </span>
        </p>
        {suggestion.reason && <p className={cn(small, "text-pretty text-muted-foreground")}>{suggestion.reason}</p>}
        {outdated && (
          <p className={cn(small, "text-pretty", flagged)}>
            The sentence changed in the meantime. The edit was “{suggestion.replace}” to “{suggestion.text}”.
          </p>
        )}
        {suggestion.doubt && <Doubt>{suggestion.doubt}</Doubt>}
        {failed === passage.id && failure}
        {onAction && !suggestion.writing && (
          <div className="flex gap-1 pt-0.5">
            {result !== null && !outdated && (
              <button
                type="button"
                disabled={locked}
                className={main}
                onClick={() => void act({ type: "decide", passageId: passage.id, accept: [suggestion.id], reject: [], result })}
              >
                Accept
              </button>
            )}
            <button
              type="button"
              disabled={locked}
              className={quiet}
              onClick={() => void act({ type: "decide", passageId: passage.id, accept: [], reject: [suggestion.id], result: passage.text })}
            >
              {outdated ? "Dismiss" : "Reject"}
            </button>
          </div>
        )}
      </aside>
    )
  }

  const passageNote = (passage: Passage, state: CheckState, clash: boolean) => {
    const settled = state === "settled"
    const onlyPeople = passage.by.every((id) => lookOf(id).person)
    return (
      <aside
        key="passage"
        data-slot="shared-document-note"
        aria-label="About this sentence"
        className={noteClass}
        onPointerEnter={() => setPointed(passage.id)}
        onPointerLeave={() => setPointed(null)}
      >
        <p className={cn(small, "flex flex-wrap items-center gap-x-1.5 font-medium")}>
          {passage.by.map((id) => (
            <Shape key={id} look={lookOf(id)} />
          ))}
          <span className="min-w-0 wrap-anywhere">{listNames(passage.by.map((id) => (id === you ? "You" : lookOf(id).name)))}</span>
        </p>
        {passage.doubt && !settled && <Doubt>{passage.doubt}</Doubt>}
        {(!passage.doubt || settled || state === "agent") && (
          <p className={cn(small, "text-pretty", settled || passage.writing ? "text-muted-foreground" : "text-attention")}>{stateText(passage, state)}</p>
        )}
        {failed === passage.id && failure}
        {onAction &&
          !passage.writing &&
          !clash &&
          (editing === passage.id ? (
            editor(passage)
          ) : (
            <div className="flex gap-1 pt-0.5">
              {!onlyPeople && (
                <button
                  type="button"
                  disabled={busy === passage.id}
                  className={settled ? quiet : main}
                  onClick={() => void act(settled ? { type: "uncheck", passageId: passage.id } : { type: "check", passageId: passage.id, text: passage.text })}
                >
                  {settled ? "Not checked after all" : "Mark as checked"}
                </button>
              )}
              <button
                type="button"
                disabled={busy === passage.id}
                className={quiet}
                onClick={() => {
                  setSelected(passage.id)
                  setEditing(passage.id)
                }}
              >
                Edit
              </button>
            </div>
          ))}
      </aside>
    )
  }

  /** The new words of a suggestion. Without motion they appear when they are complete. */
  const newWords = (suggestion: Suggestion, className?: string) => (
    <ins
      className={cn(
        "rounded-[3px] text-foreground underline decoration-1 underline-offset-4 transition-colors",
        suggestion.writing ? "bg-foreground/6 decoration-muted-foreground/60" : "bg-attention-soft decoration-attention",
        className
      )}
    >
      <span data-ink={`s:${suggestion.id}`}>{calm && suggestion.writing ? "…" : wordsOf(suggestion)}</span>
    </ins>
  )

  const clashView = (passage: Passage, edits: Suggestion[]) => {
    const together = edits.some((edit) => edit.writing) ? null : readWith(passage, edits)
    const names = [...new Set(edits.map((edit) => lookOf(edit.by).name))]
    const locked = busy === passage.id || passage.writing
    const useIt = (accept: string[], result: string | null, label: string, name: string) =>
      onAction && (
        <button
          type="button"
          disabled={locked || result === null}
          className={cn(button, "border bg-card shadow-xs hover:bg-primary hover:text-primary-foreground")}
          onClick={() =>
            void act({
              type: "decide",
              passageId: passage.id,
              accept,
              reject: edits.map((edit) => edit.id).filter((id) => !accept.includes(id)),
              result: result!,
            })
          }
        >
          {label}
          <span className="sr-only">: {name}</span>
        </button>
      )
    const lane = "relative pl-7 before:absolute before:-top-3 before:left-2 before:h-8 before:w-3.5 before:rounded-bl-lg before:border-b-[1.5px] before:border-l-[1.5px] before:border-attention"
    const card = "rounded-xl bg-muted px-3.5 py-2.5 dark:bg-foreground/5"
    return (
      <div
        role="group"
        aria-label={`${listNames(names)} edited the same sentence`}
        data-slot="shared-document-clash"
        className="my-2 animate-agent-in font-sans text-sm font-normal tracking-normal motion-reduce:animate-none"
      >
        <p className={cn(small, "ml-0.5 flex items-center gap-1.5 font-medium text-attention")}>
          <TriangleAlert aria-hidden className="size-3.5 shrink-0 stroke-2" />
          {listNames(names)} edited the same sentence
        </p>
        <ul className="relative mt-3 space-y-2">
          {edits.map((edit, index) => {
            const place = placeOf(passage, edit)!
            const look = lookOf(edit.by)
            return (
              <li key={edit.id} className={cn(lane, index > 0 && "before:-top-full before:h-[calc(100%+1.25rem)]")}>
                <div className={card}>
                  <div className="flex min-h-8 items-center gap-1.5">
                    <Shape look={look} />
                    <span className={cn(small, "min-w-0 truncate font-medium")}>{look.name}</span>
                    {edit.writing && <span className={cn(small, shine)}>is editing</span>}
                    <span className="ml-auto" />
                    {!edit.writing && useIt([edit.id], readWith(passage, [edit]), "Use this", look.name)}
                  </div>
                  <p className="py-0.5 text-[0.9375rem]/6.5 text-pretty text-muted-foreground">
                    {passage.text.slice(0, place.from)}
                    {edit.text === "" && !edit.writing ? <del className="decoration-attention">{edit.replace}</del> : newWords(edit, "font-medium")}
                    {passage.text.slice(place.to)}
                  </p>
                  {edit.reason && <p className={cn(small, "mt-1 text-pretty text-muted-foreground")}>{edit.reason}</p>}
                  {edit.doubt && (
                    <div className="mt-1">
                      <Doubt>{edit.doubt}</Doubt>
                    </div>
                  )}
                </div>
              </li>
            )
          })}
          {together !== null && (
            <li className={cn(lane, "before:-top-full before:h-[calc(100%+1.25rem)]")}>
              <div className={card}>
                <div className="flex min-h-8 items-center gap-1.5">
                  {edits.map((edit) => (
                    <Shape key={edit.id} look={lookOf(edit.by)} />
                  ))}
                  <span className={cn(small, "font-medium")}>{edits.length === 2 ? "Both together" : "All of them together"}</span>
                  <span className="ml-auto" />
                  {useIt(edits.map((edit) => edit.id), together, "Use this", "all changes together")}
                </div>
                <p className="py-0.5 text-[0.9375rem]/6.5 text-pretty text-muted-foreground">{together}</p>
              </div>
            </li>
          )}
        </ul>
        {failed === passage.id && <div className="mt-2 ml-7">{failure}</div>}
        {onAction &&
          (editing === passage.id ? (
            <div className="mt-3 ml-7">{editor(passage, edits.map((edit) => edit.id))}</div>
          ) : (
            <div className="mt-1.5 ml-5 flex flex-wrap gap-x-1">
              <button
                type="button"
                disabled={locked}
                className={quiet}
                onClick={() => void act({ type: "decide", passageId: passage.id, accept: [], reject: edits.map((edit) => edit.id), result: passage.text })}
              >
                Keep the sentence as it is
              </button>
              <button type="button" disabled={locked} className={quiet} onClick={() => setEditing(passage.id)}>
                Write it myself
              </button>
            </div>
          ))}
      </div>
    )
  }

  const passageView = (passage: Passage) => {
    const { fitting, outdated } = editsOf(doc, passage)
    const clash = fitting.length > 1
    const single = clash ? undefined : fitting[0]
    const state = checkState(passage, writers)
    const settled = state === "settled"

    const struck = single && placeOf(passage, single)!
    const picked: Place[] = others.flatMap(({ cursor }) => {
      if (cursor?.passageId !== passage.id || !cursor.select) return []
      const from = passage.text.indexOf(cursor.select)
      return from < 0 ? [] : [{ from, to: from + cursor.select.length }]
    })
    const inside = (part: Place, place: Place) => part.from >= place.from && part.to <= place.to
    const parts = splitText(passage.text, [...picked, ...(struck ? [struck] : [])])
    const piece = (part: (typeof parts)[number]) => {
      const gone = struck && struck.to > struck.from && inside(part, struck)
      const Tag = gone ? "del" : "span"
      return (
        <Tag
          key={part.from}
          data-ink={`p:${passage.id}`}
          className={cn(
            "transition-colors duration-300 motion-reduce:transition-none",
            gone && "text-muted-foreground decoration-muted-foreground",
            picked.some((place) => inside(part, place)) && "bg-foreground/12"
          )}
        >
          {part.text}
        </Tag>
      )
    }
    const hidden = calm && passage.writing
    const label = `Written by ${listNames(passage.by.map(nameOf))}. ${stateText(passage, state)}`

    return {
      id: passage.id,
      text: (
        <>
          <span
            data-passage={passage.id}
            data-state={passage.writing ? "writing" : state}
            className={cn(
              "rounded-[3px] transition-[background-color] duration-200 motion-reduce:transition-none",
              (selected === passage.id || pointed === passage.id) && "bg-foreground/6"
            )}
            onClick={() => {
              // Selecting words to copy them is not a click on the sentence.
              if (window.getSelection()?.isCollapsed !== false) setSelected(selected === passage.id ? null : passage.id)
            }}
          >
            {hidden ? (
              <span data-ink={`p:${passage.id}`} className="text-muted-foreground">
                …
              </span>
            ) : (
              <>
                {parts.filter((part) => !struck || part.to <= struck.to).map(piece)}
                {parts.length === 0 && <span data-ink={`p:${passage.id}`} />}
                {single && newWords(single, struck && struck.to > struck.from ? "ml-1" : undefined)}
                {struck && parts.filter((part) => part.to > struck.to).map(piece)}
              </>
            )}
          </span>
          {!passage.writing && (
            <>
              {"\u2060"}
              <button
                type="button"
                data-mark={passage.id}
                aria-label={label}
                aria-expanded={selected === passage.id}
                title={label}
                onClick={() => setSelected(selected === passage.id ? null : passage.id)}
                className={cn(
                  "relative ml-1 inline-flex animate-agent-in items-center gap-0.5 rounded-sm align-[0.02em] transition-colors after:absolute after:-inset-x-1 after:-inset-y-2 motion-reduce:animate-none",
                  settled ? "text-muted-foreground/60 hover:text-foreground" : "text-attention",
                  focus
                )}
              >
                {passage.by.map((id) => (
                  <Shape key={id} look={lookOf(id)} fill={settled ? "full" : state === "agent" ? "half" : "none"} className="size-[0.6875rem]" />
                ))}
              </button>
            </>
          )}
        </>
      ),
      clash: clash && clashView(passage, fitting),
      notes: [
        ...(single ? [suggestionNote(passage, single, false)] : []),
        ...outdated.map((suggestion) => suggestionNote(passage, suggestion, true)),
        ...(selected === passage.id || (passage.doubt && !settled && !passage.writing) ? [passageNote(passage, state, clash)] : []),
      ],
    }
  }

  const clashing = passagesOf(doc).flatMap((passage) => {
    const { fitting } = editsOf(doc, passage)
    return fitting.length > 1 ? [listNames([...new Set(fitting.map((edit) => lookOf(edit.by).name))])] : []
  })
  const summary = [
    counts.clashes > 0 && plural(counts.clashes, "clash", "clashes"),
    counts.edits > 0 && plural(counts.edits, "edit waits", "edits wait"),
    counts.open > 0 && `${counts.open} of ${counts.passages} not checked`,
  ].filter(Boolean)

  return (
    <section
      aria-labelledby={headingId}
      data-slot="shared-document"
      data-following={following ?? undefined}
      className={cn("@container relative flex h-[min(46rem,82dvh)] min-h-100 flex-col rounded-2xl border bg-card text-sm text-card-foreground shadow-xs", className)}
      {...props}
    >
      <header className="shrink-0 border-b">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4.5 pt-3.5 pb-2">
          <h2 id={headingId} className="min-w-0 flex-1 basis-56 text-base/6 font-semibold tracking-tight text-pretty">
            {title}
          </h2>
          <div className="flex min-h-8 items-center w-full gap-2 @lg:w-auto">
            {summary.length > 0 ? (
              <p className={cn(small, "text-attention mr-auto tabular-nums @lg:mr-0")}>{summary.join(", ")}</p>
            ) : (
              <p className={cn(small, "flex items-center gap-1.5 text-muted-foreground")}>
                {!isWriting && <Check aria-hidden className="size-3.5 stroke-[2.5] text-success" />}
                {isWriting ? "Still being written" : "Everything is checked"}
              </p>
            )}
            {waiting.length > 0 && (
              <button type="button" onClick={openNext} className={cn(button, "gap-1 border bg-card shadow-xs hover:bg-muted")}>
                Next
                <span className="sr-only"> sentence that needs you</span>
                <ArrowDown aria-hidden className="size-3.5 stroke-2" />
              </button>
            )}
          </div>
        </div>

        {others.length > 0 && (
          <div role="group" aria-label="Who is in the document" className="grid grid-cols-2 gap-1 px-2.5 pb-1 @lg:flex">
            {others.map((writer) => {
              const look = lookOf(writer.id)
              const followed = following === writer.id
              return (
                <button
                  key={writer.id}
                  type="button"
                  aria-pressed={followed}
                  disabled={!writer.cursor && !followed}
                  title={followed ? `Stop following ${writer.name}` : `Follow ${writer.name}`}
                  onClick={() => follow(followed ? null : writer.id)}
                  className={cn(
                    "flex min-w-0 items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors @lg:flex-1 motion-reduce:transition-none",
                    followed ? "bg-primary text-primary-foreground" : "enabled:hover:bg-muted",
                    focus
                  )}
                >
                  {look.person ? (
                    <span aria-hidden className="grid size-5 shrink-0 place-items-center rounded-full bg-current">
                      <span className={cn("text-[0.6875rem] font-semibold", followed ? "text-primary" : "text-card")}>{[...writer.name][0]?.toUpperCase()}</span>
                    </span>
                  ) : (
                    <Shape look={look} className="mx-0.5 size-4" fill={writer.cursor ? "full" : "none"} />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className={cn(small, "block truncate font-medium")}>{writer.name}</span>
                    <span className={cn("block truncate text-xs/4", followed ? "opacity-75" : "text-muted-foreground")}>
                      {followed ? "Following" : writer.cursor ? (writer.doing ?? "In the document") : (writer.doing ?? "Not here now")}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        )}

        {/* The whole document in one line: what is checked, and where everyone is. */}
        <div aria-hidden data-slot="shared-document-strip" className="relative mx-4.5 h-8">
          {strip.map((part) => {
            const passage = passagesOf(doc).find((item) => item.id === part.id)!
            const clash = editsOf(doc, passage).fitting.length > 1
            return (
              <span
                key={part.id}
                onClick={() => open(part.id)}
                className="group absolute bottom-0 h-4 cursor-pointer px-px transition-[left,width] duration-300 motion-reduce:transition-none"
                style={{ left: `${part.start * 100}%`, width: `${part.size * 100}%` }}
              >
                <span
                  className={cn(
                    "absolute inset-x-px bottom-2.5 h-1 rounded-full transition-[height,background-color] duration-300 group-hover:h-2 motion-reduce:transition-none",
                    passage.writing ? "bg-foreground/50" : waiting.includes(part.id) ? "bg-attention" : "bg-foreground/15",
                    clash && "h-2"
                  )}
                />
              </span>
            )
          })}
          {others.map((writer) => {
            const target = targetOf(writer)
            const part = strip.find((item) => item.id === target)
            const length = passagesOf(doc).find((item) => item.id === target)?.text.length
            if (!part) return null
            // Writers with an edit in the same sentence stand next to each other.
            const same = others.filter((item) => item.cursor?.suggestionId && targetOf(item) === target)
            const share = writer.cursor?.suggestionId
              ? (same.indexOf(writer) + 1) / (same.length + 1)
              : length
                ? Math.min(1, ((writer.cursor && offsetOf(writer.cursor)) ?? length) / length)
                : 0
            return (
              <span
                key={writer.id}
                className={cn(
                  "pointer-events-none absolute top-0.5 -translate-x-1/2 transition-[left,opacity] duration-500 ease-out motion-reduce:transition-none",
                  following && following !== writer.id && "opacity-30"
                )}
                style={{ left: `${(part.start + part.size * share) * 100}%` }}
              >
                <Shape look={lookOf(writer.id)} className="size-2.5" />
              </span>
            )
          })}
        </div>
      </header>

      <div className="relative min-h-0 flex-1">
        <div
          ref={scroller}
          tabIndex={0}
          role="region"
          aria-label="Text"
          onWheel={stopFollowing}
          onTouchMove={stopFollowing}
          onKeyDown={(event) => {
            if (["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End", " "].includes(event.key)) stopFollowing()
          }}
          className="absolute inset-0 overflow-x-hidden overflow-y-auto overscroll-contain rounded-b-2xl [scrollbar-width:thin] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          <div
            ref={page}
            // New notes slide in, so what was measured before they stopped is a few pixels off.
            onAnimationEnd={placeCursors}
            className={cn("relative mx-auto flow-root max-w-220 pt-6 pb-16", wide ? "pr-74 pl-9" : "px-4.5")}
          >
            {doc.blocks.map((block) => {
              const passages = block.passages.map(passageView)
              const heading = block.kind === "heading"
              return (
                <div key={block.id} className={heading ? "mt-7 mb-1.5 first:mt-0" : "mb-4"}>
                  <div
                    role={heading ? "heading" : undefined}
                    aria-level={heading ? 3 : undefined}
                    className={heading ? "text-[1.0625rem]/7 font-semibold tracking-tight" : "text-[0.9375rem]/7.5"}
                  >
                    {passages.map((passage, index) => (
                      <React.Fragment key={passage.id}>
                        {index > 0 && " "}
                        {passage.text}
                        {wide && passage.notes}
                        {passage.clash}
                      </React.Fragment>
                    ))}
                  </div>
                  {!wide && passages.map((passage) => <React.Fragment key={passage.id}>{passage.notes}</React.Fragment>)}
                </div>
              )
            })}

            {others.map((writer) => {
              const look = lookOf(writer.id)
              return (
                <div
                  key={writer.id}
                  ref={(element) => {
                    if (element) cursors.current.set(writer.id, element)
                    else cursors.current.delete(writer.id)
                  }}
                  aria-hidden
                  data-slot="shared-document-cursor"
                  className={cn(
                    "group pointer-events-none absolute top-0 left-0 z-10 opacity-0 transition-[transform,opacity] ease-out data-placed:opacity-100 motion-reduce:transition-none",
                    following === writer.id && "z-20",
                    following && following !== writer.id && "data-placed:opacity-35"
                  )}
                >
                  <span className={cn("absolute inset-y-0 -left-px w-0.5 rounded-full", look.shade.caret)} />
                  <span
                    className={cn(
                      "absolute bottom-full -left-px flex h-4.5 items-center gap-1 px-1.5 text-[0.6875rem] font-medium whitespace-nowrap shadow-xs group-data-flip:right-[-1px] group-data-flip:left-auto",
                      look.person ? "rounded-full" : "rounded-[5px] rounded-bl-none group-data-flip:rounded-bl-[5px] group-data-flip:rounded-br-none",
                      look.shade.flag
                    )}
                  >
                    <Shape look={look} className="size-2" />
                    {writer.name}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
        {following && <div aria-hidden className="pointer-events-none absolute inset-0 rounded-b-2xl ring-2 ring-foreground ring-inset" />}
      </div>

      <p className="flex shrink-0 flex-wrap items-center gap-x-2.5 gap-y-0.5 border-t px-4.5 py-2 text-xs/5 text-muted-foreground">
        <span>Each shape is a writer</span>
        <span className="flex items-center gap-1.5">
          <Shape look={{ ...stranger, path: shapes[0]! }} fill="none" className="size-2.5 text-attention" /> Not checked
        </span>
        <span className="flex items-center gap-1.5">
          <Shape look={{ ...stranger, path: shapes[0]! }} className="size-2.5 text-muted-foreground/60" /> Checked
        </span>
      </p>

      <div role="status" className="sr-only">
        {clashing.map((names) => `${names} edited the same sentence. `)}
        {failed && "That may not have arrived. Try again."}
      </div>
    </section>
  )
}
