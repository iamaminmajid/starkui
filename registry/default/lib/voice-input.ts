export type VoiceWord = {
  text: string
  /** How sure the speech recognition is, from 0 to 1. Leave it out if it doesn't say. */
  confidence?: number
  /** Other words it could have been. A word with any of these is marked. */
  could?: string[]
}

export type VoiceWords = {
  /** The same for every update of one phrase. Without it, each update replaces the phrase that isn't final yet. */
  id?: string
  words: string | VoiceWord[]
  /** True once these words won't change anymore. Send this once for each phrase. */
  final?: boolean
}

/** "lost": what is said now is missed. "waiting": your code keeps the sound and sends it once the connection is back. */
export type VoiceConnection = "on" | "lost" | "waiting"

/** One stretch of talking, from the microphone turning on until it turns off. */
export type VoiceSession = {
  /** The live sound. It stops by itself when the person pauses, cancels or finishes. */
  stream?: MediaStream
  /** False if it goes on after a pause. */
  fresh: boolean
  /** Aborted when this stretch is over and nothing more is wanted. Close your connection here. */
  signal: AbortSignal
  onWords: (words: VoiceWords) => void
  onConnection: (connection: VoiceConnection) => void
  /** It can't go on. Turns the microphone off and keeps the words. */
  onError: (reason?: "connection" | "service") => void
}

export type VoiceRecognition = {
  /** The microphone just turned off. Resolve once the last words have arrived. */
  finish?: () => void | Promise<unknown>
}

/** Your speech recognition. It gets the sound and gives back words. */
export type Recognize = (session: VoiceSession) => void | VoiceRecognition | Promise<void | VoiceRecognition>

export type VoiceMicrophone = {
  stream?: MediaStream
  /** How loud it is right now, from 0 to 1. Undefined if that can't be measured. */
  level: () => number | undefined
  stop: () => void
  /** Calls back if the microphone goes away, such as when it is unplugged. */
  onEnded?: (callback: () => void) => void
  /** True if this is not a real microphone. The label then says so. */
  scripted?: boolean
}

export type VoiceMark = {
  id: number
  from: number
  to: number
  /** "unsure": probably misheard. "cut": not worked out yet when it stopped. "gap": something was said here that nobody heard. */
  kind: "unsure" | "cut" | "gap"
  /** What it could be, with the word in the text first. */
  choices: string[]
}

/** The text so far, with the places worth a look. */
export type VoiceDraft = { text: string; marks: VoiceMark[]; next: number }

export type VoiceResult = {
  text: string
  /** The places nobody looked at, as they are in the text. */
  unchecked: string[]
}

export type VoiceStage = "idle" | "starting" | "listening" | "finishing" | "paused" | "review" | "sending"
export type VoiceNotice = "lost" | "waiting" | "muted" | "no-words" | "noise" | "quiet"
export type VoiceProblem =
  | "no-microphone"
  | "refused"
  | "busy"
  | "unsupported"
  | "unplugged"
  | "connection"
  | "service"
  | "silence"
  | "nothing"
  | "released"
  | "not-sent"

export type VoiceState = {
  stage: VoiceStage
  /** The label next to the words follows this and nothing else. */
  microphone: "off" | "on" | "scripted"
  /** True while it only listens as long as a key or button is held. */
  held: boolean
  draft: VoiceDraft
  /** Where the words that settled last begin. */
  settledFrom: number
  /** Words that are still being worked out. */
  pending: string
  /** How long the person has talked, without the pauses. */
  seconds: number
  /** Something to know while the microphone is on. */
  notice?: VoiceNotice
  /** Why it stopped. */
  problem?: VoiceProblem
  /** The text that was thrown away a moment ago. */
  discarded?: VoiceDraft
}

export type VoiceBar = { level: number; kind: "voice" | "room" | "missed" }

export type VoiceOptions = {
  /** Your speech recognition. This component never sends the sound anywhere itself. */
  recognize: Recognize
  /** Gets the text. Return a promise to show progress. If it rejects, the text stays. */
  onDone: (result: VoiceResult) => void | Promise<unknown>
  /** Text that is already there. New words go after it. */
  before?: string
  /** When to show the text before handing it over: always, or only if a word needs a look. */
  review?: "always" | "doubts"
  /** Words with less confidence than this are marked. */
  unsureBelow?: number
  /** Turns the microphone off after this many seconds without a voice. 0 keeps it on. */
  pauseAfter?: number
  /** How long to wait for the last words, in seconds. */
  waitAtEnd?: number
  /** Opens the microphone. Replace it to pick a device, or with a script for a demo. */
  openMicrophone?: (signal: AbortSignal) => Promise<VoiceMicrophone>
}

