import { useEffect, useRef, useState } from "react"

import { ApprovalBar, type ApprovalStatus } from "@/registry/default/components/approval-bar"
import { ContextTrail } from "@/registry/default/components/context-trail"
import { reviewTrail, startRerun, type Rerun, type Trail, type TrailFact } from "@/registry/default/lib/context-trail"

type Received = TrailFact["received"][string]
/** What an agent got when it started: the message, and each fact in it. */
type Start = { message?: string; facts?: Record<string, Received> }

const order = ["reading", "planning", "booking", "writing"]

const empty: Trail = {
  agents: [
    { id: "reading", name: "Reading", status: "working" },
    { id: "planning", name: "Planning", status: "waiting" },
    { id: "booking", name: "Booking", status: "waiting" },
    { id: "writing", name: "Writing", status: "waiting" },
  ],
  facts: [],
}

const texts = {
  day: "The delivery moves to Thursday, 7 January.",
  door: "The back entrance is closed until 10:00.",
  pallets: "They can take at most 2 pallets.",
  lift: "The lift works again.",
  call: "Call Ines Lindgren 30 minutes before.",
  prices: "They want the new price list in February.",
}
const callShort = "Ring Ines Lindgren half an hour before."

const found: TrailFact[] = [
  { id: "day", text: texts.day, foundBy: "reading", source: { title: "Email", meta: "4 January" }, received: {} },
  { id: "door", text: texts.door, foundBy: "reading", source: { title: "Email", meta: "4 January" }, received: {} },
  { id: "pallets", text: texts.pallets, foundBy: "reading", source: { title: "Phone note", meta: "5 January" }, received: {} },
  {
    id: "lift",
    text: texts.lift,
    foundBy: "reading",
    source: { title: "Phone note", meta: "5 January" },
    unchecked: "Ines thinks so, but the caretaker has not confirmed it.",
    received: {},
  },
  { id: "call", text: texts.call, foundBy: "reading", source: { title: "Email", meta: "4 January" }, received: {} },
  { id: "prices", text: texts.prices, foundBy: "reading", source: { title: "Email", meta: "4 January" }, received: {} },
]

const effects: Record<string, string> = {
  door: "The van is planned for 08:00, two hours before anyone can open.",
  pallets: "3 pallets are on the loading list.",
  lift: "The driver comes alone, with no one to help carry.",
}

const same = (id: keyof typeof texts): Received => ({ text: texts[id] })
const call: Received = { text: callShort, sameMeaning: "the checking agent" }

const firstTime: Record<string, Start> = {
  planning: {
    message:
      "Move the delivery for Café Lindgren to Thursday, 7 January.\n\nThe back entrance is closed until 10:00. They can take at least 2 pallets. The lift works again. Call Ines Lindgren 30 minutes before.\n\nLeft out: they want the new price list in February. Not about this delivery.",
    facts: {
      day: same("day"),
      door: same("door"),
      pallets: { text: "They can take at least 2 pallets." },
      lift: same("lift"),
      call: same("call"),
      prices: { leftOut: "Not about this delivery." },
    },
  },
  booking: {
    message:
      "Book a van for Café Lindgren. The delivery moves to Thursday, 7 January. They can take at least 2 pallets. The lift works again. Ring Ines Lindgren half an hour before.",
    facts: { day: same("day"), door: null, pallets: { text: "They can take at least 2 pallets." }, lift: same("lift"), call },
  },
  writing: {
    message:
      "Tell Café Lindgren: The delivery moves to Thursday, 7 January. Van at 08:00 with 3 pallets. They can take at least 2 pallets. The lift works again. Ring Ines Lindgren half an hour before.",
    facts: { day: same("day"), door: null, pallets: { text: "They can take at least 2 pallets." }, lift: same("lift"), call },
  },
}

/** After running again, each agent passes on whatever it had. */
function passOn(trail: Trail, agentId: string): Start {
  const before = order[order.indexOf(agentId) - 1]!
  const facts: Record<string, Received> = {}
  for (const fact of trail.facts) {
    const already = fact.received[agentId]
    const had = fact.received[before]
    facts[fact.id] = already ?? (had && "text" in had ? { ...had, givenBy: undefined } : null)
  }
  const lines = trail.facts.flatMap((fact) => {
    const got = facts[fact.id]
    return got && "text" in got ? [`- ${got.text}${got.unchecked ? ` NOT CHECKED: ${fact.unchecked}` : ""}`] : []
  })
  return { message: `Café Lindgren:\n${lines.join("\n")}`, facts }
}

