import { useState } from "react"

import { RunHistory } from "@/registry/default/components/run-history"
import type { PastRun } from "@/registry/default/lib/run-history"

// Made-up runs. Times count back from now, so the demo never looks old.
export const ago = (days: number, time: string) => {
  const date = new Date()
  date.setDate(date.getDate() - days)
  const [hours, minutes] = time.split(":").map(Number)
  date.setHours(hours!, minutes!, 0, 0)
  return date
}

export const recent: PastRun[] = [
  {
    id: "address",
    title: "Change the address for order #20894",
    agent: "Support",
    startedAt: ago(1, "16:42"),
    seconds: 31,
    outcome: "done",
    result: "The parcel now goes to Lindenstraße 8 in Leipzig.",
    cost: 0.04,
    approval: { type: "rule", rule: "It may change an address until the parcel ships." },
  },
  {
    id: "refund-tomas",
    title: "Refund Tomás Rey",
    agent: "Support",
    startedAt: ago(1, "15:10"),
    seconds: 94,
    outcome: "unconfirmed",
    result: "The agent asked the payment provider to refund €126.00. The connection dropped before an answer came back.",
    cost: 0.11,
    approval: { type: "person", name: "Lea Brandt", at: ago(1, "15:12") },
  },
  {
    id: "vat",
    title: "Correct the VAT on 14 invoices",
    agent: "Billing",
    startedAt: ago(1, "11:25"),
    seconds: 212,
    outcome: "done",
    result: "14 invoices now show 19% instead of 7%. The customers got a corrected copy.",
    cost: 0.38,
    approval: { type: "person", name: "Jonas Adeyemi", at: ago(1, "11:31") },
    openPoints: [
      { id: "export", label: "Two invoices may already be with the tax office", detail: "The export from November could not be opened." },
      { id: "rate", label: "The rate for gift cards", detail: "The tax table has no entry for them.", checkedBy: "Jonas Adeyemi" },
    ],
  },
  {
    id: "stock",
    title: "Order more large lids",
    agent: "Operations",
    startedAt: ago(1, "09:03"),
    seconds: 48,
    outcome: "rejected",
    result: "The agent wanted to order 400 lids for €1,120. Nothing was ordered.",
    cost: 0.07,
    approval: { type: "person", name: "Lea Brandt", at: ago(1, "09:20") },
  },
  {
    id: "carrier",
    title: "Compare carrier prices for January",
    agent: "Operations",
    startedAt: ago(2, "14:37"),
    seconds: 340,
    outcome: "failed",
    result: "One of the three carriers blocked the agent from its price page, so there was nothing to compare.",
    cost: 0.62,
    approval: { type: "none", reason: "It only reads public prices." },
  },
  {
    id: "discount",
    title: "Give Sana Malik 10% off",
    agent: "Support",
    startedAt: ago(2, "10:15"),
    seconds: 22,
    outcome: "done",
    result: "The discount is on the account and ends in 30 days.",
    cost: 0.03,
  },
  {
    id: "summary",
    title: "Sum up the week’s complaints",
    agent: "Support",
    startedAt: ago(2, "08:00"),
    seconds: 127,
    outcome: "done",
    result: "31 complaints, 12 of them about cracked lids.",
    approval: { type: "none", reason: "It only read messages." },
  },
]

const older: PastRun[] = [
  {
    id: "duplicates",
    title: "Merge duplicate customers",
    agent: "Operations",
    startedAt: ago(6, "17:20"),
    seconds: 415,
    outcome: "stopped",
    result: "Stopped after 18 of 52 pairs. Those 18 are merged, the rest is unchanged.",
    cost: 0.84,
    approval: { type: "person", name: "Jonas Adeyemi", at: ago(6, "17:12") },
  },
  {
    id: "invoice",
    title: "Send a reminder to Halden Logistics",
    agent: "Billing",
    startedAt: ago(6, "09:48"),
    seconds: 19,
    outcome: "failed",
    result: "The email address on file no longer exists. No reminder went out.",
    cost: 0.02,
    approval: { type: "rule", rule: "It may send one reminder for each invoice." },
  },
]

const euros = (cost: number) => new Intl.NumberFormat("en", { style: "currency", currency: "EUR" }).format(cost)
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function HistoryDemo({ className }: { className?: string }) {
  const [runs, setRuns] = useState(recent)
  const [complete, setComplete] = useState(false)

  return (
    <RunHistory
      runs={runs}
      formatCost={euros}
      onCheckedChange={async (run, point, checked) => {
        await wait(500)
        setRuns((all) =>
          all.map((item) =>
            item.id !== run.id
              ? item
              : {
                  ...item,
                  openPoints: item.openPoints?.map((entry) =>
                    entry.id === point.id ? { ...entry, checkedBy: checked ? "you" : undefined } : entry
                  ),
                }
          )
        )
      }}
      onLoadOlder={
        complete
          ? undefined
          : async () => {
              await wait(700)
              setRuns((all) => [...all, ...older])
              setComplete(true)
            }
      }
      className={className}
    />
  )
}