export const problemText: Record<VoiceProblem, string> = {
  "no-microphone": "No microphone found. Connect one and try again.",
  refused: "The microphone isn’t allowed here. Allow it for this page in your browser, then try again.",
  busy: "The microphone didn’t start. Another app may be using it.",
  unsupported: "This browser can’t use a microphone on this page.",
  unplugged: "The microphone was disconnected. It’s off now, and your words are still here.",
  connection: "The connection was lost. The microphone is off, and your words are still here.",
  service: "The speech recognition stopped working. The microphone is off.",
  silence: "Paused, because nobody was talking. The microphone is off.",
  nothing: "No words were heard. The microphone is off.",
  released: "The microphone is ready now. Hold to talk.",
  "not-sent": "This may not have been sent. Your text is still here.",
}

export const noticeText: Record<VoiceNotice, string> = {
  lost: "Connection lost. Wait a moment, what you say now isn’t heard.",
  waiting: "Connection lost. You can go on, the words will follow.",
  muted: "No sound is coming in. If you’re talking, check that the microphone isn’t muted.",
  "no-words": "There is sound, but no words come out of it. Try moving closer.",
  noise: "It’s loud around you, so more words may be wrong.",
  quiet: "It’s quiet. The microphone is still on.",
}

/** These need nothing from the person. */
export const isCalm = (about?: VoiceNotice | VoiceProblem) => about === "quiet" || about === "waiting" || about === "silence" || about === "released"

const noSpaces = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u
const letter = /[\p{L}\p{N}]/u

