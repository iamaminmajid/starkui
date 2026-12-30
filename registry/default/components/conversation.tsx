"use client"

import * as React from "react"
import { ArrowDown, Check, ChevronLeft, ChevronRight, Copy, LoaderCircle, Pencil, RotateCcw, Square, ThumbsDown, ThumbsUp } from "lucide-react"

import { cn } from "@/lib/utils"
import {
  isAnswering,
  readThread,
  showVersion,
  type AnswerRating,
  type ConversationMessage,
  type ShownVersions,
  type ThreadEntry,
} from "@/registry/default/lib/conversation"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

type Result = void | Promise<unknown>

export type ConversationProps<M extends ConversationMessage = ConversationMessage> = Omit<React.ComponentProps<"section">, "children"> & {
  /** All versions of all messages, oldest first. Keep the objects of messages that didn't change, so they don't render again. */
  messages: M[]
  /** Which versions are on screen. Leave it out to let the component manage it. */
  shown?: ShownVersions
  onShownChange?: (shown: ShownVersions) => void
  /**
   * What goes inside an answer, such as `<StreamingAnswer>`, steps, tool calls or sources. Return null to show `waitingText`.
   * Define it outside your component or with useCallback, so old answers don't render again with every new word.
   */
  renderAnswer?: (message: M) => React.ReactNode
  /** What goes below a person's text, such as files. Keep it the same between renders, too. */
  renderAttached?: (message: M) => React.ReactNode
  /** The text to copy. Defaults to `message.text`. */
  copyText?: (message: M) => string
  /** The person changed an earlier message. Add it as a new version, then answer it. The field stays open if this rejects. */
  onEdit?: (message: M, text: string) => Result
  /** The person wants another answer. Add it as a new version. */
  onRetry?: (message: M) => Result
  /** Go on where the answer ended, in the same message. */
  onContinue?: (message: M) => Result
  onStop?: (message: M) => Result
  /** Null takes the rating back. */
  onRate?: (message: M, rating: AnswerRating | null) => Result
  /** The place for your prompt box, below the messages. */
  prompt?: React.ReactNode
  /** Shown while there are no messages. */
  empty?: React.ReactNode
  /** Shown until the first part of an answer arrives. */
  waitingText?: string
}

/** Turns rendered at first, and added each time the reader gets close to the top. */
const turnsAtOnce = 20

const outline = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"

const iconButton = cn(
  "grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground pointer-coarse:size-10",
  "disabled:pointer-events-none disabled:opacity-40 aria-disabled:pointer-events-none aria-disabled:opacity-40 aria-pressed:text-foreground [&_svg]:size-4 [&_svg]:stroke-[1.75]",
  outline
)

const textButton = cn(
  "inline-flex h-8 items-center gap-1.5 rounded-lg border bg-background px-2.5 text-[0.8125rem] font-medium text-foreground transition-colors hover:bg-muted pointer-coarse:h-10 [&_svg]:size-3.5",
  outline
)

const shine =
  "animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none"

type Anchor = { element: Element; message: Element | null; top: number; messageTop: number }

/**
 * Keeps the view at the end while the reader is there, and otherwise keeps what they are reading in place.
 * The browser's own scroll anchoring is off, because it isn't available everywhere and stops working at the very top.
 */
