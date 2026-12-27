import { useEffect, useState, type ReactNode } from "react"
import { BedDouble } from "lucide-react"

import { CollisionWarning } from "@/registry/default/components/collision-warning"
import { LiveLanes } from "@/registry/default/components/live-lanes"
import { figureComponents, NumberTrace, NumberTraceProvider } from "@/registry/default/components/number-trace"
import { SourceList, SourcesProvider } from "@/registry/default/components/sources"
import { SpendingLimit } from "@/registry/default/components/spending-limit"
import { DatedAnswer, StaleSources, StaleSourcesProvider } from "@/registry/default/components/stale-sources"
import { StreamingAnswer } from "@/registry/default/components/streaming-answer"
import type { Collision, CollisionProgress } from "@/registry/default/lib/agent-collision"
import type { Lane, LaneStep } from "@/registry/default/lib/live-lanes"
import { replaceFigure, type Figure } from "@/registry/default/lib/number-trace"
import type { AcceptedSources, DatedSource } from "@/registry/default/lib/source-freshness"
import type { StepCost } from "@/registry/default/lib/spending-limit"

export type FaultId = "agent" | "source" | "number" | "budget" | "clash"
type Props = { broken: boolean; onFixed: () => void }

const minute = 60 * 1000
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const text = "text-[0.96875rem]/7"

// ---- An agent hangs ----

const firstLanes = (): Lane[] => {
  const ago = (seconds: number) => Date.now() - seconds * 1000
  return [
    {
      id: "travel",
      name: "Travel",
      signals: [ago(4), ago(2)],
      spans: [
        { type: "step", id: "t1", label: "Look up train times", startedAt: ago(38), endedAt: ago(17), check: "not-needed" },
        { type: "step", id: "t2", label: "Compare the fares", startedAt: ago(16) },
      ],
    },
    {
      id: "stay",
      name: "Stay",
      signals: [ago(5), ago(1)],
      spans: [
        { type: "step", id: "s1", label: "Search 14 places", startedAt: ago(40), endedAt: ago(24), check: "not-needed" },
        { type: "step", id: "s2", label: "Read the reviews", startedAt: ago(23) },
      ],
    },
  ]
}

function Agent({ broken, onFixed }: Props) {
  const [lanes, setLanes] = useState(firstLanes)
  const [again, setAgain] = useState(false)
  const unplugged = broken && !again

  useEffect(() => {
    const timer = setInterval(
      () => setLanes((all) => all.map((lane) => (lane.id === "travel" && unplugged ? lane : { ...lane, signals: [...(lane.signals ?? []), Date.now()].slice(-60) }))),
      1300
    )
    return () => clearInterval(timer)
  }, [unplugged])

  const plugIn = () => {
    setLanes((all) =>
      all.map((lane) => {
        if (lane.id !== "travel") return lane
        const last = lane.spans.at(-1) as LaneStep
        return {
          ...lane,
          signals: [...(lane.signals ?? []), Date.now()],
          spans: [...lane.spans.slice(0, -1), { ...last, endedAt: Date.now() - 200, failed: "Stopped answering" }, { type: "step", id: "t3", label: "Compare the fares again", startedAt: Date.now() }],
        }
      })
    )
    setAgain(true)
    onFixed()
  }

  return (
    <div>
      <LiveLanes title="Working now" lanes={lanes} seconds={45} quietLimit={4} />
      <div className="mt-4 flex min-h-9 justify-end">
        {unplugged && (
          <button type="button" onClick={plugIn} className="h-9 animate-agent-in rounded-lg border bg-background px-3.5 text-sm font-medium shadow-xs hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:animate-none">
            Start the step again
          </button>
        )}
      </div>
    </div>
  )
}

// ---- A source changes ----

const before = "12 single rooms and one workshop room: €3,480 for two nights."
const after = "12 single rooms and one workshop room: €4,140 for two nights."
const says = (price: string) => `The rooms and the workshop room cost ${price} for two nights.`

function ChangedSource({ broken, onFixed }: Props) {
  const [accepted, setAccepted] = useState<AcceptedSources>({})
  const [updated, setUpdated] = useState(false)
  const [opened] = useState(Date.now)
  const source: DatedSource = updated
    ? { id: "offer", title: "Offer", passage: after, readAt: new Date(), latest: { status: "same", at: new Date() }, usedFor: [{ text: says("€4,140") }] }
    : {
        id: "offer",
        title: "Offer",
        passage: before,
        readAt: new Date(opened - 25 * minute),
        updatedAt: new Date(opened - 200 * minute),
        latest: broken ? { status: "changed", at: new Date(), changedAt: new Date(opened - 2 * minute), passage: after } : { status: "same", at: new Date(opened) },
        usedFor: [{ text: says("€3,480"), wouldSay: says("€4,140") }],
      }

  return (
    <SourcesProvider sources={[{ id: "offer", title: "Offer", icon: <BedDouble />, excerpt: source.passage }]}>
      <StaleSourcesProvider
        sources={[source]}
        accepted={accepted}
        onAcceptedChange={(next) => {
          setAccepted(next)
          if (Object.keys(next).length > 0) onFixed()
        }}
        onResolve={async () => {
          await wait(500)
          setUpdated(true)
          onFixed()
        }}
      >
        <DatedAnswer text={`${source.usedFor[0]!.text} [[offer]]`} />
        <div className="mt-6">{broken ? <StaleSources /> : <SourceList />}</div>
      </StaleSourcesProvider>
    </SourcesProvider>
  )
}

