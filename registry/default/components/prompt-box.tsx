"use client"

import * as React from "react"
import { ChevronRight, Pencil, X } from "lucide-react"

import { cn } from "@/lib/utils"
import {
  countLines,
  editText,
  findQuery,
  isEmptyDraft,
  joinDrafts,
  matchItems,
  newDraft,
  trimDraft,
  type PromptDraft,
  type PromptMention,
  type PromptPaste,
} from "@/registry/default/lib/prompt-draft"

export type PromptItem = {
  id: string
  /** Goes into the text after the trigger, such as "Lea Brandt" for "@Lea Brandt". */
  label: string
  detail?: string
  icon?: React.ReactNode
  /** Items with the same group are shown together under this heading. */
  group?: string
  /** More words to find it by. They are not shown. */
  keywords?: string
  /** Does something right away instead of adding the item to the text, such as "/clear". */
  onPick?: () => void
}

export type PromptMenu = {
  /** One character, such as "@" or "/". */
  trigger: string
  /** What the menu holds, such as "People and files". */
  label: string
  /** Opens only at the start of the message, which is usual for commands. */
  onlyAtStart?: boolean
  /** A list to filter here, or your own search. The signal stops when the person types on. */
  items: PromptItem[] | ((query: string, signal: AbortSignal) => PromptItem[] | Promise<PromptItem[]>)
}

export type QueuedPrompt<Attachment = unknown> = {
  id: string
  draft: PromptDraft<Attachment>
  /** Sending it did not work. It waits until the person tries again. */
  failed?: boolean
}

export type PromptBoxHandle = {
  focus: () => void
  /** Adds text at the cursor, for example from voice input. The person can undo it. */
  insert: (text: string) => void
}

export type PromptBoxProps<Attachment = unknown> = Omit<React.ComponentProps<"div">, "children"> & {
  /**
   * Gets the message once. The field is cleared right away.
   * Return a promise that ends when your server has the message. If it rejects, the text comes back.
   */
  onSend: (message: PromptDraft<Attachment>) => void | Promise<unknown>
  /** True while the AI answers. Send becomes Stop, and new messages wait in line. */
  answering?: boolean
  /** Adds the Stop button. */
  onStop?: () => void | Promise<unknown>
  /** Set it to keep the text yourself, for example per conversation. */
  draft?: PromptDraft<Attachment>
  onDraftChange?: (draft: PromptDraft<Attachment>) => void
  /** Off means that nothing can be sent during an answer. What was typed stays in the field. */
  canQueue?: boolean
  /** Keeps waiting messages from going out by themselves, for example after a stop outside this box or a failed answer. */
  holdQueue?: boolean
  /** Set it to keep the waiting messages yourself. The box still sends them. */
  queue?: QueuedPrompt<Attachment>[]
  onQueueChange?: (queue: QueuedPrompt<Attachment>[]) => void
  /** Lists that open while typing, such as people with "@" and commands with "/". */
  menus?: PromptMenu[]
  /** Pasted text longer than this becomes a small piece above the text. */
  foldPaste?: { characters: number; lines: number } | false
  /** Gets pasted files, such as a screenshot. */
  onPasteFiles?: (files: File[]) => void
  /** Why nothing can be sent right now, such as "Uploading offer.pdf". Typing stays possible. */
  blocked?: React.ReactNode
  /** By default, Enter sends, except on touch screens, where it adds a line. ⌘ Enter and Ctrl Enter always send. */
  enterSends?: boolean
  /** Everything in one row, for example above a document. */
  compact?: boolean
  /** The name of the field for screen readers. */
  label?: string
  placeholder?: string
  sendLabel?: string
  answeringText?: string
  failedText?: React.ReactNode
  /** Replaces the short help next to the buttons. Use null for none. */
  hint?: React.ReactNode
  autoFocus?: boolean
  /** Place for the attached files, above the text. Keep the files in `draft.attachments`. */
  attachments?: React.ReactNode
  /** Place for a button that adds files. */
  attachButton?: React.ReactNode
  /** Place for a model picker. */
  modelPicker?: React.ReactNode
  /** Place for a microphone button. */
  voiceInput?: React.ReactNode
  /** Place for suggested prompts. Hidden once there is something to send. */
  suggestions?: React.ReactNode
  /** Use "below" if the box is at the top of the page, so it does not move when the suggestions go. */
  suggestionsSide?: "above" | "below"
  handle?: React.Ref<PromptBoxHandle>
}

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"

