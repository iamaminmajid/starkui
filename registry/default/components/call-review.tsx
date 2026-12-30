"use client"

import * as React from "react"
import { AudioLines, Check, ChevronFirst, ChevronLast, CircleHelp, Handshake, Pause, Play, RotateCcw, Unlink, VolumeX, type LucideIcon } from "lucide-react"

import {
  advance,
  barsOf,
  formatClock,
  formatLength,
  gapAt,
  lineAt,
  pointsToCheck,
  readCall,
  spread,
  textOf,
  wordAt,
  type Call,
  type CallGap,
  type CallLevels,
  type CallLine,
  type CallNote,
  type CallPoint,
  type CallSpeaker,
  type HeardLine,
} from "@/registry/default/lib/call-review"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
const control = cn(
  "inline-flex h-9 min-w-9 shrink-0 items-center justify-center rounded-lg px-2 text-[0.8125rem] font-medium text-muted-foreground transition-[transform,background-color,color] hover:bg-muted hover:text-foreground active:scale-97 disabled:pointer-events-none disabled:opacity-40 motion-reduce:transition-none [&_svg]:size-4 [&_svg]:stroke-[1.75]",
  focus
)
const small = cn(
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-[0.8125rem] font-medium transition-[transform,background-color] hover:bg-muted active:scale-97 motion-reduce:transition-none",
  focus
)
const stripes = "bg-[repeating-linear-gradient(135deg,currentColor_0_2px,transparent_2px_5px)]"

const speeds = [1, 1.5, 2]
/** One bar of the waveform and the space after it, in pixels. */
const barStep = 4
/** Height of one voice in the waveform. */
const lane = 44
const pinSize = 26

const icons: Record<CallPoint["kind"], LucideIcon> = { promise: Handshake, mismatch: Unlink, overlap: AudioLines, words: CircleHelp, gap: VolumeX }

const isCalm = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false

function useWidth(ref: React.RefObject<HTMLElement | null>) {
  const [width, setWidth] = React.useState(640)
  React.useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const update = () => element.clientWidth > 0 && setWidth(element.clientWidth)
    update()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(update)
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])
  return width
}

/** Both voices as one drawing: the agent goes up from the middle, the person goes down. */
const Wave = React.memo(function Wave({ call, levels, width }: { call: Call; levels?: CallLevels; width: number }) {
  const path = React.useMemo(() => {
    if (!levels) return ""
    const count = Math.max(1, Math.floor(width / barStep))
    const bars = barsOf(call, levels, count)
    const draw = (list: number[], direction: 1 | -1) =>
      list
        .map((level, index) => {
          const x = ((index + 0.5) / count) * width
          return level > 0.05 ? `M${x.toFixed(1)} ${lane + direction * 2.5}v${(direction * Math.max(0.5, level * (lane - 5))).toFixed(1)}` : ""
        })
        .join("")
    return draw(bars.agent, -1) + draw(bars.person, 1)
  }, [call, levels, width])

  return (
    <svg width={width} height={lane * 2} className="absolute inset-0 stroke-current" fill="none">
      {levels ? (
        <path data-slot="call-review-wave" d={path} strokeWidth="2" strokeLinecap="round" />
      ) : (
        // Without real levels these are plain blocks. A made-up waveform would look like a recording.
        call.lines.map(
          (line) =>
            !line.logged && (
              <rect
                key={line.id}
                data-slot="call-review-turn"
                x={(line.from / call.duration) * width}
                y={line.speaker === "agent" ? lane - 19 : lane + 3}
                width={Math.max(2, ((line.to - line.from) / call.duration) * width - 1)}
                height={16}
                rx={4}
                className="fill-current stroke-none"
              />
            )
        )
      )}
    </svg>
  )
})

type Marks = { quotes: { from: number; to: number; done: boolean }[]; over?: "open" | "done"; wordsDone: boolean }

type LineProps = {
  line: HeardLine
  name: string
  active: boolean
  word: number
  marks?: Marks
  onSeek: (time: number) => void
}

