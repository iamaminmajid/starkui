import { useEffect, useMemo, useState } from "react"
import { FileText, Landmark, Mail } from "lucide-react"

import { AgentsDisagree } from "@/registry/default/components/agents-disagree"
import type { Source } from "@/registry/default/components/sources"
import { StreamingAnswer } from "@/registry/default/components/streaming-answer"
import {
  finalAnswers,
  openDifferences,
  type AnsweringAgent,
  type ComparedPoint,
  type Settlements,
} from "@/registry/default/lib/agent-answers"

const agents: AnsweringAgent[] = [
  { id: "contracts", name: "Contracts", detail: "Read the lease" },
  { id: "finance", name: "Finance", detail: "Read payments and emails" },
  { id: "second", name: "Second opinion", detail: "Same files, another model" },
]

const sources: Source[] = [
  {
    id: "notice",
    title: "Lease",
    meta: "Section 4",
    icon: <FileText />,
    excerpt: <>“Either side may end this lease with <strong>six months’ notice</strong> to the end of a quarter.”</>,
  },
  {
    id: "summary",
    title: "Summary of the lease",
    meta: "Written in 2023",
    icon: <FileText />,
    excerpt: <>“Notice: <strong>three months</strong> to the end of a quarter.”</>,
  },
  {
    id: "fee",
    title: "Lease",
    meta: "Section 9",
    icon: <FileText />,
    excerpt: <>“On early exit the tenant pays <strong>three months’ rent</strong>.”</>,
  },
  {
    id: "email",
    title: "Email from the landlord",
    meta: "March 2024",
    icon: <Mail />,
    excerpt: <>“If you ever want to leave early, <strong>two months’ rent</strong> is fine with us.”</>,
  },
  { id: "rent", title: "Lease", meta: "Section 3", icon: <FileText />, excerpt: <>“The rent is <strong>€6,200</strong> per month.”</> },
  { id: "bank", title: "Bank statements", meta: "January to December", icon: <Landmark />, excerpt: <>12 payments of <strong>€6,200</strong>.</> },
  { id: "deposit", title: "Lease", meta: "Section 6", icon: <FileText />, excerpt: <>“The tenant pays a deposit of <strong>€15,000</strong>.”</> },
]

const allPoints: ComparedPoint[] = [
  {
    id: "date",
    label: "Earliest day we can leave",
    answers: [
      {
        id: "june",
        text: "30 June 2027",
        positions: [
          { agentId: "contracts", sourceIds: ["notice"], words: "Notice given now takes effect at the end of the second quarter, so 30 June 2027." },
          { agentId: "second", sourceIds: ["notice"], words: "Six months from today is 26 June. The quarter ends on 30 June." },
        ],
      },
      {
        id: "march",
        text: "31 March 2027",
        positions: [{ agentId: "finance", sourceIds: ["summary"], words: "Three months’ notice, so we are out by the end of March." }],
      },
    ],
    possibleReason: "the summary was written by hand and may have the wrong notice period.",
  },
  {
    id: "cost",
    label: "Cost of leaving early",
    answers: [
      { id: "three", text: "€18,600", positions: [{ agentId: "contracts", sourceIds: ["fee"], words: "Three times the monthly rent of €6,200." }] },
      { id: "two", text: "€12,400", positions: [{ agentId: "finance", sourceIds: ["email"], words: "The landlord offered two months’ rent, which is €12,400." }] },
    ],
    possibleReason: "the email is newer than the lease, but it may not be enough to change it.",
    noAnswer: [{ agentId: "second", reason: "It could not open the addition to the lease from 2024." }],
  },
  {
    id: "rent",
    label: "Rent per month",
    answers: [
      {
        id: "rent",
        text: "€6,200",
        positions: [
          { agentId: "contracts", sourceIds: ["rent"] },
          { agentId: "finance", sourceIds: ["bank"] },
          { agentId: "second", sourceIds: ["rent"] },
        ],
      },
    ],
  },
  {
    id: "deposit",
    label: "Deposit we get back",
    answers: [
      {
        id: "deposit",
        text: "€15,000",
        positions: agents.map((agent) => ({ agentId: agent.id, sourceIds: ["deposit"] })),
      },
    ],
  },
  {
    id: "sublet",
    label: "Renting it out instead",
    answers: [
      {
        id: "sublet",
        text: "Allowed if the landlord agrees",
        positions: [
          { agentId: "finance", words: "This is usually possible with the landlord’s consent." },
          { agentId: "second", words: "Most leases allow it if the landlord agrees." },
        ],
      },
    ],
    noAnswer: [{ agentId: "contracts", reason: "The lease says nothing about it." }],
  },
]

/** Plays the agents finishing one after the other. Add a `key` to play it again. */
export function SecondOpinionDemo({ className }: { className?: string }) {
  const [finished, setFinished] = useState(0)
  const [settlements, setSettlements] = useState<Settlements>({})
  const ready = finished >= agents.length

  useEffect(() => {
    if (ready) return
    const timer = setTimeout(() => setFinished((count) => count + 1), 1500)
    return () => clearTimeout(timer)
  }, [finished, ready])

  const current = useMemo(() => agents.map((agent, index) => ({ ...agent, status: index < finished ? ("done" as const) : ("working" as const) })), [finished])
  const points = useMemo(() => {
    const done = new Set(agents.slice(0, finished).map((agent) => agent.id))
    return allPoints
      .map((point) => ({
        ...point,
        answers: point.answers.map((answer) => ({ ...answer, positions: answer.positions.filter((position) => done.has(position.agentId)) })),
      }))
      .filter((point) => ready || point.answers.some((answer) => answer.positions.length > 0))
  }, [finished, ready])

  const settled = ready && openDifferences(points, settlements).length === 0
  const text = (id: string) => finalAnswers(points, settlements, sources).find((answer) => answer.pointId === id)?.text

  return (
    <div className={className}>
      <AgentsDisagree
        question="When can we leave the warehouse in Bremen, and what does it cost?"
        agents={current}
        points={points}
        sources={sources}
        settlements={settlements}
        onSettlementsChange={setSettlements}
      />
      {settled && (
        <StreamingAnswer
          className="mt-6"
          text={`Your answers:\n\n- **Leaving:** ${text("date")}\n- **Cost:** ${text("cost")}\n\nNo agent found a source for renting it out instead. Ask the landlord before you count on it.`}
        />
      )}
    </div>
  )
}
