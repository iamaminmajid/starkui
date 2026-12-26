import { useEffect, type Dispatch, type SetStateAction } from "react"

import { ToolCall } from "@/registry/default/components/tool-call"
import type { ToolCallData } from "@/registry/default/lib/tool-call"
import { cn } from "@/lib/utils"

// Made-up calls from one support case.
export const startCalls: ToolCallData[] = [
  {
    id: "order",
    title: "Find order #20871",
    tool: "orders.get",
    status: "done",
    seconds: 1,
    effect: { type: "read" },
    input: { order_id: "20871" },
    output: {
      order_id: "20871",
      customer: "Mira Osei",
      item: "Storage jar with lid, large",
      total: "€84.00",
      delivered: "2026-12-19",
      address: { street: "Lindenstraße 8", city: "Leipzig", country: "DE" },
    },
  },
  {
    id: "emails",
    title: "Search the emails from Mira Osei",
    tool: "mail.search",
    status: "done",
    seconds: 3,
    effect: { type: "read" },
    notRead: "64 emails were found. The agent only read the newest 20.",
    input: { from: "mira.osei@example.com", limit: 20 },
    output: Array.from({ length: 20 }, (_, index) => ({ id: `m-${640 - index}`, subject: index === 0 ? "The lid is cracked" : `Older email ${index}` })),
  },
  {
    id: "refund",
    title: "Refund €84.00",
    tool: "payments.refund",
    status: "done",
    seconds: 4,
    effect: {
      type: "changed",
      changes: [
        { label: "Refunded", before: "€0.00", after: "€84.00" },
        { label: "Payment status", before: "Paid", after: "Refunded" },
      ],
      confirmed: "it read the payment again after the refund.",
      note: "Can’t be undone.",
    },
    input: { payment_id: "pay_7Qd21", amount: 8400, reason: "Lid arrived cracked", api_key: "not-a-real-key" },
    output: { refund_id: "re_90412", status: "succeeded", amount: 8400 },
  },
  {
    id: "reserve",
    title: "Put a new lid aside",
    tool: "warehouse.reserve",
    status: "unanswered",
    seconds: 30,
    input: { sku: "LID-L-02", quantity: 1, order_id: "20871" },
  },
  {
    id: "phone",
    title: "Save the new phone number",
    tool: "customers.update",
    status: "failed",
    seconds: 1,
    effect: { type: "none", reason: "The customer record is the same as before." },
    input: { customer_id: "c-1182", phone: "0341 55" },
    error: "422: phone must have at least 7 digits",
  },
  {
    id: "send",
    title: "Email Mira Osei",
    tool: "mail.send",
    status: "running",
    input: {
      to: "mira.osei@example.com",
      subject: "Your refund for order #20871",
      body: "Hi Mira,\n\nSorry about the cracked lid. We refunded €84.00 to your card. It can take up to five days to show.\n\nThe support team",
    },
  },
]

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

type ToolCallsDemoProps = {
  calls: ToolCallData[]
  onCallsChange: Dispatch<SetStateAction<ToolCallData[]>>
  className?: string
}

export function ToolCallsDemo({ calls, onCallsChange, className }: ToolCallsDemoProps) {
  const change = (id: string, next: Partial<ToolCallData>) =>
    onCallsChange((all) => all.map((call) => (call.id === id ? { ...call, ...next } : call)))

  const sending = calls.some((call) => call.status === "running")
  useEffect(() => {
    if (!sending) return
    const timer = setTimeout(
      () =>
        change("send", {
          status: "done",
          seconds: 5,
          effect: { type: "changed", changes: [{ label: "Sent emails", before: null, after: "1 to mira.osei@example.com" }], note: "Can’t be undone." },
          output: { accepted: true, message_id: "msg_5512" },
        }),
      5000
    )
    return () => clearTimeout(timer)
  }, [sending])

  return (
    <div className={cn("space-y-2", className)}>
      {calls.map((call) => (
        <ToolCall
          key={call.id}
          call={call}
          defaultOpen={call.id === "refund"}
          labels={{ amount: "Amount in cents", sku: "Item number" }}
          onCheckedChange={async (checked) => {
            await wait(500)
            change(call.id, { checkedBy: checked ? "you" : undefined })
          }}
        />
      ))}
    </div>
  )
}