const button = cn(
  "inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg px-3.5 text-sm font-medium transition-[transform,background-color,opacity] active:scale-97 aria-disabled:cursor-default aria-disabled:opacity-40 aria-disabled:active:scale-100 motion-reduce:transition-none",
  focusRing
)

const iconButton = cn(
  "inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/6 hover:text-foreground pointer-coarse:size-10 [&_svg]:size-3.5",
  focusRing
)

const shine =
  "animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none motion-reduce:bg-none motion-reduce:text-muted-foreground"

const touchQuery = "(hover: none) and (pointer: coarse)"
const watchTouch = (update: () => void) => {
  const media = window.matchMedia?.(touchQuery)
  media?.addEventListener("change", update)
  return () => media?.removeEventListener("change", update)
}
const useIsTouch = () =>
  React.useSyncExternalStore(
    watchTouch,
    () => window.matchMedia?.(touchQuery).matches ?? false,
    () => false
  )

let count = 0
// crypto.randomUUID is missing on pages without https, such as a dev server opened on a phone.
const newId = () => `${Date.now().toString(36)}-${count++}`

const lines = (text: string) => {
  const number = countLines(text)
  return `${number.toLocaleString("en")} ${number === 1 ? "line" : "lines"}`
}

const firstLine = (text: string) => text.trim().split("\n", 1)[0]!.slice(0, 60)
const oneLine = (text: string) => text.trim().slice(0, 200).replace(/\s+/g, " ")

/** A value that is kept here, unless the app passes its own. The ref always has the newest one. */
function useValue<T>(given: T | undefined, first: () => T, onChange?: (value: T) => void) {
  const [own, setOwn] = React.useState(first)
  const value = given ?? own
  const latest = React.useRef(value)
  const report = React.useRef(onChange)
  React.useLayoutEffect(() => {
    latest.current = value
    report.current = onChange
  })
  const set = React.useCallback((next: T) => {
    latest.current = next
    setOwn(next)
    report.current?.(next)
  }, [])
  return [value, set, latest] as const
}

type MenuResult = { key: string; items: PromptItem[]; status: "ready" | "loading" | "failed" }

/** Runs the app's own search and drops answers that come too late. */
function useMenuItems(menu: PromptMenu | undefined, query: string) {
  const key = menu ? menu.trigger + query : ""
  const isSearch = typeof menu?.items === "function"
  const [result, setResult] = React.useState<MenuResult | null>(null)
  const latestMenu = React.useRef(menu)
  React.useLayoutEffect(() => {
    latestMenu.current = menu
  })

  React.useEffect(() => {
    const search = latestMenu.current?.items
    if (!key || typeof search !== "function") return setResult(null)
    const stop = new AbortController()
    const finish = (items: PromptItem[], status: MenuResult["status"]) => {
      if (!stop.signal.aborted) setResult({ key, items, status })
    }
    void (async () => {
      try {
        finish(await search(key.slice(1), stop.signal), "ready")
      } catch {
        finish([], "failed")
      }
    })()
    return () => stop.abort()
  }, [key, isSearch])

  if (!menu) return { items: [], status: "ready" as const }
  if (typeof menu.items !== "function") return { items: inGroups(matchItems(menu.items, query)), status: "ready" as const }
  const sameMenu = result?.key[0] === menu.trigger
  return { items: sameMenu ? inGroups(result.items) : [], status: result?.key === key ? result.status : ("loading" as const) }
}

/** Puts items of one group next to each other, so the arrow keys follow what is on screen. */
function inGroups(items: PromptItem[]) {
  const groups = [...new Set(items.map((item) => item.group))]
  return groups.flatMap((group) => items.filter((item) => item.group === group)).slice(0, 50)
}

/** Opens where there is more room, and never higher than that room. */
function findRoom(box: HTMLElement) {
  const { top, bottom } = box.getBoundingClientRect()
  const view = window.visualViewport
  let from = view?.offsetTop ?? 0
  let to = from + (view?.height ?? window.innerHeight)
  for (let parent = box.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
    if (getComputedStyle(parent).overflowY === "visible") continue
    const frame = parent.getBoundingClientRect()
    from = Math.max(from, frame.top)
    to = Math.min(to, frame.bottom)
  }
  const above = top - from - 16
  const below = to - bottom - 16
  const side = above >= 280 || above >= below ? ("above" as const) : ("below" as const)
  return { side, height: Math.max(120, Math.min(320, side === "above" ? above : below)) }
}

