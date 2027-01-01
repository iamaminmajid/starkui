// docs: together
import { useState } from "react"

import { TheFloor } from "@/registry/default/components/the-floor"
import { YOU, type FloorAgent, type FloorRoom, type FloorWork } from "@/registry/default/lib/the-floor/floor"

const now = new Date("2026-12-28T11:00:00")
const at = (time: string) => new Date(`2026-12-28T${time}:00`)

const rooms: FloorRoom[] = [
  { id: "intake", name: "Intake" },
  { id: "photos", name: "Photo check" },
  { id: "payout", name: "Payouts" },
  { id: YOU, name: "You" },
]

const agents: FloorAgent[] = [
  { id: "ines", name: "Intake agent", room: "intake", now: "Reading a claim" },
  { id: "pia", name: "Photo agent", room: "photos", stops: [{ at: at("10:05"), note: "It can’t open the photo storage." }] },
  { id: "otto", name: "Payout agent", room: "payout", now: "Paying out a claim" },
]

const start: FloorWork[] = [
  { id: "c1", title: "Stolen bike, Ida Holm", moves: [{ to: "intake", sentAt: at("10:52"), arrivedAt: at("10:52"), startedAt: at("10:55"), agent: "ines" }] },
  ...["Broken lock", "Bent wheel", "Lost helmet", "Scratched frame"].map(
    (title, index): FloorWork => ({
      id: `p${index}`,
      title,
      moves: [
        { to: "intake", sentAt: at("09:30"), arrivedAt: at("09:30"), startedAt: at("09:35"), agent: "ines" },
        { from: "intake", to: "photos", sentAt: at(`10:1${index}`), arrivedAt: at(`10:1${index}`) },
      ],
    })
  ),
  { id: "c2", title: "Flat tire, Tom Askew", moves: [{ to: "payout", sentAt: at("10:45"), arrivedAt: at("10:45"), startedAt: at("10:50"), agent: "otto" }] },
  {
    id: "c3",
    title: "Stolen cargo bike, €4,200",
    moves: [{ to: "payout", sentAt: at("10:00"), arrivedAt: at("10:00"), startedAt: at("10:05"), agent: "otto" }, { from: "payout", to: YOU, sentAt: at("10:30"), arrivedAt: at("10:30") }],
    unchecked: ["Whether the lock in the photo is the insured one"],
  },
]

export default function Example() {
  const [work, setWork] = useState(start)

  return (
    <TheFloor
      title="Bike claims"
      rooms={rooms}
      agents={agents}
      work={work}
      now={now}
      action={(jam) =>
        jam.type === "needs-you"
          ? { label: "Approve", onClick: () => setWork(work.map((item) => (jam.places.some((place) => place.work.id === item.id) ? { ...item, finishedAt: now } : item))) }
          : undefined
      }
      className="h-160"
    />
  )
}
