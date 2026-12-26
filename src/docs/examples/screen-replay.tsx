// docs: history | Screen replay
import { useState } from "react"

import { ScreenReplay, type ScreenReplayFrame } from "@/registry/default/components/screen-replay"
import type { ReplayStep } from "@/registry/default/lib/screen-replay"

const code = { x: 180, y: 130, width: 280, height: 42 }
const cancel = { x: 180, y: 210, width: 280, height: 44 }

// Usually an <img> with a screenshot. These two are drawn, so the example needs no files.
const form = (
  <svg viewBox="0 0 640 360" className="bg-white" fontSize="15" fill="#22252a">
    <text x="180" y="70" fontSize="22" fontWeight="600">
      Cancel a booking
    </text>
    <text x="180" y="118">Booking code</text>
    <rect {...code} rx="6" fill="#fff" stroke="#999" />
    <rect {...cancel} rx="6" fill="#2b3a55" />
    <text x="320" y="237" fill="#fff" textAnchor="middle">
      Cancel booking
    </text>
  </svg>
)
const done = (
  <svg viewBox="0 0 640 360" className="bg-white" fontSize="15" fill="#22252a">
    <text x="180" y="150" fontSize="22" fontWeight="600">
      Your booking is canceled
    </text>
    <text x="180" y="184">You get €140.00 back.</text>
  </svg>
)

const frames: ScreenReplayFrame[] = [
  { at: 0, page: "form", address: "hotel.example/cancel", content: form },
  { at: 13.5, page: "done", address: "hotel.example/canceled", content: done },
]

const steps: ReplayStep[] = [
  { id: "open", kind: "open", at: 0, address: "hotel.example/cancel" },
  { id: "code", kind: "type", at: 2, until: 3.2, name: "Booking code", target: code, text: "HX-2207" },
  { id: "first", kind: "click", at: 5, name: "Cancel booking", target: cancel },
  { id: "second", kind: "click", at: 12, name: "Cancel booking", target: cancel, check: "This can’t be taken back." },
]

export default function Example() {
  const [checked, setChecked] = useState<string[]>([])

  return (
    <ScreenReplay
      title="Cancel the hotel in Porto"
      width={640}
      height={360}
      steps={steps}
      frames={frames}
      duration={16}
      checked={checked}
      onCheckedChange={setChecked}
    />
  )
}