function MenuList({
  id,
  menu,
  items,
  status,
  active,
  box,
  onActive,
  onPick,
}: {
  id: string
  menu: PromptMenu
  items: PromptItem[]
  status: MenuResult["status"]
  active: number
  box: React.RefObject<HTMLElement | null>
  onActive: (index: number) => void
  onPick: (item: PromptItem) => void
}) {
  const list = React.useRef<HTMLDivElement>(null)
  const [room, setRoom] = React.useState<ReturnType<typeof findRoom>>({ side: "above", height: 280 })

  React.useLayoutEffect(() => {
    const measure = () => box.current && setRoom(findRoom(box.current))
    measure()
    const view = window.visualViewport ?? window
    view.addEventListener("resize", measure)
    return () => view.removeEventListener("resize", measure)
  }, [box])

  React.useEffect(() => {
    list.current?.querySelector("[aria-selected=true]")?.scrollIntoView?.({ block: "nearest" })
  }, [active, items.length])

  return (
    <div
      ref={list}
      data-slot="prompt-menu"
      data-side={room.side}
      // Keeps the cursor in the text field.
      onMouseDown={(event) => event.preventDefault()}
      style={{ maxHeight: room.height }}
      className={cn(
        "absolute left-0 z-20 w-full max-w-100 animate-agent-in overflow-y-auto overscroll-contain rounded-xl border bg-card p-1 text-sm text-card-foreground shadow-lift [animation-duration:0.18s] motion-reduce:animate-none",
        room.side === "above" ? "bottom-full mb-2" : "top-full mt-2"
      )}
    >
      {items.length === 0 && (
        <p className="px-2.5 py-2 text-muted-foreground">
          {status === "loading" ? "Searching" : status === "failed" ? "The search did not work. Type on to try again." : "Nothing found"}
        </p>
      )}
      <div role="listbox" id={id} aria-label={menu.label} className={cn(status === "loading" && "opacity-60")}>
        {items.map((item, index) => (
          <React.Fragment key={item.id}>
            {item.group && item.group !== items[index - 1]?.group && (
              <div role="presentation" className="px-2.5 pt-2 pb-1 text-xs text-muted-foreground">
                {item.group}
              </div>
            )}
            <div
              role="option"
              id={`${id}-${index}`}
              aria-selected={index === active}
              // Only a real move counts. Otherwise the list scrolling under a still mouse changes the choice.
              onPointerMove={() => index !== active && onActive(index)}
              onClick={() => onPick(item)}
              className={cn(
                "flex min-h-8.5 scroll-my-1 cursor-default items-center gap-2.5 rounded-lg px-2.5 py-1 pointer-coarse:min-h-11 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground",
                index === active && "bg-foreground/6"
              )}
            >
              {item.icon}
              <span className="max-w-[70%] shrink-0 truncate font-medium">{item.label}</span>
              {item.detail && <span className="ml-auto min-w-0 truncate text-[0.8125rem] text-muted-foreground">{item.detail}</span>}
            </div>
          </React.Fragment>
        ))}
      </div>
    </div>
  )
}

