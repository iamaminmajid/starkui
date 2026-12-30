"use client"

import * as React from "react"
import { ArrowUp, ArrowUpLeft, Bookmark, ChevronDown, TriangleAlert, X } from "lucide-react"

import { cn } from "@/lib/utils"
import {
  blankNames,
  blankText,
  fillPrompt,
  isAllowedDay,
  keepPrompt,
  listText,
  matchOptions,
  promptParts,
  type PickedPrompt,
  type PromptBlank,
  type SuggestedPrompt,
} from "@/registry/default/lib/suggested-prompts"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

type Blanks = Record<string, PromptBlank>

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"

const textButton = cn(
  "rounded-md font-medium text-foreground underline decoration-muted-foreground/50 underline-offset-3 hover:decoration-current disabled:opacity-50",
  focusRing
)

const quietButton = cn(
  "inline-flex min-h-8 items-center rounded-md px-2 text-[0.8125rem]/5 text-muted-foreground transition-colors hover:bg-foreground/6 hover:text-foreground disabled:pointer-events-none pointer-coarse:min-h-10",
  focusRing
)

const iconButton = cn(
  "grid size-7 place-items-center rounded-md text-muted-foreground transition-[color,background-color,opacity] hover:bg-foreground/6 hover:text-foreground pointer-coarse:size-10 [&_svg]:size-3.5",
  focusRing
)

const mainButton = cn(
  "inline-flex h-8 items-center justify-center rounded-lg bg-primary px-3 text-[0.8125rem] font-medium text-primary-foreground transition-[transform,opacity] active:scale-97 disabled:pointer-events-none disabled:opacity-40 pointer-coarse:h-10 motion-reduce:transition-none",
  focusRing
)

const shine =
  "animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none motion-reduce:bg-none motion-reduce:text-muted-foreground"

let count = 0
// crypto.randomUUID is missing on pages without https, such as a dev server opened on a phone.
const newId = () => `own-${Date.now().toString(36)}-${count++}`

/** Opens and closes without unmounting, so half-written text is kept. */
function Fold({ open, className, children }: { open: boolean; className?: string; children: React.ReactNode }) {
  return (
    <div
      inert={!open}
      onTransitionEnd={(event) => {
        if (open && event.target === event.currentTarget) event.currentTarget.scrollIntoView?.({ block: "nearest" })
      }}
      className={cn(
        "grid transition-[grid-template-rows,opacity] duration-250 ease-out motion-reduce:transition-none",
        open ? "grid-rows-[1fr]" : "grid-rows-[0fr] opacity-0",
        className
      )}
    >
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  )
}

/** Shows a filter only when there are too many options to see at once. */
const filterFrom = 8

type ChooserProps = {
  label: string
  blank: PromptBlank
  value?: string
  onChoose: (value: string) => void
  onClose: () => void
}

