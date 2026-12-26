import { ApprovalInbox } from "@/registry/default/components/approval-inbox"
import { whyAsked, type PermissionRules } from "@/registry/default/lib/agent-permissions"
import type { ApprovalRequest } from "@/registry/default/lib/approval-inbox"
import { groups } from "@/demo/permissions"

type DemoRequest = Omit<ApprovalRequest, "deadline"> & {
  /** Minutes from when the demo opens. */
  due?: number
  permission?: { id: string; amount?: number }
}

export const demoRequests: DemoRequest[] = [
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
    runId: "seats",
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
    runId: "email",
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
    runId: "refund",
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

// Deadlines count from when the demo opened, so they keep running while another screen is open.
const openedAt = Date.now()

export type InboxDemoProps = {
  /** The current permissions. They decide which reason is shown. */
  rules: PermissionRules
  /** What was already handled, here or on the page of a run. */
  outcomes: Record<string, unknown>
  onOutcome: (id: string, outcome: "done" | "rejected") => void
  onOpenRun: (id: string) => void
  className?: string
}

export function InboxDemo({ rules, outcomes, onOutcome, onOpenRun, className }: InboxDemoProps) {
  const requests = demoRequests
    .filter((request) => !outcomes[request.id])
    .map(({ due, permission, ...request }): ApprovalRequest => {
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
      onApprove={async (request) => {
        await wait(1200)
        onOutcome(request.id, "done")
      }}
      onReject={(request) => onOutcome(request.id, "rejected")}
      onOpenRun={(request) => onOpenRun(request.runId!)}
      className={className}
    />
  )
}
