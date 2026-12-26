// docs: undoing | Call review
import { useState } from "react"

import { CallReview } from "@/registry/default/components/call-review"
import type { CallLine, CallNote } from "@/registry/default/lib/call-review"

const lines: CallLine[] = [
  { id: "hello", speaker: "agent", from: 0.4, to: 4.2, words: "Hello, I’m calling for the Alder Inn about your booking on Friday." },
  { id: "late", speaker: "person", from: 5, to: 11.4, words: "Yes, we’ll be there late, and one of us can’t take the stairs, so we need a room" },
  { id: "parking", speaker: "agent", from: 9, to: 13, words: "No problem. Parking is free for guests." },
  {
    id: "time",
    speaker: "person",
    from: 14,
    to: 17,
    words: [{ text: "We’ll" }, { text: "arrive" }, { text: "around" }, { could: ["nine", "five"] }],
  },
]

const notes: CallNote[] = [
  { id: "free", kind: "mismatch", line: "parking", quote: "Parking is free for guests", record: "Parking is €12 a night.", source: "Price list" },
]

export default function Example() {
  const [checked, setChecked] = useState<string[]>([])

  // Pass the recording as src, and its levels to draw the waveform.
  return (
    <CallReview
      title="Friday’s booking"
      agent="Booking agent"
      person="Jonas Weil"
      direction="outgoing"
      lines={lines}
      notes={notes}
      duration={18}
      checked={checked}
      onCheckedChange={setChecked}
    />
  )
}
