import { useState } from "react"

import { UndoLog } from "@/registry/default/components/undo-log"
import type { LoggedAction } from "@/registry/default/lib/undo-log"

const minute = 60_000
const hour = 60 * minute

/** Made-up actions. Times count from when the screen is first opened, so the limits run while you look. */
export function startActions(now = Date.now()): LoggedAction[] {
  return [
    {
      id: "reply",
      label: "Sent a reply to Priya Nair",
      at: now - 20_000,
      run: { title: "Reply to Priya Nair" },
      doubt: "The date in it, 29 December, has no source.",
      undo: { can: "yes", until: now + 100_000 },
      restores: "The email is stopped and goes back to the drafts.",
      stays: [],
    },
    {
      id: "refund",
      label: "Refunded €84.00 to Mira Osei",
      at: now - 18 * minute,
      run: { title: "Refund Mira Osei" },
      undo: { can: "yes", until: now + 42 * minute },
      restores: "The refund is cancelled. The €84.00 stay with us.",
      stays: ["Mira already got an email that says the money is coming."],
    },
    {
      id: "address",
      label: "Changed the address on order #20894",
      at: now - 31 * minute,
      run: { title: "Change the address for order #20894" },
      doubt: "The customer wrote two different house numbers. The agent used the last one.",
      undo: { can: "yes", limit: "Until the parcel is packed" },
      restores: "Lindenstraße 8 becomes Lindenstraße 3 again.",
      stays: [],
    },
    {
      id: "plan",
      label: "Cancelled the plan of Halden Logistics",
      at: now - 26 * hour,
      run: { title: "Clean up unpaid plans" },
      undo: { can: "yes", until: now + 53 * hour },
      restores: "The plan runs again, at the old price.",
      stays: ["The invoice for December stays cancelled. Send a new one."],
    },
    {
      id: "tickets",
      label: "Closed 9 support tickets",
      at: now - 47 * minute,
      run: { title: "Hamburg parcels are late" },
      undo: { can: "yes" },
      restores: "The 9 tickets are open again.",
    },
    {
      id: "hold",
      label: "Asked the carrier to hold 3 parcels",
      at: now - 52 * minute,
      run: { title: "Hamburg parcels are late" },
      undo: { can: "unknown", reason: "The carrier doesn’t say if a hold can be lifted." },
      instead: "Call them if you need the parcels to move.",
    },
    {
      id: "email",
      label: "Emailed 212 customers",
      at: now - 55 * minute,
      run: { title: "Hamburg parcels are late" },
      undo: { can: "no", reason: "They already have it." },
      instead: "You can send a correction.",
    },
    {
      id: "lids",
      label: "Ordered 40 large lids for €112.00",
      at: now - 3 * hour,
      run: { title: "Order more large lids" },
      undo: { can: "yes", until: now - 2 * hour },
      instead: "Ask the supplier if you can send them back.",
    },
    {
      id: "discount",
      label: "Gave Femi Adu a 10% discount",
      at: now - 5 * hour,
      run: { title: "Reply to Femi Adu" },
      undo: { can: "yes" },
      undone: { at: now - 4 * hour, by: "Lena" },
    },
  ]
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

type UndoDemoProps = {
  actions: LoggedAction[]
  onActionsChange: (change: (actions: LoggedAction[]) => LoggedAction[]) => void
  className?: string
}

export function UndoDemo({ actions, onActionsChange, className }: UndoDemoProps) {
  return (
    <UndoLog
      actions={actions}
      onUndo={async ({ id }) => {
        const change = (extra: Partial<LoggedAction>) =>
          onActionsChange((all) => all.map((action) => (action.id === id ? { ...action, ...extra } : action)))
        await wait(1100)
        // Two of them go wrong on purpose, to show what the log says then.
        if (id === "address") {
          const refused = "The parcel was packed a moment ago."
          change({ undo: { can: "no", reason: refused }, instead: "Ask the carrier to send it to the old address." })
          return { refused }
        }
        if (id === "tickets") {
          change({ undone: { at: new Date(), by: "you", confirmed: false } })
          throw new Error("The support desk did not answer")
        }
        change({ undone: { at: new Date(), by: "you" } })
      }}
      className={className}
    />
  )
}

/** The screen on its own, with its own state. */
export function UndoView({ className }: { className?: string }) {
  const [actions, setActions] = useState(() => startActions())
  return <UndoDemo actions={actions} onActionsChange={setActions} className={className} />
}
