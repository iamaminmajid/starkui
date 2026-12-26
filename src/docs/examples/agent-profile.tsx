// docs: settings | Agent profile
import type { PermissionGroup } from "@/registry/default/components/agent-permissions"
import { AgentProfile } from "@/registry/default/components/agent-profile"

const day = 24 * 60 * 60 * 1000
const daysAgo = (days: number) => new Date(Date.now() - days * day)

const groups: PermissionGroup[] = [
  {
    label: "Money",
    actions: [{ id: "refund", label: "Refund an order", limit: { default: 50, max: 1000, prefix: "€" } }],
  },
  {
    label: "Data",
    actions: [
      { id: "read", label: "Read orders and customers" },
      { id: "address", label: "Change an address" },
    ],
  },
]

export default function Example() {
  return (
    <AgentProfile
      name="Support"
      purpose="Answers customers about orders and refunds."
      owner="Lea Brandt"
      groups={groups}
      rules={{ refund: { mode: "allow", limit: 50 }, read: { mode: "allow" }, address: { mode: "ask" } }}
      // Nothing is passed for `address`, so its record shows as not known.
      records={{ refund: { total: 26, checked: 14, corrected: 5 }, read: null }}
      access={[
        { id: "orders", label: "Orders", level: "change", lastUsed: daysAgo(0) },
        { id: "carrier", label: "Carrier account", level: "unknown", detail: "The carrier does not say what this key allows." },
      ]}
      periods={[
        { from: daysAgo(12), to: daysAgo(7), total: 18, checked: 10, corrected: 2 },
        { from: daysAgo(6), to: daysAgo(0), total: 19, checked: 11, corrected: 4 },
      ]}
      periodLabel="in the last two weeks"
    />
  )
}
