import { useEffect, useState, type ReactNode } from "react"

import { AgentTeam } from "@/registry/default/components/agent-team"
import { ApprovalBar, type ApprovalStatus } from "@/registry/default/components/approval-bar"
import { reviewTeam, YOU, type PartCheck, type TeamAgent, type TeamPart } from "@/registry/default/lib/agent-team"

type Agent = TeamAgent<ReactNode>
type Team = Record<string, Agent>

export const teamRun = {
  id: "carrier",
  title: "Choose a new carrier",
  detail: "Operations, 40 min ago",
}

type Outcome = "done" | "rejected"

type TeamDemoProps = {
  instant: boolean
  /** Parts the person checked. */
  checked: string[]
  onCheckedChange: (partIds: string[]) => void
  outcome?: Outcome
  onOutcome: (outcome: Outcome) => void
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <table className="w-full text-left">
      <thead className="text-xs/5 text-muted-foreground">
        <tr>{head.map((cell) => <th key={cell} className="border-b py-1 pr-2 font-medium">{cell}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row[0]} className="[&:last-child>td]:border-b-0 [&:last-child>td]:pb-0">{row.map((cell, index) => <td key={index} className="border-b py-1 pr-2">{cell}</td>)}</tr>
        ))}
      </tbody>
    </table>
  )
}

const start: Team = {
  lead: { id: "lead", name: "Lead", task: "Recommend one carrier", status: "working", now: "Splitting up the work" },
  prices: { id: "prices", name: "Prices", task: "Work out the cost per parcel", status: "waiting" },
  times: { id: "times", name: "Delivery times", task: "Find out how long each carrier takes", status: "waiting" },
  contracts: { id: "contracts", name: "Contracts", task: "Read the terms for damage and notice", status: "waiting" },
  reviews: { id: "reviews", name: "Reviews", task: "Collect what other shops say", status: "waiting" },
}

/** What happens, in order. Swap this for events from your own agents. */
type Event = (tools: {
  set: (id: string, change: Partial<Agent>) => void
  step: (id: string, label: string) => void
  /** Ends the running step. */
  end: (id: string, seconds: number, detail?: string, failed?: boolean) => void
  give: (id: string, part: TeamPart<ReactNode>) => void
  check: (partId: string, check: PartCheck) => void
}) => void

const events: Event[] = [
  ({ set, step }) => {
    set("lead", { now: "Waiting for the others" })
    for (const id of ["prices", "times", "contracts", "reviews"]) set(id, { status: "working" })
    step("prices", "Reading 3 price lists")
    step("times", "Reading delivery promises")
    step("contracts", "Reading 3 contracts")
    step("reviews", "Opening the review site")
  },
  ({ end, step }) => {
    end("prices", 21)
    step("prices", "Adding fuel and island fees")
  },
  ({ end, step }) => {
    end("times", 18, "3 carriers")
    step("times", "Looking for real delivery times")
    end("reviews", 9, "blocked", true)
    step("reviews", "Trying again")
  },
  ({ end, set, give }) => {
    end("prices", 26)
    give("prices", {
      id: "cost",
      title: "Cost per parcel",
      content: <Table head={["Carrier", "Parcel", "221 a week"]} rows={[["Nordfracht", "€4.10", "€906"], ["Kurier Elbe", "€4.65", "€1,028"], ["Paketwerk", "€5.20", "€1,149"]]} />,
    })
    set("prices", { status: "done" })
    set("lead", { now: "Checking the prices" })
  },
  ({ end, set, step }) => {
    end("reviews", 31, "blocked 3 times", true)
    set("reviews", { status: "failed", note: "The review site blocked the agent." })
    end("contracts", 44)
    step("contracts", "Comparing the damage cover")
  },
  ({ check, end, set, give }) => {
    check("cost", { by: "lead", how: "Worked out all 3 again from the price lists. Same result." })
    set("lead", { now: "Waiting for contracts and delivery times" })
    end("times", 37, "none published")
    give("times", {
      id: "days",
      title: "Days to deliver in Hamburg",
      content: <Table head={["Carrier", "Promised"]} rows={[["Nordfracht", "1 day"], ["Kurier Elbe", "1 day"], ["Paketwerk", "2 days"]]} />,
      checks: [{ by: "times", how: "Read the promises twice." }],
    })
    set("times", { status: "done" })
  },
  ({ end, set, give }) => {
    end("contracts", 29)
    give("contracts", { id: "notice", title: "Notice periods", content: "Nordfracht and Kurier Elbe: 1 month. Paketwerk: 6 months." })
    give("contracts", { id: "cover", title: "Cover for damaged parcels", content: "All 3 carriers pay up to €500 per parcel." })
    set("contracts", { status: "done" })
    set("lead", { now: "Checking the contract terms" })
  },
  ({ check }) => check("notice", { by: "lead", how: "Found the same periods in all 3 contracts." }),
  ({ check, set }) => {
    check("cover", { by: "lead", passed: false, how: "The Nordfracht contract says €50, not €500." })
    set("lead", { now: "Writing the recommendation" })
  },
  () => {},
  ({ give, set }) => {
    give("lead", {
      id: "pick",
      title: "Take Nordfracht",
      content: "It is the cheapest at €4.10 per parcel, promises delivery in 1 day, and you can leave with 1 month’s notice.",
      uses: ["cost", "days", "notice"],
    })
    set("lead", { status: "done", now: undefined })
  },
]