function useReadingPosition(live: boolean, onNearTop: () => void) {
  const box = React.useRef<HTMLDivElement>(null)
  const content = React.useRef<HTMLDivElement>(null)
  const [away, setAway] = React.useState(false)
  const nearTop = React.useRef(onNearTop)
  React.useLayoutEffect(() => {
    nearTop.current = onNearTop
  })

  const [position] = React.useState(() => {
    let following = true
    let pressed = false
    let last = 0
    let height = 0
    let frame = 0
    // New text is followed. Something that opens later at the end, such as a source, isn't: that would move it away.
    let growsUntil = 0
    let reading: Anchor | null = null
    let used: (Anchor & { timer: ReturnType<typeof setTimeout> }) | null = null

    const gap = (view: Element) => view.scrollHeight - view.clientHeight - view.scrollTop
    const topOf = (element: Element, view: Element) => element.getBoundingClientRect().top - view.getBoundingClientRect().top

    const anchorTo = (element: Element, view: Element): Anchor => {
      const message = element.closest("[data-slot=conversation-message]")
      return { element, message, top: topOf(element, view), messageTop: message ? topOf(message, view) : 0 }
    }

    /** The exact line at the top edge, or the first message in view. */
    const findReading = (view: HTMLElement) => {
      const edge = view.getBoundingClientRect()
      const hit = document.elementFromPoint?.(edge.left + edge.width / 2, edge.top + 1)
      if (hit && view.contains(hit) && hit.closest("[data-slot=conversation-message]")) return anchorTo(hit, view)
      const messages = view.querySelectorAll("[data-slot=conversation-message]")
      const first = [...messages].find((message) => message.getBoundingClientRect().bottom > edge.top)
      return first ? anchorTo(first, view) : null
    }

    const keep = (anchor: Anchor, view: HTMLElement) => {
      const moved = anchor.element.isConnected
        ? topOf(anchor.element, view) - anchor.top
        : anchor.message?.isConnected
          ? topOf(anchor.message, view) - anchor.messageTop
          : 0
      if (Math.abs(moved) > 0.5) view.scrollTop += moved
      last = view.scrollTop
    }

    const glide = (view: HTMLElement) => {
      if (gap(view) <= 0.5 || frame) return
      if (gap(view) > view.clientHeight || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
        view.scrollTop = view.scrollHeight
        last = view.scrollTop
        return
      }
      let previous = performance.now()
      const step = (now: number) => {
        frame = 0
        // By time, so it is as fast on a slow screen as on a quick one.
        const part = 1 - Math.exp(-Math.max(0, now - previous) / 85)
        previous = now
        if (!following || pressed || used || !view.isConnected) return
        const before = view.scrollTop
        view.scrollTop += Math.max(1, gap(view) * part)
        last = view.scrollTop
        if (last > before && gap(view) > 0.5) frame = requestAnimationFrame(step)
      }
      frame = requestAnimationFrame(step)
    }

    const look = (view: HTMLElement) => {
      if (!following && gap(view) <= 2) following = true
      reading = findReading(view)
      setAway(!following && gap(view) > 80)
      if (view.scrollTop < 400 && view.scrollHeight > 0) nearTop.current()
    }

    const letGo = () => {
      if (used) clearTimeout(used.timer)
      used = null
    }

    /** Call after anything may have changed size. */
    const settle = () => {
      const view = box.current
      // Without a size it is hidden, for example in a tab. The place is kept for when it comes back.
      if (!view || view.clientHeight === 0) return
      // A prompt box that grows, or the keyboard of a phone, takes room from the end.
      const resized = height !== view.clientHeight
      height = view.clientHeight
      if (used) keep(used, view)
      else if (following && (resized || performance.now() < growsUntil)) {
        if (!pressed) glide(view)
      } else if (reading) {
        keep(reading, view)
        if (gap(view) > 40 && !frame) following = false
      }
      look(view)
    }

    return {
      settle,
      grows: (now: boolean) => {
        growsUntil = now ? Infinity : performance.now() + 1000
      },
      toEnd: (instantly = false) => {
        const view = box.current
        letGo()
        following = true
        growsUntil = Math.max(growsUntil, performance.now() + 1000)
        if (view && instantly) view.scrollTop = view.scrollHeight
        settle()
      },
      /** Before earlier messages are added, so the ones on screen stay where they are. */
      stay: () => {
        const view = box.current
        if (!view) return
        letGo()
        if (gap(view) > 2) following = false
        reading = findReading(view)
      },
      stop: () => {
        letGo()
        cancelAnimationFrame(frame)
        frame = 0
      },
      events: {
        onScroll: () => {
          const view = box.current!
          // Hiding an element resets its scroll position. `settle` puts it back.
          if (view.clientHeight !== height) return
          const up = view.scrollTop < last - 1
          if (Math.abs(view.scrollTop - last) > 1) letGo()
          last = view.scrollTop
          if (up && gap(view) > 2) following = false
          else if (gap(view) < (up ? 2 : 40)) following = true
          look(view)
        },
        // Wins against the next step of the glide, which could hide a small move up.
        onWheel: (event: React.WheelEvent) => {
          if (event.deltaY < 0 && box.current!.scrollTop > 0) following = false
        },
        // Text that is being selected and buttons that are being pressed hold still. The scrollbar itself is the box.
        onPointerDown: (event: React.PointerEvent) => {
          if (event.target === box.current) return
          pressed = true
          const release = () => {
            pressed = false
            removeEventListener("pointerup", release)
            removeEventListener("pointercancel", release)
            settle()
          }
          addEventListener("pointerup", release)
          addEventListener("pointercancel", release)
        },
        // What was just used stays under the pointer while the things around it fold, open or change version.
        onClickCapture: (event: React.MouseEvent) => {
          const view = box.current!
          const control = (event.target as Element).closest("button, a, summary, label")
          if (!control || !control.closest("[data-slot=conversation-message]")) return
          letGo()
          const timer = setTimeout(() => {
            used = null
            if (following && gap(view) > view.clientHeight / 4) following = false
            settle()
          }, 600)
          used = { ...anchorTo(control, view), timer }
        },
      },
    }
  })

  React.useLayoutEffect(() => position.grows(live), [position, live])

  React.useEffect(() => {
    if (typeof ResizeObserver === "undefined") return
    // Runs after layout and before paint, so a correction is never seen as a jump.
    const observer = new ResizeObserver(position.settle)
    observer.observe(box.current!)
    observer.observe(content.current!)
    return () => {
      observer.disconnect()
      position.stop()
    }
  }, [position])

  return { box, content, away, position }
}

