// docs: history
import { TwoFutures } from "@/registry/default/components/two-futures"
import type { Future, FutureStep, ResultPart } from "@/registry/default/lib/two-futures/two-futures-lib"
import type { Rerun } from "@/registry/default/lib/two-futures/use-futures"

const seats: Record<string, number> = { garden: 40, hall: 90 }
const rooms = [
  { value: "garden", label: "Garden room" },
  { value: "hall", label: "Town hall" },
]

const guests: FutureStep = { id: "guests", label: "Counted the guests", output: "64 people said yes.", seconds: 1, status: "done" }
const pick = (room: string): FutureStep => ({
  id: "room",
  label: "Picked a room",
  fields: [{ id: "room", label: "Room", value: room, type: "choice", options: rooms }],
  output: `${rooms.find(({ value }) => value === room)!.label}, ${seats[room]} seats.`,
  reads: ["guests"],
  seconds: 1,
  status: "done",
})
const invite = (room: string): FutureStep => ({ id: "invite", label: "Wrote the invitation", output: `See you in the ${room}.`, reads: ["room"], seconds: 2, status: "done" })
const result = (room: string): ResultPart[] => [
  { id: "missing", label: "Guests without a seat", type: "value", value: Math.max(0, 64 - seats[room]!), from: "room" },
  { id: "text", label: "Invitation", type: "text", text: `Join us on 12 June in the ${room}.`, from: "invite", unchecked: "Whether the room is free that day." },
]

const run: Future = { id: "first", name: "What happened", status: "done", steps: [guests, pick("garden"), invite("garden")], result: result("garden") }
const other: Future = {
  id: "hall",
  name: "Town hall",
  status: "done",
  steps: [guests, pick("hall"), invite("hall")],
  result: result("hall"),
  origin: { parentId: "first", stepId: "room", changes: [{ fieldId: "room", label: "Room", before: "garden", after: "hall" }] },
}

/** Your agent plays the run on from the changed step. Nothing here may reach outside the run. */
const rerun: Rerun = async function* ({ step }) {
  const room = step.fields![0]!.value
  for (const next of [pick(room), invite(room)]) {
    yield { type: "step", step: { ...next, status: "running" } }
    await new Promise((resolve) => setTimeout(resolve, 700))
    yield { type: "step", step: next }
  }
  yield { type: "result", result: result(room) }
}

export default function Example() {
  return <TwoFutures title="Plan the summer party" run={run} defaultFutures={[other]} rerun={rerun} className="h-160 rounded-2xl" />
}
