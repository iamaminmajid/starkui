import { useEffect, useState } from "react"

import { HumanHandoff, type HandoffStatus } from "@/registry/default/components/human-handoff"
import { AgentSteps, type AgentStep } from "@/registry/default/components/agent-steps"
import type { Handoff, HandoffAnswers } from "@/registry/default/lib/human-handoff"

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const steps: (AgentStep & { status: "done" | "failed" })[] = [
  { id: "1", label: "Read the email", seconds: 6, status: "done" },
  { id: "2", label: "Found the refund", detail: "€129.00, sent 2 December", seconds: 11, status: "done" },
  { id: "3", label: "Looked for a returned payment", detail: "none", seconds: 19, status: "done" },
  { id: "4", label: "Asked the bank", detail: "refused to answer", seconds: 48, status: "failed" },
]

export const handoffRun = { id: "handoff", title: "Find a missing refund", detail: "Support, 2 hr ago" }

const handoff: Handoff = {
  title: "Find Tomas Reuter’s missing refund",
  reason: "I stopped because the bank only answers a named contact, and I am not one.",
  open: [
    {
      id: "where",
      question: "Where are the €129.00 now?",
      why: "The bank can trace the payment, but only for a named contact.",
      who: "Priya in finance",
    },
    {
      id: "again",
      question: "Should we refund him again before the bank answers?",
      why: "If the first refund still arrives, he is paid twice.",
      who: "whoever approves refunds",
    },
  ],
  changes: [
    { id: "reply", label: "Told Tomas we are looking into it", detail: "Email, today at 09:14" },
    { id: "hold", label: "Paused the reminder for his open invoice", detail: "Until 9 January" },
  ],
  known: [
    {
      id: "sent",
      text: "We sent €129.00 on 2 December.",
      source: { title: "Payments", meta: "2 December", excerpt: "Refund €129.00 to card ending 4410. Status: sent." },
    },
    {
      id: "back",
      text: "The money has not come back to us.",
      source: { title: "Bank account", meta: "2 to 26 December", excerpt: "No incoming payment of €129.00 in this period." },
    },
    {
      id: "card",
      text: "His old card was replaced in November.",
      source: { title: "Email from Tomas", meta: "today", checked: false, excerpt: "Only Tomas says so. I could not confirm it with the bank." },
    },
  ],
  tried: [
    { id: "trace", label: "Asked the bank to trace the payment", result: "They only talk to a named contact.", outcome: "failed" },
    { id: "returned", label: "Looked for a returned payment", result: "There is none so far.", outcome: "worked" },
    { id: "statement", label: "Asked Tomas for a bank statement", result: "He has not replied yet.", outcome: "unfinished" },
  ],
}

export type HandoffDemoProps = {
  /** Skips the agent's work and shows the note right away. */
  instant?: boolean
  status?: HandoffStatus
  onStatusChange?: (status: HandoffStatus) => void
  answers?: HandoffAnswers
  onAnswersChange?: (answers: HandoffAnswers) => void
}

export function HandoffDemo({ instant = false, status, onStatusChange, answers, onAnswersChange }: HandoffDemoProps) {
  const [shown, setShown] = useState<AgentStep[]>(instant ? steps : [])
  const [working, setWorking] = useState(!instant)

  useEffect(() => {
    if (instant) return
    let stopped = false
    const play = async () => {
      for (let i = 0; i < steps.length; i++) {
        const step = steps[i]!
        setShown([...steps.slice(0, i), { ...step, status: "running" }])
        await wait(step.status === "failed" ? 1300 : 650)
        if (stopped) return
        setShown(steps.slice(0, i + 1))
      }
      await wait(450)
      if (!stopped) setWorking(false)
    }
    void play()
    return () => {
      stopped = true
    }
  }, [instant])

  return (
    <main className="min-h-0 flex-1 px-4 pt-7 md:overflow-auto md:px-6">
      <div className="mx-auto max-w-155">
        <div className="mb-1.5 text-xs text-muted-foreground">Tomas Reuter by email</div>
        <p className="mb-6.5 w-fit max-w-[88%] rounded-2xl rounded-bl-md bg-muted px-4 py-2.5 text-sm/5.5">
          You told me my refund was sent on 2 December. It’s still not here. My bank gave me a new card last month, could that be why?
        </p>
        <AgentSteps steps={shown} working={working} className="mb-7" />
        {!working && (
          <HumanHandoff
            handoff={handoff}
            meta="The agent stopped 2 hr ago"
            defaultStatus={status}
            onStatusChange={onStatusChange}
            defaultAnswers={answers}
            onAnswersChange={onAnswersChange}
            onTakeOver={() => wait(400)}
            onGiveBack={() => wait(700)}
            onSolved={() => wait(700)}
          />
        )}
      </div>
    </main>
  )
}
