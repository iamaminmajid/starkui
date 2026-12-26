// What was said at each moment of a phone call, and which moments a person should check.
// No React in here, so your server can use the same file.

export type CallSpeaker = "agent" | "person"

export type CallWord = {
  /** What was heard. Leave it out for a word nobody could make out. */
  text?: string
  /** Two or more things it could have been, such as ["thirteenth", "thirtieth"]. Marks it as unclear. */
  could?: string[]
  /** How sure the speech recognition was, from 0 to 1. */
  confidence?: number
  /** Seconds since the call started. */
  from?: number
  to?: number
}

export type CallLine = {
  id: string
  speaker: CallSpeaker
  /** Seconds since the call started. */
  from: number
  to: number
  /** Plain text, or words with their times. The word being said is only marked if it has its own time. */
  words: string | CallWord[]
}

export type CallNote = {
  id: string
  /** "promise" is something the agent said would happen. "mismatch" is something the records contradict. */
  kind: "promise" | "mismatch"
  /** The id of the line it was said in. */
  line: string
  /** The exact words. Leave it out if it is the whole line. */
  quote?: string
  /** What your records say about it. Without it, it counts as not checked. */
  record?: string
  /** Where the record is, such as "Repair terms, section 4". */
  source?: string
}

export type CallGap = {
  from: number
  to: number
  /** Why there is no audio, such as "The line dropped out." */
  reason?: string
}

/** How loud it was, evenly spread over the whole call, from 0 to 1. One list if both voices are on one track. */
export type CallLevels = number[] | { agent: number[]; person: number[] }

export type CallInput = {
  lines: CallLine[]
  notes?: CallNote[]
  gaps?: CallGap[]
  /** Length in seconds. Defaults to the last thing that is known. */
  duration?: number
  /** Length of the audio file. If the call went on after it, the rest is a gap. */
  audioLength?: number
  /** Words with less confidence than this are unclear. */
  unclearBelow?: number
}

export type HeardWord = {
  /** Empty for a word nobody could make out. */
  text: string
  state: "clear" | "unclear" | "unheard"
  could: string[]
  from?: number
  to?: number
}

export type HeardLine = Omit<CallLine, "words"> & {
  words: HeardWord[]
  /** True if almost all of it falls into a gap, so only a log says that it was said. */
  logged: boolean
}

export type Call = {
  lines: HeardLine[]
  notes: CallNote[]
  gaps: CallGap[]
  duration: number
  /** False if nothing in the transcript says how sure it is. Then unclear words can't be found. */
  rated: boolean
}

/** Starting to talk this long before the other person is done is more than a normal change of turn. */
const cutIn = 0.6
/** Going on this long after the person starts to talk is more than finishing a word. */
const keptTalking = 1.5
/** How much is played before a moment, so it makes sense. */
const leadIn = 3

const byStart = <Item extends { from: number; to: number }>(items: Item[]) =>
  items.filter((item) => Number.isFinite(item.from) && Number.isFinite(item.to) && item.to > item.from).sort((a, b) => a.from - b.from)

/** How many seconds two things have in common. */
const shared = (one: { from: number; to: number }, other: { from: number; to: number }) =>
  Math.max(0, Math.min(one.to, other.to) - Math.max(one.from, other.from))

function hear(word: CallWord, unclearBelow: number): HeardWord {
  const could = [...new Set((word.could ?? []).map((item) => item.trim()).filter(Boolean))]
  const text = word.text?.trim() || (could.length === 1 ? could[0]! : "")
  const doubtful = could.length > 0 || (word.confidence !== undefined && word.confidence < unclearBelow)
  const state = !text && could.length === 0 ? "unheard" : doubtful ? "unclear" : "clear"
  return { text, could: could.length > 1 ? could : [], state, from: word.from, to: word.to }
}

/** Sorts everything, and finds every moment without audio. */
export function readCall({ lines: given, notes = [], gaps: givenGaps = [], duration: givenDuration, audioLength, unclearBelow = 0.6 }: CallInput): Call {
  const sorted = byStart(given)
  const known = Math.max(0, givenDuration ?? 0, ...sorted.map((line) => line.to), ...byStart(givenGaps).map((gap) => gap.to))
  const hasAudio = audioLength !== undefined && Number.isFinite(audioLength) && audioLength > 0
  // Files are often a moment shorter than the call. That is not worth a warning.
  const cutOff = hasAudio && audioLength < known - 0.5
  const duration = hasAudio && !cutOff ? audioLength : known || 1

  const found = byStart([...givenGaps, ...(cutOff ? [{ from: audioLength, to: known, reason: "The audio file ends before the call does." }] : [])])
  const gaps: CallGap[] = []
  for (const gap of found) {
    const from = Math.max(0, gap.from)
    const to = Math.min(duration, gap.to)
    if (to <= from) continue
    const before = gaps.at(-1)
    if (before && from <= before.to) {
      before.to = Math.max(before.to, to)
      before.reason ??= gap.reason
    } else gaps.push({ ...gap, from, to })
  }

  const lines = sorted.map((line): HeardLine => {
    const lost = gaps.reduce((sum, gap) => sum + shared(line, gap), 0)
    const words =
      typeof line.words === "string"
        ? line.words.split(/\s+/).filter(Boolean).map((text) => hear({ text }, unclearBelow))
        : line.words.map((word) => hear(word, unclearBelow))
    return { ...line, words, logged: lost >= (line.to - line.from) * 0.8 }
  })
  const rated = given.some(
    ({ words }) => typeof words !== "string" && words.some((word) => word.confidence !== undefined || word.could !== undefined || !word.text?.trim())
  )
  return { lines, notes, gaps, duration, rated }
}