function CopyButton({ getText, onFail }: { getText: () => string; onFail: () => void }) {
  const [copied, setCopied] = React.useState(false)

  React.useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(getText())
      setCopied(true)
    } catch {
      onFail()
    }
  }
  const label = copied ? "Copied" : "Copy"
  return (
    <button type="button" aria-label={label} title={label} onClick={() => void copy()} className={iconButton}>
      {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
    </button>
  )
}

function EditField({ text, busy, cutsOff, onSend, onCancel }: {
  text: string
  busy: boolean
  cutsOff: boolean
  onSend: (text: string) => Result
  onCancel: () => void
}) {
  const id = React.useId()
  const field = React.useRef<HTMLTextAreaElement>(null)
  const sending = React.useRef(false)
  const [draft, setDraft] = React.useState(text)
  const [status, setStatus] = React.useState<"idle" | "sending" | "failed">("idle")
  const ready = draft.trim() !== "" && draft.trim() !== text.trim() && !busy && status !== "sending"

  React.useEffect(() => {
    field.current?.focus({ preventScroll: true })
    field.current?.setSelectionRange(text.length, text.length)
  }, [])

  const send = async () => {
    if (!ready || sending.current) return
    sending.current = true
    setStatus("sending")
    try {
      await onSend(draft.trim())
    } catch {
      setStatus("failed")
    } finally {
      sending.current = false
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void send()
      }}
      className="mt-1.5 rounded-2xl border bg-card text-card-foreground shadow-xs transition-colors has-[textarea:focus]:border-foreground/50"
    >
      <div className="grid max-h-80 overflow-y-auto rounded-t-2xl text-base/6.5">
        {/* The hidden copy gives the text field its height. */}
        <div aria-hidden className="invisible px-4 pt-3 pb-1.5 wrap-anywhere whitespace-pre-wrap [grid-area:1/1]">
          {draft}{" "}
        </div>
        <textarea
          ref={field}
          aria-label="Edit your message"
          aria-describedby={`${id}-hint`}
          rows={1}
          value={draft}
          readOnly={status === "sending"}
          onChange={(event) => {
            setDraft(event.target.value)
            if (status === "failed") setStatus("idle")
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return
            if (event.key === "Escape") {
              event.preventDefault()
              event.stopPropagation()
              onCancel()
            } else if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault()
              if (!event.repeat) void send()
            }
          }}
          className="size-full resize-none overflow-hidden bg-transparent px-4 pt-3 pb-1.5 wrap-anywhere outline-none [grid-area:1/1]"
        />
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2 p-2.5 pl-4">
        <div id={`${id}-hint`} role="status" className="mr-auto min-w-0 flex-1 basis-60 text-[0.8125rem]/5 text-muted-foreground">
          {status === "failed" ? (
            <span className={flagged}>This may not have been sent. Try again.</span>
          ) : busy ? (
            "You can send this once the answer has finished."
          ) : cutsOff ? (
            "What came after stays with the old version."
          ) : null}
        </div>
        <button type="button" onClick={onCancel} className={cn(textButton, "border-transparent bg-transparent")}>
          Cancel
        </button>
        <button
          type="submit"
          disabled={!ready}
          className={cn(textButton, "border-transparent bg-primary px-3 text-primary-foreground hover:bg-primary hover:opacity-90 disabled:pointer-events-none disabled:opacity-50")}
        >
          {status === "sending" && <LoaderCircle aria-hidden className="animate-spin" />}
          Send
        </button>
      </div>
    </form>
  )
}