// ---- A wrong number ----

const euro = { style: "currency", currency: "EUR", maximumFractionDigits: 0 } as const
const figures: Figure[] = [
  {
    id: "total",
    label: "Everything for two nights",
    format: euro,
    type: "rows",
    how: "sum",
    rows: [
      { id: "rooms", label: "12 single rooms", value: 2880 },
      { id: "workshop", label: "Workshop room", value: 600 },
    ],
  },
  { id: "people", label: "People", format: {}, type: "source", value: 12, source: { title: "Team calendar" } },
  { id: "each", label: "For each person", format: euro, type: "formula", formula: "total / people" },
]
const answer = (each: string) => `The offsite costs [€3,480](#figure-total). That is [${each}](#figure-each) for each person.`

function WrongNumber({ broken, onFixed }: Props) {
  const [corrected, setCorrected] = useState<string>()
  const words = corrected ?? answer(broken ? "€190" : "€290")
  return (
    <SourcesProvider sources={[]}>
      <NumberTraceProvider
        text={words}
        figures={figures}
        onCorrect={(mention, value) => {
          setCorrected(replaceFigure(words, mention, value))
          onFixed()
        }}
      >
        <StreamingAnswer text={words} components={figureComponents} />
        <NumberTrace className="mt-6" />
      </NumberTraceProvider>
    </SourcesProvider>
  )
}

// ---- The budget is gone ----

const costs = (broken: boolean, raised: boolean): StepCost[] => [
  { id: "1", label: "Search 14 places", status: "done", cost: 0.62, maxCost: 0.8 },
  { id: "2", label: "Read 212 reviews", status: broken ? "done" : "running", cost: broken ? 1.24 : 0.31, maxCost: 1.25 },
  { id: "3", label: "Compare 3 offers", status: raised ? "running" : "waiting", maxCost: broken ? 0.7 : 0.1 },
]

function Budget({ broken, onFixed }: Props) {
  const [limit, setLimit] = useState(2)
  const [stopped, setStopped] = useState(false)
  const enough = limit >= 2.56
  return (
    <SpendingLimit
      limit={limit}
      maxLimit={10}
      state={stopped ? "stopped" : "running"}
      costs={costs(broken, enough)}
      onLimitChange={async (next) => {
        await wait(400)
        setLimit(next)
        if (next >= 2.56) onFixed()
      }}
      onStop={async () => {
        await wait(400)
        setStopped(true)
        onFixed()
      }}
    />
  )
}

// ---- Two agents, one booking ----

const collision: Collision = {
  thing: "Rooms at Seehaus Wieden",
  now: "12 rooms",
  changes: [
    { id: "stay", agent: "Stay", action: "Set it to 14 rooms, for two late guests", held: true, ifFirst: { value: "14 rooms", end: "13 rooms" } },
    { id: "budget", agent: "Budget", action: "Take away 1 room", held: true, unchecked: "if everyone still comes.", ifFirst: { value: "11 rooms", end: "14 rooms", lost: true } },
  ],
}

function Clash({ broken, onFixed }: Props) {
  const [progress, setProgress] = useState<CollisionProgress>()
  if (!broken)
    return (
      <p className={text}>
        <strong className="font-semibold">Stay</strong> looks after the rooms. <strong className="font-semibold">Budget</strong> looks after the costs. Right now, 12 rooms are on hold at Seehaus Wieden, and both agents are fine with it.
      </p>
    )
  return (
    <CollisionWarning
      collision={collision}
      progress={progress}
      onDecide={({ firstId, skipSecond }) => {
        const first = collision.changes.find((change) => change.id === firstId)!
        const second = collision.changes.find((change) => change.id !== firstId)!
        setProgress({
          [first.id]: { status: "done", value: first.ifFirst?.value },
          ...(!skipSecond && { [second.id]: { status: "done", value: first.ifFirst?.end } }),
        })
        onFixed()
      }}
    />
  )
}

const parts: Record<FaultId, (props: Props) => ReactNode> = { agent: Agent, source: ChangedSource, number: WrongNumber, budget: Budget, clash: Clash }

export function Fault({ id, ...props }: Props & { id: FaultId }) {
  const Part = parts[id]
  return <Part {...props} />
}