/** What goes between two pieces of text. */
export function between(left: string, right: string): string {
  const last = [...left.slice(-2)].at(-1)
  const first = [...right.slice(0, 2)][0]
  if (!last || !first || /\s/.test(last) || /[\s.,!?;:…%)\]}”、。，！？]/.test(first) || /[([{“¿¡]/.test(last)) return ""
  return noSpaces.test(last) && noSpaces.test(first) ? "" : " "
}

/** Splits "thirteenth," into the word and what is around it, so picking another word keeps the comma. */
function core(text: string): [string, string, string] {
  const match = /^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/su.exec(text)
  return match?.[2] ? [match[1]!, match[2], match[3]!] : ["", text, ""]
}

const wordsOf = (words: string | VoiceWord[]): VoiceWord[] =>
  (typeof words === "string" ? [{ text: words }] : words).map((word) => ({ ...word, text: word.text.trim() })).filter((word) => word.text)

export const plainText = (words: string | VoiceWord[]) => wordsOf(words).reduce((text, word) => text + between(text, word.text) + word.text, "")

export const startDraft = (text = ""): VoiceDraft => ({ text, marks: [], next: 1 })

/** Adds words at the end, and marks the ones that were probably misheard. */
export function addWords(draft: VoiceDraft, words: string | VoiceWord[], unsureBelow = 0.6): VoiceDraft {
  let { text, next } = draft
  const marks = [...draft.marks]
  for (const word of wordsOf(words)) {
    text += between(text, word.text)
    const [before, middle] = core(word.text)
    const others = (word.could ?? []).map((other) => core(other.trim())[1]).filter((other) => other && other !== middle)
    if (others.length > 0 || (word.confidence !== undefined && word.confidence < unsureBelow)) {
      const from = text.length + before.length
      marks.push({ id: next++, from, to: from + middle.length, kind: "unsure", choices: [...new Set([middle, ...others])] })
    }
    text += word.text
  }
  return { text, marks, next }
}

/** Adds something that needs a look as a whole. */
function addMarked(draft: VoiceDraft, added: string, kind: "cut" | "gap"): VoiceDraft {
  if (!added) return draft
  const from = draft.text.length + between(draft.text, added).length
  return {
    text: draft.text + between(draft.text, added) + added,
    marks: [...draft.marks, { id: draft.next, from, to: from + added.length, kind, choices: kind === "gap" ? [] : [added] }],
    next: draft.next + 1,
  }
}
/** Keeps words that weren't worked out yet when it stopped. */
export const addCut = (draft: VoiceDraft, text: string) => addMarked(draft, text, "cut")
/** Says in the text itself that something is missing. */
export const addGap = (draft: VoiceDraft) => addMarked(draft, "[…]", "gap")

/** Settles one mark with the word the person picked. An empty word takes the place out. */
export function pickWord(draft: VoiceDraft, id: number, word: string): VoiceDraft {
  const mark = draft.marks.find((item) => item.id === id)
  if (!mark) return draft
  const spare = !word && /\s/.test(draft.text[mark.from - 1] ?? "") ? 1 : 0
  const from = mark.from - spare
  const shift = word.length - (mark.to - from)
  return {
    ...draft,
    text: draft.text.slice(0, from) + word + draft.text.slice(mark.to),
    marks: draft.marks.filter((item) => item !== mark).map((item) => (item.from >= mark.to ? { ...item, from: item.from + shift, to: item.to + shift } : item)),
  }
}

/** The person typed. Marks move along, and a marked place that was changed is settled. */
export function editText(draft: VoiceDraft, text: string): VoiceDraft {
  const old = draft.text
  const most = Math.min(old.length, text.length)
  let start = 0
  while (start < most && old[start] === text[start]) start++
  let end = 0
  while (end < most - start && old[old.length - 1 - end] === text[text.length - 1 - end]) end++
  const added = text.slice(start, text.length - end)
  const shift = text.length - old.length
  const marks = draft.marks.flatMap((mark) => {
    if (mark.to < start || (mark.to === start && !letter.test(added[0] ?? " "))) return [mark]
    if (mark.from > old.length - end || (mark.from === old.length - end && !letter.test(added.at(-1) ?? " "))) return [{ ...mark, from: mark.from + shift, to: mark.to + shift }]
    return []
  })
  return { ...draft, text, marks }
}

export const countWords = (text: string) => {
  const trimmed = text.trim()
  if (!trimmed) return 0
  if (typeof Intl.Segmenter === "undefined") return trimmed.split(/\s+/).length
  return [...new Intl.Segmenter(undefined, { granularity: "word" }).segment(trimmed)].filter((part) => part.isWordLike).length
}

/** What the sound has been like. Follows the loudness of the room, so it can tell a voice from it. */
export type Ear = {
  time: number
  /** The quietest moment of each second, for the last few seconds. People pause between words, a loud room doesn't. */
  lows: number[]
  /** Seconds without any signal at all. */
  zero: number
  /** Seconds without a voice. */
  quiet: number
  /** Seconds of voice since the last words arrived. */
  voice: number
}
export const startEar = (): Ear => ({ time: 0, lows: [], zero: 0, quiet: 0, voice: 0 })

/** How loud the room is. In the first seconds the person may just be talking already. */
const roomOf = ({ time, lows }: Pick<Ear, "time" | "lows">) => Math.min(...lows, time < 3 ? 0.3 : 1)

/** Above this, the room itself is loud. */
const loudRoom = 0.45

export function hear(ear: Ear, level: number, passed: number): { ear: Ear; voice: boolean } {
  const time = ear.time + passed
  const isNew = ear.lows.length === 0 || Math.floor(time) > Math.floor(ear.time)
  const lows = isNew ? [...ear.lows.slice(-3), level] : [...ear.lows.slice(0, -1), Math.min(ear.lows.at(-1)!, level)]
  const floor = roomOf({ time, lows })
  const voice = level > floor + 0.12
  return {
    voice,
    ear: {
      time,
      lows,
      zero: level < 0.001 ? ear.zero + passed : 0,
      quiet: voice ? 0 : ear.quiet + passed,
      voice: ear.voice + (voice ? passed : 0),
    },
  }
}

export function noticeFor(ear: Ear, connection: VoiceConnection): VoiceNotice | undefined {
  if (connection !== "on") return connection
  if (ear.zero > 2.5) return "muted"
  if (ear.voice > 4) return "no-words"
  if (ear.time > 3 && roomOf(ear) > loudRoom) return "noise"
  if (ear.quiet > 6) return "quiet"
}

/** Turns samples between -1 and 1 into a loudness between 0 and 1, close to how people hear it. */
export function loudness(samples: ArrayLike<number>): number {
  let sum = 0
  for (let index = 0; index < samples.length; index++) sum += samples[index]! ** 2
  const decibels = 10 * Math.log10(sum / Math.max(1, samples.length))
  return Math.min(1, Math.max(0, (decibels + 60) / 50))
}

/** Opens the real microphone and measures it on the device. */
export async function openMicrophone(signal: AbortSignal): Promise<VoiceMicrophone> {
  if (!navigator.mediaDevices?.getUserMedia) throw new DOMException("No access to microphones", "NotSupportedError")
  // Made before asking, while the click still counts. Safari keeps it silent otherwise.
  const context = typeof AudioContext === "undefined" ? undefined : new AudioContext()
  const stop = (stream?: MediaStream) => {
    stream?.getTracks().forEach((track) => track.stop())
    if (context && context.state !== "closed") void context.close()
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
    if (signal.aborted) {
      stop(stream)
      throw new DOMException("Not wanted anymore", "AbortError")
    }
    const analyser = context?.createAnalyser()
    if (context && analyser) {
      analyser.fftSize = 2048
      context.createMediaStreamSource(stream).connect(analyser)
      void context.resume()
    }
    const samples = new Float32Array(analyser?.fftSize ?? 0)
    return {
      stream,
      level: () => {
        if (!analyser || context?.state !== "running") return undefined
        analyser.getFloatTimeDomainData(samples)
        return loudness(samples)
      },
      stop: () => stop(stream),
      onEnded: (callback) => stream.getAudioTracks().forEach((track) => track.addEventListener("ended", callback)),
    }
  } catch (error) {
    stop()
    throw error
  }
}

function problemOf(error: unknown): VoiceProblem {
  switch (error instanceof Error || error instanceof DOMException ? error.name : "") {
    case "NotAllowedError":
    case "SecurityError":
      return "refused"
    case "NotFoundError":
    case "OverconstrainedError":
      return "no-microphone"
    case "NotSupportedError":
      return "unsupported"
    default:
      return "busy"
  }
}

type Piece = { id?: string; words: string | VoiceWord[]; final: boolean; gap?: boolean }
type Take = {
  abort: AbortController
  /** Where to go back to if it never gets going. */
  from: VoiceStage
  microphone?: VoiceMicrophone
  recognition?: VoiceRecognition
  /** In the order they were said. Only the first ones can settle, so a late phrase keeps its place. */
  pieces: Piece[]
  closed: Set<string>
  connection: VoiceConnection
  /** Seconds of voice while the connection was lost. */
  missed: number
  ear: Ear
  released?: boolean
  timer?: ReturnType<typeof setInterval>
  onSettled?: () => void
}

export type Voice = ReturnType<typeof createVoice>

/** Only one microphone at a time. Starting a second one pauses the first. */
let current: { pause: () => void } | undefined

const tick = 50
const mostBars = 600

/** Everything behind the component, without React. */
export function createVoice(options: () => VoiceOptions) {
  const empty: VoiceState = { stage: "idle", microphone: "off", held: false, draft: startDraft(), settledFrom: 0, pending: "", seconds: 0 }
  let state = empty
  let before = ""
  let take: Take | undefined
  let talked = 0
  let forget: ReturnType<typeof setTimeout> | undefined
  const listeners = new Set<() => void>()
  /** The loudness so far, two samples in each bar. Read it while drawing. */
  const bars: VoiceBar[] = []
  const meter = { bars, level: 0, count: 0 }

  const set = (change: Partial<VoiceState>) => {
    state = { ...state, ...change }
    listeners.forEach((listener) => listener())
  }
  const hasNew = () => state.draft.text !== before

  const settle = (of: Take) => {
    let { draft, settledFrom } = state
    while (of.pieces[0]?.final) {
      const piece = of.pieces.shift()!
      if (piece.id !== undefined) of.closed.add(piece.id)
      const from = draft.text.length
      draft = piece.gap ? addGap(draft) : addWords(draft, piece.words, options().unsureBelow)
      if (draft.text.length > from) settledFrom = from
    }
    const pending = of.pieces.reduce((text, piece) => {
      const next = piece.gap ? "[…]" : plainText(piece.words)
      return text + between(text, next) + next
    }, "")
    set({ draft, settledFrom, pending })
    if (of.pieces.length === 0) of.onSettled?.()
  }

  /** Keeps what isn't worked out yet, marked as such. */
  const cutOff = (of: Take) => {
    let { draft } = state
    const from = draft.text.length
    let open = ""
    const flush = () => {
      draft = addCut(draft, open)
      open = ""
    }
    for (const piece of of.pieces) {
      if (piece.id !== undefined) of.closed.add(piece.id)
      if (piece.final) {
        flush()
        draft = piece.gap ? addGap(draft) : addWords(draft, piece.words, options().unsureBelow)
      } else {
        const text = plainText(piece.words)
        open += between(open, text) + text
      }
    }
    flush()
    of.pieces = []
    set({ draft, pending: "", settledFrom: draft.text.length > from ? from : state.settledFrom })
  }

  const markMissed = (of: Take) => {
    if (of.connection === "lost" && of.missed > 0.3) of.pieces.push({ words: "", final: true, gap: true })
    of.missed = 0
  }

  const microphoneOff = (of: Take) => {
    clearInterval(of.timer)
    of.microphone?.stop()
    of.microphone = undefined
    meter.level = 0
    if (current === api) current = undefined
    set({ microphone: "off", notice: undefined, held: false })
  }

  const fail = (of: Take, problem: VoiceProblem) => {
    if (take !== of) return
    take = undefined
    microphoneOff(of)
    markMissed(of)
    cutOff(of)
    of.abort.abort()
    set({ stage: hasNew() ? "paused" : "idle", problem })
  }

  const listen = (of: Take) => {
    let last = performance.now()
    let half = 0
    of.timer = setInterval(() => {
      const now = performance.now()
      const passed = Math.min(1, (now - last) / 1000)
      last = now
      const measured = of.microphone?.level()
      const level = Math.min(1, Math.max(0, measured ?? 0))
      meter.level = level
      const heard = hear(of.ear, level, passed)
      if (measured !== undefined) of.ear = heard.ear
      if (of.connection === "lost" && heard.voice) of.missed += passed
      const kind = !heard.voice ? "room" : of.connection === "lost" ? "missed" : "voice"
      if (half++ % 2 === 0) {
        bars.push({ level, kind })
        meter.count++
        if (bars.length > mostBars) bars.splice(0, bars.length - mostBars)
      } else {
        const bar = bars.at(-1)!
        if (level > bar.level) bars[bars.length - 1] = { level, kind }
      }
      if (state.stage !== "listening") return
      talked += passed
      const { pauseAfter = 60 } = options()
      if (pauseAfter > 0 && of.ear.quiet > pauseAfter && !state.held) return void stop(of, "paused", hasNew() || of.pieces.length > 0 ? "silence" : "nothing")
      const notice = noticeFor(of.ear, of.connection)
      const seconds = Math.floor(talked)
      if (notice !== state.notice || seconds !== state.seconds) set({ notice, seconds })
    }, tick)
  }

  /** Turns the microphone off right away, then waits for the last words. */
  const stop = async (of: Take, to: "paused" | "review", problem?: VoiceProblem) => {
    if (take !== of || state.stage === "finishing") return
    microphoneOff(of)
    markMissed(of)
    set({ stage: "finishing" })
    let timer: ReturnType<typeof setTimeout> | undefined
    const late = new Promise<void>((resolve) => (timer = setTimeout(resolve, (options().waitAtEnd ?? 5) * 1000)))
    const settled = new Promise<void>((resolve) => {
      of.onSettled = resolve
      settle(of)
    })
    try {
      await Promise.race([late, of.recognition?.finish ? of.recognition.finish() : settled.then(() => new Promise((resolve) => setTimeout(resolve, 800)))])
    } catch {
      // The words that did arrive are kept below.
    }
    clearTimeout(timer)
    if (take !== of) return
    take = undefined
    settle(of)
    cutOff(of)
    of.abort.abort()
    if (!hasNew()) set({ stage: before && of.from !== "idle" ? of.from : "idle", problem: problem ?? "nothing" })
    else if (to === "paused") set({ stage: "paused", problem })
    else await handOver()
  }

  const handOver = async () => {
    if (options().review === "always" || state.draft.marks.length > 0) set({ stage: "review", problem: undefined })
    else await done()
  }

  const done = async () => {
    if (take || state.stage === "sending" || state.stage === "idle" || !state.draft.text.trim()) return
    const { draft } = state
    try {
      const answer = options().onDone({ text: draft.text.trim(), unchecked: draft.marks.map((mark) => draft.text.slice(mark.from, mark.to)) })
      if (answer) {
        set({ stage: "sending", problem: undefined })
        await answer
      }
      state = empty
      set({})
    } catch {
      set({ stage: "review", problem: "not-sent" })
    }
  }

  const start = async ({ held = false }: { held?: boolean } = {}) => {
    if (take || state.stage === "sending") return
    const fresh = state.stage === "idle"
    clearTimeout(forget)
    if (fresh) {
      before = options().before ?? ""
      talked = 0
      bars.length = 0
      set({ ...empty, draft: startDraft(before), settledFrom: before.length, problem: undefined, discarded: undefined, notice: undefined })
    }
    const own: Take = { abort: new AbortController(), from: state.stage, pieces: [], closed: new Set(), connection: "on", missed: 0, ear: startEar() }
    take = own
    current?.pause()
    current = api
    set({ stage: "starting", held, problem: undefined })
    try {
      const microphone = await (options().openMicrophone ?? openMicrophone)(own.abort.signal)
      if (take !== own) return microphone.stop()
      own.microphone = microphone
    } catch (error) {
      return fail(own, problemOf(error))
    }
    if (own.released) {
      // The person let go to answer the browser's question. Listening now would come as a surprise.
      microphoneOff(own)
      own.abort.abort()
      take = undefined
      return set({ stage: own.from, problem: "released" })
    }
    own.microphone.onEnded?.(() => own.microphone && fail(own, "unplugged"))
    set({ microphone: own.microphone.scripted ? "scripted" : "on" })
    listen(own)
    try {
      const recognition = await options().recognize({
        stream: own.microphone.stream,
        fresh,
        signal: own.abort.signal,
        onWords: ({ id, words, final = false }) => {
          if (take !== own || (id !== undefined && own.closed.has(id))) return
          own.ear = { ...own.ear, voice: 0, quiet: 0 }
          const piece = own.pieces.find((item) => item.id === id && !item.final)
          if (piece) Object.assign(piece, { words, final })
          else own.pieces.push({ id, words, final })
          settle(own)
        },
        onConnection: (connection) => {
          if (take !== own || connection === own.connection) return
          markMissed(own)
          if (connection === "lost") cutOff(own)
          own.connection = connection
          own.ear = { ...own.ear, voice: 0 }
          settle(own)
          if (state.stage === "listening") set({ notice: noticeFor(own.ear, connection) })
        },
        onError: (reason = "service") => fail(own, reason),
      })
      own.recognition = recognition ?? undefined
    } catch {
      return fail(own, "service")
    }
    if (take !== own || state.stage !== "starting") return
    set({ stage: "listening" })
    if (own.released) await stop(own, "review")
  }

  /** Gives up on starting, and goes back to what was there. */
  const giveUp = () => {
    const own = take
    if (!own) return
    take = undefined
    microphoneOff(own)
    cutOff(own)
    own.abort.abort()
    set({ stage: hasNew() ? "paused" : "idle" })
  }

  const api = {
    getState: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    meter,
    start,
    /** Turns the microphone off and keeps the words. Start again to go on. */
    pause: () => {
      if (state.stage === "starting") giveUp()
      else if (take) void stop(take, "paused")
    },
    /** Turns the microphone off. The text can be edited, or is handed over if nothing needs a look. */
    finish: () => {
      if (state.stage === "starting") giveUp()
      else if (take) void stop(take, "review")
      else if (state.stage === "paused") void handOver()
    },
    /** The held key or button was let go. */
    release: () => {
      if (!state.held || !take) return
      if (state.stage === "starting") take.released = true
      else void stop(take, "review")
    },
    /** Throws the text away. It can be brought back for 20 seconds. */
    cancel: () => {
      if (state.stage === "sending") return
      const own = take
      take = undefined
      if (own) {
        microphoneOff(own)
        cutOff(own)
        own.abort.abort()
      }
      const discarded = hasNew() && state.draft.text.trim() ? state.draft : undefined
      set({ ...empty, problem: undefined, notice: undefined, discarded })
      clearTimeout(forget)
      if (discarded) forget = setTimeout(() => set({ discarded: undefined }), 20_000)
    },
    bringBack: () => {
      if (!state.discarded || state.stage !== "idle") return
      clearTimeout(forget)
      set({ stage: "review", draft: state.discarded, settledFrom: 0, discarded: undefined })
    },
    /** Opens the empty text field, for when talking doesn't work. */
    type: () => {
      if (state.stage !== "idle") return
      before = options().before ?? ""
      set({ stage: "review", draft: startDraft(before), problem: undefined, discarded: undefined })
    },
    /** Hands the text over. */
    done,
    edit: (text: string) => set({ draft: editText(state.draft, text), settledFrom: text.length, problem: undefined }),
    pick: (id: number, word: string) => {
      const draft = pickWord(state.draft, id, word)
      set({ draft, settledFrom: Math.min(state.settledFrom, draft.text.length) })
    },
    /** Turns everything off. Call it when the component goes away. */
    destroy: () => {
      clearTimeout(forget)
      const own = take
      take = undefined
      if (!own) return
      microphoneOff(own)
      own.abort.abort()
      state = { ...state, stage: hasNew() ? "paused" : "idle", pending: "" }
    },
  }
  return api
}