/** What a message can do. The functions behind it are read when they are needed, so new ones don't render every message again. */
type Abilities = { edit: boolean; retry: boolean; continue: boolean; stop: boolean; rate: boolean }

type MessageProps = {
  message: ConversationMessage
  index: number
  versions: number
  previousId?: string
  nextId?: string
  isLast: boolean
  /** An answer is on its way in this thread. */
  busy: boolean
  can: Abilities
  latest: React.RefObject<ConversationProps>
  onShow: (id: string, index: number, count: number) => void
  renderAnswer: ConversationProps["renderAnswer"]
  renderAttached: ConversationProps["renderAttached"]
  waitingText: string
}

function problemOf({ status, text, reason }: ConversationMessage) {
  const lead =
    status === "stopped"
      ? "You stopped this answer."
      : status === "cut-off"
        ? "This answer is not complete."
        : status === "failed"
          ? text
            ? "The answer broke off."
            : "No answer came."
          : null
  return lead && [lead, reason].filter(Boolean).join(" ")
}

const isLong = (text: string) => text.length > 700 || text.split("\n").length > 10

const Message = React.memo(function Message({
  message,
  index,
  versions,
  previousId,
  nextId,
  isLast,
  busy,
  can,
  latest,
  onShow,
  renderAnswer,
  renderAttached,
  waitingText,
}: MessageProps) {
  const id = React.useId()
  const root = React.useRef<HTMLElement>(null)
  const editButton = React.useRef<HTMLButtonElement>(null)
  // By message, so a field closes and a warning goes away when another version comes on screen.
  const [editing, setEditing] = React.useState<string | null>(null)
  const [unfolded, setUnfolded] = React.useState<string | null>(null)
  const [failure, setFailure] = React.useState<{ id: string; text: string } | null>(null)
  const live = isAnswering(message)
  // An old answer is simply there. Only words that arrive while someone watches fade in.
  const [arriving, setArriving] = React.useState<string | null>(null)
  if (live && arriving !== message.id) setArriving(message.id)

  const isPerson = message.from === "person"
  const isEditing = editing === message.id
  const long = isPerson && isLong(message.text)
  const problem = isPerson ? null : problemOf(message)
  const hasAnswer = message.text !== ""

  /** The pressed button may go away. Then the message keeps the focus instead of the page losing it. */
  const run = async (action: (() => Result) | undefined, buttonLeaves = false) => {
    setFailure(null)
    if (buttonLeaves) root.current?.focus({ preventScroll: true })
    try {
      await action?.()
    } catch {
      setFailure({ id: message.id, text: "That didn’t work. Try again." })
    }
  }

  const rate = (rating: AnswerRating) => run(() => latest.current.onRate?.(message, message.rating === rating ? null : rating))
  const content = isPerson ? null : renderAnswer ? renderAnswer(message) : hasAnswer ? <p className="whitespace-pre-wrap">{message.text}</p> : null

  const actions = (
    <div
      className={cn(
        "flex items-center",
        // A person's buttons sit next to "You", so they leave no gap between the question and the answer.
        isPerson ? "absolute -top-1.5 -right-2 pointer-coarse:-top-2.5" : "-ml-2 min-h-8 pointer-coarse:min-h-10",
        // Quiet until needed. Touch screens can't hover, and keyboards bring them back by focus.
        !isLast && versions === 1 && !message.rating && "transition-opacity motion-reduce:transition-none pointer-fine:not-group-hover/message:not-group-focus-within/message:opacity-0"
      )}
    >
      {(isPerson || hasAnswer) && (
        <CopyButton
          getText={() => latest.current.copyText?.(message) ?? message.text}
          onFail={() => setFailure({ id: message.id, text: "The browser didn’t allow copying." })}
        />
      )}
      {isPerson && can.edit && (
        <button
          ref={editButton}
          type="button"
          aria-label="Edit"
          title={busy ? "You can edit this once the answer has finished" : "Edit"}
          disabled={busy}
          onClick={() => setEditing(message.id)}
          className={iconButton}
        >
          <Pencil aria-hidden />
        </button>
      )}
      {!isPerson && can.retry && hasAnswer && (
        <button
          type="button"
          aria-label="Answer again"
          title={busy ? "You can ask again once the answer has finished" : "Answer again"}
          disabled={busy}
          onClick={() => void run(() => latest.current.onRetry?.(message), true)}
          className={iconButton}
        >
          <RotateCcw aria-hidden />
        </button>
      )}
      {!isPerson && can.rate && hasAnswer && (
        <>
          <button type="button" aria-label="Good answer" title="Good answer" aria-pressed={message.rating === "good"} onClick={() => void rate("good")} className={iconButton}>
            <ThumbsUp aria-hidden className={cn(message.rating === "good" && "fill-current/20")} />
          </button>
          <button type="button" aria-label="Bad answer" title="Bad answer" aria-pressed={message.rating === "bad"} onClick={() => void rate("bad")} className={iconButton}>
            <ThumbsDown aria-hidden className={cn(message.rating === "bad" && "fill-current/20")} />
          </button>
        </>
      )}
      {versions > 1 && (
        <div role="group" aria-label={isPerson ? "Versions of your message" : "Versions of this answer"} className="ml-1 flex items-center text-xs text-muted-foreground tabular-nums">
          <button
            type="button"
            aria-label="Previous version"
            aria-disabled={!previousId}
            onClick={() => previousId && onShow(previousId, index - 1, versions)}
            className={iconButton}
          >
            <ChevronLeft aria-hidden />
          </button>
          {index + 1} of {versions}
          <button
            type="button"
            aria-label="Next version"
            aria-disabled={!nextId}
            onClick={() => nextId && onShow(nextId, index + 1, versions)}
            className={iconButton}
          >
            <ChevronRight aria-hidden />
          </button>
        </div>
      )}
    </div>
  )

  return (
    <article
      ref={root}
      tabIndex={-1}
      data-slot="conversation-message"
      data-from={message.from}
      data-status={isPerson ? undefined : (message.status ?? "done")}
      aria-labelledby={`${id}-label`}
      className="group/message relative min-w-0 outline-none"
    >
      <div className={cn("flex items-baseline gap-2 text-xs/5 text-muted-foreground", !isPerson && "sr-only")}>
        <h2 id={`${id}-label`}>{isPerson ? "You" : "Answer"}</h2>
        {message.time && <span>{message.time}</span>}
      </div>

      {isPerson && isEditing && (
        <EditField
          text={message.text}
          busy={busy}
          cutsOff={!isLast}
          onSend={async (text) => {
            await latest.current.onEdit?.(message, text)
            root.current?.focus({ preventScroll: true })
            setEditing(null)
          }}
          onCancel={() => {
            setEditing(null)
            requestAnimationFrame(() => editButton.current?.focus({ preventScroll: true }))
          }}
        />
      )}
      {isPerson && !isEditing && (
        <>
          <p className={cn("text-base/6.5 font-medium wrap-anywhere whitespace-pre-wrap", long && unfolded !== message.id && "line-clamp-6")}>
            {message.text}
          </p>
          {long && (
            <button
              type="button"
              aria-expanded={unfolded === message.id}
              onClick={() => setUnfolded(unfolded === message.id ? null : message.id)}
              className={cn("mt-1 rounded-md text-[0.8125rem]/5 font-medium text-muted-foreground transition-colors hover:text-foreground pointer-coarse:py-2", outline)}
            >
              {unfolded === message.id ? "Show less" : "Show all"}
            </button>
          )}
        </>
      )}
      {isPerson && renderAttached?.(message)}

      {!isPerson && (
        // The key gives every version its own parts, so an open step or a source of one never shows in another.
        <div key={message.id} className={cn("min-w-0 text-[0.96875rem]/7 wrap-break-word", arriving !== message.id && "[&_.animate-agent-word]:animate-none")}>
          {content ?? (live && <p className={cn("w-fit", shine)}>{waitingText}</p>)}
        </div>
      )}

      {problem && (
        <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 text-[0.8125rem]/5", hasAnswer && "mt-3", message.status === "stopped" && "text-muted-foreground")}>
          <span className={cn(message.status !== "stopped" && flagged)}>{problem}</span>
          <span className="flex gap-2">
            {isLast && can.continue && hasAnswer && (
              <button type="button" onClick={() => void run(() => latest.current.onContinue?.(message), true)} className={textButton}>
                Continue
              </button>
            )}
            {can.retry && !hasAnswer && (
              <button type="button" disabled={busy} onClick={() => void run(() => latest.current.onRetry?.(message), true)} className={textButton}>
                Try again
              </button>
            )}
          </span>
        </div>
      )}

      {live ? (
        // As tall as the buttons that replace it, so the end of an answer doesn't move anything.
        <div className="mt-2.5 flex min-h-8 items-center gap-3 text-[0.8125rem] pointer-coarse:min-h-10">
          {can.stop && (
            <button type="button" onClick={() => void run(() => latest.current.onStop?.(message), true)} className={textButton}>
              <Square aria-hidden className="fill-current" /> Stop
            </button>
          )}
        </div>
      ) : (
        !isEditing && (isPerson ? actions : <div className="mt-2.5">{actions}</div>)
      )}
      <div role="alert" className={cn("text-[0.8125rem]/5", flagged)}>
        {failure?.id === message.id && failure.text}
      </div>
    </article>
  )
})