function Pastes({ pastes, onRemove, onInsert }: { pastes: PromptPaste[]; onRemove: (paste: PromptPaste) => void; onInsert: (paste: PromptPaste) => void }) {
  const id = React.useId()
  const [openId, setOpenId] = React.useState<string | null>(null)
  const open = pastes.find((paste) => paste.id === openId)
  return (
    <div data-slot="prompt-pastes">
      <ul aria-label="Pasted text" className="flex flex-wrap gap-1.5">
        {pastes.map((paste) => (
          <li
            key={paste.id}
            className="flex h-8 max-w-full min-w-0 animate-agent-in items-center rounded-lg border bg-muted pr-0.5 text-[0.8125rem] motion-reduce:animate-none pointer-coarse:h-11"
          >
            <button
              type="button"
              aria-expanded={paste === open}
              aria-controls={paste === open ? id : undefined}
              onClick={() => setOpenId(paste === open ? null : paste.id)}
              className={cn("flex h-full min-w-0 items-center gap-1.5 rounded-lg pr-1 pl-2", focusRing)}
            >
              <ChevronRight aria-hidden className={cn("size-3.5 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none", paste === open && "rotate-90")} />
              <span className="sr-only">Pasted text:</span>
              <span className="max-w-44 truncate font-medium">{firstLine(paste.text)}</span>
              <span className="shrink-0 text-muted-foreground">{lines(paste.text)}</span>
            </button>
            <button type="button" aria-label={`Remove pasted text, ${lines(paste.text)}`} onClick={() => onRemove(paste)} className={iconButton}>
              <X aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      {open && (
        <div id={id} className="mt-1.5 animate-agent-in overflow-hidden rounded-lg border bg-muted motion-reduce:animate-none">
          {/* It can take focus, because a keyboard can't scroll it otherwise. */}
          <div
            role="region"
            aria-label="All of the pasted text"
            tabIndex={0}
            className="max-h-48 overflow-y-auto px-3 py-2.5 text-[0.8125rem]/5.5 wrap-anywhere whitespace-pre-wrap outline-offset-[-2px] focus-visible:outline-2 focus-visible:outline-ring"
          >
            {open.text}
          </div>
          <div className="border-t px-1.5 py-1">
            <button
              type="button"
              onClick={() => onInsert(open)}
              className={cn("h-7 rounded-md px-1.5 text-[0.8125rem] font-medium text-muted-foreground transition-colors hover:text-foreground pointer-coarse:h-10", focusRing)}
            >
              Put it in the text
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/** Says what is in a waiting message, also if it has no text of its own. */
function describe({ text, pastes, attachments }: PromptDraft) {
  if (text.trim()) return oneLine(text)
  if (pastes[0]) return `Pasted text, ${lines(pastes[0].text)}`
  return attachments.length === 1 ? "1 attachment" : `${attachments.length} attachments`
}

/** The field where a person writes to the AI. */
export function PromptBox<Attachment = unknown>({
  onSend,
  answering = false,
  onStop,
  draft: givenDraft,
  onDraftChange,
  canQueue = true,
  holdQueue = false,
  queue: givenQueue,
  onQueueChange,
  menus = [],
  foldPaste = { characters: 1200, lines: 15 },
  onPasteFiles,
  blocked,
  enterSends,
  compact = false,
  label = "Message",
  placeholder = "Write a message",
  sendLabel = "Send",
  answeringText = "Answering",
  failedText = "This may not have arrived. Your text is still here.",
  hint,
  autoFocus,
  attachments,
  attachButton,
  modelPicker,
  voiceInput,
  suggestions,
  suggestionsSide = "above",
  handle,
  className,
  ...props
}: PromptBoxProps<Attachment>) {
  const id = React.useId()
  const card = React.useRef<HTMLDivElement>(null)
  const field = React.useRef<HTMLTextAreaElement>(null)
  const [draft, setDraft, latestDraft] = useValue(givenDraft, () => newDraft<Attachment>(), onDraftChange)
  const [queue, setQueue, latestQueue] = useValue<QueuedPrompt<Attachment>[]>(givenQueue, () => [], onQueueChange)
  const [sending, setSending] = React.useState(false)
  const [stopping, setStopping] = React.useState(false)
  const [failed, setFailed] = React.useState(false)
  const [news, setNews] = React.useState("")

  const isTouch = useIsTouch()
  const sendsOnEnter = enterSends ?? !isTouch
  const empty = isEmptyDraft(draft)

  // Text field

  /** Everything picked so far, so undo can bring a mention back. */
  const known = React.useRef<PromptMention[]>([])
  const picking = React.useRef<PromptMention | null>(null)
  const cursorAfter = React.useRef<number | null>(null)
  const [cursor, setCursor] = React.useState<number | null>(null)

  const change = (text: string) => {
    let next = editText(latestDraft.current, text, known.current)
    const picked = picking.current
    if (picked) {
      const others = next.mentions.filter((mention) => mention.end <= picked.start || mention.start >= picked.end)
      next = { ...next, mentions: [...others, picked].sort((a, b) => a.start - b.start) }
      known.current = [...known.current, picked]
      picking.current = null
    }
    setDraft(next)
    setFailed(false)
  }

  const readCursor = () => {
    const input = field.current
    setCursor(input && input.selectionStart === input.selectionEnd ? input.selectionStart : null)
  }

  const replace = (start: number, end: number, text: string) => {
    const input = field.current
    if (!input) return
    input.focus()
    input.setSelectionRange(start, end)
    if (start === end && !text) return
    // The old command is the only way to change the text that undo knows about.
    if (document.execCommand?.(text ? "insertText" : "delete", false, text)) return
    cursorAfter.current = start + text.length
    change(input.value.slice(0, start) + text + input.value.slice(end))
  }

  React.useLayoutEffect(() => {
    if (cursorAfter.current === null) return
    field.current?.setSelectionRange(cursorAfter.current, cursorAfter.current)
    setCursor(cursorAfter.current)
    cursorAfter.current = null
  }, [draft.text])

  const insert = (text: string) => {
    const input = field.current
    if (input) replace(input.selectionStart, input.selectionEnd, text.replace(/\r\n?/g, "\n"))
  }

  React.useImperativeHandle(handle, () => ({ focus: () => field.current?.focus(), insert }))

  // Sending, queueing and stopping

  const deliver = async (message: PromptDraft<Attachment>) => {
    try {
      await onSend(message)
      return true
    } catch {
      return false
    }
  }

  const send = async () => {
    const message = trimDraft(latestDraft.current)
    if (isEmptyDraft(message) || blocked) return
    if (answering) {
      if (!canQueue) return
      setQueue([...latestQueue.current, { id: newId(), draft: message }])
      setDraft(newDraft())
      setNews("Your message waits until this answer is done.")
      return
    }
    if (sending) return
    setSending(true)
    setFailed(false)
    setNews("")
    setDraft(newDraft())
    const arrived = await deliver(message)
    setSending(false)
    if (arrived) return
    // Something new may be in the field by now. Then the failed message waits above it.
    if (isEmptyDraft(latestDraft.current)) {
      setDraft(message)
      setFailed(true)
    } else {
      setQueue([{ id: newId(), draft: message, failed: true }, ...latestQueue.current])
      setNews("A message may not have arrived.")
    }
  }

  const sendQueued = async (item: QueuedPrompt<Attachment>) => {
    setQueue(latestQueue.current.filter((other) => other.id !== item.id))
    setNews("Sending the message that was waiting.")
    if (await deliver(item.draft)) return
    setQueue([{ ...item, failed: true }, ...latestQueue.current])
    setNews("A message may not have arrived.")
  }

  const takeBack = (item: QueuedPrompt<Attachment>) => {
    setQueue(latestQueue.current.filter((other) => other.id !== item.id))
    setDraft(isEmptyDraft(latestDraft.current) ? item.draft : joinDrafts(item.draft, latestDraft.current))
    field.current?.focus()
  }

  const stopped = React.useRef(false)
  const stop = async () => {
    if (!onStop || stopping) return
    stopped.current = true
    setStopping(true)
    try {
      await onStop()
    } catch {
      stopped.current = false
      setNews("The answer could not be stopped.")
    } finally {
      setStopping(false)
    }
  }

  // One waiting message goes out after each answer. After Stop they wait, because the person may want to change course.
  const wasAnswering = React.useRef(answering)
  const sendNext = React.useRef(() => {})
  React.useLayoutEffect(() => {
    sendNext.current = () => {
      const next = latestQueue.current[0]
      if (next && !next.failed && !holdQueue) void sendQueued(next)
    }
  })
  React.useEffect(() => {
    if (wasAnswering.current === answering) return
    wasAnswering.current = answering
    if (answering) stopped.current = false
    else if (!stopped.current) sendNext.current()
  }, [answering])

  // Menu

  const found = cursor === null ? null : findQuery(draft, cursor, menus)
  const [closedAt, setClosedAt] = React.useState<number | null>(null)
  if (closedAt !== null && found?.start !== closedAt) setClosedAt(null)
  const menu = found && found.start !== closedAt ? menus.find((entry) => entry.trigger === found.trigger) : undefined
  const { items, status } = useMenuItems(menu, found?.query ?? "")
  // With a space and no match, it is a normal sentence and not a name.
  const menuOpen = menu !== undefined && (items.length > 0 || !/\s/.test(found?.query ?? ""))
  const lookup = menuOpen ? `${found?.start} ${menu.trigger}${found?.query}` : ""
  const [choice, setChoice] = React.useState({ lookup: "", index: 0 })
  const active = choice.lookup === lookup ? Math.min(choice.index, items.length - 1) : 0

  const pick = (item: PromptItem) => {
    if (!found || cursor === null) return
    if (item.onPick) {
      replace(found.start, cursor, "")
      item.onPick()
      return
    }
    const word = found.trigger + item.label
    picking.current = { id: item.id, trigger: found.trigger, label: item.label, start: found.start, end: found.start + word.length }
    const next = draft.text[cursor]
    replace(found.start, cursor, next && /\s/.test(next) ? word : `${word} `)
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // These keys belong to the input method, for example to pick Japanese characters.
    // Safari says so only with the old key code, because it ends the composition first.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    const input = event.currentTarget
    const { key } = event

    if (menuOpen) {
      if ((key === "ArrowDown" || key === "ArrowUp") && items.length > 0) {
        event.preventDefault()
        setChoice({ lookup, index: (active + (key === "ArrowDown" ? 1 : -1) + items.length) % items.length })
        return
      }
      if (key === "Escape") {
        event.preventDefault()
        event.stopPropagation()
        setClosedAt(found!.start)
        return
      }
      if ((key === "Enter" || key === "Tab") && !event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey) {
        // The list on screen is still the one from before, so this would pick the wrong thing.
        if (status === "loading") return event.preventDefault()
        const item = items[active]
        if (item) {
          event.preventDefault()
          if (!event.repeat) pick(item)
          return
        }
      }
    }

    if (key === "Escape" && answering && onStop) {
      event.preventDefault()
      event.stopPropagation()
      void stop()
      return
    }
    if (key === "Enter" && !event.shiftKey && !event.altKey && (sendsOnEnter || event.metaKey || event.ctrlKey)) {
      event.preventDefault()
      if (!event.repeat) void send()
      return
    }
    // A mention is deleted as a whole. Selecting it first leaves the deleting, and the undo, to the browser.
    if ((key === "Backspace" || key === "Delete") && input.selectionStart === input.selectionEnd) {
      const side = key === "Backspace" ? "end" : "start"
      const mention = draft.mentions.find((entry) => entry[side] === input.selectionStart)
      if (mention) input.setSelectionRange(mention.start, mention.end)
    }
  }

  const onPaste = (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const text = event.clipboardData.getData("text/plain").replace(/\r\n?/g, "\n")
    const files = [...(event.clipboardData.files ?? [])]
    // Office apps add a picture of the copied text. Then the text is what the person wants.
    if (!text && files.length > 0 && onPasteFiles) {
      event.preventDefault()
      onPasteFiles(files)
      return
    }
    if (!foldPaste || (text.length <= foldPaste.characters && countLines(text.trim()) <= foldPaste.lines)) return
    event.preventDefault()
    const input = event.currentTarget
    replace(input.selectionStart, input.selectionEnd, "")
    setDraft({ ...latestDraft.current, pastes: [...latestDraft.current.pastes, { id: newId(), text }] })
    setNews(`The pasted text is above the field, ${lines(text)}.`)
    setFailed(false)
  }

  const removePaste = (paste: PromptPaste) => {
    setDraft({ ...latestDraft.current, pastes: latestDraft.current.pastes.filter((other) => other.id !== paste.id) })
    field.current?.focus()
  }

  /** The text again, with a soft background behind mentions. It lies under the field and gives it its height. */
  const layer: React.ReactNode[] = []
  let end = 0
  for (const mention of draft.mentions) {
    layer.push(
      draft.text.slice(end, mention.start),
      <span key={mention.start} data-slot="prompt-mention" className="rounded-[0.2rem] bg-foreground/9 box-decoration-clone shadow-[0_0_0_2px] shadow-foreground/9">
        {draft.text.slice(mention.start, mention.end)}
      </span>
    )
    end = mention.end
  }
  layer.push(draft.text.slice(end) || (draft.text ? "" : placeholder), " ")

  // In a narrow place, one row with all of these leaves no room for the text.
  const crowded = Boolean(attachButton || modelPicker || voiceInput)
  const textSpace = compact ? cn("py-3 md:py-[0.8125rem]", crowded ? "px-4 @md:px-2.5" : "px-2.5") : "px-4.5 pt-3.5 pb-2"

  const help =
    hint !== undefined
      ? hint
      : draft.text
        ? sendsOnEnter && "Shift Enter for a new line"
        : menus.map((entry) => `${entry.trigger} for ${entry.label.charAt(0).toLowerCase()}${entry.label.slice(1)}`).join(", ")

  // `aria-disabled` and not `disabled`: a click on a disabled button takes the cursor out of the text.
  const buttonProps = {
    type: "button" as const,
    // A click leaves the cursor in the text, and the keyboard open on a phone.
    onMouseDown: (event: React.MouseEvent) => event.preventDefault(),
  }

  const queues = answering && canQueue && !empty

  const suggested = suggestions && empty && (
    <div data-slot="prompt-suggestions" className={suggestionsSide === "above" ? "mb-2.5" : "mt-2.5"}>
      {suggestions}
    </div>
  )

  return (
    // Not a form: Enter in a picker, or a plain button in one of the slots, would send the message.
    <div
      role="group"
      aria-label={label}
      data-slot="prompt-box"
      data-status={answering ? "answering" : sending ? "sending" : failed ? "failed" : "idle"}
      className={cn("@container text-sm", className)}
      {...props}
    >
      {suggestionsSide === "above" && suggested}

      {queue.length > 0 && (
        <ul aria-label="Waiting messages" data-slot="prompt-queue" className="mx-3 max-h-40 overflow-y-auto rounded-t-xl border border-b-0 bg-muted px-1.5 py-1">
          {queue.map((item) => (
            <li key={item.id} data-failed={item.failed} className="flex min-h-8 animate-agent-in items-center gap-0.5 pl-1.5 text-[0.8125rem]/5 motion-reduce:animate-none">
              <span className={cn("mr-1.5 shrink-0 text-muted-foreground", item.failed && "text-attention")}>{item.failed ? "May not have arrived" : "Waiting"}</span>
              <span className="mr-auto min-w-0 truncate">{describe(item.draft)}</span>
              {!answering && (
                <button
                  type="button"
                  onClick={() => {
                    void sendQueued(item)
                    field.current?.focus()
                  }}
                  className={cn("h-7 shrink-0 rounded-md px-2 font-medium transition-colors hover:bg-foreground/6 pointer-coarse:h-10", focusRing)}
                >
                  {item.failed ? "Try again" : "Send now"}
                </button>
              )}
              <button type="button" aria-label={`Edit: ${describe(item.draft)}`} title="Edit" onClick={() => takeBack(item)} className={iconButton}>
                <Pencil aria-hidden />
              </button>
              <button
                type="button"
                aria-label={`Remove: ${describe(item.draft)}`}
                title="Remove"
                onClick={() => {
                  setQueue(latestQueue.current.filter((other) => other.id !== item.id))
                  field.current?.focus()
                }}
                className={iconButton}
              >
                <X aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div
        ref={card}
        className={cn(
          "relative grid items-end rounded-2xl border bg-card text-card-foreground shadow-lift transition-colors has-[textarea:focus]:border-foreground/40 motion-reduce:transition-none",
          compact ? "grid-flow-row-dense grid-cols-[auto_minmax(0,1fr)_auto]" : "grid-cols-[minmax(0,1fr)]"
        )}
      >
        {menuOpen && <MenuList key={menu.trigger} id={`${id}-menu`} menu={menu} items={items} status={status} active={active} box={card} onActive={(index) => setChoice({ lookup, index })} onPick={pick} />}

        {(attachments || draft.pastes.length > 0) && (
          <div className="col-span-full space-y-2 px-3 pt-3 empty:hidden">
            {attachments}
            {draft.pastes.length > 0 && (
              <Pastes
                pastes={draft.pastes}
                onRemove={removePaste}
                onInsert={(paste) => {
                  removePaste(paste)
                  insert(paste.text)
                }}
              />
            )}
          </div>
        )}

        {/* Below 16px, phones zoom in on a text field. */}
        <div className={cn("grid max-h-[min(15rem,40dvh)] overflow-y-auto overscroll-contain rounded-2xl text-base/6 md:text-sm/5.5", compact && (crowded ? "col-span-full @md:col-span-1 @md:col-start-2" : "col-start-2"))}>
          <div aria-hidden dir="auto" className={cn("pointer-events-none wrap-anywhere whitespace-pre-wrap text-transparent select-none [grid-area:1/1]", textSpace)}>
            {layer}
          </div>
          <textarea
            ref={field}
            dir="auto"
            rows={1}
            autoFocus={autoFocus}
            aria-label={label}
            aria-describedby={compact ? undefined : `${id}-help`}
            aria-autocomplete={menus.length > 0 ? "list" : undefined}
            aria-controls={menuOpen ? `${id}-menu` : undefined}
            aria-activedescendant={menuOpen && items.length > 0 ? `${id}-menu-${active}` : undefined}
            enterKeyHint={sendsOnEnter ? "send" : "enter"}
            placeholder={placeholder}
            value={draft.text}
            onChange={(event) => {
              change(event.target.value)
              readCursor()
            }}
            onSelect={readCursor}
            onBlur={() => setCursor(null)}
            onFocus={readCursor}
            onKeyDown={onKeyDown}
            onPaste={onPaste}
            className={cn("relative size-full resize-none overflow-hidden bg-transparent wrap-anywhere outline-none placeholder:text-muted-foreground [grid-area:1/1]", textSpace)}
          />
        </div>

        {(failed || (blocked && !empty)) && (
          <div data-slot="prompt-notice" className={cn("col-span-full pb-1 text-[0.8125rem]/5", compact ? "order-last px-3 pb-2.5" : "px-4.5", failed ? "text-attention" : "text-muted-foreground")}>
            {failed ? failedText : blocked}
          </div>
        )}

        <div
          onMouseDown={(event) => {
            if ((event.target as HTMLElement).closest("button, a, input, select, textarea, label, [tabindex]")) return
            event.preventDefault()
            field.current?.focus()
          }}
          className={compact ? "contents" : "flex flex-wrap items-center gap-1.5 p-2.5 pt-1"}
        >
          {(compact || attachButton) && <div className={cn("flex items-center gap-1.5", compact && "col-start-1 min-h-12 pl-1.5")}>{attachButton}</div>}
          {!compact && (
            <div id={`${id}-help`} className={cn("mr-auto min-w-0 truncate text-[0.8125rem] text-muted-foreground", attachButton ? "pl-1" : "pl-2")}>
              {answering ? <span className={cn(shine, queues && "hidden @md:inline")}>{answeringText}</span> : <span className="hidden @md:inline">{help}</span>}
            </div>
          )}
          <div className={cn("ml-auto flex items-center gap-1.5", compact && "col-start-3 min-h-12 pr-1.5")}>
            {modelPicker}
            {voiceInput}
            {queues && (
              <button {...buttonProps} aria-disabled={Boolean(blocked)} onClick={() => void send()} className={cn(button, "animate-agent-in border hover:bg-muted motion-reduce:animate-none")}>
                Queue
              </button>
            )}
            {answering && onStop && (
              <button
                {...buttonProps}
                key="stop"
                aria-disabled={stopping}
                // The second click of a double-click on Send lands here.
                onClick={(event) => event.detail < 2 && void stop()}
                className={cn(button, "min-w-19 bg-foreground/8 not-aria-disabled:hover:bg-foreground/12")}
              >
                <span aria-hidden className="size-2.5 rounded-[0.1875rem] bg-current" />
                {stopping ? "Stopping" : "Stop"}
              </button>
            )}
            {!(answering && (onStop || queues)) && (
              <button
                {...buttonProps}
                key="send"
                aria-disabled={empty || Boolean(blocked) || sending || answering}
                onClick={() => {
                  // This button is about to go, and the focus with it.
                  if (document.activeElement?.closest("[data-slot=prompt-send]")) field.current?.focus()
                  void send()
                }}
                data-slot="prompt-send"
                className={cn(button, "min-w-19 bg-primary text-primary-foreground shadow-xs not-aria-disabled:hover:opacity-90")}
              >
                {sending ? "Sending" : sendLabel}
              </button>
            )}
          </div>
        </div>
      </div>

      {suggestionsSide === "below" && suggested}

      <div role="status" className="sr-only">
        {menuOpen
          ? status === "loading"
            ? "Searching"
            : `${menu.label}: ${items.length === 1 ? "1 result" : `${items.length} results`}`
          : failed
            ? failedText
            : blocked && !empty
              ? blocked
              : answering && !news
              ? answeringText
              : news}
      </div>
    </div>
  )
}
