import { useState } from "react"
import { ArrowRight } from "lucide-react"

import { InView } from "@/registry/default/components/in-view"
import type { ItemInView, KeptItem, ViewItem, ViewStep } from "@/registry/default/lib/in-view"

const items: ViewItem[] = [
  { id: "rules", kind: "instruction", name: "How Tally writes offers", from: "Tally", text: "Write in plain English. Quote prices in euros without tax. Name the person who signs." },
  { id: "no-price", kind: "instruction", name: "Leave the price out of the email", from: "Lena", text: "Leave the price out of the email. Jonas wants to tell them himself on Tuesday." },
  { id: "ask", kind: "message", name: "Write the offer for Nordhafen Clinic", from: "Lena", text: "Write the offer for Nordhafen Clinic, and an email to go with it. They want 1,200 cups a day from March." },
  { id: "pays", kind: "memory", name: "Nordhafen pays within 60 days", text: "Nordhafen Clinic pays invoices within 60 days, not 30." },
  { id: "tender", kind: "file", name: "Tender from the clinic", from: "nordhafen-tender.pdf", text: "48 pages. Section 4: deliveries before 6:30. Section 9: cups must be compostable at home." },
  { id: "orders", kind: "tool", name: "Orders from other clinics", from: "Order search", text: "214 orders from 6 clinics since January." },
  { id: "outline", kind: "message", name: "Outline of the offer", from: "the agent" },
  { id: "prices", kind: "file", name: "Price list 2027", from: "prices-2027.xlsx", text: "Cup, 300 ml, compostable: €0.11 from 25,000 a month." },
  { id: "summary", kind: "memory", name: "Summary of the talk so far", from: "the agent", text: "Lena wants an offer and an email for Nordhafen Clinic, 1,200 cups a day from March. The outline is approved. Jonas talks to them on Tuesday." },
  { id: "stock", kind: "tool", name: "Stock until March", from: "Warehouse", text: "Compostable cups, 300 ml: 90,000 in stock, 160,000 ordered." },
]

const start: ItemInView[] = [
  { id: "rules", size: 3100 },
  { id: "no-price", size: 24 },
  { id: "ask", size: 41 },
  { id: "pays", size: 18 },
]
const tender: ItemInView = { id: "tender", size: 68200 }
const orders: ItemInView = { id: "orders", size: 31000, estimated: true }
const outline: ItemInView = { id: "outline", size: 5200 }

const steps: ViewStep[] = [
  { id: "task", label: "Got the task", inView: start },
  { id: "tender", label: "Read the tender", inView: [...start, tender] },
  { id: "orders", label: "Looked up other clinics", inView: [...start, tender, orders] },
  { id: "outline", label: "Sent Lena an outline", answer: true, inView: [...start, tender, orders] },
  { id: "prices", label: "Read the price list", inView: [...start, tender, orders, outline, { id: "prices", size: 46500 }] },
  { id: "retry", label: "Tried the warehouse again" },
  {
    id: "stock",
    label: "Checked the stock",
    used: 176000,
    inView: [
      { id: "rules", size: 3100 },
      { id: "summary", size: 900 },
      { id: "tender", size: 21400, shortened: true, text: "Section 4: deliveries before 6:30. The other sections were cut." },
      { id: "orders", size: 31000, estimated: true },
      { id: "prices", size: 46500 },
      { id: "stock", size: 58000 },
    ],
    removed: [
      { id: "no-price", into: "summary" },
      { id: "ask", into: "summary" },
      { id: "outline", into: "summary" },
      { id: "pays" },
    ],
  },
  {
    id: "email",
    label: "Wrote the email to the clinic",
    answer: true,
    inView: [
      { id: "rules", size: 3100 },
      { id: "summary", size: 900 },
      { id: "tender", size: 21400, shortened: true, text: "Section 4: deliveries before 6:30. The other sections were cut." },
      { id: "prices", size: 46500 },
      { id: "stock", size: 58000 },
    ],
    removed: [{ id: "orders", reason: "To make room for the stock." }],
  },
]

const wholeSizes: Record<string, number> = { "no-price": 24, ask: 41, pays: 18, tender: 68200, orders: 31000, outline: 5200 }

/** A made-up run that writes an offer. Lena's instruction drops out before the email is written. */
export function InViewDemo({ className }: { className?: string }) {
  const [kept, setKept] = useState<KeptItem[]>([])
  const [extra, setExtra] = useState<ViewStep | null>(null)

  // Puts back what was asked for. The stock result goes if there isn't enough room.
  const goOn = () => {
    const back = kept.filter((entry) => wholeSizes[entry.id] !== undefined).map((entry) => ({ id: entry.id, size: wholeSizes[entry.id]!, estimated: entry.id === "orders" }))
    const before = steps.at(-1)!.inView!.filter((entry) => !back.some((other) => other.id === entry.id))
    const total = [...before, ...back].reduce((sum, entry) => sum + entry.size!, 0)
    const crowded = total > 200000 && !kept.some((entry) => entry.id === "stock")
    setExtra({
      id: "again",
      label: "Wrote the email again",
      answer: true,
      inView: [...before.filter((entry) => !crowded || entry.id !== "stock"), ...back],
      removed: crowded ? [{ id: "stock", reason: "To make room for what you kept." }] : [],
    })
  }

  return (
    <div className={className}>
      <InView
        title="Offer for Nordhafen Clinic"
        limit={200000}
        items={items}
        steps={extra ? [...steps, extra] : steps}
        kept={kept}
        onKeptChange={extra ? undefined : setKept}
      />
      <div className="mt-3 flex justify-end">
        <button
          type="button"
          onClick={() => (extra ? (setExtra(null), setKept([])) : goOn())}
          className="inline-flex h-9 items-center gap-2 rounded-lg border bg-card px-3.5 text-[0.8125rem] font-medium shadow-xs hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
        >
          {extra ? "Start over" : "Let it write the email again"}
          {!extra && <ArrowRight aria-hidden className="size-4 stroke-[1.75]" />}
        </button>
      </div>
    </div>
  )
}