/** One turn is a person's message and everything that answers it. */
function toTurns(thread: ThreadEntry[]) {
  const turns: ThreadEntry[][] = []
  for (const entry of thread) {
    if (entry.message.from === "person" || turns.length === 0) turns.push([entry])
    else turns[turns.length - 1]!.push(entry)
  }
  return turns
}

// Versions share a place, so the button that was just pressed is still there and still has the focus.
const placeOf = ({ parentId, message }: ThreadEntry) => `${message.from}:${parentId ?? ""}`

/** A person's messages and the AI's answers in one thread. Give it a height: it scrolls inside, above the prompt box. */
export function Conversation<M extends ConversationMessage = ConversationMessage>(props: ConversationProps<M>) {
  const {
    messages,
    shown: givenShown,
    onShownChange,
    renderAnswer,
    renderAttached,
    copyText,
    onEdit,
    onRetry,
    onContinue,
    onStop,
    onRate,
    prompt,
    empty,
    waitingText = "Thinking",
    className,
    ...rest
  } = props
  const [ownShown, setOwnShown] = React.useState<ShownVersions>({})
  const shown = givenShown ?? ownShown
  const thread = React.useMemo(() => readThread<ConversationMessage>(messages, shown), [messages, shown])
  const turns = React.useMemo(() => toTurns(thread), [thread])
  const last = thread.at(-1)
  const asked = turns.at(-1)?.[0]
  const live = isAnswering(last?.message)
  const busy = thread.some((entry) => isAnswering(entry.message))

  const latest = React.useRef(props as unknown as ConversationProps)
  const current = React.useRef({ messages, shown })
  React.useLayoutEffect(() => {
    latest.current = props as unknown as ConversationProps
    current.current = { messages, shown }
  })
  const [edit, retry, goOn, stop, rate] = [onEdit, onRetry, onContinue, onStop, onRate].map(Boolean) as [boolean, boolean, boolean, boolean, boolean]
  const can = React.useMemo(() => ({ edit, retry, continue: goOn, stop, rate }), [edit, retry, goOn, stop, rate])

  // Hundreds of old answers would make opening a conversation slow, so they come when the reader gets near.
  const [startAt, setStartAt] = React.useState(() => Math.max(0, turns.length - turnsAtOnce))
  const from = Math.min(startAt, Math.max(0, turns.length - turnsAtOnce))
  const hidden = turns.slice(0, from).reduce((sum, turn) => sum + turn.length, 0)
  const showEarlier = () => {
    if (from === 0) return
    position.stay()
    setStartAt(Math.max(0, from - turnsAtOnce))
  }
  const { box, content, away, position } = useReadingPosition(live, showEarlier)

  const [announcement, setAnnouncement] = React.useState("")
  const onShow = React.useCallback((id: string, index: number, count: number) => {
    const next = showVersion(current.current.messages, current.current.shown, id)
    setOwnShown(next)
    latest.current.onShownChange?.(next)
    setAnnouncement(`Version ${index + 1} of ${count}`)
  }, [])

  // Someone who just asked wants to see what comes, wherever they were reading.
  const known = React.useRef<Set<string> | null>(null)
  React.useLayoutEffect(() => {
    const isNew = (entry?: ThreadEntry) => entry !== undefined && !known.current?.has(entry.message.id)
    if (!known.current) position.toEnd(true)
    else if ((asked?.message.from === "person" && isNew(asked)) || (isNew(last) && last!.versions.length > 1)) position.toEnd()
    known.current = new Set(messages.map((message) => message.id))
  }, [messages, thread])
  React.useLayoutEffect(() => position.settle())

  const before = React.useRef({ id: last?.message.id, live })
  const [finished, setFinished] = React.useState<string | null>(null)
  React.useEffect(() => {
    const { id, live: wasLive } = before.current
    before.current = { id: last?.message.id, live }
    if (live && !(wasLive && id === last?.message.id)) setAnnouncement("Answering")
    if (!live && wasLive && id === last?.message.id) {
      setAnnouncement(problemOf(last!.message) ?? "The answer is complete.")
      setFinished(last!.message.id)
    }
  }, [last?.message.id, live])
  // Reaching the end means the new answer was seen.
  React.useEffect(() => {
    if (!away && !live) setFinished(null)
  }, [away, live])

  const problem = last && last.message.from === "ai" && last.message.status !== "stopped" ? problemOf(last.message) : null
  const unseen = finished !== null && finished === last?.message.id

  return (
    <section data-slot="conversation" aria-label="Conversation" className={cn("relative flex h-full min-h-0 flex-col", className)} {...rest}>
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          ref={box}
          role="region"
          aria-label="Messages"
          tabIndex={0}
          {...position.events}
          className="min-h-0 flex-1 overflow-y-auto px-4 [overflow-anchor:none] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:px-6"
        >
          <div ref={content} className="mx-auto max-w-155 py-7">
            {thread.length === 0 && empty}
            {hidden > 0 && (
              <div className="mb-6 grid place-items-center">
                <button
                  type="button"
                  onClick={() => {
                    box.current?.focus({ preventScroll: true })
                    showEarlier()
                  }}
                  className={cn(textButton, "text-muted-foreground")}
                >
                  Show earlier messages ({hidden})
                </button>
              </div>
            )}
            {turns.slice(from).map((turn) => (
              <div key={placeOf(turn[0]!)} data-slot="conversation-turn" className="space-y-2.5 not-first:mt-3.5 not-first:border-t not-first:pt-6">
                {turn.map((entry) => {
                  const index = entry.versions.indexOf(entry.message.id)
                  return (
                    <Message
                      key={placeOf(entry)}
                      message={entry.message}
                      index={index}
                      versions={entry.versions.length}
                      previousId={entry.versions[index - 1]}
                      nextId={entry.versions[index + 1]}
                      isLast={entry === last}
                      busy={busy}
                      can={can}
                      latest={latest}
                      onShow={onShow}
                      renderAnswer={renderAnswer as ConversationProps["renderAnswer"]}
                      renderAttached={renderAttached as ConversationProps["renderAttached"]}
                      waitingText={waitingText}
                    />
                  )
                })}
              </div>
            ))}
          </div>
        </div>
        {away && (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 grid place-items-center">
            <button
              type="button"
              onClick={() => {
                box.current?.focus({ preventScroll: true })
                position.toEnd()
              }}
              className={cn(
                "pointer-events-auto inline-flex h-9 animate-agent-in items-center gap-2 rounded-full border bg-card pr-3.5 pl-3 text-[0.8125rem] font-medium text-card-foreground shadow-lift transition-colors hover:bg-muted motion-reduce:animate-none pointer-coarse:h-11",
                outline
              )}
            >
              <ArrowDown aria-hidden className="size-4 text-muted-foreground" />
              {live ? (
                <span className={shine}>Answering below</span>
              ) : unseen && problem ? (
                <span className="text-attention">The answer is not complete</span>
              ) : unseen ? (
                "The answer is ready"
              ) : (
                "Go to the end"
              )}
            </button>
          </div>
        )}
      </div>
      {prompt && (
        <div className="px-2.5 pb-3 sm:px-6 sm:pb-5">
          <div className="mx-auto max-w-161">{prompt}</div>
        </div>
      )}
      <div role="status" className="sr-only">
        {announcement}
      </div>
    </section>
  )
}
