import { AgentProfile, type AgentProfileProps } from "@/registry/default/components/agent-profile"
import type { PermissionRules } from "@/registry/default/lib/agent-permissions"
import type { ProfileMistake, RecordPeriod } from "@/registry/default/lib/agent-profile"
import { groups } from "@/demo/permissions"

const today = new Date()
/** A day before today, so the demo never looks old. */
const ago = (days: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - days, 11)

// The totals match the demo of the corrections log: 79 runs, 48 checked, 11 of them corrected.
const periods: RecordPeriod[] = [
  { from: ago(30), to: ago(25), total: 12, checked: 9, corrected: 2 },
  { from: ago(24), to: ago(19), total: 14, checked: 8, corrected: 2 },
  { from: ago(18), to: ago(13), total: 16, checked: 10, corrected: 1 },
  { from: ago(12), to: ago(7), total: 18, checked: 10, corrected: 2 },
  { from: ago(6), to: ago(0), total: 19, checked: 11, corrected: 4 },
]

const mistakes: ProfileMistake[] = [
  { mistake: { id: "part-refund", label: "Refunds the full order when one item is broken" }, state: "back", runs: 5, runsSinceFix: 2 },
  { mistake: { id: "promise", label: "Promises a date nobody confirmed" }, state: "repeats", runs: 3, runsSinceFix: 0 },
  { mistake: { id: "formal", label: "Too formal with regular customers" }, state: "holding", runs: 2, runsSinceFix: 0 },
  { mistake: { id: "contact", label: "Uses an old billing contact" }, state: "few", runs: 1, runsSinceFix: 0 },
]

type ProfileDemoProps = Pick<AgentProfileProps, "onOpenPermissions" | "onOpenCorrections" | "className"> & {
  rules: PermissionRules
}

export function ProfileDemo({ rules, ...props }: ProfileDemoProps) {
  return (
    <AgentProfile
      name="Support"
      purpose="Answers customers about orders, refunds and deliveries."
      owner="Lea Brandt"
      workingOn="Reply to Ines Calder"
      lastChange={{
        at: ago(14),
        text: "Refund only the damaged item, unless the customer returns everything.",
        checkedSince: 21,
      }}
      groups={groups}
      rules={rules}
      records={{
        refund: { total: 26, checked: 14, corrected: 5 },
        reply: { total: 41, checked: 29, corrected: 5 },
        "bulk-email": { total: 3, checked: 0, corrected: 0 },
        plan: { total: 4, checked: 4, corrected: 0 },
        discount: { total: 0, checked: 0, corrected: 0 },
        delete: { total: 0, checked: 0, corrected: 0 },
        read: null,
      }}
      access={[
        { id: "orders", label: "Orders", level: "change", detail: "Status and address, until the parcel ships", lastUsed: ago(0) },
        { id: "inbox", label: "Support inbox", level: "change", detail: "Can send from the support address", personalData: "Everything customers write", lastUsed: ago(0) },
        { id: "payments", label: "Payments", level: "change", detail: "Refunds only", lastUsed: ago(1) },
        { id: "customers", label: "Customers", level: "read", personalData: "Names, emails and addresses", lastUsed: ago(0) },
        { id: "stock", label: "Warehouse stock", level: "read", lastUsed: null },
        { id: "carrier", label: "Carrier account", level: "unknown", detail: "The carrier does not say what this key allows. So far it was only used to track parcels.", lastUsed: ago(2) },
        { id: "cards", label: "Full card numbers", level: "none", detail: "It only gets the last 4 digits" },
      ]}
      periods={periods}
      periodLabel="in the last 30 days"
      mistakes={mistakes}
      {...props}
    />
  )
}
