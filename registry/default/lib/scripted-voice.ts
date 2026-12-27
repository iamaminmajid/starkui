import type { Recognize, VoiceConnection, VoiceMicrophone, VoiceWord } from "@/registry/default/lib/voice-input"

/** A word, and what the recognition takes it for at first. */
export type ScriptedWord = VoiceWord & { first?: string }

export type ScriptedStep =
  | { say: string | ScriptedWord[]; /** A sound without any words coming out of it. */ unheard?: boolean }
  | { wait: number }
  /** How loud the room is from here on, from 0 to 1. */
  | { room: number }
  | { connection: VoiceConnection }
  | { error: "connection" | "service" }

type Moment = { at: number; do: (part: Part) => void }
type Part = { words: (id: number, upTo: number, final: boolean) => void; connection: (to: VoiceConnection) => void; error: (reason: "connection" | "service") => void }

/**
 * Plays a made-up voice, for demos and tests. It never opens the microphone, and the component says so.
 * Give both parts to the same component.
 */
export function scriptedVoice(steps: ScriptedStep[], { microphone = "ok" }: { microphone?: "ok" | "missing" | "refused" } = {}) {
  const said: ScriptedWord[][] = []
  const spoken: { from: number; to: number }[] = []
  const rooms: { at: number; level: number }[] = [{ at: 0, level: 0.08 }]
  const moments: Moment[] = []
  let end = 0.5
  for (const step of steps) {
    if ("wait" in step) end += step.wait
    else if ("room" in step) rooms.push({ at: end, level: step.room })
    else if ("connection" in step) moments.push({ at: end, do: (part) => part.connection(step.connection) })
    else if ("error" in step) moments.push({ at: end, do: (part) => part.error(step.error) })
    else {
      const words = typeof step.say === "string" ? step.say.split(" ").map((text) => ({ text })) : step.say.flatMap((word) => (word.could || word.first || word.confidence !== undefined ? [word] : word.text.split(" ").map((text) => ({ text }))))
      const id = said.push(words) - 1
      words.forEach((word, index) => {
        const length = 0.14 + word.text.length * 0.035
        spoken.push({ from: end, to: end + length })
        end += length + (/[.,?!]$/.test(word.text) ? 0.3 : 0.04)
        if (!step.unheard) moments.push({ at: end + 0.12, do: (part) => part.words(id, index + 1, false) })
      })
      if (!step.unheard) moments.push({ at: end + 0.5, do: (part) => part.words(id, words.length, true) })
      end += 0.35
    }
  }
  moments.sort((a, b) => a.at - b.at)

  let position = 0
  let next = 0
  /** Words of each phrase that already settled, so a pause in the middle doesn't repeat them. */
  let settled: number[] = []

  const level = () => {
    const wobble = Math.abs(Math.sin(position * 47) * 0.6 + Math.sin(position * 131) * 0.4)
    const room = rooms.findLast((item) => item.at <= position)!.level
    const index = spoken.findIndex((item) => item.from <= position && position < item.to)
    const word = spoken[index]
    // Some words come out louder than others.
    const loud = 0.45 + 0.4 * Math.abs(Math.sin(index * 2.3 + 1))
    const voice = word ? loud * (0.35 + 0.65 * Math.sin((Math.PI * (position - word.from)) / (word.to - word.from))) * (0.75 + 0.35 * wobble) : 0
    return Math.min(1, voice + room * (0.85 + 0.3 * wobble) * (word ? 0.7 : 1))
  }

  const openMicrophone = async (): Promise<VoiceMicrophone> => {
    if (microphone !== "ok") throw new DOMException("Scripted", microphone === "missing" ? "NotFoundError" : "NotAllowedError")
    return { scripted: true, level, stop: () => {} }
  }

  const recognize: Recognize = ({ fresh, signal, onWords, onConnection, onError }) => {
    if (fresh) {
      position = 0
      next = 0
      settled = []
    }
    const offset = [...settled]
    let lost = false
    let open: { id: number; upTo: number } | undefined
    const part: Part = {
      words: (id, upTo, final) => {
        // Words said without a connection are gone for good.
        if (lost) return void (offset[id] = settled[id] = upTo)
        const words = said[id]!.slice(offset[id] ?? 0, upTo)
        if (words.length === 0) return
        open = final ? undefined : { id, upTo }
        if (final) settled[id] = upTo
        onWords({ id: `${id}:${offset[id] ?? 0}`, final, words: words.map(({ first, ...word }, index) => (!final && first && index > words.length - 3 ? { text: first } : word)) })
      },
      connection: (to) => {
        lost = to === "lost"
        open = undefined
        onConnection(to)
      },
      error: onError,
    }
    let last = performance.now()
    const timer = setInterval(() => {
      const now = performance.now()
      position += Math.min(0.25, (now - last) / 1000)
      last = now
      while (!signal.aborted && next < moments.length && moments[next]!.at <= position) moments[next++]!.do(part)
    }, 40)
    signal.addEventListener("abort", () => clearInterval(timer))
    return {
      finish: async () => {
        clearInterval(timer)
        await new Promise((resolve) => setTimeout(resolve, 500))
        if (open) part.words(open.id, open.upTo, true)
      },
    }
  }

  return { openMicrophone, recognize }
}
