"use client"

import * as React from "react"
import { ArrowUp, Check, ChevronLeft, ChevronRight, LoaderCircle, Mic, Pause, Square, TriangleAlert, Undo2, X } from "lucide-react"

import { countWords, createVoice, isCalm, noticeText, problemText, type Voice, type VoiceMark, type VoiceOptions, type VoiceState } from "@/registry/default/lib/voice-input"
import { cn } from "@/lib/utils"

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
const quiet = cn(
  "inline-flex h-9 min-w-9 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2 text-[0.8125rem] font-medium text-muted-foreground transition-[transform,background-color,color] hover:bg-muted hover:text-foreground active:scale-97 pointer-coarse:h-11 pointer-coarse:min-w-11 motion-reduce:transition-none [&_svg]:size-4 [&_svg]:stroke-[1.75]",
  focus
)
const solid = cn(
  "inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-3.5 text-sm font-medium text-primary-foreground shadow-xs transition-[transform,opacity] hover:opacity-90 active:scale-97 disabled:pointer-events-none disabled:opacity-50 pointer-coarse:h-11 motion-reduce:transition-none [&_svg]:size-4",
  focus
)
const choice = cn(
  "inline-flex min-h-8 max-w-full items-center rounded-lg border bg-card px-3 py-1 text-left text-[0.8125rem]/5 font-medium wrap-anywhere transition-[transform,background-color] hover:bg-muted active:scale-97 pointer-coarse:min-h-11 motion-reduce:transition-none",
  focus
)
const doubtful = "rounded-[3px] bg-attention-soft box-decoration-clone underline decoration-attention decoration-dotted decoration-2 underline-offset-4"

/** Holding shorter than this is a click. */
const holdAfter = 250

const calmQuery = "(prefers-reduced-motion: reduce)"
const isStill = () => window.matchMedia?.(calmQuery).matches ?? false
const isTouch = () => window.matchMedia?.("(pointer: coarse)").matches ?? false

export type VoiceController = VoiceState & Omit<Voice, "getState" | "subscribe" | "destroy"> & {
  /** True while there is something to show: the words, why it didn't start, or a way to bring back what was thrown away. */
  open: boolean
  /** The key that can be held, for the hint. */
  holdKey?: string
}

export type UseVoiceInputOptions = VoiceOptions & {
  /** A key to hold while talking, anywhere on the page, such as "Control" or "F8". Named as in `event.key` or `event.code`. */
  holdKey?: string
}

/** Everything needed to talk to your app. Give the result to `VoiceButton` and `VoicePanel`. */
export function useVoiceInput(options: UseVoiceInputOptions): VoiceController {
  const latest = React.useRef(options)
  React.useLayoutEffect(() => {
    latest.current = options
  })
  const [voice] = React.useState(() => createVoice(() => latest.current))
  const state = React.useSyncExternalStore(voice.subscribe, voice.getState, voice.getState)
  React.useEffect(() => voice.destroy, [voice])

  const { holdKey } = options
  React.useEffect(() => {
    if (!holdKey) return
    let timer: ReturnType<typeof setTimeout> | undefined
    let down = false
    const isKey = (event: KeyboardEvent) => event.key === holdKey || event.code === holdKey
    const letGo = () => {
      clearTimeout(timer)
      if (down) voice.release()
      down = false
    }
    const onDown = (event: KeyboardEvent) => {
      if (!isKey(event)) {
        // It is part of a shortcut, such as Ctrl+C.
        clearTimeout(timer)
        if (down && voice.getState().held && !voice.getState().pending && voice.getState().seconds < 1) voice.pause()
        return
      }
      const typing = holdKey.length === 1 && (event.target as HTMLElement).closest?.("input, textarea, select, [contenteditable]")
      if (event.repeat || down || typing || !["idle", "review", "paused"].includes(voice.getState().stage)) return
      clearTimeout(timer)
      timer = setTimeout(() => {
        down = true
        void voice.start({ held: true })
      }, holdAfter)
    }
    const onUp = (event: KeyboardEvent) => isKey(event) && letGo()
    const onPointer = () => clearTimeout(timer)
    window.addEventListener("keydown", onDown)
    window.addEventListener("keyup", onUp)
    window.addEventListener("pointerdown", onPointer)
    window.addEventListener("blur", letGo)
    return () => {
      letGo()
      window.removeEventListener("keydown", onDown)
      window.removeEventListener("keyup", onUp)
      window.removeEventListener("pointerdown", onPointer)
      window.removeEventListener("blur", letGo)
    }
  }, [holdKey, voice])

  return { ...state, ...voice, holdKey, open: state.stage !== "idle" || state.problem !== undefined || state.discarded !== undefined }
}

const formatTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`

/** Calls back for every frame while the microphone is on, and once when it turns off. */
function useSound(voice: VoiceController, draw: () => void) {
  const latest = React.useRef(draw)
  React.useLayoutEffect(() => {
    latest.current = draw
  })
  const on = voice.microphone !== "off"
  React.useEffect(() => {
    latest.current()
    if (!on) return
    let request = requestAnimationFrame(function next() {
      latest.current()
      request = requestAnimationFrame(next)
    })
    return () => cancelAnimationFrame(request)
  }, [on])
}

const barStep = 4
const barSeconds = 0.1

/** The sound of the last seconds, newest on the right. Solid is a voice, pale is the room, blue was missed. */
export function VoiceLevel({ voice, className, ...props }: { voice: VoiceController } & React.ComponentProps<"div">) {
  const root = React.useRef<HTMLDivElement>(null)
  const size = React.useRef({ width: 0, height: 0 })
  const paths = React.useRef<Partial<Record<"voice" | "room" | "missed", SVGPathElement | null>>>({})
  const moving = React.useRef<SVGGElement>(null)
  const seen = React.useRef({ count: -1, at: 0 })
  const lastStill = React.useRef(0)

  const draw = () => {
    const { width, height } = size.current
    if (width === 0) return
    const now = performance.now()
    const lines = { voice: "", room: "", missed: "" }
    const line = (kind: keyof typeof lines, x: number, level: number) => {
      const length = Math.max(0.5, level * (height - 4))
      lines[kind] += `M${x.toFixed(1)} ${((height - length) / 2).toFixed(1)}v${length.toFixed(1)}`
    }
    const { bars, count, level } = voice.meter
    if (isStill()) {
      // Nothing moves along. The same row of marks fills up with the loudness.
      if (voice.microphone !== "off" && now - lastStill.current < 150) return
      lastStill.current = now
      const marks = Math.max(1, Math.floor(width / 8))
      const kind = bars.at(-1)?.kind === "missed" ? "missed" : "voice"
      for (let index = 0; index < marks; index++) line((index + 0.5) / marks < level ? kind : "room", index * 8 + 4, 0.35)
      moving.current?.removeAttribute("transform")
    } else {
      if (seen.current.count !== count) seen.current = { count, at: now }
      // Moves on smoothly between two bars.
      const slide = voice.microphone === "off" ? 1 : Math.min(1, (now - seen.current.at) / 1000 / barSeconds)
      const most = Math.ceil(width / barStep) + 1
      for (let index = 0; index < most; index++) {
        const bar = bars[bars.length - 1 - index]
        line(bar?.kind ?? "room", width - 1 - index * barStep, bar?.level ?? 0)
      }
      moving.current?.setAttribute("transform", `translate(${((1 - slide) * barStep).toFixed(2)} 0)`)
    }
    for (const kind of ["voice", "room", "missed"] as const) paths.current[kind]?.setAttribute("d", lines[kind])
  }
  useSound(voice, draw)

  const latest = React.useRef(draw)
  React.useLayoutEffect(() => {
    latest.current = draw
  })
  React.useLayoutEffect(() => {
    const element = root.current
    if (!element) return
    const measure = () => {
      size.current = { width: element.clientWidth, height: element.clientHeight }
      latest.current()
    }
    measure()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  return (
    <div
      ref={root}
      aria-hidden
      data-slot="voice-level"
      className={cn("relative h-8 min-w-0 overflow-hidden mask-[linear-gradient(to_right,transparent,black_3rem)] motion-reduce:mask-none", className)}
      {...props}
    >
      <svg width="100%" height="100%" fill="none" strokeWidth="2" strokeLinecap="round" style={{ position: "absolute", inset: 0 }}>
        <g ref={moving} className={cn("transition-opacity duration-300", voice.microphone === "off" && "opacity-40")}>
          <path ref={(node) => void (paths.current.room = node)} className="stroke-muted-foreground/35" />
          <path ref={(node) => void (paths.current.voice = node)} className="stroke-foreground" />
          <path ref={(node) => void (paths.current.missed = node)} className="stroke-attention" />
        </g>
      </svg>
    </div>
  )
}

/** Where the next word will appear. It grows with the voice. */
function Caret({ voice }: { voice: VoiceController }) {
  const bar = React.useRef<HTMLSpanElement>(null)
  const height = React.useRef(0.3)
  useSound(voice, () => {
    if (!bar.current) return
    const goal = isStill() ? 0.8 : 0.3 + voice.meter.level * 0.9
    height.current += (goal - height.current) * 0.35
    bar.current.style.transform = `scaleY(${height.current.toFixed(3)})`
  })
  return <span ref={bar} aria-hidden data-slot="voice-caret" className="ml-1 inline-block h-[1.2em] w-0.5 rounded-full bg-foreground align-[-0.2em]" />
}

/** Says whether the microphone is on, in words. */
export function MicrophoneLabel({ voice, className, ...props }: { voice: VoiceController } & React.ComponentProps<"span">) {
  const { microphone, stage, seconds } = voice
  const on = microphone !== "off"
  return (
    <span
      data-slot="microphone-label"
      data-microphone={microphone}
      className={cn("inline-flex shrink-0 items-center gap-2 text-[0.8125rem]/5 whitespace-nowrap", on ? "font-medium text-foreground" : "text-muted-foreground", className)}
      {...props}
    >
      <span aria-hidden className={cn("size-2 rounded-full", on ? "bg-foreground" : "inset-ring inset-ring-muted-foreground/70")} />
      {stage === "starting" && !on ? "Turning on" : microphone === "scripted" ? "Scripted voice" : on ? "Microphone on" : "Microphone off"}
      {(on || seconds > 0) && <span className="font-normal text-muted-foreground tabular-nums">{formatTime(seconds)}</span>}
    </span>
  )
}

/** Text with its marked places as separate pieces. */
function pieces(text: string, marks: VoiceMark[], from = 0) {
  const parts: { text: string; mark?: VoiceMark; at: number }[] = []
  let at = from
  for (const mark of marks) {
    if (mark.from < from) continue
    if (mark.from > at) parts.push({ text: text.slice(at, mark.from), at })
    parts.push({ text: text.slice(mark.from, mark.to), mark, at: mark.from })
    at = mark.to
  }
  if (at < text.length) parts.push({ text: text.slice(at), at })
  return parts
}

type WordsProps = { voice: VoiceController; picked?: number; onPick: (id: number) => void; large: boolean; placeholder: string; label: string; field: React.RefObject<HTMLTextAreaElement | null> }

/** The text: plain while the person talks, and a normal text field once the microphone is off. */
function Words({ voice, picked, onPick, large, placeholder, label, field }: WordsProps) {
  const { stage, draft, pending, settledFrom } = voice
  const box = React.useRef<HTMLDivElement>(null)
  const editable = stage === "paused" || stage === "review" || stage === "sending"
  const words = pending ? pending.split(/(?<=\s)/) : []

  React.useLayoutEffect(() => {
    // The newest words stay in view while talking.
    if (!editable && box.current) box.current.scrollTop = box.current.scrollHeight
  }, [draft.text, pending, editable])

  const textClass = cn("wrap-anywhere whitespace-pre-wrap", large ? "px-5 py-1 text-xl/8 tracking-tight" : "px-3.5 py-1 text-base/6 md:text-sm/6")
  const markClass = (mark: VoiceMark) => cn(doubtful, mark.id === picked && "bg-attention/25")

  return (
    <div ref={box} data-slot="voice-words" className={cn("relative overflow-y-auto overscroll-contain", large ? "max-h-80 min-h-26" : "max-h-48 min-h-14")}>
      {editable ? (
        // The copy behind the text field gives it its height and draws the marks.
        <div className="grid min-h-[inherit]">
          <div aria-hidden dir="auto" className={cn(textClass, "text-transparent [grid-area:1/1]")}>
            {pieces(draft.text, draft.marks).map((part) =>
              part.mark ? (
                <span key={part.at} data-kind={part.mark.kind} className={markClass(part.mark)}>
                  {part.text}
                </span>
              ) : (
                part.text
              )
            )}{" "}
          </div>
          <textarea
            ref={field}
            dir="auto"
            rows={1}
            aria-label={label}
            placeholder={placeholder}
            readOnly={stage === "sending"}
            value={draft.text}
            onChange={(event) => voice.edit(event.target.value)}
            onSelect={(event) => {
              const at = event.currentTarget.selectionStart
              const mark = draft.marks.find((item) => item.from <= at && at <= item.to)
              if (mark) onPick(mark.id)
            }}
            className={cn(textClass, "relative size-full resize-none overflow-hidden bg-transparent outline-none [grid-area:1/1] placeholder:text-muted-foreground")}
          />
        </div>
      ) : (
        <div role="group" aria-label={label} dir="auto" className={textClass}>
          {[...pieces(draft.text.slice(0, settledFrom), draft.marks.filter((mark) => mark.to <= settledFrom)), ...pieces(draft.text, draft.marks, settledFrom)].map((part) =>
            part.mark ? (
              <button
                key={part.at}
                type="button"
                data-kind={part.mark.kind}
                aria-label={part.mark.kind === "gap" ? "Something may be missing here" : `${part.text}, maybe misheard`}
                onClick={() => onPick(part.mark!.id)}
                className={cn("inline cursor-pointer text-left", markClass(part.mark), focus)}
              >
                {part.text}
              </button>
            ) : (
              <span key={part.at} className={cn(part.at >= settledFrom && "transition-colors duration-700 starting:text-muted-foreground motion-reduce:transition-none")}>
                {part.text}
              </span>
            )
          )}
          {pending && (
            <>
              {draft.text && !/\s$/.test(draft.text) && " "}
              <span data-slot="voice-pending" className="-mx-1 rounded-md bg-muted box-decoration-clone px-1 py-0.5 text-muted-foreground dark:bg-foreground/8">
                <span className="sr-only">Not settled yet: </span>
                {words.map((word, index) => (
                  <span key={index} className="animate-agent-word motion-reduce:animate-none">
                    {word}
                  </span>
                ))}
              </span>
            </>
          )}
          {!draft.text && !pending && (
            <span className="text-muted-foreground">{stage === "listening" ? "Listening" : stage === "finishing" ? "One moment" : "Getting ready"}</span>
          )}
          {voice.microphone !== "off" && <Caret voice={voice} />}
        </div>
      )}
    </div>
  )
}

/** One marked place, with the words it could be. */
function Doubt({ voice, mark, onPick, field, className }: { voice: VoiceController; mark: VoiceMark; onPick: (id: number) => void; field: React.RefObject<HTMLTextAreaElement | null>; className?: string }) {
  const root = React.useRef<HTMLDivElement>(null)
  const moveFocus = React.useRef(false)
  const { marks, text } = voice.draft
  const index = marks.indexOf(mark)
  const word = text.slice(mark.from, mark.to)
  const editable = voice.stage === "paused" || voice.stage === "review"

  React.useLayoutEffect(() => {
    if (moveFocus.current) root.current?.querySelector<HTMLElement>("[data-choice]")?.focus()
    moveFocus.current = false
  }, [mark.id])

  const settle = (to: string) => {
    const following = marks[index + 1] ?? marks[index - 1]
    moveFocus.current = following !== undefined
    voice.pick(mark.id, to)
    if (following) onPick(following.id)
    // The last one is gone, and this row with it.
    else if (editable && !isTouch()) field.current?.focus()
  }

  return (
    <div
      ref={root}
      role="group"
      aria-label={mark.kind === "gap" ? "Something may be missing" : `Check “${word}”`}
      data-slot="voice-doubt"
      className={cn("flex flex-wrap items-center gap-x-2 gap-y-2 rounded-xl bg-muted p-2 pl-3 dark:bg-foreground/5", className)}
    >
      <span className="mr-1 text-[0.8125rem]/5 text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden">
        {mark.kind === "gap" ? "Something you said here wasn’t heard" : mark.kind === "cut" ? "It stopped before this was certain" : mark.choices.length > 1 ? "Which one did you say?" : "Did you say this?"}
      </span>
      <span className="flex max-w-full flex-wrap items-center gap-2 @max-lg:order-1 @max-lg:basis-full">
        {mark.choices.map((item) => (
          <button key={item} type="button" data-choice onClick={() => settle(item)} className={choice}>
            {item}
          </button>
        ))}
        {mark.kind === "gap" && (
          <button type="button" data-choice onClick={() => settle("")} className={choice}>
            Nothing is missing
          </button>
        )}
        {editable && (
          <button
            type="button"
            onClick={() => {
              field.current?.focus()
              field.current?.setSelectionRange(mark.from, mark.to)
            }}
            className={cn(quiet, "h-8")}
          >
            Type it
          </button>
        )}
      </span>
      {marks.length > 1 && (
        <span className="ml-auto flex items-center text-xs text-muted-foreground tabular-nums">
          <button type="button" aria-label="Previous word to check" onClick={() => onPick(marks.at(index - 1)!.id)} className={cn(quiet, "h-8 min-w-8")}>
            <ChevronLeft aria-hidden />
          </button>
          {index + 1} of {marks.length}
          <button type="button" aria-label="Next word to check" onClick={() => onPick(marks[(index + 1) % marks.length]!.id)} className={cn(quiet, "h-8 min-w-8")}>
            <ChevronRight aria-hidden />
          </button>
        </span>
      )}
    </div>
  )
}

function Message({ voice, className }: { voice: VoiceController; className?: string }) {
  const about = voice.problem ?? voice.notice
  if (!about) return null
  const calm = isCalm(about)
  return (
    <p data-slot="voice-message" data-about={about} className={cn("flex animate-agent-in gap-2 text-[0.8125rem]/5 text-pretty motion-reduce:animate-none", calm ? "text-muted-foreground" : "text-foreground [&>svg]:text-attention", className)}>
      {!calm && <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75]" />}
      {voice.problem ? problemText[voice.problem] : noticeText[voice.notice!]}
    </p>
  )
}

/** Tells screen readers what changed. The words themselves are not read out while the microphone could hear it. */
function Announcer({ voice }: { voice: VoiceController }) {
  const { stage, draft, problem, notice, discarded } = voice
  const doubts = draft.marks.length
  const count = countWords(draft.text)
  const about = problem ? problemText[problem] : notice ? noticeText[notice] : ""
  const says = {
    idle: discarded ? "Text thrown away. You can bring it back." : "",
    starting: "",
    listening: "Listening",
    finishing: "Microphone off",
    paused: problem ? "" : "Paused. Microphone off.",
    review: `${count} ${count === 1 ? "word" : "words"}${doubts > 0 ? `, ${doubts} ${doubts === 1 ? "place" : "places"} to check` : ""}.`,
    sending: "Sending",
  }[stage]
  return (
    <span role="status" className="sr-only">
      {`${about} ${says}`.trim()}
    </span>
  )
}

function useDoubt(voice: VoiceController) {
  const [picked, setPicked] = React.useState<number>()
  const { marks } = voice.draft
  // While talking, a word only opens when it is clicked, so nothing jumps.
  const settled = voice.stage === "paused" || voice.stage === "review"
  const mark = marks.find((item) => item.id === picked) ?? (settled ? marks[0] : undefined)
  return { mark: voice.stage === "sending" ? undefined : mark, setPicked }
}

/** Puts focus into the text once talking is over, unless the person is somewhere else on the page by then. */
function useFocusText(voice: VoiceController, root: React.RefObject<HTMLElement | null>, field: React.RefObject<HTMLTextAreaElement | null>) {
  const before = React.useRef(voice.stage)
  React.useEffect(() => {
    const from = before.current
    before.current = voice.stage
    if (voice.stage !== "review" || from === "review" || from === "sending" || isTouch()) return
    const active = document.activeElement
    if (active && active !== document.body && !root.current?.contains(active) && !(active instanceof HTMLElement && active.dataset.slot === "voice-button")) return
    const text = field.current
    text?.focus()
    text?.setSelectionRange(text.value.length, text.value.length)
  }, [voice.stage, root, field])
}

const keyNames: Record<string, string> = { Control: "Ctrl", " ": "Space", Meta: "Cmd" }
const keyName = (key: string) => keyNames[key] ?? key.replace(/^Key/, "")

export type VoiceButtonProps = Omit<React.ComponentProps<"button">, "children" | "onClick"> & {
  voice: VoiceController
  /** Shows the words next to the icon. */
  withLabel?: boolean
}

/** One button to start and to finish. Click it, or hold it down while talking. */
export function VoiceButton({ voice, withLabel = false, className, disabled, ...props }: VoiceButtonProps) {
  const { stage, held } = voice
  const skipClick = React.useRef(false)
  const letGo = React.useRef<() => void>(undefined)
  React.useEffect(() => () => letGo.current?.(), [])

  const ready = stage === "idle" || stage === "review"
  const busy = stage === "finishing" || stage === "sending"
  const label = { idle: "Start talking", starting: "Stop starting", listening: held ? "Release when done" : "Done talking", finishing: "Getting the last words", paused: "Done talking", review: "Keep talking", sending: "Sending" }[stage]

  const press = () => {
    if (!ready || letGo.current) return
    let holding = false
    const timer = setTimeout(() => {
      holding = true
      void voice.start({ held: true })
    }, holdAfter)
    const end = (event?: Event) => {
      if (event instanceof KeyboardEvent && event.type === "keyup" && event.key !== " ") return
      clearTimeout(timer)
      for (const name of ends) window.removeEventListener(name, end)
      letGo.current = undefined
      if (!holding) return
      // Letting go also counts as a click. That one would start it again.
      skipClick.current = true
      setTimeout(() => (skipClick.current = false), 50)
      voice.release()
    }
    const ends = ["pointerup", "pointercancel", "keyup", "blur"]
    for (const name of ends) window.addEventListener(name, end)
    letGo.current = end
  }

  return (
    <button
      type="button"
      data-slot="voice-button"
      data-stage={stage}
      aria-label={label}
      title={withLabel ? undefined : label}
      aria-disabled={busy || undefined}
      disabled={disabled}
      onPointerDown={(event) => event.button === 0 && press()}
      onKeyDown={(event) => event.key === " " && !event.repeat && press()}
      onContextMenu={(event) => {
        // A long press opens this menu on phones.
        if (letGo.current) event.preventDefault()
      }}
      onClick={() => {
        if (skipClick.current || busy) return
        if (ready) void voice.start()
        else voice.finish()
      }}
      className={cn(
        "inline-flex size-9 shrink-0 touch-manipulation items-center justify-center gap-2 rounded-lg text-sm font-medium transition-[transform,background-color,color,opacity] select-none active:scale-97 disabled:pointer-events-none disabled:opacity-50 pointer-coarse:size-11 motion-reduce:transition-none [&_svg]:size-4 [-webkit-touch-callout:none]",
        focus,
        stage === "listening" || stage === "paused" ? "bg-primary text-primary-foreground shadow-xs hover:opacity-90" : "text-muted-foreground hover:bg-muted hover:text-foreground",
        withLabel && "w-auto px-3.5 pointer-coarse:w-auto",
        className
      )}
      {...props}
    >
      {stage === "starting" || busy ? (
        <LoaderCircle aria-hidden className="animate-spin" />
      ) : stage === "listening" ? (
        <Square aria-hidden className="scale-80 fill-current" />
      ) : stage === "paused" ? (
        <Check aria-hidden className="stroke-[2.25]" />
      ) : (
        <Mic aria-hidden className="stroke-[1.75]" />
      )}
      {withLabel && <span>{{ idle: "Start talking", starting: "Starting", listening: held ? "Release when done" : "Done", finishing: "Last words", paused: "Done", review: "Keep talking", sending: "Sending" }[stage]}</span>}
    </button>
  )
}

function PauseButton({ voice }: { voice: VoiceController }) {
  const { stage } = voice
  if (voice.held) return null
  if (stage === "paused")
    return (
      <button type="button" key="pause" onClick={() => void voice.start()} className={cn(quiet, "text-foreground")}>
        <Mic aria-hidden />
        {voice.problem && voice.problem !== "silence" ? "Try again" : "Keep talking"}
      </button>
    )
  if (stage === "listening" || stage === "finishing")
    return (
      <button type="button" key="pause" aria-disabled={stage === "finishing" || undefined} onClick={voice.pause} className={quiet}>
        <Pause aria-hidden />
        <span className="@max-md:sr-only">Pause</span>
      </button>
    )
  return null
}

const onEscape = (voice: VoiceController) => (event: React.KeyboardEvent) => {
  if (event.key !== "Escape" || !["starting", "listening", "finishing", "paused"].includes(voice.stage)) return
  event.preventDefault()
  event.stopPropagation()
  voice.cancel()
}

export type VoicePanelProps = Omit<React.ComponentProps<"div">, "children"> & {
  voice: VoiceController
  /** The button for text that needed a look first. */
  useLabel?: string
}

/** The words and the sound, to put above the text of a prompt box. Show it while `voice.open` is true. */
export function VoicePanel({ voice, useLabel = "Use text", className, ...props }: VoicePanelProps) {
  const root = React.useRef<HTMLDivElement>(null)
  const field = React.useRef<HTMLTextAreaElement>(null)
  const { mark, setPicked } = useDoubt(voice)
  useFocusText(voice, root, field)
  const { stage } = voice

  return (
    <div ref={root} data-slot="voice-panel" data-stage={stage} onKeyDown={onEscape(voice)} className={cn("relative @container text-card-foreground", className)} {...props}>
      {stage !== "idle" && <Words voice={voice} picked={mark?.id} onPick={setPicked} large={false} label="What you said" placeholder="Say it or type it" field={field} />}
      {mark && <Doubt voice={voice} mark={mark} onPick={setPicked} field={field} className="mx-2 mt-1.5" />}
      {stage !== "idle" && <Message voice={voice} className="px-3.5 pt-2" />}
      <div className="flex min-h-9 items-center gap-1 pt-1.5 pr-2 pl-3.5">
        {stage === "idle" ? (
          <div className="mr-auto min-w-0">
            <Message voice={voice} />
            <BringBack voice={voice} className="-ml-2" />
          </div>
        ) : (
          <>
            <MicrophoneLabel voice={voice} />
            {stage === "review" || stage === "sending" ? <span className="flex-1" /> : <VoiceLevel voice={voice} className="mx-2 h-6 flex-1" />}
          </>
        )}
        <PauseButton voice={voice} />
        {stage !== "sending" && (
          <button type="button" aria-label={stage === "idle" ? "Close" : "Throw away"} title={stage === "idle" ? "Close" : "Throw away"} onClick={voice.cancel} className={quiet}>
            <X aria-hidden />
          </button>
        )}
        {stage === "review" && (
          <button type="button" disabled={!voice.draft.text.trim()} onClick={() => void voice.done()} className={cn(solid, "h-8 px-3 text-[0.8125rem]")}>
            {useLabel}
          </button>
        )}
      </div>
      <Announcer voice={voice} />
    </div>
  )
}

/** Brings back text that was just thrown away. Shows nothing otherwise. */
function BringBack({ voice, className }: { voice: VoiceController; className?: string }) {
  if (!voice.discarded || voice.stage !== "idle") return null
  const count = countWords(voice.discarded.text)
  return (
    <button type="button" onClick={voice.bringBack} className={cn(quiet, className)}>
      <Undo2 aria-hidden />
      Bring back {count} {count === 1 ? "word" : "words"}
    </button>
  )
}

export type VoiceInputProps = Omit<React.ComponentProps<"section">, "children" | "title"> &
  Omit<UseVoiceInputOptions, "onDone" | "review" | "before"> & {
    /** What to talk about, such as "What should the agent do?" */
    title?: string
    /** Gets the text once the person has read it and sends it. Return a promise to show progress. If it rejects, the text stays. */
    onSend: UseVoiceInputOptions["onDone"]
    sendLabel?: string
    /** Where your speech recognition runs, such as "The sound goes to our servers in Frankfurt." */
    soundNote?: React.ReactNode
  }

/** Talking to your app, large and on its own. For a small button in a prompt box, use the parts above. */
export function VoiceInput({
  title = "Say it",
  onSend,
  sendLabel = "Send",
  soundNote,
  recognize,
  openMicrophone,
  unsureBelow,
  pauseAfter,
  waitAtEnd,
  holdKey,
  className,
  ...props
}: VoiceInputProps) {
  const headingId = React.useId()
  const root = React.useRef<HTMLElement>(null)
  const field = React.useRef<HTMLTextAreaElement>(null)
  const voice = useVoiceInput({ recognize, onDone: onSend, openMicrophone, unsureBelow, pauseAfter, waitAtEnd, holdKey, review: "always" })
  const { mark, setPicked } = useDoubt(voice)
  useFocusText(voice, root, field)
  const { stage, problem } = voice
  const idle = stage === "idle"

  // The buttons change with every step. Focus moves to the main one instead of getting lost.
  const inside = React.useRef(false)
  React.useLayoutEffect(() => {
    if (inside.current && document.activeElement === document.body) root.current?.querySelector<HTMLElement>("[data-slot=voice-button]")?.focus({ preventScroll: true })
  }, [stage])

  return (
    <section
      ref={root}
      aria-labelledby={headingId}
      data-slot="voice-input"
      data-stage={stage}
      onFocus={() => (inside.current = true)}
      onBlur={(event) => {
        if (event.relatedTarget) inside.current = false
      }}
      onKeyDown={onEscape(voice)}
      className={cn(
        "relative @container rounded-2xl border bg-card text-sm text-card-foreground shadow-xs transition-[border-color,box-shadow] duration-300 motion-reduce:transition-none",
        voice.microphone !== "off" && "border-foreground/45 shadow-lift",
        className
      )}
      {...props}
    >
      <header className="flex min-h-13 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-3">
        <h2 id={headingId} className="font-medium">
          {title}
        </h2>
        <MicrophoneLabel voice={voice} />
      </header>

      {idle ? (
        <div className="px-5 pb-1">
          {!problem && (
            <p className="text-xl/8 tracking-tight text-pretty text-muted-foreground">
              <span className="pointer-coarse:hidden">Click to start, or hold {holdKey ? `${keyName(holdKey)} or the button` : "the button"} while you talk.</span>
              <span className="hidden pointer-coarse:inline">Tap to start, or hold the button while you talk.</span>
            </p>
          )}
          <Message voice={voice} />
        </div>
      ) : (
        <>
          <Words voice={voice} picked={mark?.id} onPick={setPicked} large label="What you said" placeholder="Type it here" field={field} />
          {mark && <Doubt voice={voice} mark={mark} onPick={setPicked} field={field} className="mx-3 mt-2" />}
          <Message voice={voice} className="px-5 pt-2" />
        </>
      )}

      {!idle && stage !== "review" && stage !== "sending" && <VoiceLevel voice={voice} className="mx-5 mt-3 h-11" />}

      <div className={cn("flex flex-wrap items-center gap-2 px-3 pt-3 pb-3", idle && "pl-5")}>
        {!idle && stage !== "sending" && (
          <button type="button" onClick={voice.cancel} className={cn(quiet, "mr-auto")}>
            <X aria-hidden />
            <span className="@max-md:sr-only">Throw away</span>
          </button>
        )}
        <PauseButton voice={voice} />
        {/* Stays the same button all along, so a finger or a key can hold it from start to end. */}
        <VoiceButton voice={voice} withLabel className={cn(idle && "bg-primary text-primary-foreground shadow-xs hover:bg-primary hover:text-primary-foreground hover:opacity-90", stage === "sending" && "ml-auto")} />
        {idle && (
          <>
            <button type="button" onClick={voice.type} className={quiet}>
              Type instead
            </button>
            <BringBack voice={voice} />
            {soundNote && <p className="ml-auto text-xs text-muted-foreground">{soundNote}</p>}
          </>
        )}
        {stage === "review" && (
          <button type="button" disabled={!voice.draft.text.trim()} onClick={() => void voice.done()} className={solid}>
            <ArrowUp aria-hidden />
            {sendLabel}
          </button>
        )}
      </div>
      <Announcer voice={voice} />
    </section>
  )
}
