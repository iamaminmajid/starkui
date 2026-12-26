// docs: settings | Permissions
import { useState } from "react"

import { AgentPermissions, PermissionChanges, type PermissionGroup } from "@/registry/default/components/agent-permissions"
import type { PermissionRules } from "@/registry/default/lib/agent-permissions"

const groups: PermissionGroup[] = [
  {
    label: "Money",
    actions: [
      {
        id: "refund",
        label: "Refund an order",
        description: "Sends money back to the original card",
        note: "You approved 38 of 40 last month",
        limit: { default: 50, max: 1000, prefix: "€" },
      },
      { id: "plan", label: "Change a plan", description: "Seats, price or billing period" },
    ],
  },
  { label: "Data", actions: [{ id: "delete", label: "Delete a customer", locked: "Set by your company" }] },
]

export default function Example() {
  const [saved, setSaved] = useState<PermissionRules>({
    refund: { mode: "allow", limit: 50 },
    plan: { mode: "ask" },
    delete: { mode: "never" },
  })
  const [rules, setRules] = useState(saved)

  return (
    <div className="space-y-4">
      <AgentPermissions groups={groups} rules={rules} onRulesChange={setRules} />
      <PermissionChanges groups={groups} saved={saved} rules={rules} onSave={setSaved} onDiscard={() => setRules(saved)} />
    </div>
  )
}
