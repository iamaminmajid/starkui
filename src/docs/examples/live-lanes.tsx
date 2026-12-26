// docs: together | Live lanes
import { useEffect, useState } from "react"

import { LiveLanes } from "@/registry/default/components/live-lanes"
import type { Lane, LaneHandoff } from "@/registry/default/lib/live-lanes"

const start = Date.now()
const ago = (seconds: number) => start - seconds * 1000

const lanesAtStart: Lane[] = [
  {
    id: "photos",
    name: "Photos",
    signals: [ago(8), ago(5), ago(2)],
    spans: [
      { type: "step", id: "p1", label: "Crop photos of the mugs", startedAt: ago(80), endedAt: ago(45), check: { by: "Lea Brandt" } },
      { type: "step", id: "p2", label: "Crop photos of the bowls", startedAt: ago(44) },
    ],
  },
  {
    id: "writer",
    name: "Writer",
    spans: [
      { type: "step", id: "w1", label: "Write the mug pages", startedAt: ago(43), endedAt: ago(16) },
      { type: "wait", id: "w2", on: { agent: "photos" }, reason: "Needs the bowl photos", startedAt: ago(15) },
    ],
  },
  {
    id: "prices",
    name: "Prices",
    spans: [
      { type: "step", id: "r1", label: "Read the price list", startedAt: ago(70), endedAt: ago(20), check: "not-needed" },
      { type: "wait", id: "r2", on: "you", reason: "The bowls cost 8% more now. Raise our price?", yes: "Raise it", no: "Keep it", startedAt: ago(19) },
    ],
  },
  // It works on something, but was last heard 50 seconds ago.
  { id: "dutch", name: "Dutch", quietLimit: 30, spans: [{ type: "step", id: "d1", label: "Translate the mug pages", startedAt: ago(62) }], signals: [ago(56), ago(50)] },
]

const handoffs: LaneHandoff[] = [{ id: "h1", from: "photos", to: "writer", label: "8 mug photos", at: ago(44), step: "p1" }]

export default function Example() {
  const [lanes, setLanes] = useState(lanesAtStart)

  // Stands in for messages from your server. Only the first agent reports anything.
  useEffect(() => {
    const timer = setInterval(() => {
      setLanes((all) => all.map((lane) => (lane.id === "photos" ? { ...lane, signals: [...(lane.signals ?? []), Date.now()].slice(-40) } : lane)))
    }, 2500)
    return () => clearInterval(timer)
  }, [])

  return (
    <LiveLanes
      lanes={lanes}
      handoffs={handoffs}
      onAnswer={(lane, wait, yes) =>
        setLanes((all) =>
          all.map((item) =>
            item.id === lane.id
              ? {
                  ...item,
                  spans: [
                    ...item.spans.map((span) => (span.id === wait.id ? { ...span, endedAt: Date.now() } : span)),
                    { type: "step", id: "r3", label: yes ? "Raise the bowl prices" : "Keep the bowl prices", startedAt: Date.now() },
                  ],
                }
              : item
          )
        )
      }
    />
  )
}