const Line = React.memo(function Line({ line, name, active, word: current, marks, onSeek }: LineProps) {
  return (
    <li
      data-slot="call-review-line"
      data-line={line.id}
      data-active={active || undefined}
      data-overlap={marks?.over}
      className="group/line relative grid grid-cols-[2.75rem_minmax(0,1fr)] gap-x-2 rounded-lg py-1.5 pr-3 pl-1.5 transition-colors duration-300 data-active:bg-foreground/6 motion-reduce:transition-none @lg:grid-cols-[2.75rem_6.5rem_minmax(0,1fr)]"
    >
      {marks?.over && (
        <span aria-hidden className={cn("absolute inset-y-0 left-0 w-0.5 group-has-[+_[data-overlap]]/line:-bottom-1", marks.over === "open" ? "bg-attention" : "bg-muted-foreground/40")} />
      )}
      <button
        type="button"
        aria-label={`Go to ${formatClock(line.from)}, ${name}`}
        onClick={() => onSeek(line.from)}
        className={cn("h-5 self-start rounded px-1 text-left text-xs/5 text-muted-foreground tabular-nums hover:text-foreground", focus)}
      >
        {formatClock(line.from)}
      </button>
      <span className={cn("truncate text-[0.8125rem]/5 max-w-40 transition-colors", line.speaker === "agent" ? "font-medium" : "text-muted-foreground")}>
        {name}
        {line.logged && <span className="font-normal text-attention @lg:block">{" "}Log only</span>}
      </span>
      <p
        className="cursor-pointer text-sm/5.5 text-pretty @max-lg:col-start-2"
        // A shortcut for the mouse. The button with the time does the same for the keyboard.
        onClick={(event) => {
          if (window.getSelection()?.toString()) return
          const at = (event.target as HTMLElement).closest<HTMLElement>("[data-at]")?.dataset.at
          onSeek(at === undefined ? line.from : Number(at))
        }}
      >
        {line.words.map((word, index) => {
          const quote = marks?.quotes.find((item) => index >= item.from && index <= item.to)
          const doubt = marks?.wordsDone ? "border-muted-foreground/60" : "border-attention text-attention"
          return (
            <React.Fragment key={index}>
              <span
                data-at={word.from}
                data-state={word.state}
                data-current={index === current || undefined}
                className={cn(
                  "rounded-[3px] data-current:bg-foreground data-current:text-background",
                  quote && "underline decoration-2 underline-offset-4",
                  quote && (quote.done ? "decoration-muted-foreground/40" : "decoration-attention"),
                  word.state === "unclear" && cn("border-b-2 border-dotted data-current:border-transparent", doubt),
                  word.state === "unheard" && cn("relative inline-block overflow-hidden px-1.5 text-xs/4.5 align-middle", doubt)
                )}
              >
                {word.state === "unheard" ? (
                  <>
                    <span aria-hidden className={cn(stripes, "absolute inset-0 opacity-20")} />
                    can’t hear{word.from !== undefined && word.to !== undefined && ` ${formatLength(word.to - word.from)}`}
                  </>
                ) : word.could.length > 0 ? (
                  `${word.could.join(" or ")}?`
                ) : (
                  `${word.text}${word.state === "unclear" ? "?" : ""}`
                )}
              </span>
              {index < line.words.length - 1 && (quote && index < quote.to ? <span className={cn("underline decoration-2 underline-offset-4", quote.done ? "decoration-muted-foreground/40" : "decoration-attention")}> </span> : " ")}
            </React.Fragment>
          )
        })}
      </p>
    </li>
  )
})

type Side = { label: string; text: React.ReactNode; note?: string; open?: boolean }

