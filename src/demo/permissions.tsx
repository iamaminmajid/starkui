import { CreditCard, Database, Mail, MessageSquare, Percent, Trash2, Undo2 } from "lucide-react"

import type { PermissionGroup } from "@/registry/default/components/agent-permissions"
import type { PermissionRules } from "@/registry/default/lib/agent-permissions"

export const groups: PermissionGroup[] = [
  {
    label: "Money",
    actions: [
      {
        id: "refund",
        label: "Refund an order",
        description: "Sends money back to the original card",
        note: "You approved 38 of 40 last month",
        icon: <Undo2 />,
        limit: { default: 50, max: 1000, prefix: "€" },
      },
      {
        id: "discount",
        label: "Give a discount",
        description: "On the customer’s next order",
        icon: <Percent />,
        limit: { default: 10, max: 100, suffix: "%" },
      },
      { id: "plan", label: "Change a plan", description: "Seats, price or billing period", icon: <CreditCard /> },
    ],
  },
  {
    label: "Customers",
    actions: [
      { id: "reply", label: "Reply to a customer", description: "One person at a time", icon: <MessageSquare /> },
      {
        id: "bulk-email",
        label: "Email many people",
        description: "The same message to a group",
        icon: <Mail />,
        limit: { default: 50, max: 10000, suffix: " people" },
      },
    ],
  },
  {
    label: "Data",
    actions: [
      { id: "read", label: "Read orders and customers", icon: <Database /> },
      { id: "delete", label: "Delete a customer", description: "Removes all their data", icon: <Trash2 />, locked: "Set by your company" },
    ],
  },
]

export const startRules: PermissionRules = {
  refund: { mode: "allow", limit: 50 },
  discount: { mode: "never" },
  plan: { mode: "ask" },
  reply: { mode: "allow" },
  "bulk-email": { mode: "allow", limit: 50 },
  read: { mode: "allow" },
  delete: { mode: "never" },
}
