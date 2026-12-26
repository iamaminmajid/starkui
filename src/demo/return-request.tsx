import { useEffect, useState } from "react"

import { AgentSteps } from "@/registry/default/components/agent-steps"
import { ApprovalBar, type ApprovalStatus } from "@/registry/default/components/approval-bar"
import { ConflictingSources } from "@/registry/default/components/conflicting-sources"
import { StreamingAnswer } from "@/registry/default/components/streaming-answer"
import {
  noChoice,
  openConflicts,
  whatCounts,
  type ConflictingDocument,
  type DocumentChoice,
  type DocumentConflict,
} from "@/registry/default/lib/document-conflicts"
import type { DemoRun } from "@/demo/runs"
import { useDemoRun } from "@/demo/use-demo-run"

export const returnRun = { id: "return", title: "Answer a return request", detail: "Support, 38 min ago" }

const play: Pick<DemoRun, "steps" | "sources" | "answer"> = {
  steps: [
    { id: "1", label: "Read the email", seconds: 6 },
    { id: "2", label: "Found the order", detail: "delivered 21 days ago", seconds: 9 },
    { id: "3", label: "Read the help page", detail: "about returns", seconds: 8 },
    { id: "4", label: "Read the terms", detail: "9 of 10 pages", seconds: 21, failed: true },
  ],
  sources: [],
  answer: "The help page and the terms give Karl **different answers**, so I have not replied yet.",
}

const documents: [ConflictingDocument, ConflictingDocument] = [
  {
    id: "help",
    title: "Help page: Returns",
    facts: [
      { label: "Last changed", value: "3 December 2026" },
      { label: "Approved by" },
      { label: "Customers see it", value: "On the website" },
    ],
  },
  {
    id: "terms",
    title: "Terms and conditions",
    facts: [
      { label: "Last changed", value: "12 January 2025" },
      { label: "Approved by", value: "Katrin Arndt, Legal" },
      { label: "Customers see it", value: "At checkout" },
    ],
    unread: "Page 10 is a scan I couldn’t read. It may say more about returns.",
  },
]

const conflicts: DocumentConflict[] = [
  {
    id: "days",
    question: "How long can it be sent back?",
    passages: {
      help: {
        place: "First paragraph",
        says: "30 days",
        text: "You have 30 days to change your mind.",
        after: "The time starts when your parcel arrives.",
        leadsTo: "Karl has 9 days left.",
      },
      terms: {
        place: "Section 7.1",
        before: "The customer may withdraw from the purchase without giving a reason.",
        says: "14 days",
        text: "The withdrawal period is 14 days from delivery.",
        leadsTo: "Karl is 7 days late.",
      },
    },
  },
  {
    id: "built",
    question: "Can it be sent back once it is built?",
    passages: {
      help: {
        place: "Questions, number 4",
        before: "Already put it together?",
        says: "No problem",
        text: "No problem, we take it back built or in parts.",
        leadsTo: "We take the chair as it is.",
      },
      terms: {
        place: "Section 7.4",
        says: "unused and in their original packaging",
        text: "Goods must be returned unused and in their original packaging.",
        after: "Otherwise the seller may refuse the return.",
        leadsTo: "We can refuse the chair.",
      },
    },
  },
  {
    id: "shipping",
    question: "Who pays for sending it back?",
    passages: {
      help: {
        place: "Second paragraph",
        says: "Returns are free",
        text: "Returns are free.",
        after: "We email you a label within a day.",
        leadsTo: "We pay €14.90.",
      },
      terms: {
        place: "Section 7.3",
        says: "The customer bears the cost",
        text: "The customer bears the cost of returning the goods.",
        leadsTo: "Karl pays €14.90.",
      },
    },
  },
]

/** What the agent makes of the decisions. A real agent gets `whatCounts()` and writes this itself. */
function replyFor(choice: DocumentChoice) {
  const all = whatCounts(conflicts, choice)
  const [days, built, shipping] = all
  if (all.some((item) => item.documentId === null))
    return `I’ll answer Karl with what you decided:\n\n${all.map((item) => `- **${item.question}** ${item.text}`).join("\n")}`
  if (days!.documentId === "terms")
    return "I’ll tell Karl that he **can’t send the chair back**. It came 21 days ago, and he had 14."
  if (built!.documentId === "terms")
    return "I’ll tell Karl that he **can’t send the chair back**, because he has already built it. He is still within the 30 days."
  return `I’ll tell Karl that he **can send the chair back** until 4 January, already built. ${
    shipping!.documentId === "help" ? "We pay for it, so I’ll add a label." : "Sending it costs him €14.90."
  }`
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export type ReturnRequestDemoProps = {
  /** Shows everything at once, for a run the person has already seen. */
  instant?: boolean
  choice?: DocumentChoice
  onChoiceChange?: (choice: DocumentChoice) => void
  outcome?: "done" | "rejected"
  onOutcome?: (outcome: "done" | "rejected") => void
}

export function ReturnRequestDemo({ instant = false, choice: startChoice = noChoice, onChoiceChange, outcome, onOutcome }: ReturnRequestDemoProps) {
  const { steps, text, phase } = useDemoRun(play, instant)
  const [found, setFound] = useState(instant ? conflicts.length : 0)
  const [choice, setChoice] = useState(startChoice)
  const [status, setStatus] = useState<ApprovalStatus>(outcome ?? "waiting")
  const comparing = found < conflicts.length
  const decided = !comparing && openConflicts(conflicts, choice).length === 0

  useEffect(() => {
    if (phase !== "ready" || !comparing) return
    const timer = setTimeout(() => setFound((count) => count + 1), 900)
    return () => clearTimeout(timer)
  }, [phase, comparing, found])

  return (
    <main className="min-h-0 flex-1 px-4 pt-7 pb-5 md:overflow-auto md:px-6">
      <div className="mx-auto max-w-200">
        <div className="mb-1.5 text-xs text-muted-foreground">Karl Pohl by email</div>
        <p className="mb-6.5 w-fit max-w-[88%] rounded-2xl rounded-bl-md bg-muted px-4 py-2.5 text-sm/5.5">
          The desk chair came on the 5th, but it’s too wide for my desk. I’ve already built it. Can I still send it back?
        </p>
        <AgentSteps steps={steps} working={phase === "working"} className="mb-4.5" />
        <StreamingAnswer text={text} streaming={phase !== "ready"} />
        {phase === "ready" && (
          <ConflictingSources
            title="Which document counts for Karl?"
            reason="The help page is newer, but I can’t tell if anyone approved it or if it was meant to replace the terms."
            documents={documents}
            conflicts={conflicts.slice(0, found)}
            comparing={comparing}
            choice={choice}
            onChoiceChange={(next) => {
              setChoice(next)
              onChoiceChange?.(next)
            }}
            offerNextTime
            locked={status !== "waiting"}
            className="mt-6"
          />
        )}
        {decided && (
          <>
            <StreamingAnswer key={replyFor(choice)} text={replyFor(choice)} className="mt-6" />
            <ApprovalBar
              title="Reply to Karl"
              description="By email, based on what you decided."
              warning="Page 10 of the terms was not read."
              approveLabel="Send"
              shortcut
              runningTitle="Sending the reply"
              doneTitle="Reply sent"
              rejectedText="Karl did not get a reply."
              defaultStatus={outcome}
              onApprove={() => wait(1000)}
              onReject={() => onOutcome?.("rejected")}
              onStatusChange={(next) => {
                setStatus(next)
                if (next === "done") onOutcome?.("done")
              }}
              className="mt-6"
            />
          </>
        )}
      </div>
    </main>
  )
}
