// docs: overview | Request sorting
import { useEffect, useState } from "react"

import { RequestSorting } from "@/registry/default/components/request-sorting"
import { HELD, moveRequests, SORTER, YOU, type SortingRequest } from "@/registry/default/lib/request-sorting"

const teams = [
  { id: "delivery", name: "Delivery" },
  { id: "refunds", name: "Refunds", now: "Checking a return" },
  { id: "invoices", name: "Invoices" },
  { id: "care", name: "Customer care", people: true },
]

const received = (id: string, from: string, text: string): SortingRequest => ({
  id,
  from,
  text,
  channel: "mail",
  receivedAt: new Date(),
  moves: [],
})

const toRefunds = {
  words: ["charged twice"],
  kind: "Charged twice",
  moves: [{ to: "refunds", by: SORTER, at: new Date(), reason: "The customer wants money back." }],
}

const start: SortingRequest[] = [
  { ...received("1", "Lena Brückner", "I was charged twice on 21 December."), ...toRefunds },
  { ...received("2", "Bakery Nowak", "We were charged twice, by card and by bank transfer."), ...toRefunds },
  {
    ...received("3", "Café Lindgren", "You closed my account and now I can’t order."),
    moves: [
      {
        to: HELD,
        by: SORTER,
        at: new Date(),
        reason: "It could be about unpaid invoices, or a complaint for a person.",
        between: ["invoices", "care"],
      },
    ],
  },
  { ...received("4", "Ben Aldous", "Where is my parcel? The link shows nothing."), readingAt: new Date() },
]

export default function Example() {
  const [requests, setRequests] = useState(start)

  // Stands in for messages from your server.
  useEffect(() => {
    const change = (part: Partial<SortingRequest>) =>
      setRequests((all) => all.map((request) => (request.id === "4" && request.moves.length === 0 ? { ...request, ...part } : request)))
    const timers = [
      setTimeout(() => change({ words: ["Where is my parcel"], kind: "Late parcel" }), 2000),
      setTimeout(() => change({ moves: [{ to: "delivery", by: SORTER, at: new Date(), reason: "The customer asks where a parcel is." }] }), 3500),
    ]
    return () => timers.forEach(clearTimeout)
  }, [])

  return (
    <RequestSorting
      teams={teams}
      requests={requests}
      onMove={(ids, to) => setRequests((all) => moveRequests(all, ids, { to, by: YOU, at: new Date() }))}
    />
  )
}
