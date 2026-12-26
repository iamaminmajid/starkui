import { useEffect, useState } from "react"
import { CloudLightning, Globe, Mail, Ship, TableProperties } from "lucide-react"

import { AgentVote, type VoteSource } from "@/registry/default/components/agent-vote"
import { AgentsDisagree } from "@/registry/default/components/agents-disagree"
import type { AnsweringAgent, Settlements } from "@/registry/default/lib/agent-answers"
import { toComparedPoint, type VoteAnswer, type VoteRound } from "@/registry/default/lib/agent-vote"

const agents: AnsweringAgent[] = [
  { id: "tracking", name: "Tracking", detail: "Follows the container online" },
  { id: "emails", name: "Emails", detail: "Reads what the carrier wrote" },
  { id: "second", name: "Second opinion", detail: "Same files, another model" },
  { id: "port", name: "Port", detail: "Reads notices from the harbor" },
  { id: "trips", name: "Past trips", detail: "Compares with our own records" },
  { id: "weather", name: "Weather", detail: "Looks for storms on the route" },
]

const answers: VoteAnswer[] = [
  { id: "tue", text: "Tuesday 6 January" },
  { id: "thu", text: "Thursday 8 January" },
  { id: "later", text: "After 12 January" },
]

const sources: VoteSource[] = [
  { id: "page", title: "Tracking page", meta: "Updated 22 December", icon: <Globe />, excerpt: <>Hamburg, <strong>expected 6 January</strong>.</> },
  {
    id: "email",
    title: "Email from the carrier",
    meta: "23 December",
    icon: <Mail />,
    basedOn: "page",
    excerpt: <>“Please see our tracking page. It <strong>shows 6 January</strong>.”</>,
  },
  { id: "notice", title: "Port notice", meta: "26 December", icon: <Ship />, excerpt: <>“Terminal 3 is <strong>closed on 6 and 7 January</strong> for crane repairs.”</> },
  { id: "records", title: "Our delivery records", meta: "2026", icon: <TableProperties />, excerpt: <>9 of the last 10 containers on this route came <strong>2 days late</strong>.</> },
  { id: "forecast", title: "Storm forecast", icon: <CloudLightning />, checked: false, excerpt: "The page did not load after 3 tries." },
]

const rounds: VoteRound[] = [
  {
    id: "1",
    moves: [
      { agentId: "tracking", answerId: "tue", sourceIds: ["page"], reason: "The tracking page gives this date." },
      { agentId: "emails", answerId: "tue", sourceIds: ["email"], reason: "The carrier confirmed it by email." },
    ],
  },
  {
    id: "2",
    moves: [
      { agentId: "trips", answerId: "tue", sourceIds: ["page"], reason: "Nothing speaks against the date so far." },
      { agentId: "weather", answerId: "later", sourceIds: ["forecast"], reason: "January storms often close this route." },
    ],
  },
  { id: "3", moves: [{ agentId: "port", answerId: "thu", sourceIds: ["notice"], reason: "The terminal is closed on the 6th and 7th, so nothing can be unloaded before the 8th." }] },
  {
    id: "4",
    moves: [
      { agentId: "trips", answerId: "thu", sourceIds: ["records"], reason: "Most containers on this route were 2 days late." },
      { agentId: "second", answerId: "thu", sourceIds: ["notice"], reason: "The closed terminal rules out Tuesday." },
    ],
  },
  { id: "5", moves: [{ agentId: "second", answerId: "tue", sourceIds: ["page"], reason: "The carrier should know best when its own ship arrives." }] },
]

/** Six agents look for a date and change their minds. Swap the timer for your own event stream. */
export function VoteDemo({ className }: { className?: string }) {
  const [count, setCount] = useState(0)
  const [settling, setSettling] = useState(false)
  const [settlements, setSettlements] = useState<Settlements>({})
  const done = count > rounds.length

  useEffect(() => {
    if (done) return
    const timer = setTimeout(() => setCount((now) => now + 1), count === 0 ? 900 : 2600)
    return () => clearTimeout(timer)
  }, [count, done])

  const current = agents.map((agent) => ({ ...agent, status: done ? ("done" as const) : ("working" as const) }))
  const played = rounds.slice(0, count)

  return (
    <div className={className}>
      <AgentVote
        question="When does the container arrive?"
        agents={current}
        answers={answers}
        rounds={played}
        sources={sources}
        expectedRounds={rounds.length}
        footer={
          done && !settling ? (
            <div className="flex flex-wrap items-center gap-3">
              <span className="mr-auto text-[0.8125rem]/5 text-muted-foreground">More votes don’t make an answer right.</span>
              <button
                type="button"
                onClick={() => setSettling(true)}
                className="inline-flex h-8 items-center rounded-lg bg-primary px-3 text-[0.8125rem] font-medium text-primary-foreground transition-[transform,opacity] hover:opacity-90 active:scale-97 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                Pick the date yourself
              </button>
            </div>
          ) : undefined
        }
      />
      {settling && (
        <AgentsDisagree
          className="mt-4 animate-agent-rise motion-reduce:animate-none"
          question="Which day do we promise?"
          agents={agents}
          points={[toComparedPoint({ id: "day", label: "Arrival in Hamburg", possibleReason: "the tracking page was last updated before the port notice came out." }, answers, rounds, agents)]}
          sources={sources}
          settlements={settlements}
          onSettlementsChange={setSettlements}
          allowOwnAnswer
        />
      )}
    </div>
  )
}