function begin(trail: Trail, agentId: string, { message, facts = {} }: Start): Trail {
  return {
    agents: trail.agents.map((agent) => {
      if (agent.id === agentId) return { ...agent, status: "working", message }
      return order.indexOf(agent.id) < order.indexOf(agentId) ? { ...agent, status: "done" } : agent
    }),
    facts: trail.facts.map((fact) => (fact.id in facts ? { ...fact, received: { ...fact.received, [agentId]: facts[fact.id]! } } : fact)),
  }
}

const finish = (trail: Trail): Trail => ({ ...trail, agents: trail.agents.map((agent) => ({ ...agent, status: "done" })) })

type Step = (trail: Trail) => Trail
const firstRun: Step[] = [
  ...found.map((fact): Step => (trail) => ({ ...trail, facts: [...trail.facts, fact] })),
  ...order.slice(1).map((id): Step => (trail) => begin(trail, id, firstTime[id]!)),
  (trail) => ({ ...finish(trail), facts: trail.facts.map((fact) => ({ ...fact, effect: effects[fact.id] })) }),
]

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Four agents move a delivery. Plays once, or shows the end right away with `instant`. */
export function TrailDemo({ instant = false }: { instant?: boolean }) {
  const [trail, setTrail] = useState<Trail>(() => (instant ? firstRun.reduce((now, step) => step(now), empty) : empty))
  const [status, setStatus] = useState<ApprovalStatus>("waiting")
  // Counts up to stop an older run that is still playing.
  const playing = useRef(0)

  const play = async (steps: Step[], ms: number) => {
    const id = ++playing.current
    for (const step of steps) {
      await wait(ms)
      if (playing.current !== id) return
      setTrail(step)
    }
  }

  useEffect(() => {
    if (!instant) {
      setTrail(empty)
      void play(firstRun, 900)
    }
    return () => void playing.current++
  }, [instant])

  const runAgain = async (rerun: Rerun) => {
    await wait(600)
    setTrail((now) => startRerun(now, rerun, "you"))
    void play([...rerun.agentIds.slice(1).map((id): Step => (now) => begin(now, id, passOn(now, id))), finish], 1500)
  }

  const accept = (factId: string, agentId: string, accepted: boolean) =>
    setTrail((now) => ({
      ...now,
      facts: now.facts.map((fact) => {
        if (fact.id !== factId) return fact
        const { [agentId]: _, ...rest } = fact.accepted ?? {}
        return { ...fact, accepted: accepted ? { ...rest, [agentId]: "You" } : rest }
      }),
    }))

  const review = reviewTrail(trail)
  const lost = new Set(review.open.map((problem) => problem.factId)).size
  // What the booking agent worked with decides what it booked.
  const knew = (factId: string) => {
    const got = trail.facts.find((fact) => fact.id === factId)?.received.booking
    return got && "text" in got && got.text === texts[factId as keyof typeof texts] ? got : null
  }
  const van = `Thursday at ${knew("door") ? "10:15" : "08:00"}, ${knew("pallets") ? 2 : 3} pallets`
  const waiting = status === "waiting" || status === "failed"

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 overflow-auto px-4 pt-7 pb-5 md:px-6">
        <div className="mx-auto max-w-170">
          <div className="mb-1.5 text-xs text-muted-foreground">You</div>
          <p className="mb-6.5 w-fit max-w-[88%] rounded-2xl rounded-bl-md bg-muted px-4 py-2.5 text-sm/5.5">
            Café Lindgren wants another delivery day. Read what they sent, book the van and tell them.
          </p>
          <ContextTrail
            trail={trail}
            onAcceptedChange={waiting ? accept : undefined}
            onRunAgain={waiting ? runAgain : undefined}
          />
        </div>
      </div>
      {review.finished && (
        <div className="px-2.5 pb-3 max-md:sticky max-md:bottom-0 md:px-6 md:pb-5">
          <ApprovalBar
            title="Book the van"
            description={van}
            warning={
              lost > 0
                ? `${lost} ${lost === 1 ? "fact" : "facts"} did not arrive as found.`
                : knew("lift")?.unchecked
                  ? "Nobody checked if the lift works."
                  : undefined
            }
            approveLabel="Book"
            runningTitle="Booking the van"
            doneTitle="Van booked"
            rejectedText="No van was booked."
            onApprove={() => wait(1200)}
            onReject={() => {}}
            onStatusChange={setStatus}
            className="mx-auto max-w-176"
          />
        </div>
      )}
    </main>
  )
}