function apply(team: Team, event: Event): Team {
  const next = { ...team }
  const set = (id: string, change: Partial<Agent>) => void (next[id] = { ...next[id]!, ...change })
  event({
    set,
    step: (id, label) => {
      const steps = next[id]!.steps ?? []
      set(id, { steps: [...steps, { id: String(steps.length), label, status: "running" }] })
    },
    end: (id, seconds, detail, failed) =>
      set(id, { steps: next[id]!.steps?.map((step) => (step.status === "running" ? { ...step, status: failed ? "failed" : "done", seconds, detail } : step)) }),
    give: (id, part) => set(id, { parts: [...(next[id]!.parts ?? []), part] }),
    check: (partId, check) => {
      const maker = Object.values(next).find((agent) => agent.parts?.some((part) => part.id === partId))!
      set(maker.id, { parts: maker.parts!.map((part) => (part.id === partId ? { ...part, checks: [...(part.checks ?? []), check] } : part)) })
    },
  })
  return next
}

/** Several agents compare carriers. Plays once, or shows the end right away with `instant`. */
export function TeamDemo({ instant, checked, onCheckedChange, outcome, onOutcome }: TeamDemoProps) {
  const [played, setPlayed] = useState<Team>(() => (instant ? events.reduce(apply, start) : start))
  const [status, setStatus] = useState<ApprovalStatus>(outcome ?? "waiting")

  useEffect(() => {
    if (instant) return
    let stopped = false
    const play = async () => {
      setPlayed(start)
      for (const event of events) {
        await wait(1500)
        if (stopped) return
        setPlayed((now) => apply(now, event))
      }
    }
    void play()
    return () => {
      stopped = true
    }
  }, [instant])

  const team = Object.values(played).map((agent) => ({
    ...agent,
    parts: agent.parts?.map((part) => (checked.includes(part.id) ? { ...part, checks: [...(part.checks ?? []), { by: YOU }] } : part)),
  }))
  const [lead, ...others] = team
  const review = reviewTeam(team)
  const open = review.unchecked.length + review.problems.length

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <div className="relative flex-1 overflow-auto px-4 pt-7 pb-5 md:px-6">
        <div className="mx-auto max-w-155">
          <div className="mb-1.5 text-xs text-muted-foreground">You</div>
          <p className="mb-6.5 w-fit max-w-[88%] rounded-2xl rounded-bl-md bg-muted px-4 py-2.5 text-sm/5.5">
            The Hamburg depot closed. Which carrier should take over our 221 parcels a week?
          </p>
          <AgentTeam
            lead={lead!}
            agents={others}
            onCheckedChange={
              status === "waiting"
                ? (id, isChecked) => onCheckedChange(isChecked ? [...checked, id] : checked.filter((other) => other !== id))
                : undefined
            }
          />
        </div>
      </div>
      {review.finished && (
        <div className="px-2.5 pb-3 md:px-6 md:pb-5">
          <ApprovalBar
            title="Book Nordfracht"
            description="From 5 January, 1 month’s notice"
            warning={
              open + review.missing.length > 0
                ? [
                    open > 0 && `${open} ${open === 1 ? "part is" : "parts are"} not confirmed.`,
                    review.missing.length > 0 && "Reviews from other shops are missing.",
                  ]
                    .filter(Boolean)
                    .join(" ")
                : undefined
            }
            approveLabel="Book"
            shortcut
            runningTitle="Booking Nordfracht"
            doneTitle="Nordfracht booked"
            onApprove={() => wait(1200)}
            defaultStatus={outcome}
            onReject={() => onOutcome("rejected")}
            onStatusChange={(next) => {
              setStatus(next)
              if (next === "done") onOutcome("done")
            }}
            className="mx-auto max-w-161"
          />
        </div>
      )}
    </main>
  )
}