function Chooser({ label, blank, value, onChoose, onClose }: ChooserProps) {
  const id = React.useId()
  const root = React.useRef<HTMLDivElement>(null)
  const filter = React.useRef<HTMLInputElement>(null)
  const [query, setQuery] = React.useState("")
  const [day, setDay] = React.useState(value && isAllowedDay(blank, value) ? value : "")
  const options = blank.options ?? []
  const found = matchOptions(options, query)
  const limits = typeof blank.date === "object" ? blank.date : {}

  React.useLayoutEffect(() => {
    const items = root.current?.querySelectorAll<HTMLElement>("[data-option]") ?? []
    const first = [...items].find((item) => item.getAttribute("aria-pressed") === "true") ?? items[0]
    ;(first ?? root.current?.querySelector("input") ?? root.current)?.focus()
  }, [])

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault()
      event.stopPropagation()
      onClose()
      return
    }
    const items = [...(root.current?.querySelectorAll<HTMLElement>("[data-option]") ?? [])]
    const at = items.indexOf(event.target as HTMLElement)
    const inFilter = event.target === filter.current
    if (at < 0 && !inFilter) return
    const move = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key]
    if (move && !(inFilter && event.key !== "ArrowDown")) {
      event.preventDefault()
      const next = items[at + move]
      if (next) next.focus()
      else if (at === 0) filter.current?.focus()
    } else if (inFilter && event.key === "Enter" && !event.nativeEvent.isComposing) {
      event.preventDefault()
      if (found.length === 1 || (query.trim() && found[0])) onChoose(found[0]!.id)
    } else if (at >= 0 && event.key.length === 1 && event.key !== " " && !event.metaKey && !event.ctrlKey && !event.altKey) {
      // Typing on an option looks for another one. The letter lands in the field.
      filter.current?.focus()
    }
  }

  return (
    <div
      ref={root}
      role="group"
      tabIndex={-1}
      aria-label={`Choose: ${label}`}
      onKeyDown={onKeyDown}
      className="mt-2 rounded-xl bg-muted p-1.5 outline-none dark:bg-foreground/5"
    >
      {options.length >= filterFrom && (
        <input
          ref={filter}
          type="text"
          value={query}
          aria-label={`Find: ${label}`}
          placeholder={`Find ${label}`}
          autoComplete="off"
          onChange={(event) => setQuery(event.target.value)}
          className="mb-1 h-9 w-full rounded-lg border bg-card px-2.5 text-base outline-none placeholder:text-muted-foreground focus:border-foreground/50 md:text-[0.8125rem]"
        />
      )}
      {options.length > 0 && (
        <div className="grid max-h-56 gap-0.5 overflow-y-auto sm:grid-cols-2">
          {found.map((option) => (
            <button
              key={option.id}
              type="button"
              data-option
              aria-pressed={option.id === value}
              onClick={() => onChoose(option.id)}
              className="flex min-h-8 items-baseline gap-2 rounded-lg px-2.5 py-1.5 text-left text-[0.8125rem]/5 -outline-offset-2 transition-colors hover:bg-foreground/6 focus-visible:outline-2 focus-visible:outline-ring aria-pressed:bg-card aria-pressed:shadow-xs pointer-coarse:min-h-10 pointer-coarse:py-2.5 dark:aria-pressed:bg-foreground/10"
            >
              <span className="min-w-0 font-medium wrap-anywhere">{option.label}</span>
              {option.detail && <span className="ml-auto shrink-0 text-xs/5 text-muted-foreground">{option.detail}</span>}
            </button>
          ))}
        </div>
      )}
      {!blank.date && found.length === 0 && (
        <p role="status" className="px-2.5 py-1.5 text-[0.8125rem]/5 text-muted-foreground">
          {options.length === 0 ? "There is nothing to choose from yet." : "Nothing found."}
        </p>
      )}
      {blank.date && (
        // A day is used only when the person says so, because the field reports every half-typed year.
        <div className={cn("flex flex-wrap items-center gap-2 px-2.5 py-1.5", options.length > 0 && "mt-1 border-t pt-2.5")}>
          <label htmlFor={`${id}-day`} className="text-[0.8125rem]/5 text-muted-foreground">
            {options.length > 0 ? "Or a day" : "Day"}
          </label>
          <input
            id={`${id}-day`}
            type="date"
            {...limits}
            value={day}
            onChange={(event) => setDay(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || !isAllowedDay(blank, day)) return
              event.preventDefault()
              onChoose(day)
            }}
            className="h-8 min-w-0 rounded-lg border bg-card px-2 text-base outline-none focus:border-foreground/50 md:text-[0.8125rem] pointer-coarse:h-10"
          />
          <button type="button" disabled={!isAllowedDay(blank, day)} onClick={() => onChoose(day)} className={mainButton}>
            Use this day
          </button>
        </div>
      )}
    </div>
  )
}

const blankLook =
  "rounded-md border border-dashed border-muted-foreground/50 bg-muted px-1.5 text-muted-foreground transition-[color,background-color,border-color] data-filled:border-solid data-filled:border-border data-filled:font-medium data-filled:text-foreground dark:bg-foreground/5"

export type SuggestedPromptAction = "edit" | "send"

type RowProps = {
  prompt: SuggestedPrompt
  shared?: Blanks
  action: SuggestedPromptAction
  /** A smaller row, for after an answer. */
  small?: boolean
  delay?: number
  onPick: (picked: PickedPrompt) => void
  onFix?: (prompt: SuggestedPrompt) => void
  onKeep?: (prompt: SuggestedPrompt) => void
  onHide?: () => void
}

