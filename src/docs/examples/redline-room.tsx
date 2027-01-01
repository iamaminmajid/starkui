// docs: approving
import { useState } from "react"

import { RedlineRoom } from "@/registry/default/components/redline-room"
import { applyRoomAction, type Room } from "@/registry/default/lib/redline-room/contract"

const studio = "Lind Studios rents out studio 4 (the “Studio”)."
const price = "The rent is €900 per month (the “Rent”)."
const deposit = "The tenant pays a deposit of three times the Rent."

const start: Room = {
  title: "Studio lease",
  sides: [
    { id: "tenant", name: "Ida Holm" },
    { id: "owner", name: "Lind Studios" },
  ],
  members: [
    { id: "ida", name: "Ida", side: "tenant", kind: "person" },
    { id: "helper", name: "Lease agent", side: "tenant", kind: "agent" },
    { id: "per", name: "Per Lind", side: "owner", kind: "person" },
  ],
  clauses: [
    { id: "c1", number: "1", title: "Studio", text: studio, by: "per" },
    { id: "c2", number: "2", title: "Rent", text: price, by: "per" },
    { id: "c3", number: "3", title: "Deposit", text: deposit, by: "per" },
    { id: "c4", number: "4", title: "Leaving", text: "Either side can end this lease with 90 days’ notice.", by: "per" },
  ],
  // Everything that happened, oldest first. The rest is worked out from this list.
  moves: [
    { id: "m0", clauseId: "c1", by: "ida", kind: "agree", text: studio },
    { id: "m1", clauseId: "c3", by: "ida", kind: "agree", text: deposit },
    { id: "m2", clauseId: "c2", by: "per", kind: "propose", text: "The rent is €980 per month (the “Rent”).", reason: "Heating costs more this year." },
    {
      id: "m3",
      clauseId: "c4",
      by: "helper",
      kind: "draft",
      text: "Either side can end this lease with 30 days’ notice.",
      reason: "You may move in spring.",
      doubt: "Whether 30 days is usual for studios.",
    },
  ],
}

export default function Example() {
  const [room, setRoom] = useState(start)

  return <RedlineRoom room={room} you="ida" onAction={(action) => setRoom(applyRoomAction(room, action))} className="rounded-2xl px-4" />
}
