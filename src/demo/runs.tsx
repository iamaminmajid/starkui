import type { ReactNode } from "react"
import { Mail, MapPin, Package, ScrollText } from "lucide-react"

import type { AgentStep } from "@/registry/default/components/agent-steps"
import type { DraftReviewProps } from "@/registry/default/components/draft-review"
import type { Source } from "@/registry/default/components/sources"

export type DemoRun = {
  id: string
  title: string
  detail: string
  from: string
  message: string
  steps: (Omit<AgentStep, "status"> & { failed?: boolean; source?: string })[]
  answer: string
  sources: Source[]
  /** Which permission this run needs, and for how much. */
  permission: { id: string; amount?: number }
  /** What the agent wants to send, if it wants to send something. */
  draft?: Pick<DraftReviewProps, "title" | "details" | "fields" | "original" | "doubts">
  approval: { title: string; description?: string; warning?: ReactNode; approveLabel: string; runningTitle: string; doneTitle: string }
}

export const runs: DemoRun[] = [
  {
    id: "refund",
    title: "Refund Mira Osei",
    detail: "Support, 4 min ago",
    from: "Mira Osei by email",
    message:
      "Hi, my storage set came yesterday. The box looked fine but the big lid is cracked right through. Can I get my money back?",
    steps: [
      { id: "1", label: "Read the email", detail: "1 photo", seconds: 8, source: "email" },
      { id: "2", label: "Found the order", detail: "#20871, €84.00", seconds: 14 },
      { id: "3", label: "Read the refund policy", detail: "section 3", seconds: 12, source: "policy" },
      { id: "4", label: "Asked the warehouse", detail: "no answer after 3 tries", seconds: 46, failed: true, source: "warehouse" },
    ],
    answer:
      "The lid arrived cracked, and Mira reported it one day after delivery. [[email]] That is inside the 14 days for damaged goods, so she should get the full **€84.00** back. [[policy]]\n\nI could not find out if someone already sent her a replacement. [[warehouse]]",
    sources: [
      { id: "email", title: "Email", meta: "Today", icon: <Mail />, excerpt: <>“The box looked fine but the <strong>big lid is cracked</strong> right through.”</> },
      { id: "policy", title: "Refund policy", meta: "Section 3", icon: <ScrollText />, excerpt: <>Damaged goods are refunded in full if <strong>reported within 14 days</strong> of delivery.</> },
      { id: "warehouse", title: "Warehouse", icon: <Package />, checked: false, excerpt: <><strong>No answer after 3 tries.</strong> Ask Jonas in the warehouse, or try again later.</> },
    ],
    permission: { id: "refund", amount: 84 },
    approval: {
      title: "Refund €84.00",
      description: "To the original card. Can’t be undone.",
      warning: "Check that no replacement is on its way.",
      approveLabel: "Refund",
      runningTitle: "Refunding €84.00",
      doneTitle: "€84.00 refunded",
    },
  },
  {
    id: "email",
    title: "Email 212 customers",
    detail: "Operations, 26 min ago",
    from: "Carrier notice",
    message: "Hamburg depot closed. All parcels move to 29 December.",
    steps: [
      { id: "1", label: "Read the notice", seconds: 6, source: "notice" },
      { id: "2", label: "Matched open orders", detail: "221 in Hamburg", seconds: 38 },
      { id: "3", label: "Read the delivery promise", detail: "section 1", seconds: 7, source: "promise" },
      { id: "4", label: "Removed open complaints", detail: "9 people", seconds: 16, source: "complaints" },
      { id: "5", label: "Looked for the last day to change an address", detail: "not in the notice", seconds: 11, failed: true, source: "deadline" },
      { id: "6", label: "Wrote the email", seconds: 22 },
    ],
    answer:
      "The carrier moved every Hamburg parcel to **29 December**. [[notice]] We promise to tell customers on the day we learn about a delay, so this should go out tonight. [[promise]]\n\nI left out **9 people** with open complaints. They need a personal reply. [[complaints]]\n\nThe email says people can change their address until 27 December. I took that from an older email and could not confirm it. [[deadline]]",
    sources: [
      { id: "notice", title: "Carrier notice", meta: "Today", icon: <Mail />, excerpt: <>Depot closed. <strong>All parcels move</strong> to 29 December.</> },
      { id: "promise", title: "Delivery promise", meta: "Section 1", icon: <ScrollText />, excerpt: <>We tell customers <strong>on the day we learn</strong> of any delay.</> },
      { id: "complaints", title: "Complaints", meta: "9 matches", icon: <Package />, excerpt: <>221 orders checked, <strong>9 with an open complaint</strong>.</> },
      { id: "deadline", title: "Address changes", icon: <MapPin />, checked: false, excerpt: <><strong>The notice gives no last day.</strong> The carrier’s service desk can confirm it.</> },
    ],
    permission: { id: "bulk-email", amount: 212 },
    draft: {
      title: "Email",
      details: [{ label: "To", value: "212 customers with a parcel in Hamburg" }],
      fields: [
        { id: "subject", label: "Subject" },
        { id: "body", label: "Message", multiline: true },
      ],
      original: {
        subject: "Your order arrives on 29 December",
        body: "Hello,\n\nYour order will arrive later than planned. Our carrier had to close its Hamburg depot, so your parcel now arrives on 29 December.\n\nYou can still change your delivery address until 27 December. Just reply to this email.\n\nWe are sorry for the wait.\n\nYour customer support team",
      },
      doubts: [
        { id: "deadline", fieldId: "body", text: "until 27 December", note: "This is from an older email. The carrier notice gives no last day." },
      ],
    },
    approval: {
      title: "Email 212 people",
      approveLabel: "Send",
      runningTitle: "Sending 212 emails",
      doneTitle: "212 emails sent",
    },
  },
  {
    id: "seats",
    title: "Add 16 seats",
    detail: "Billing, 1 hr ago",
    from: "J. Brandt, Halden Logistics",
    message: "We have 16 people joining in January, please add seats for them.",
    steps: [
      { id: "1", label: "Read the request", seconds: 7, source: "request" },
      { id: "2", label: "Checked the plan", detail: "24 seats, €480 a month", seconds: 10 },
      { id: "3", label: "Read the billing terms", detail: "section 5", seconds: 9, source: "terms" },
      { id: "4", label: "Looked up the sender", detail: "not a billing contact", seconds: 12, failed: true, source: "contacts" },
    ],
    answer:
      "Halden Logistics wants **16 more seats** for January. [[request]]\n\n| | Now | From 1 January |\n|---|---:|---:|\n| Seats | 24 | 40 |\n| Price per month | €480 | €800 |\n\nNew seats are charged from the next billing period. [[terms]]\n\nJ. Brandt is not on their list of billing contacts, so I can’t tell if they may order this. [[contacts]]",
    sources: [
      { id: "request", title: "Email", meta: "Today", icon: <Mail />, excerpt: <>“We have <strong>16 people joining</strong> in January.”</> },
      { id: "terms", title: "Billing terms", meta: "Section 5", icon: <ScrollText />, excerpt: <>Added seats are charged from the <strong>next billing period</strong>.</> },
      { id: "contacts", title: "Permission to order", icon: <Package />, checked: false, excerpt: <><strong>J. Brandt is not listed.</strong> The billing contact is Anke Vogt.</> },
    ],
    permission: { id: "plan" },
    approval: {
      title: "Change to 40 seats",
      description: "€800 a month from 1 January",
      warning: "Confirm with a billing contact first.",
      approveLabel: "Change plan",
      runningTitle: "Changing the plan",
      doneTitle: "Plan changed to 40 seats",
    },
  },
]