function Row({ prompt, shared, action, small, delay = 0, onPick, onFix, onKeep, onHide }: RowProps) {
  const id = React.useId()
  const root = React.useRef<HTMLLIElement>(null)
  const pickButton = React.useRef<HTMLButtonElement>(null)
  const parts = promptParts(prompt.text)
  const names = blankNames(prompt.text)
  const blanks: Blanks = Object.fromEntries(names.map((name) => [name, { ...shared?.[name], ...prompt.blanks?.[name] }]))
  const [changed, setChanged] = React.useState<Record<string, string>>({})
  // Stays set while the chooser closes, so it doesn't vanish halfway.
  const [chooser, setChooser] = React.useState<{ name: string; open: boolean; turn: number } | null>(null)

  const labelOf = (name: string) => blanks[name]?.label ?? name
  const valueOf = (name: string) => changed[name] ?? blanks[name]?.value ?? ""
  const shown = (name: string) => blankText(blanks[name] ?? {}, valueOf(name))
  const typed = (name: string) => !blanks[name]?.options && !blanks[name]?.date
  const empty = names.filter((name) => !shown(name))
  const blocked = prompt.missing?.blocks === true
  const ready = empty.length === 0
  const spoken = fillPrompt(prompt.text, (name) => shown(name) || labelOf(name))

  const blankElement = (name: string) =>
    [...(root.current?.querySelectorAll<HTMLElement>("[data-blank]") ?? [])].find((element) => element.dataset.blank === name)

  const openBlank = (name: string) => {
    if (typed(name)) {
      setChooser((now) => now && { ...now, open: false })
      blankElement(name)?.focus()
    } else {
      setChooser((now) => ({ name, open: true, turn: (now?.turn ?? 0) + 1 }))
    }
  }

  /** Goes to the next blank, or to the button that picks the finished sentence. */
  const goOn = (done?: string) => {
    const next = empty.find((name) => name !== done)
    if (next) return openBlank(next)
    setChooser((now) => now && { ...now, open: false })
    pickButton.current?.focus()
  }

  const pick = () => {
    if (blocked) return
    if (empty[0]) return openBlank(empty[0])
    onPick({
      id: prompt.id,
      text: fillPrompt(prompt.text, shown),
      values: Object.fromEntries(names.map((name) => [name, valueOf(name).trim()])),
      prompt,
    })
  }

  const looksAt = listText((prompt.looksAt ?? []).map((item) => fillPrompt(item, (name) => (blanks[name] && shown(name)) || `this ${labelOf(name)}`)))
  const verb = !ready ? "Fill in" : action === "edit" ? "Put in the message field" : "Ask now"
  const Arrow = action === "edit" ? ArrowUpLeft : ArrowUp

  const sources = looksAt ? `Looks at ${looksAt}` : prompt.own && "Your own words. The AI decides what to look at."
  const missing = prompt.missing && (
    <span className="flex gap-1.5 text-foreground [&>svg]:text-attention">
      <TriangleAlert aria-hidden className="mt-[3px] size-3.5 shrink-0 stroke-[1.75]" />
      <span>
        {prompt.missing.text}
        {prompt.missing.fixLabel && onFix && (
          <>
            {" "}
            <button
              type="button"
              onClick={() => onFix(prompt)}
              className={cn(textButton, "relative z-1 pointer-coarse:py-2")}
            >
              {prompt.missing.fixLabel}
            </button>
          </>
        )}
      </span>
    </span>
  )

  const more = (
    <div id={`${id}-more`} className={cn("min-w-0 text-muted-foreground", small ? "text-xs/5" : "mr-auto text-[0.8125rem]/5")}>
      {sources && <div>{sources}</div>}
      {missing}
    </div>
  )

  return (
    <li
      ref={root}
      data-slot="suggested-prompt"
      data-prompt={prompt.id}
      data-state={blocked ? "blocked" : ready ? "ready" : "open"}
      style={{ animationDelay: `${delay}ms` }}
      className={cn(
        "group/row relative animate-agent-in transition-colors motion-reduce:animate-none",
        small ? "rounded-lg px-2 py-1 pointer-coarse:py-2" : "rounded-xl px-3 py-2.5",
        !blocked && "hover:bg-muted/70 dark:hover:bg-foreground/4",
        chooser?.open && "bg-muted/40 dark:bg-foreground/3"
      )}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2">
        <div className={cn(small || names.length > 0 ? "py-0.5" : "py-1", small && "flex flex-wrap items-baseline gap-x-2.5")}>
          <div
            className={cn(
              "wrap-anywhere",
              small ? "text-[0.8125rem]/6" : "text-[0.9375rem]/6 font-medium",
              // Blanks have a border, so their lines need more room.
              !small && names.length > 0 && "leading-7",
              blocked && "text-muted-foreground"
            )}
          >
            {parts.map((part, index) => {
              if (part.blank === undefined) return <React.Fragment key={index}>{part.text}</React.Fragment>
              const name = part.blank
              const label = labelOf(name)
              const text = shown(name)
              if (blocked) return <span key={index}>{text || label}</span>
              if (typed(name)) {
                const value = valueOf(name)
                return (
                  // The hidden copy gives the field its width. Below 16px, phones zoom in on a text field.
                  <span
                    key={index}
                    data-filled={text ? "" : undefined}
                    className={cn(blankLook, "relative z-1 inline-grid max-w-full align-baseline text-base/6 focus-within:border-foreground/60 md:text-[length:inherit]")}
                  >
                    <span aria-hidden className="invisible min-w-6 overflow-hidden whitespace-pre [grid-area:1/1]">
                      {value || label}
                    </span>
                    <input
                      data-blank={name}
                      type="text"
                      size={1}
                      aria-label={label}
                      placeholder={label}
                      autoComplete="off"
                      value={value}
                      onChange={(event) => setChanged((now) => ({ ...now, [name]: event.target.value }))}
                      onKeyDown={(event) => {
                        if (event.key !== "Enter" || event.nativeEvent.isComposing || event.repeat) return
                        event.preventDefault()
                        if (text) goOn(name)
                      }}
                      className="w-full min-w-0 bg-transparent outline-none placeholder:text-muted-foreground [grid-area:1/1]"
                    />
                  </span>
                )
              }
              const open = chooser?.open === true && chooser.name === name
              return (
                <button
                  key={index}
                  type="button"
                  data-blank={name}
                  data-filled={text ? "" : undefined}
                  aria-label={`${label}: ${text || "not filled in"}`}
                  aria-expanded={open}
                  aria-controls={`${id}-chooser`}
                  onClick={() => (open ? setChooser({ ...chooser, open: false }) : openBlank(name))}
                  className={cn(
                    blankLook,
                    "relative z-1 max-w-full text-left align-baseline leading-6 hover:border-foreground/40 hover:text-foreground aria-expanded:border-foreground/60",
                    // A bigger target for fingers that doesn't push the lines apart.
                    "pointer-coarse:after:absolute pointer-coarse:after:-inset-y-2 pointer-coarse:after:inset-x-0",
                    focusRing
                  )}
                >
                  {text || label}
                  <ChevronDown aria-hidden className="ml-1 inline size-3 align-[-1px] text-muted-foreground" />
                </button>
              )
            })}
          </div>
          {small && more}
        </div>
        {!blocked && (
          <button
            ref={pickButton}
            type="button"
            data-pick
            title={verb}
            aria-label={`${verb}: ${spoken}`}
            aria-describedby={`${id}-more`}
            onClick={pick}
            className={cn(
              // The whole row is the target. The blanks and other buttons lie on top of it.
              "grid place-items-center rounded-lg text-muted-foreground transition-[color,background-color,transform] duration-200 before:absolute before:inset-0 before:rounded-[inherit] active:scale-94 group-hover/row:text-foreground motion-reduce:transition-none [&_svg]:size-4",
              small ? "size-7" : "size-8",
              ready && names.length > 0 && "bg-primary text-primary-foreground group-hover/row:text-primary-foreground",
              focusRing
            )}
          >
            <Arrow aria-hidden />
          </button>
        )}
        {!small && (
          <div className="col-span-2 flex items-start gap-2">
            {more}
            {(onKeep || onHide) && (
              <div className="relative z-1 -my-1 flex shrink-0 opacity-0 transition-opacity group-focus-within/row:opacity-100 group-hover/row:opacity-100 pointer-coarse:-my-2.5 pointer-coarse:-mr-1 pointer-coarse:opacity-100">
                {onKeep && (
                  <button
                    type="button"
                    title="Save"
                    aria-label={`Save: ${spoken}`}
                    onClick={() => onKeep(keepPrompt(prompt, blanks, changed, newId()))}
                    className={iconButton}
                  >
                    <Bookmark aria-hidden />
                  </button>
                )}
                {onHide && (
                  <button type="button" data-hide title="Hide" aria-label={`Hide: ${spoken}`} onClick={onHide} className={iconButton}>
                    <X aria-hidden />
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
      {!blocked && names.some((name) => !typed(name)) && (
        <Fold open={chooser?.open === true} className="relative z-1">
          <div id={`${id}-chooser`}>
            {chooser && (
              <Chooser
                key={chooser.turn}
                label={labelOf(chooser.name)}
                blank={blanks[chooser.name] ?? {}}
                value={valueOf(chooser.name)}
                onChoose={(value) => {
                  setChanged((now) => ({ ...now, [chooser.name]: value }))
                  goOn(chooser.name)
                }}
                onClose={() => {
                  setChooser({ ...chooser, open: false })
                  blankElement(chooser.name)?.focus()
                }}
              />
            )}
          </div>
        </Fold>
      )}
    </li>
  )
}

/** Up and down go from one suggestion to the next. Tab still reaches everything in between. */
function moveBetweenRows(event: React.KeyboardEvent<HTMLElement>) {
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return
  if (!(event.target as HTMLElement).hasAttribute("data-pick")) return
  const all = [...event.currentTarget.querySelectorAll<HTMLElement>("[data-pick]")]
  const next = all[all.indexOf(event.target as HTMLElement) + (event.key === "ArrowDown" ? 1 : -1)]
  event.preventDefault()
  next?.focus()
}

type OwnPromptProps = { blanks?: Blanks; onSave: (prompt: SuggestedPrompt) => void | Promise<unknown>; onClose: () => void }

function OwnPrompt({ blanks = {}, onSave, onClose }: OwnPromptProps) {
  const id = React.useId()
  const field = React.useRef<HTMLTextAreaElement>(null)
  const [text, setText] = React.useState("")
  const [status, setStatus] = React.useState<"idle" | "saving" | "failed">("idle")
  const cursor = React.useRef<number | null>(null)
  const names = Object.keys(blanks)

  // Continue typing right after the blank that was added.
  React.useLayoutEffect(() => {
    if (cursor.current === null) return
    field.current?.focus()
    field.current?.setSelectionRange(cursor.current, cursor.current)
    cursor.current = null
  }, [text])

  const add = (name: string) => {
    const { selectionStart: start, selectionEnd: end } = field.current!
    const before = text.slice(0, start)
    const piece = `${before && !/\s$/.test(before) ? " " : ""}[${name}]`
    setText(before + piece + text.slice(end))
    cursor.current = start + piece.length
  }

  const save = async () => {
    const clean = text.trim().replace(/\s*\n\s*/g, " ")
    if (!clean || status === "saving") return
    setStatus("saving")
    try {
      await onSave({ id: newId(), text: clean, own: true })
      setText("")
      setStatus("idle")
      onClose()
    } catch {
      setStatus("failed")
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return
        event.stopPropagation()
        onClose()
      }}
      className="mt-2 rounded-2xl border bg-card p-3 shadow-xs"
    >
      <label htmlFor={`${id}-text`} className="text-[0.8125rem]/5 font-medium">
        What do you ask often?
      </label>
      <textarea
        ref={field}
        id={`${id}-text`}
        data-own-text
        aria-describedby={`${id}-help`}
        rows={2}
        value={text}
        readOnly={status === "saving"}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey) || event.repeat) return
          event.preventDefault()
          void save()
        }}
        className="mt-1.5 block field-sizing-content max-h-40 min-h-16 w-full resize-none rounded-lg border bg-background px-3 py-2 text-base/6 outline-none focus:border-foreground/50 md:text-sm/5.5"
      />
      <div className="mt-2 text-[0.8125rem]/5 text-muted-foreground">
        <span id={`${id}-help`}>Put brackets around the parts that change, such as [{names[0] ?? "customer"}].</span>
        {names.length > 0 && (
          <span className="mt-1.5 flex flex-wrap gap-1.5">
            {names.map((name) => (
              <button
                key={name}
                type="button"
                aria-label={`Add a blank: ${blanks[name]?.label ?? name}`}
                disabled={status === "saving"}
                onClick={() => add(name)}
                className={cn(blankLook, "min-h-7 hover:border-foreground/40 hover:text-foreground pointer-coarse:min-h-10 pointer-coarse:px-3", focusRing)}
              >
                {blanks[name]?.label ?? name}
              </button>
            ))}
          </span>
        )}
      </div>
      <div className="mt-3 flex items-center justify-end gap-2">
        <span role="alert" className={cn("mr-auto text-[0.8125rem]/5", flagged)}>
          {status === "failed" && "This was not saved. Try again."}
        </span>
        <button type="button" onClick={onClose} className={quietButton}>
          Cancel
        </button>
        <button type="submit" disabled={!text.trim() || status === "saving"} className={mainButton}>
          Save
        </button>
      </div>
    </form>
  )
}

export type SuggestedPromptsProps = Omit<React.ComponentProps<"section">, "children" | "title"> & {
  /** Your ideas, best first. */
  prompts: SuggestedPrompt[]
  /** Gets the finished sentence. Put it in your message field or send it, as `action` says. */
  onPick: (picked: PickedPrompt) => void
  /** What picking does. It changes the icon and the words, so people know it before they press. */
  action?: SuggestedPromptAction
  /** How many ideas to show at once. */
  limit?: number
  /** Settings for blanks that several suggestions use, by name. People can use them in their own ones too. */
  blanks?: Record<string, PromptBlank>
  /** The person's own suggestions, shown first. */
  saved?: SuggestedPrompt[]
  /** Lets people save a suggestion or write their own. Add it to `saved`. Reject if it could not be saved. */
  onSave?: (prompt: SuggestedPrompt) => void | Promise<unknown>
  /** Lets people delete their own suggestions, after hiding them. */
  onDelete?: (prompt: SuggestedPrompt) => void
  /** The ids of hidden suggestions, if you keep them yourself. */
  hiddenIds?: string[]
  defaultHiddenIds?: string[]
  onHiddenChange?: (hiddenIds: string[]) => void
  /** Gets new ideas once the person has seen all of `prompts`. Add them to `prompts` or replace it, then resolve. */
  onMore?: () => void | Promise<unknown>
  /** The person wants to give the access that a suggestion is missing. */
  onFix?: (prompt: SuggestedPrompt) => void
  title?: React.ReactNode
  /** Says what picking does. */
  hint?: React.ReactNode
}

/** Ideas for what to ask. Each one says what it looks at, and has blanks to fill in before it is used. */
export function SuggestedPrompts({
  prompts,
  onPick,
  action = "edit",
  limit = 4,
  blanks,
  saved = [],
  onSave,
  onDelete,
  hiddenIds,
  defaultHiddenIds = [],
  onHiddenChange,
  onMore,
  onFix,
  title = "Things you can ask",
  hint = action === "edit" ? "Pick one, then change it before you send it." : "Picking one sends it right away.",
  className,
  ...props
}: SuggestedPromptsProps) {
  const id = React.useId()
  const root = React.useRef<HTMLElement>(null)
  const writeButton = React.useRef<HTMLButtonElement>(null)
  const focusNext = React.useRef<(() => HTMLElement | null | undefined) | null>(null)
  const [ownHidden, setOwnHidden] = React.useState(defaultHiddenIds)
  const [seen, setSeen] = React.useState<string[]>([])
  const [more, setMore] = React.useState<"idle" | "loading" | "failed" | "asked">("idle")
  const [open, setOpen] = React.useState<"write" | "hidden" | null>(null)
  const [message, setMessage] = React.useState<{ text: string; failed?: boolean } | null>(null)

  const hidden = hiddenIds ?? ownHidden
  const own = saved.filter((prompt) => !hidden.includes(prompt.id))
  const pool = prompts.filter((prompt) => !hidden.includes(prompt.id) && !saved.some((item) => item.from === prompt.id))
  const unseen = pool.filter((prompt) => !seen.includes(prompt.id))
  const ideas = (unseen.length > 0 ? unseen : pool).slice(0, limit)
  const away = [...saved, ...prompts].filter((prompt) => hidden.includes(prompt.id))
  const nothingNew = more === "asked" && unseen.length === 0
  const groups = [
    { name: "own", label: "Saved by you", items: own },
    { name: "ideas", label: "Ideas", items: ideas },
  ].filter((group) => group.items.length > 0)

  // The pressed button often goes away with its row. Move focus to what comes next instead of losing it.
  React.useLayoutEffect(() => {
    if (!focusNext.current) return
    const target = focusNext.current() ?? root.current
    focusNext.current = null
    target?.focus({ preventScroll: true })
  })

  const setHidden = (next: string[]) => {
    setOwnHidden(next)
    onHiddenChange?.(next)
  }

  const row = (promptId?: string) =>
    [...(root.current?.querySelectorAll<HTMLElement>("[data-prompt]") ?? [])].find((element) => element.dataset.prompt === promptId)

  const toggle = (name: "write" | "hidden") => {
    setOpen((now) => (now === name ? null : name))
    if (name === "write" && open !== "write") focusNext.current = () => root.current?.querySelector<HTMLElement>("[data-own-text]")
  }

  const hide = (prompt: SuggestedPrompt) => {
    const shown = [...own, ...ideas]
    const at = shown.indexOf(prompt)
    const next = shown[at + 1] ?? shown[at - 1]
    focusNext.current = () => row(next?.id)?.querySelector<HTMLElement>("[data-hide]")
    setMessage({ text: "Hidden. You can bring it back below." })
    setHidden([...hidden, prompt.id])
  }

  const bringBack = (prompt: SuggestedPrompt) => {
    if (away.length === 1) setOpen(null)
    focusNext.current = () => row(prompt.id)?.querySelector<HTMLElement>("button, input") ?? root.current
    setSeen((now) => now.filter((item) => item !== prompt.id))
    setMessage({ text: "It is back." })
    setHidden(hidden.filter((item) => item !== prompt.id))
  }

  const remove = (prompt: SuggestedPrompt) => {
    if (away.length === 1) setOpen(null)
    focusNext.current = () => root.current
    setMessage({ text: "Deleted." })
    onDelete?.(prompt)
    setHidden(hidden.filter((item) => item !== prompt.id))
  }

  const keep = async (prompt: SuggestedPrompt) => {
    try {
      await onSave?.(prompt)
      focusNext.current = () => row(prompt.id)?.querySelector<HTMLElement>("[data-pick]")
      setMessage({ text: "Saved." })
    } catch {
      setMessage({ text: "This was not saved. Try again.", failed: true })
    }
  }

  const showMore = async () => {
    const now = ideas.map((prompt) => prompt.id)
    setMessage(null)
    if (unseen.length > ideas.length) return setSeen([...seen, ...now])
    if (!onMore) return setSeen([])
    if (more === "loading") return
    setMore("loading")
    try {
      await onMore()
      setSeen([...seen, ...now])
      setMore("asked")
    } catch {
      setMore("failed")
    }
  }

  const canShowMore = onMore !== undefined || pool.length > limit
  const note =
    more === "loading" ? (
      <span className={shine}>Looking for other ideas</span>
    ) : more === "failed" ? (
      <span className={flagged}>Could not get other ideas. Try again.</span>
    ) : nothingNew ? (
      "There are no other ideas right now."
    ) : (
      message && <span className={cn(message.failed && "text-attention")}>{message.text}</span>
    )

  return (
    <section
      ref={root}
      tabIndex={-1}
      aria-labelledby={`${id}-title`}
      data-slot="suggested-prompts"
      onKeyDown={moveBetweenRows}
      className={cn("text-sm outline-none", className)}
      {...props}
    >
      <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-4 px-3.5">
        <h2 id={`${id}-title`} className="font-semibold tracking-tight">
          {title}
        </h2>
        {hint && <p className="text-[0.8125rem]/5 text-muted-foreground">{hint}</p>}
      </div>

      {groups.length > 0 ? (
        <div className="rounded-2xl border bg-card p-1.5 text-card-foreground shadow-xs">
          {groups.map((group) => (
            <div key={group.name} className="not-first:mt-1.5 not-first:border-t not-first:pt-1.5">
              {own.length > 0 && (
                <h3 id={`${id}-${group.name}`} className="px-3 pt-1.5 pb-0.5 text-xs text-muted-foreground">
                  {group.label}
                </h3>
              )}
              <ul aria-labelledby={own.length > 0 ? `${id}-${group.name}` : `${id}-title`} className="space-y-0.5">
                {group.items.map((prompt, index) => (
                  <Row
                    key={prompt.id}
                    prompt={prompt}
                    shared={blanks}
                    action={action}
                    delay={index * 45}
                    onPick={onPick}
                    onFix={onFix}
                    onKeep={onSave && !prompt.own ? (copy) => void keep(copy) : undefined}
                    onHide={() => hide(prompt)}
                  />
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : (
        <p className="rounded-2xl border border-dashed px-4.5 py-4 text-[0.8125rem]/5 text-muted-foreground">
          {away.length > 0 ? "You have hidden all of them." : "There are no ideas yet."}
        </p>
      )}

      <div className="mt-1.5 flex flex-wrap items-center gap-x-1 px-1.5">
        {canShowMore && (
          <button type="button" aria-disabled={more === "loading"} onClick={() => void showMore()} className={quietButton}>
            Other ideas
          </button>
        )}
        {onSave && (
          <button
            ref={writeButton}
            type="button"
            aria-expanded={open === "write"}
            onClick={() => toggle("write")}
            className={quietButton}
          >
            Write your own
          </button>
        )}
        {away.length > 0 && (
          <button type="button" aria-expanded={open === "hidden"} onClick={() => toggle("hidden")} className={quietButton}>
            {away.length} hidden
          </button>
        )}
        <div role="status" className="ml-auto px-2 text-[0.8125rem]/5 text-muted-foreground">
          {note}
        </div>
      </div>

      {onSave && (
        <Fold open={open === "write"}>
          <OwnPrompt
            blanks={blanks}
            onSave={async (prompt) => {
              await onSave(prompt)
              setMessage({ text: "Saved." })
            }}
            onClose={() => {
              setOpen(null)
              writeButton.current?.focus()
            }}
          />
        </Fold>
      )}
      <Fold open={open === "hidden"}>
        <ul aria-label="Hidden" className="mt-2 rounded-2xl border bg-card px-4.5 py-1.5 shadow-xs">
          {away.map((prompt) => {
            const text = fillPrompt(prompt.text, (name) => prompt.blanks?.[name]?.label ?? blanks?.[name]?.label ?? name)
            return (
              <li key={prompt.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-2 text-[0.8125rem]/5 not-first:border-t">
                <span className="mr-auto min-w-0 flex-1 basis-56 wrap-anywhere text-muted-foreground">{text}</span>
                <button type="button" onClick={() => bringBack(prompt)} className={cn(textButton, "pointer-coarse:py-2")}>
                  Bring back<span className="sr-only">: {text}</span>
                </button>
                {prompt.own && onDelete && (
                  <button type="button" onClick={() => remove(prompt)} className={cn(textButton, "pointer-coarse:py-2")}>
                    Delete<span className="sr-only">: {text}</span>
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      </Fold>
    </section>
  )
}

export type FollowUpPromptsProps = Omit<React.ComponentProps<"section">, "children"> & {
  /** Two or three are enough. Show them once the answer is complete. */
  prompts: SuggestedPrompt[]
  onPick: (picked: PickedPrompt) => void
  action?: SuggestedPromptAction
  blanks?: Record<string, PromptBlank>
  onFix?: (prompt: SuggestedPrompt) => void
  /** Adds a button that hides them. Stop showing them when it is called. */
  onDismiss?: () => void
  /** The name of the list for screen readers. */
  label?: string
}

/** A few small next questions below an answer. */
export function FollowUpPrompts({
  prompts,
  onPick,
  action = "send",
  blanks,
  onFix,
  onDismiss,
  label = "You could ask next",
  className,
  ...props
}: FollowUpPromptsProps) {
  if (prompts.length === 0) return null
  return (
    <section
      data-slot="follow-up-prompts"
      aria-label={label}
      onKeyDown={moveBetweenRows}
      className={cn("border-t pt-2 text-sm", className)}
      {...props}
    >
      <div className="flex items-center justify-between px-2">
        <span aria-hidden className="text-xs/7 text-muted-foreground">
          {label}
        </span>
        {onDismiss && (
          <button type="button" title="Hide" aria-label="Hide these questions" onClick={onDismiss} className={cn(iconButton, "pointer-coarse:-mr-1.5")}>
            <X aria-hidden />
          </button>
        )}
      </div>
      <ul>
        {prompts.map((prompt, index) => (
          <Row
            key={prompt.id}
            small
            prompt={prompt}
            shared={blanks}
            action={action}
            delay={index * 60}
            onPick={onPick}
            onFix={onFix}
          />
        ))}
      </ul>
    </section>
  )
}
