import { useState } from "react"

import { ApprovalInbox } from "@/registry/default/components/approval-inbox"
import { whyAsked, type PermissionRules } from "@/registry/default/lib/agent-permissions"
import type { ApprovalRequest } from "@/registry/default/lib/approval-inbox"
import { groups, startRules } from "@/demo/permissions"

type DemoRequest = Omit<ApprovalRequest, "deadline"> & {
  /** Minutes from when the demo opens. */
  due?: number
  permission?: { id: string; amount?: number }
}

const demoRequests: DemoRequest[] = [
  {
    id: "note",
    title: "Add a delivery note to order #20911",
    detail: "Support, for Ana Duarte",
    risk: "low",
    undoable: true,
    unchecked: [],
    reason: "She asked for the parcel to be left with a neighbor.",
    due: 190,
  },
  {
    id: "seats",
    title: "Change to 40 seats",
    detail: "Billing, for Halden Logistics",
    approveLabel: "Change plan",
    risk: "medium",
    undoable: false,
    unchecked: ["J. Brandt is not on the list of people who may order this."],
    permission: { id: "plan" },
    due: 6 * 24 * 60,
    ifMissed: "They start January with 24 seats.",
  },
  {
    id: "address",
    title: "Move a delivery to 30 December",
    detail: "Support, for Lena Fischer",
    risk: "low",
    undoable: true,
    unchecked: [],
    reason: "She is away on the 29th and asked for one day later.",
    due: 45,
    ifMissed: "It arrives on 29 December.",
  },
  {
    id: "email",
    title: "Email 212 people",
    detail: "Operations, about the closed Hamburg depot",
    approveLabel: "Send",
    risk: "high",
    undoable: false,
    unchecked: ["The last day to change an address. The carrier notice does not give one."],
    permission: { id: "bulk-email", amount: 212 },
    due: 38,
    ifMissed: "Customers don’t hear about the delay today, which we promise them.",
  },
  {
    id: "tags",
    title: "Mark 14 orders as gifts",
    detail: "Operations",
    risk: "low",
    undoable: true,
    unchecked: [],
    reason: "All 14 customers ticked the gift box at checkout.",
  },
  {
    id: "refund",
    title: "Refund €84.00",
    detail: "Support, for Mira Osei",
    approveLabel: "Refund",
    risk: "medium",
    undoable: false,
    unchecked: ["If a replacement is already on its way. The warehouse did not answer."],
    permission: { id: "refund", amount: 84 },
    due: 26 * 60,
  },
  {
    id: "invoice",
    title: "Send a copy of invoice 4417",
    detail: "Billing, for Halden Logistics",
    approveLabel: "Send",
    risk: "low",
    undoable: false,
    unchecked: [],
    reason: "Their billing contact asked for it this morning.",
  },
  {
    id: "hold",
    title: "Hold parcel #20902 at the depot",
    detail: "Operations, for Tom Reyes",
    approveLabel: "Hold",
    risk: "medium",
    undoable: true,
    unchecked: [],
    reason: "He moved last week, and the parcel has his old address.",
    due: -12,
    ifMissed: "The parcel leaves with the next truck.",
  },
  {
    id: "reminders",
    title: "Pause payment reminders for 7 days",
    detail: "Billing, for Norde Studio",
    risk: "low",
    undoable: true,
    unchecked: [],
    reason: "They paid today. The bank needs a few days to show it.",
    due: 600,
  },
]

const actions = groups.flatMap((group) => group.actions)
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export type InboxDemoProps = {
  rules?: PermissionRules
  /** Requests that belong to a run in the demo can be opened there. */
  onOpenRun?: (id: string) => void
}

export function InboxDemo({ rules = startRules, onOpenRun }: InboxDemoProps) {
  const [openedAt] = useState(() => Date.now())
  const requests = demoRequests.map(({ due, permission, ...request }): ApprovalRequest => {
    const action = actions.find((entry) => entry.id === permission?.id)
    const asked = action && whyAsked(action, rules[action.id], permission?.amount)
    return {
      ...request,
      reason: asked ?? request.reason,
      deadline: due === undefined ? undefined : openedAt + due * 60_000,
    }
  })

  return (
    <ApprovalInbox
      requests={requests}
      onApprove={() => wait(1200)}
      onReject={() => {}}
      onOpenRun={onOpenRun && ((request) => onOpenRun(request.id))}
    />
  )
}
