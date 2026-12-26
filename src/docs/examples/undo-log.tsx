// docs: undoing | Undo log
import { useState } from "react"

import { UndoLog } from "@/registry/default/components/undo-log"
import type { LoggedAction } from "@/registry/default/lib/undo-log"

const minutes = (count: number) => new Date(Date.now() + count * 60 * 1000)

const start: LoggedAction[] = [
  {
    id: "credit",
    label: "Gave Mira Osei €20.00 credit",
    at: minutes(-20),
    undo: { can: "yes", until: minutes(40) },
    doubt: "If a new lid was already sent.",
    restores: "The €20.00 are taken off the account again.",
    stays: ["Mira already got an email about it."],
  },
  {
    id: "parcel",
    label: "Sent the parcel to a new address",
    at: minutes(-34),
    undo: { can: "yes", limit: "Until the parcel is packed" },
    restores: "The old address is used again.",
  },
  {
    id: "email",
    label: "Emailed 212 customers",
    at: minutes(-55),
    undo: { can: "no", reason: "They already have it." },
    instead: "You can send a correction.",
  },
]

export default function Example() {
  const [actions, setActions] = useState(start)

  return (
    <UndoLog
      actions={actions}
      onUndo={async (action) => {
        // Your server checks the time again, because the clock on the screen is only a hint.
        await new Promise((resolve) => setTimeout(resolve, 900))
        setActions((all) =>
          all.map((item) => (item.id === action.id ? { ...item, undone: { at: new Date(), by: "Lea Brandt" } } : item))
        )
      }}
    />
  )
}
