import { useEffect, useRef, useState } from "react"

import { AgentMap } from "@/registry/default/components/agent-map"
import { ApprovalBar } from "@/registry/default/components/approval-bar"
import { YOU, type MapAgent, type MapRoute, type MapWork } from "@/registry/default/lib/agent-map"

const agents: MapAgent[] = [
  { id: "inbox", name: "Inbox" },
  { id: "orders", name: "Orders" },
  { id: "photos", name: "Photos", waitLimit: 180 },
  { id: "decision", name: "Decision" },
  { id: "refunds", name: "Refunds" },
  { id: "parcels", name: "Replacements" },
  { id: YOU, name: "You", person: true },
]

const routes: MapRoute[] = [
  { from: "inbox", to: "orders" },
  { from: "inbox", to: "photos" },
  { from: "orders", to: "decision" },
  { from: "photos", to: "decision" },
  { from: "decision", to: "photos" },
  { from: "decision", to: "refunds" },
  { from: "decision", to: "parcels" },
  { from: "refunds", to: YOU },
  { from: YOU, to: "refunds" },
]

type State = { minute: number; work: Record<string, MapWork> }
type Tools = {
  /** New work from outside. */
  add: (id: string, title: string, to: string) => void
  /** Hands work over. The receiver gets it, unless `lost`. */
  pass: (id: string, to: string, lost?: boolean) => void
  start: (id: string) => void
  finish: (id: string) => void
  doubt: (id: string, text: string) => void
}

const day = new Date("2026-12-28T09:00:00")
const timeAt = (minute: number) => new Date(day.getTime() + minute * 60_000)

/** What happens, in order. Swap this for events from your own agents. */
const events: ((tools: Tools) => void)[] = [
  ({ add, start }) => {
    add("reis", "Cracked lamp, Otto Reis", "inbox")
    start("reis")
    add("lind", "Wrong color, Café Lindgren", "inbox")
  },
  ({ pass, start }) => {
    pass("reis", "photos")
    start("reis")
    start("lind")
  },
  ({ pass, start, add }) => {
    pass("lind", "orders")
    start("lind")
    add("vogt", "Broken shelf, Anke Vogt", "inbox")
    start("vogt")
  },
  ({ pass, start }) => {
    pass("reis", "decision")
    start("reis")
    pass("vogt", "photos")
    start("vogt")
  },
  ({ pass, start, add }) => {
    pass("reis", "refunds")
    start("reis")
    pass("lind", "decision")
    start("lind")
    add("brandt", "Dented box, Jan Brandt", "inbox")
    start("brandt")
  },
  ({ pass, start, add }) => {
    pass("reis", YOU)
    pass("lind", "parcels")
    start("lind")
    pass("brandt", "photos")
    add("lorenz", "Missing screws, Eva Lorenz", "inbox")
    start("lorenz")
  },
  ({ doubt, pass, start, add }) => {
    doubt("vogt", "if the photo shows this shelf or an older one")
    pass("vogt", "decision")
    start("vogt")
    start("brandt")
    pass("lorenz", "orders")
    start("lorenz")
    add("sommer", "Scratched table, Ida Sommer", "inbox")
    start("sommer")
  },
  ({ pass, start, finish, add }) => {
    pass("vogt", "refunds")
    start("vogt")
    finish("lind")
    pass("sommer", "photos")
    add("kaya", "Torn cover, Deniz Kaya", "inbox")
    start("kaya")
  },
  ({ pass, start }) => {
    pass("vogt", YOU)
    pass("lorenz", "decision")
    start("lorenz")
    pass("kaya", "photos")
  },
  ({ pass }) => pass("lorenz", "parcels", true),
  () => {},
  () => {},
]

const empty: State = { minute: 0, work: {} }

function apply(state: State, event: (tools: Tools) => void): State {
  const minute = state.minute + 1
  const work = { ...state.work }
  const time = timeAt(minute)
  const last = (id: string, change: Partial<MapWork["hops"][number]>) => {
    const item = work[id]!
    work[id] = { ...item, hops: [...item.hops.slice(0, -1), { ...item.hops.at(-1)!, ...change }] }
  }
  event({
    add: (id, title, to) => void (work[id] = { id, title, hops: [{ to, sentAt: time, arrivedAt: time }] }),
    pass: (id, to, lost) => {
      const item = work[id]!
      work[id] = { ...item, hops: [...item.hops, { from: item.hops.at(-1)!.to, to, sentAt: time, ...(!lost && { arrivedAt: time }) }] }
    },
    start: (id) => last(id, { startedAt: time }),
    finish: (id) => void (work[id] = { ...work[id]!, finishedAt: time }),
    doubt: (id, text) => void (work[id] = { ...work[id]!, unchecked: [...(work[id]!.unchecked ?? []), text] }),
  })
  return { minute, work }
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Six agents and a person handle damaged orders. Plays once, then waits for the person. */
export function MapDemo({ className }: { className?: string }) {
  const [state, setState] = useState(empty)
  const [reviewing, setReviewing] = useState(false)
  const alive = useRef(true)

  useEffect(() => {
    alive.current = true
    let stopped = false
    const play = async () => {
      setState(empty)
      for (const event of events) {
        await wait(event === events[0] ? 500 : 2100)
        if (stopped) return
        setState((now) => apply(now, event))
      }
    }
    void play()
    return () => {
      stopped = true
      alive.current = false
    }
  }, [])

  const forYou = Object.values(state.work).filter((item) => item.hops.at(-1)!.to === YOU)
  const doubts = forYou.flatMap((item) => item.unchecked ?? [])

  // Your answer goes back to the agent that asked, and it finishes the orders with it.
  const giveBack = async (ids: string[]) => {
    setReviewing(false)
    setState((now) => apply(now, ({ pass, start }) => ids.forEach((id) => (pass(id, "refunds"), start(id)))))
    await wait(3200)
    if (alive.current) setState((now) => apply(now, ({ finish }) => ids.forEach(finish)))
  }

  return (
    <div className={className}>
      <AgentMap
        title="Damaged orders"
        agents={agents}
        routes={routes}
        work={Object.values(state.work)}
        now={timeAt(state.minute)}
        action={({ reason }) => (reason.type === "needs-you" && !reviewing ? { label: "Review", onClick: () => setReviewing(true) } : undefined)}
      />
      {reviewing && forYou.length > 0 && (
        <ApprovalBar
          key={forYou.length}
          title={forYou.length === 1 ? "Refund 1 order" : `Refund ${forYou.length} orders`}
          description={forYou.map((item) => item.title.split(", ")[1]).join(", ")}
          warning={doubts.length > 0 ? <><b className="font-semibold">Not checked:</b> {doubts.join("; ")}.</> : undefined}
          approveLabel="Refund"
          onApprove={() => wait(900).then(() => void giveBack(forYou.map((item) => item.id)))}
          onReject={() => void giveBack(forYou.map((item) => item.id))}
          className="mt-4"
        />
      )}
    </div>
  )
}
