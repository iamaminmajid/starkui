// docs: overview
import { useState } from "react"

import { RunGroup, RunItem, RunList, type RunStatus } from "@/registry/default/components/run-list"

type Run = { id: string; title: string; detail: string; status: RunStatus }

const groups: { label: string; runs: Run[] }[] = [
  {
    label: "Needs you",
    runs: [
      { id: "refund", title: "Refund Mira Osei", detail: "Support, 4 min ago", status: "attention" },
      { id: "invoice", title: "Pay a packaging invoice", detail: "Finance, 9 min ago", status: "attention" },
    ],
  },
  { label: "Running", runs: [{ id: "match", title: "Match payments to invoices", detail: "Step 3 of 5", status: "working" }] },
  {
    label: "Earlier",
    runs: [
      { id: "prices", title: "Compare carrier prices", detail: "Done", status: "done" },
      { id: "email", title: "Email 212 customers", detail: "Stopped by you", status: "stopped" },
    ],
  },
]

export default function Example() {
  const [openId, setOpenId] = useState("refund")

  return (
    <RunList className="mx-auto max-w-64">
      {groups.map((group) => (
        <RunGroup key={group.label} label={group.label}>
          {group.runs.map((run) => (
            <RunItem
              key={run.id}
              title={run.title}
              detail={run.detail}
              status={run.status}
              active={run.id === openId}
              onClick={() => setOpenId(run.id)}
            />
          ))}
        </RunGroup>
      ))}
    </RunList>
  )
}
