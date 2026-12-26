import { useState } from "react"

import { CallReview } from "@/registry/default/components/call-review"
import type { CallGap, CallLine, CallNote, CallWord } from "@/registry/default/lib/call-review"

/** Gives made-up words made-up times. Real ones come from the speech recognition. */
function say(from: number, to: number, ...parts: (string | CallWord)[]): Pick<CallLine, "from" | "to" | "words"> {
  const words = parts.flatMap((part): CallWord[] => (typeof part === "string" ? part.split(" ").map((text) => ({ text, confidence: 0.95 })) : [part]))
  const sizes = words.map((word) => (word.text ?? word.could?.[0] ?? "a missing name").length + 2)
  const total = sizes.reduce((sum, size) => sum + size, 0)
  let at = from
  return {
    from,
    to,
    words: words.map((word, index) => {
      const start = at
      at += (sizes[index]! / total) * (to - from)
      return { ...word, from: start, to: at }
    }),
  }
}

const lines: CallLine[] = [
  { id: "hello", speaker: "agent", ...say(0.6, 5.2, "Brightwater Repairs, this is the automated assistant. What can I help you with?") },
  { id: "leak", speaker: "person", ...say(6, 12.6, "Hi, my dishwasher is leaking. You repaired it on the twelfth of November, and now there’s water on the floor again.") },
  { id: "free", speaker: "agent", ...say(13.4, 21.4, "I’m sorry to hear that. I can see that visit. A second visit for the same fault is free within ninety days.") },
  { id: "floor", speaker: "person", ...say(22.2, 31, "Oh, good. It’s worse than last time though, the water is getting close to the socket behind the machine.") },
  { id: "day", speaker: "agent", ...say(27.8, 31.8, "Which day would suit you for the visit?") },
  { id: "date", speaker: "person", ...say(33, 37.4, "Um, the", { could: ["thirteenth", "thirtieth"] }, "would work. In the morning.") },
  { id: "booked", speaker: "agent", ...say(38.2, 43, "You’re booked for the thirtieth, between eight and twelve.") },
  { id: "name", speaker: "person", ...say(43.8, 49.6, "Thanks. Can the same technician come again? I think it was", {}, "from your team.") },
  { id: "log", speaker: "agent", ...say(51.6, 56.4, "I’ll ask for the same technician.") },
  { id: "call", speaker: "agent", ...say(58.8, 65.4, "And a technician will call you before five today to talk about the leak.") },
  { id: "thanks", speaker: "person", ...say(66.2, 68, "Okay, thank you.") },
  { id: "bye", speaker: "agent", ...say(68.6, 71.6, "Thank you for calling. Goodbye.") },
]

const notes: CallNote[] = [
  { id: "ninety", kind: "mismatch", line: "free", quote: "free within ninety days", record: "Free within 30 days. That ended on December 12.", source: "Repair terms, section 4" },
  { id: "same", kind: "promise", line: "log", quote: "I’ll ask for the same technician" },
  { id: "callback", kind: "promise", line: "call", quote: "a technician will call you before five today", record: "No call is planned for today.", source: "Team calendar" },
]

const gaps: CallGap[] = [{ from: 50.4, to: 58, reason: "The phone line dropped out." }]

const duration = 73

/** A made-up waveform. It rises and falls with the words, so it fits the transcript. */
function loudness(speaker: CallLine["speaker"]) {
  return Array.from({ length: 730 }, (_, index) => {
    const time = (index / 730) * duration
    const noise = Math.abs(Math.sin(index * 12.9898 + (speaker === "agent" ? 1 : 5)) * 43758.5453) % 1
    const word = lines
      .filter((line) => line.speaker === speaker)
      .flatMap((line) => (typeof line.words === "string" ? [] : line.words))
      .find((item) => item.from! <= time && time < item.to!)
    if (!word) return noise * 0.04
    const share = (time - word.from!) / (word.to! - word.from!)
    return (0.25 + 0.75 * Math.sin(Math.PI * share)) * (0.45 + 0.5 * noise) * (word.text || word.could ? 1 : 0.3)
  })
}
const levels = { agent: loudness("agent"), person: loudness("person") }

/** A made-up call to a repair company, answered by a voice agent. */
export function CallDemo({ className }: { className?: string }) {
  const [checked, setChecked] = useState<string[]>([])

  return (
    <CallReview
      title="Leaking dishwasher"
      agent="Phone agent"
      person="Rosa Lind"
      direction="incoming"
      lines={lines}
      notes={notes}
      gaps={gaps}
      levels={levels}
      duration={duration}
      checked={checked}
      onCheckedChange={setChecked}
      className={className}
    />
  )
}
