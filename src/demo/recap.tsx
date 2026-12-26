import { AwayRecap } from "@/registry/default/components/away-recap"
import type { RecapItem } from "@/registry/default/lib/away-recap"

// Made-up events. Times count back from when the demo opened, so it never looks old.
const openedAt = Date.now()
const ago = (hours: number) => new Date(openedAt - hours * 3_600_000)

const items: RecapItem[] = [
  {
    id: "email",
    title: "Email 212 people about the closed Hamburg depot",
    agent: "Operations",
    outcome: "needs-you",
    at: ago(1.2),
    result: "The email is written and waits for your approval.",
    unchecked: ["the last day to change an address"],
    deadline: ago(-0.63),
  },
  {
    id: "hold",
    title: "Hold parcel #20902 at the depot",
    agent: "Operations",
    outcome: "needs-you",
    at: ago(5.4),
    result: "Tom Reyes moved, and the parcel has his old address.",
    unchecked: [],
    deadline: ago(0.2),
  },
  {
    id: "refund-tomas",
    title: "Refund €126.00 to Tomás Rey",
    agent: "Support",
    outcome: "unconfirmed",
    at: ago(9.1),
    result: "The connection to the payment provider dropped before it answered.",
    unchecked: [],
  },
  {
    id: "seats",
    title: "Change Halden Logistics to 40 seats",
    agent: "Billing",
    outcome: "needs-you",
    at: ago(19),
    unchecked: ["if J. Brandt may order this"],
    deadline: ago(-144),
  },
  {
    id: "carrier",
    title: "Compare carrier prices for January",
    agent: "Operations",
    outcome: "failed",
    at: ago(11.3),
    result: "One of the three carriers blocked its price page, so there was nothing to compare.",
    unchecked: [],
  },
  {
    id: "vat",
    title: "Correct the VAT on 14 invoices",
    agent: "Billing",
    outcome: "done",
    at: ago(12.6),
    result: "14 invoices now show 19%. The customers got a corrected copy.",
    unchecked: ["if two of them are already with the tax office"],
  },
  { id: "address", title: "Change the address for order #20894", agent: "Support", outcome: "done", at: ago(13.7), unchecked: [] },
  { id: "note", title: "Answer Ana Duarte about her delivery", agent: "Support", outcome: "done", at: ago(10.2), unchecked: [] },
  { id: "tags", title: "Mark 14 orders as gifts", agent: "Operations", outcome: "done", at: ago(4.1), unchecked: [] },
  { id: "invoice", title: "Send a copy of invoice 4417", agent: "Billing", outcome: "done", at: ago(3.3), unchecked: [] },
  { id: "summary", title: "Sum up yesterday’s complaints", agent: "Support", outcome: "done", at: ago(2.2), unchecked: [] },
]

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export type RecapDemoProps = {
  onOpenApprovals?: () => void
  onOpenHistory?: () => void
  onOpenBoard?: () => void
  className?: string
}

export function RecapDemo({ onOpenApprovals, onOpenHistory, onOpenBoard, className }: RecapDemoProps) {
  return (
    <AwayRecap
      items={items}
      since={ago(14.4)}
      until={ago(0)}
      gaps={[{ from: ago(7.8), to: ago(6.5), reason: "The server was restarting." }]}
      working={3}
      onOpenItem={(item) => (item.outcome === "needs-you" ? onOpenApprovals?.() : onOpenHistory?.())}
      onOpenNeedsYou={onOpenApprovals}
      onOpenHistory={onOpenHistory}
      onOpenWorking={onOpenBoard}
      onCaughtUp={() => wait(600)}
      className={className}
    />
  )
}