/** The two things to compare at a moment. */
function sidesOf(point: CallPoint, names: Record<CallSpeaker, string>): Side[] {
  const [line, second] = point.lines
  const part = line && textOf(point.words ? line.words.slice(point.words[0], point.words[1] + 1) : line.words)
  switch (point.kind) {
    case "promise":
    case "mismatch":
      return [
        { label: line ? `${names[line.speaker]} said` : "Marked as said", text: `“${part ?? point.reason ?? "Unknown"}”` },
        point.record
          ? { label: "The records say", text: point.record, note: point.source }
          : { label: "The records", text: <><span className="font-medium text-attention">Not checked:</span> nobody compared this with them.</>, open: true },
      ]
    case "overlap":
      return [
        { label: `${names.person} was saying`, text: `“${part}”` },
        { label: `${names.agent} said at the same time`, text: `“${textOf(second!.words)}”` },
      ]
    case "words": {
      const options = line!.words.filter((word) => word.state === "unclear")
      const lost = line!.words.filter((word) => word.state === "unheard").length
      return [
        { label: `${names[line!.speaker]} said`, text: `“${textOf(line!.words)}”` },
        {
          label: "What it could be",
          text: [
            ...options.map((word) => (word.could.length > 0 ? word.could.map((item) => `“${item}”`).join(" or ") : `Maybe “${word.text}”`)),
            ...(lost > 0 ? ["The speech recognition couldn’t make it out."] : []),
          ].join(". "),
          open: true,
        },
      ]
    }
    case "gap":
      return [
        { label: "Why", text: point.reason ?? "Nobody recorded why.", open: !point.reason },
        point.lines.length > 0
          ? { label: "What the transcript says", text: point.lines.map((item) => `${names[item.speaker]}: “${textOf(item.words)}”`).join(" "), note: "The recording can’t confirm it.", open: true }
          : { label: "What was said", text: "Nothing is known about this time.", open: true },
      ]
  }
}

function labelOf(point: CallPoint, names: Record<CallSpeaker, string>) {
  switch (point.kind) {
    case "promise":
      return "A promise"
    case "mismatch":
      return "Doesn’t match the records"
    case "overlap":
      return `Talked over ${names.person} for ${formatLength(point.until - point.at)}`
    case "words":
      return point.lines[0]!.words.some((word) => word.state === "unclear") ? "Unclear words" : "Words it couldn’t hear"
    case "gap":
      return `No audio for ${formatLength(point.until - point.at)}`
  }
}

export type CallReviewProps = Omit<React.ComponentProps<"section">, "children" | "title"> & {
  /** What the call was about, such as "Leaking dishwasher". */
  title: string
  /** Name of the voice agent. */
  agent?: string
  /** Name of the person on the phone. */
  person?: string
  /** Who called. "incoming" means the person did. */
  direction?: "incoming" | "outgoing"
  /** Address of the recording. Without it, a clock moves through the transcript and says so. */
  src?: string
  lines: CallLine[]
  /** What the agent promised, and what doesn't match your records. */
  notes?: CallNote[]
  /** Times without audio. */
  gaps?: CallGap[]
  /** How loud it was, from 0 to 1. Without it, the voices are drawn as plain blocks. */
  levels?: CallLevels
  /** Length in seconds. Defaults to the length of the audio, or the end of the last line. */
  duration?: number
  /** Words with less confidence than this count as unclear. */
  unclearBelow?: number
  /** The id of a line or a note to open at. */
  openAt?: string
  /** Ids of the moments a person has checked. */
  checked?: string[]
  /** Leave it out to only show what needs checking. */
  onCheckedChange?: (checked: string[]) => void
}