export const gapAt = ({ gaps, duration }: Call, time: number) =>
  // The very last moment still belongs to a gap that runs to the end.
  gaps.find((gap) => time >= gap.from && (time < gap.to || gap.to >= duration))

/** The line that is being said, or was said last. */
export const lineAt = ({ lines }: Call, time: number) => lines.findLast((line) => line.from <= time)

/** The word that is being said. -1 between words, and if the words have no times. */
export const wordAt = (line: HeardLine, time: number) =>
  line.words.findIndex((word) => word.from !== undefined && word.to !== undefined && word.from <= time && time < word.to)

const written = (word: HeardWord) =>
  word.state === "unheard" ? "[can’t hear]" : word.could.length > 0 ? `[${word.could.join(" or ")}?]` : word.state === "unclear" ? `[${word.text}?]` : word.text

/** Words as text. Unclear ones stay marked, so nobody reads them as certain. */
export const textOf = (words: HeardWord[]) => words.map(written).join(" ")

const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/[’']/g, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)

/** The first and last word of a quote. Undefined if the line doesn't have these words. */
export function findQuote(line: HeardLine, quote: string): [number, number] | undefined {
  const wanted = plain(quote)
  const said = line.words.flatMap((word, index) => plain(word.text || word.could.join(" ")).map((text) => ({ text, index })))
  if (wanted.length === 0) return undefined
  const start = said.findIndex((_, index) => wanted.every((text, offset) => said[index + offset]?.text === text))
  return start < 0 ? undefined : [said[start]!.index, said[start + wanted.length - 1]!.index]
}

export type CallPoint = {
  /** The id of the note, or "overlap:", "words:" and the id of the line, or "gap:" and the second it starts. */
  id: string
  kind: "promise" | "mismatch" | "overlap" | "words" | "gap"
  at: number
  until: number
  /** Where to start playing, so the moment makes sense. */
  start: number
  /** The lines it is about. In an overlap, the person's line comes first. */
  lines: HeardLine[]
  /** First and last word in the first line. */
  words?: [number, number]
  record?: string
  source?: string
  reason?: string
  /** What nobody could verify. */
  doubts: string[]
}

const isDoubtful = (word: HeardWord) => word.state !== "clear"

/** Every moment a person should check: what was marked, and what the recording can't settle. */
export function pointsToCheck(call: Call): CallPoint[] {
  const { lines, gaps } = call
  const points: CallPoint[] = gaps.map((gap) => ({
    id: `gap:${gap.from}`,
    kind: "gap",
    at: gap.from,
    until: gap.to,
    start: Math.max(0, gap.from - 1),
    lines: lines.filter((line) => shared(line, gap) > 0.3),
    reason: gap.reason,
    doubts: [],
  }))

  for (const note of call.notes) {
    const line = lines.find((item) => item.id === note.line)
    const words = line && note.quote !== undefined ? findQuote(line, note.quote) : undefined
    const at = (words && line?.words[words[0]]?.from) ?? line?.from ?? 0
    const doubts: string[] = []
    if (!line) doubts.push("This is not in the transcript, so there is nothing to play.")
    else if (note.quote !== undefined && !words) doubts.push("The transcript doesn’t have these exact words.")
    if (line?.logged) doubts.push("This is only in the agent’s log, not on the recording.")
    if (line && line.words.slice(words?.[0] ?? 0, (words?.[1] ?? line.words.length) + 1).some(isDoubtful)) doubts.push("Some of these words are unclear.")
    points.push({
      id: note.id,
      kind: note.kind,
      at,
      until: (words && line?.words[words[1]]?.to) ?? line?.to ?? at,
      start: Math.max(0, line?.from ?? 0, at - leadIn),
      lines: line ? [line] : [],
      words,
      record: note.record,
      source: note.source,
      reason: note.quote,
      doubts,
    })
  }

  for (const line of lines) {
    if (line.logged) continue
    const first = line.words.findIndex(isDoubtful)
    if (first >= 0) {
      const last = line.words.findLastIndex(isDoubtful)
      const at = line.words[first]!.from ?? line.from
      points.push({
        id: `words:${line.id}`,
        kind: "words",
        at,
        until: line.words[last]!.to ?? line.to,
        start: Math.max(line.from, at - leadIn),
        lines: [line],
        words: [first, last],
        doubts: [],
      })
    }
    if (line.speaker !== "agent") continue
    // Only the agent talking over the person. The other way round is their right.
    const over = lines
      .filter((other) => {
        if (other.speaker !== "person" || other.logged) return false
        return shared(line, other) >= (line.from > other.from ? cutIn : keptTalking)
      })
      .at(-1)
    if (!over) continue
    const at = Math.max(line.from, over.from)
    const until = Math.min(line.to, over.to)
    const during = over.words.flatMap((word, index) => (word.from !== undefined && word.to !== undefined && word.to > at && word.from < until ? [index] : []))
    points.push({
      id: `overlap:${line.id}`,
      kind: "overlap",
      at,
      until,
      start: Math.max(0, Math.min(line.from, over.from), at - leadIn),
      lines: [over, line],
      words: during.length > 0 ? [during[0]!, during.at(-1)!] : undefined,
      doubts: [],
    })
  }
  return points.sort((a, b) => a.at - b.at)
}

/** The time after playing for some seconds without sound. A gap takes at most three, so nobody misses it. */
export function advance(call: Call, time: number, seconds: number, speed = 1) {
  const gap = gapAt(call, time)
  if (gap) return Math.min(gap.to, time + seconds * speed * Math.max(1, (gap.to - gap.from) / 3))
  const next = call.gaps.find((item) => item.from > time)
  return Math.min(next?.from ?? call.duration, call.duration, time + seconds * speed)
}

/** Loudness of raw audio, such as one channel from decodeAudioData. The loudest moment becomes 1. */
export function levelsOf(samples: ArrayLike<number>, count = 1000): number[] {
  const size = samples.length / count
  const levels = Array.from({ length: count }, (_, index) => {
    const from = Math.floor(index * size)
    const to = Math.min(samples.length, Math.max(from + 1, Math.floor((index + 1) * size)))
    let sum = 0
    for (let at = from; at < to; at++) sum += samples[at]! ** 2
    return to > from ? Math.sqrt(sum / (to - from)) : 0
  })
  const loudest = levels.reduce((most, level) => Math.max(most, level), 0)
  return loudest > 0 ? levels.map((level) => level / loudest) : levels
}

/** One bar for each step of the drawing. With both voices on one track, the transcript decides whose bar it is. */
export function barsOf(call: Call, levels: CallLevels, count: number): Record<CallSpeaker, number[]> {
  const pick = (list: number[], index: number) => {
    const from = Math.floor((index / count) * list.length)
    const to = Math.max(from + 1, Math.ceil(((index + 1) / count) * list.length))
    return Math.min(1, Math.max(0, ...list.slice(from, to).filter(Number.isFinite)))
  }
  const barsFor = (speaker: CallSpeaker) =>
    Array.from({ length: count }, (_, index) => {
      const time = ((index + 0.5) / count) * call.duration
      if (gapAt(call, time)) return 0
      if (!Array.isArray(levels)) return pick(levels[speaker], index)
      return call.lines.some((line) => line.speaker === speaker && line.from <= time && time < line.to) ? pick(levels, index) : 0
    })
  return { agent: barsFor("agent"), person: barsFor("person") }
}

/** Moves marks apart until none cover each other, as close to their own place as possible. Expects them in order. */
export function spread(places: number[], width: number, distance: number): number[] {
  const step = Math.min(distance, places.length > 0 ? width / places.length : distance)
  const edge = step / 2
  const result: number[] = []
  for (const place of places) result.push(Math.max(place, edge, (result.at(-1) ?? -Infinity) + step))
  let limit = width - edge
  for (let index = result.length - 1; index >= 0; index--) {
    result[index] = Math.min(result[index]!, limit)
    limit = result[index]! - step
  }
  return result
}

/** 72.4 becomes "1:12". */
export function formatClock(seconds: number) {
  const whole = Math.max(0, Math.floor(seconds + 1e-6))
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`
}

/** 2.43 becomes "2.4s", and 72.4 becomes "1 min 12s". */
export function formatLength(seconds: number) {
  if (seconds < 9.95) return `${Math.max(0.1, Math.round(seconds * 10) / 10)}s`
  const whole = Math.round(seconds)
  const minutes = Math.floor(whole / 60)
  return [minutes > 0 && `${minutes} min`, whole % 60 > 0 && `${whole % 60}s`].filter(Boolean).join(" ")
}
