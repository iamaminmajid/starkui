// docs: settings | Autonomy setting
import { useState } from "react"

import { AutonomySetting } from "@/registry/default/components/autonomy-setting"
import type { PermissionAction } from "@/registry/default/lib/agent-permissions"
import type { AutonomyLevel, PastAction } from "@/registry/default/lib/autonomy"

const kinds: PermissionAction[] = [
  { id: "reply", label: "Reply to a customer" },
  { id: "refund", label: "Refund an order", limit: { default: 50, prefix: "€" } },
]

const levels: AutonomyLevel[] = [
  { id: "asks", label: "Asks first", description: "You say yes or no each time.", rules: { reply: { mode: "ask" }, refund: { mode: "ask" } } },
  { id: "routine", label: "Routine alone", description: "Replies and small refunds.", rules: { reply: { mode: "allow" }, refund: { mode: "allow", limit: 50 } } },
  { id: "all", label: "Everything alone", description: "It never asks.", rules: { reply: { mode: "allow" }, refund: { mode: "allow" } } },
]

const actions: PastAction[] = [
  { id: "1", title: "Answer Ida about sizes", kind: "reply", day: "2026-12-14" },
  { id: "2", title: "Refund Emil €24", kind: "refund", amount: 24, day: "2026-12-14" },
  { id: "3", title: "Refund Studio Mint €180", kind: "refund", amount: 180, day: "2026-12-15", person: { verdict: "rejected", by: "Ada", note: "already refunded" } },
  { id: "4", title: "Refund Kaffe Ost", kind: "refund", day: "2026-12-16" },
  { id: "5", title: "Answer Omar about an invoice", kind: "reply", day: "2026-12-18" },
]

const days = ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"]

export default function Example() {
  const [saved, setSaved] = useState("asks")
  const [level, setLevel] = useState("routine")

  return (
    <AutonomySetting
      levels={levels}
      value={level}
      onValueChange={setLevel}
      saved={saved}
      onSave={setSaved}
      kinds={kinds}
      actions={actions}
      days={days}
    />
  )
}