/** Plays back a call of a voice agent, with the transcript and the moments worth checking. */
export function CallReview({
  title,
  agent = "Agent",
  person = "Caller",
  direction,
  src,
  lines,
  notes,
  gaps,
  levels,
  duration: givenDuration,
  unclearBelow,
  openAt,
  checked = [],
  onCheckedChange,
  className,
  ...props
}: CallReviewProps) {
  const headingId = React.useId()
  const root = React.useRef<HTMLElement>(null)
  const track = React.useRef<HTMLDivElement>(null)
  const transcript = React.useRef<HTMLDivElement>(null)
  const audio = React.useRef<HTMLAudioElement>(null)
  const width = useWidth(track)

  const [sound, setSound] = React.useState<{ src?: string; length?: number; failed?: boolean }>({ src })
  if (sound.src !== src) setSound({ src })
  const audible = src !== undefined && !sound.failed

  const call = React.useMemo(
    () => readCall({ lines, notes, gaps, duration: givenDuration, audioLength: sound.length, unclearBelow }),
    [lines, notes, gaps, givenDuration, sound.length, unclearBelow]
  )
  const points = React.useMemo(() => pointsToCheck(call), [call])
  const { duration } = call
  const names = React.useMemo(() => ({ agent, person }), [agent, person])

  const startOf = (id: string | undefined) => points.find((point) => point.id === id)?.start ?? call.lines.find((line) => line.id === id)?.from ?? 0
  const [storedTime, setStoredTime] = React.useState(() => startOf(openAt))
  // The clock and the audio both write here. The state above only draws it.
  const position = React.useRef(storedTime)
  const stopAt = React.useRef<number | null>(null)
  const [playing, setPlaying] = React.useState(false)
  const [held, setHeld] = React.useState(false)
  const [speed, setSpeed] = React.useState(1)
  const [picked, setPicked] = React.useState<string | undefined>(openAt)
  const [following, setFollowing] = React.useState(true)

  const time = Math.min(storedTime, duration)
  const ended = time >= duration
  const running = playing && !held && !ended

  const go = React.useCallback(
    (to: number) => {
      const next = Math.min(duration, Math.max(0, to))
      stopAt.current = null
      position.current = next
      setStoredTime(next)
      setFollowing(true)
      if (audio.current && !gapAt(call, next)) audio.current.currentTime = next
    },
    [call, duration]
  )

  const opened = React.useRef(openAt)
  React.useEffect(() => {
    if (opened.current === openAt) return
    opened.current = openAt
    if (openAt === undefined) return
    setPlaying(false)
    setPicked(openAt)
    go(startOf(openAt))
  })

  React.useEffect(() => {
    // Dragging back from the end shouldn't start it again.
    if (ended) setPlaying(false)
  }, [ended])

  const readLength = () => {
    const length = audio.current?.duration
    if (length !== undefined && Number.isFinite(length) && length > 0) setSound((before) => (before.length === length ? before : { ...before, length }))
  }
  React.useEffect(() => {
    // The file can be ready, or broken, before React listens to it.
    if (audio.current?.error) setSound((before) => ({ ...before, failed: true }))
    else readLength()
  }, [src])

  React.useEffect(() => {
    if (!running) return
    const player = audible ? audio.current : null
    if (player) player.playbackRate = speed
    let started = false
    let last = performance.now()
    let request = requestAnimationFrame(function tick(now) {
      // After a hiccup it goes on from where it was, instead of jumping ahead.
      const passed = Math.min(Math.max(0, now - last) / 1000, 0.25)
      last = now
      // Stops when it gets hidden, such as behind another tab of your app.
      if (root.current?.checkVisibility?.() === false) return setPlaying(false)
      let next = position.current
      if (!player || gapAt(call, next)) {
        // Nothing to hear here, so a clock carries on.
        if (started) player?.pause()
        started = false
        next = advance(call, next, passed, speed)
      } else if (player.ended && started) {
        next = duration
      } else if (!player.paused) {
        next = player.currentTime
      } else if (started) {
        // Someone paused it from outside, such as with a key on the keyboard, or the browser didn't allow it.
        return setPlaying(false)
      } else {
        started = true
        if (Math.abs(player.currentTime - next) > 0.05) player.currentTime = next
        player.play()?.catch((error: unknown) => {
          if (error instanceof DOMException && error.name === "NotSupportedError") setSound((before) => ({ ...before, failed: true }))
        })
      }
      let done = false
      if (stopAt.current !== null && next >= stopAt.current) {
        next = stopAt.current
        stopAt.current = null
        done = true
      }
      position.current = next
      setStoredTime(next)
      if (done) return setPlaying(false)
      request = requestAnimationFrame(tick)
    })
    return () => {
      cancelAnimationFrame(request)
      player?.pause()
    }
  }, [running, speed, call, duration, audible])

  const gap = gapAt(call, time)
  const line = lineAt(call, time)
  const speaking = (speaker: CallSpeaker) => !gap && call.lines.some((item) => item.speaker === speaker && !item.logged && item.from <= time && time < item.to)

  React.useEffect(() => {
    const box = transcript.current
    const row = line && box?.querySelector<HTMLElement>(`[data-line="${CSS.escape(line.id)}"]`)
    // Only scrolls the transcript, never the page around it.
    if (box && row && following) box.scrollTo?.({ top: row.offsetTop - box.clientHeight / 3, behavior: isCalm() ? "instant" : "smooth" })
  }, [line, following])

  const isDone = (point: CallPoint) => checked.includes(point.id)
  const open = points.filter((point) => !checked.includes(point.id))
  // It stays until the next moment starts, so there is time to read it. The first one is there from the beginning.
  const reached = points.findLast((point) => point.start <= time)
  const chosen = points.find((point) => point.id === picked)
  const current = chosen && chosen.start <= time && (time < chosen.until || !reached || reached.at <= chosen.at) ? chosen : (reached ?? points[0])
  const next = open.find((point) => points.indexOf(point) > (current ? points.indexOf(current) : -1)) ?? open.find((point) => point !== current)
  const missing = call.gaps.reduce((sum, item) => sum + item.to - item.from, 0)

  const show = (point: CallPoint) => {
    setPicked(point.id)
    go(point.start)
  }
  const toggle = () => {
    stopAt.current = null
    if (ended) go(0)
    setPlaying(ended || !playing)
  }

  const stops = [...new Set([0, ...call.lines.map((item) => item.from), ...call.gaps.map((item) => item.from)])].sort((a, b) => a - b)
  // While it plays, going back has to get past the line that just started.
  const earlier = stops.findLast((at) => at < time - (running ? 0.8 : 0.001))
  const later = stops.find((at) => at > time + 0.001)

  const doneKey = checked.join("\n")
  const marks = React.useMemo(() => {
    const done = doneKey.split("\n")
    const all = new Map<string, Marks>()
    const of = (id: string) => all.get(id) ?? all.set(id, { quotes: [], wordsDone: false }).get(id)!
    for (const point of points) {
      const settled = done.includes(point.id)
      const [first] = point.lines
      if (!first) continue
      if (point.kind === "words") of(first.id).wordsDone = settled
      if (point.kind === "overlap") for (const item of point.lines) if (of(item.id).over !== "open") of(item.id).over = settled ? "done" : "open"
      if (point.kind === "promise" || point.kind === "mismatch") {
        const [from, to] = point.words ?? [0, first.words.length - 1]
        of(first.id).quotes.push({ from, to, done: settled })
      }
    }
    return all
  }, [points, doneKey])

  const rows = React.useMemo(
    () => [...call.lines.map((item) => ({ at: item.from, line: item, gap: undefined })), ...call.gaps.map((item) => ({ at: item.from, line: undefined, gap: item }))].sort((a, b) => a.at - b.at),
    [call]
  )
  const pins = spread(points.map((point) => (point.at / duration) * width), width, pinSize + 2)
  const percent = (at: number) => `${(at / duration) * 100}%`
  const nameAt = (at: number) => {
    if (gapAt(call, at)) return "No audio"
    const there = call.lines.filter((item) => item.from <= at && at < item.to)
    return there.length > 0 ? there.map((item) => names[item.speaker]).join(" and ") : "Nobody is talking"
  }

  return (
    <section
      ref={root}
      aria-labelledby={headingId}
      data-slot="call-review"
      data-playing={running || undefined}
      className={cn("@container relative rounded-2xl border bg-card text-sm text-card-foreground shadow-xs", className)}
      {...props}
    >
      {src !== undefined && (
        <audio
          key={src}
          ref={audio}
          src={src}
          preload="metadata"
          onLoadedMetadata={readLength}
          onDurationChange={readLength}
          onError={() => setSound((before) => ({ ...before, failed: true }))}
        />
      )}
      <header className="flex flex-wrap items-baseline gap-x-4 px-4.5 pt-3.5 pb-3 tabular-nums">
        <h3 id={headingId} className="min-w-0 flex-1 basis-56 text-base/6 font-semibold tracking-tight">
          {title}
        </h3>
        <p className="text-[0.8125rem]/5 text-muted-foreground">
          {direction === "incoming" ? `${person} called, ` : direction === "outgoing" ? `${agent} called ${person}, ` : ""}
          {formatLength(duration)}
          {missing > 0 && <span className="text-attention">, {formatLength(missing)} without audio</span>}
        </p>
        {!audible && (
          <p data-slot="call-review-silent" className={cn("mt-1 w-full text-[0.8125rem]/5 text-pretty", flagged)}>
            {src === undefined ? "There is no sound here." : "The audio could not be loaded."} A clock moves through the transcript, so you can’t check the words by ear.
          </p>
        )}
      </header>

      <div className="border-t px-4.5 pt-3">
        <div className="relative" style={{ height: points.length > 0 ? pinSize + 12 : 0 }} role="group" aria-label="Moments to check">
          <svg aria-hidden width={width} height={pinSize + 12} className="pointer-events-none absolute inset-0 overflow-visible" fill="none">
            {points.map((point, index) => (
              <path
                key={point.id}
                d={`M${pins[index]} ${pinSize - 2}V${pinSize + 2}L${(point.at / duration) * width} ${pinSize + 9}V${pinSize + 12}`}
                className={isDone(point) ? "stroke-muted-foreground/40" : "stroke-attention"}
              />
            ))}
          </svg>
          {points.map((point, index) => {
            const Icon = isDone(point) ? Check : icons[point.kind]
            const label = `${labelOf(point, names)}, ${formatClock(point.at)}${isDone(point) ? ", checked" : ""}`
            return (
              <button
                key={point.id}
                type="button"
                title={label}
                aria-label={label}
                aria-current={current === point || undefined}
                onClick={() => show(point)}
                className={cn(
                  "absolute top-0 flex -translate-x-1/2 items-center justify-center rounded-full border bg-card transition-[transform,background-color,color] duration-200 hover:z-10 hover:scale-110 aria-current:z-10 motion-reduce:transition-none",
                  focus,
                  isDone(point)
                    ? "text-success aria-current:border-foreground/60"
                    : "border-attention/50 text-attention aria-current:border-attention aria-current:bg-attention aria-current:text-attention-foreground"
                )}
                style={{ left: pins[index], width: pinSize, height: pinSize }}
              >
                <Icon aria-hidden className="size-3.5 stroke-2" />
              </button>
            )
          })}
        </div>

        <div ref={track} className="relative" style={{ height: lane * 2 }}>
          <input
            type="range"
            aria-label="Position in the call"
            aria-valuetext={`${formatClock(time)} of ${formatClock(duration)}, ${nameAt(time)}`}
            min={0}
            max={duration}
            step="any"
            value={time}
            onChange={(event) => go(Number(event.target.value))}
            onPointerDown={() => setHeld(true)}
            onPointerUp={() => setHeld(false)}
            onPointerCancel={() => setHeld(false)}
            onBlur={() => setHeld(false)}
            onKeyDown={(event) => {
              const to: Record<string, number | undefined> = {
                ArrowLeft: time - 1,
                ArrowDown: time - 1,
                ArrowRight: time + 1,
                ArrowUp: time + 1,
                PageDown: earlier ?? 0,
                PageUp: later ?? duration,
              }
              if (event.key === " ") toggle()
              else if (to[event.key] !== undefined) go(to[event.key]!)
              else return
              event.preventDefault()
            }}
            // Wider by half a handle on both sides, so the handle's middle matches the line that is drawn below.
            className="peer absolute inset-y-0 -left-2 z-10 h-full w-[calc(100%+1rem)] cursor-pointer touch-pan-y appearance-none opacity-0 [&::-moz-range-thumb]:size-4 [&::-moz-range-thumb]:border-0 [&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none"
          />
          <div aria-hidden className="absolute inset-0">
            <div className="absolute inset-x-0 top-1/2 h-px bg-border" />
            {points.map((point) => {
              if (point.kind === "gap") return null
              // An overlap covers both voices. Everything else belongs to the one who said it.
              const speaker = point.kind === "overlap" ? undefined : point.lines[0]?.speaker
              return (
                <span
                  key={point.id}
                  className={cn(
                    "absolute min-w-1 rounded-sm transition-colors",
                    isDone(point) ? "bg-muted" : "bg-attention/12",
                    current === point && (isDone(point) ? "bg-foreground/10" : "bg-attention/25"),
                    speaker === "agent" ? "top-0 bottom-1/2" : speaker === "person" ? "top-1/2 bottom-0" : "inset-y-0"
                  )}
                  style={{ left: percent(point.at), width: percent(point.until - point.at) }}
                />
              )
            })}
            <div className="absolute inset-0 text-foreground/30">
              <Wave call={call} levels={levels} width={width} />
            </div>
            {/* The same drawing again in full color, uncovered up to where it plays. */}
            <div className="absolute inset-0 text-foreground" style={{ clipPath: `inset(0 ${100 - (time / duration) * 100}% 0 0)` }}>
              <Wave call={call} levels={levels} width={width} />
            </div>
            {call.gaps.map((item) => (
              <span
                key={item.from}
                data-slot="call-review-gap"
                className="absolute inset-y-0 overflow-hidden rounded-sm bg-card"
                style={{ left: percent(item.from), width: percent(item.to - item.from) }}
              >
                <span className={cn(stripes, "absolute inset-0 text-attention/35")} />
              </span>
            ))}
          </div>
          <span
            aria-hidden
            className="absolute -inset-y-0.5 w-0.5 -translate-x-1/2 rounded-full bg-foreground ring-2 ring-card peer-focus-visible:outline-2 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-ring"
            style={{ left: percent(time) }}
          />
        </div>
        <p aria-hidden className="mt-1.5 flex flex-wrap gap-x-4 text-xs/5 text-muted-foreground">
          {(["agent", "person"] as const).map((speaker) => (
            <span key={speaker} data-speaking={speaking(speaker) || undefined} className="group/voice inline-flex items-center gap-1.5 transition-colors data-speaking:text-foreground">
              <span className="flex h-3 w-1.5 flex-col">
                <span className={cn("h-1/2 w-full", speaker === "agent" ? "rounded-t-full bg-current" : "border-t border-current")} />
                <span className={cn("h-1/2 w-full", speaker === "person" ? "rounded-b-full bg-current" : "border-t border-current")} />
              </span>
              {names[speaker]}
              <span className="sr-only">{speaker === "agent" ? "above" : "below"}</span>
            </span>
          ))}
        </p>
      </div>

      <div className="flex items-center gap-1 px-3 pt-1.5 pb-3">
        <button
          type="button"
          aria-label={running || (playing && held) ? "Pause" : ended ? "Play again" : "Play"}
          onClick={toggle}
          className={cn(control, "mr-1 ml-1.5 bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground hover:opacity-90 [&_svg]:fill-current")}
        >
          {playing && !ended ? <Pause /> : ended ? <RotateCcw className="fill-none!" /> : <Play />}
        </button>
        <button type="button" aria-label="Previous line" disabled={earlier === undefined} onClick={() => go(earlier ?? 0)} className={control}>
          <ChevronFirst />
        </button>
        <button type="button" aria-label={later === undefined ? "Go to the end" : "Next line"} disabled={ended} onClick={() => go(later ?? duration)} className={control}>
          <ChevronLast />
        </button>
        <span className="ml-1.5 text-[0.8125rem] whitespace-nowrap text-muted-foreground tabular-nums">
          <span className="font-medium text-foreground">{formatClock(time)}</span> / {formatClock(duration)}
        </span>
        <button
          type="button"
          aria-label={`Speed: ${speed} times`}
          onClick={() => setSpeed(speeds[(speeds.indexOf(speed) + 1) % speeds.length]!)}
          className={cn(control, "ml-auto tabular-nums")}
        >
          {speed}×
        </button>
      </div>

      {points.length > 0 && (
        <div data-slot="call-review-moment" className="border-t px-4.5 py-3.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <p className="min-w-0 flex-1 basis-52 font-medium text-pretty">
              {current && labelOf(current, names)}
              {current && <span className="ml-2 text-xs font-normal text-muted-foreground tabular-nums">{formatClock(current.at)}</span>}
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              {current && current.lines.length + (current.kind === "gap" ? 1 : 0) > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    show(current)
                    stopAt.current = Math.min(duration, current.until + 0.3)
                    setPlaying(true)
                  }}
                  className={cn(small, "bg-background shadow-xs")}
                >
                  <Play aria-hidden className="size-3 fill-current" />
                  Play this part
                </button>
              )}
              {current && onCheckedChange && (
                <button
                  type="button"
                  aria-pressed={isDone(current)}
                  onClick={() => onCheckedChange(isDone(current) ? checked.filter((id) => id !== current.id) : [...checked, current.id])}
                  className={cn(small, isDone(current) ? "border-transparent text-muted-foreground" : "bg-background shadow-xs")}
                >
                  {isDone(current) && <Check aria-hidden className="size-3.5 text-success" />}
                  {isDone(current) ? "Checked" : "Mark as checked"}
                </button>
              )}
            </div>
          </div>
          {current && (
            <div key={current.id} className="mt-2.5 grid min-h-17.5 animate-agent-in overflow-hidden rounded-xl border motion-reduce:animate-none @lg:grid-cols-2">
              {sidesOf(current, names).map((side, index) => (
                <div key={side.label} className={cn("px-3.5 py-2.5 text-[0.8125rem]/5 text-pretty", index === 0 ? "bg-muted" : "border-t @lg:border-t-0 @lg:border-l")}>
                  <p className={cn("text-xs/5", side.open && !isDone(current) ? "font-medium text-attention" : "text-muted-foreground")}>{side.label}</p>
                  <p className="break-words">{side.text}</p>
                  {side.note && <p className="text-xs/5 text-muted-foreground">{side.note}</p>}
                </div>
              ))}
            </div>
          )}
          {current?.doubts.map((doubt) => (
            <p key={doubt} className={cn("mt-2 text-[0.8125rem]/5", isDone(current) ? "text-muted-foreground" : flagged)}>
              {doubt}
            </p>
          ))}
          <div className="mt-2.5 flex min-h-8 flex-wrap items-center gap-x-3 text-[0.8125rem]/5">
            <span className={cn("font-medium tabular-nums", open.length > 0 ? "text-attention" : "text-muted-foreground")}>
              {open.length === 0 ? "You checked every marked moment" : `${open.length} ${open.length === 1 ? "moment" : "moments"} to check`}
            </span>
            {next && (
              <button type="button" onClick={() => show(next)} className={cn("ml-auto min-h-8 rounded-md px-1 text-right font-medium underline-offset-4 hover:underline", focus)}>
                Next: {labelOf(next, names)}
              </button>
            )}
          </div>
        </div>
      )}

      <div className="relative border-t">
        <div
          ref={transcript}
          role="region"
          aria-label="Transcript"
          tabIndex={0}
          onWheel={() => setFollowing(false)}
          onTouchMove={() => setFollowing(false)}
          onKeyDown={(event) => {
            if (event.target === event.currentTarget && /^(Arrow|Page|Home|End)/.test(event.key)) setFollowing(false)
          }}
          className="relative max-h-88 overflow-y-auto overscroll-contain rounded-b-2xl px-3 py-2.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          <ol className="grid gap-0.5">
            {rows.map((row) =>
              row.line ? (
                <Line
                  key={row.line.id}
                  line={row.line}
                  name={names[row.line.speaker]}
                  active={row.line.from <= time && time < row.line.to}
                  word={running || time > row.line.from ? wordAt(row.line, time) : -1}
                  marks={marks.get(row.line.id)}
                  onSeek={go}
                />
              ) : (
                <li key={`gap:${row.gap.from}`} className="relative my-1 overflow-hidden rounded-lg px-2.5 py-1.5 text-[0.8125rem]/5">
                  <span aria-hidden className={cn(stripes, "absolute inset-0 text-attention/12")} />
                  <span className="relative inline-block rounded bg-card px-1.5">
                    <span className="font-medium text-attention">No audio for {formatLength(row.gap.to - row.gap.from)}.</span>{" "}
                    <span className="text-muted-foreground">{row.gap.reason ?? "Nobody recorded why."}</span>
                  </span>
                </li>
              )
            )}
          </ol>
          {call.lines.length === 0 && <p className={cn("px-1.5 py-2", flagged)}>There is no transcript of this call.</p>}
          {call.lines.length > 0 && !call.rated && (
            <p className={cn("px-2.5 pt-2 pb-1 text-[0.8125rem]/5 text-pretty", flagged)}>The transcript doesn’t say which words were unclear, so some may be wrong without a mark.</p>
          )}
        </div>
        {!following && (
          <button type="button" onClick={() => setFollowing(true)} className={cn(small, "absolute bottom-3 left-1/2 -translate-x-1/2 bg-card shadow-lift")}>
            Back to {formatClock(time)}
          </button>
        )}
      </div>
      <div role="status" className="sr-only">
        {!running && !held && `${formatClock(time)}. ${nameAt(time)}. ${current ? labelOf(current, names) : ""}`}
      </div>
    </section>
  )
}
