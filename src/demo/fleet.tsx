import { useEffect, useRef, useState } from "react"

import { FleetOverview } from "@/registry/default/components/fleet-overview"
import { YOU, type FleetAgent } from "@/registry/default/lib/fleet-overview"

type Start = {
  name: string
  now?: string
  /** Done from the start, and whether the agent above checked it. */
  done?: "checked" | "unchecked"
  cost?: number | null
  helpers?: Start[]
}

const done = (name: string, now: string, cost: number, checked: Start["done"] = "checked"): Start => ({ name, now, cost, done: checked })
const busy = (name: string, now: string, cost: number | null, helpers?: Start[]): Start => ({ name, now, cost, helpers })

/** A home goods shop on a busy morning. All made up. */
const jobs: Start[] = [
  busy("Returns backlog", "Putting 212 returns in order", 1.9, [
    done("Read emails", "Read 212 emails", 0.84),
    busy("Match orders", "Order 171 of 212", 0.92, [
      busy("Photo check", "Looking at 38 photos", 0.61, [busy("Blur check", "Photo 14 of 38", 0.12), busy("Damage check", "Photo 11 of 38", 0.33)]),
      done("Old orders", "Found 9 orders from before 2024", 0.18),
    ]),
    busy("Refund amounts", "Working out 171 refunds", 0.44),
    busy("Write replies", "Reply 96 of 212", 0.71),
  ]),
  busy("Autumn prices", "Comparing 1,180 prices", 1.2, [
    busy("Lamps", "184 lamps", 0.38),
    busy("Rugs", "96 rugs", 0.29),
    busy("Shelves", "Reading the supplier list", 0.41, [busy("Read price list", "Page 6 of 40", 0.22), busy("Convert currency", "Swedish kronor to euros", 0.05)]),
    done("Kitchen", "Priced 310 items", 0.52),
    busy("Outdoor", "70 garden chairs", 0.31),
  ]),
  busy("Stock count", "Adding up three warehouses", 0.6, [
    done("Hamburg", "4,120 items counted", 0.35),
    done("Leipzig", "2,980 items counted", 0.31, "unchecked"),
    done("Graz", "1,455 items counted", 0.27),
  ]),
  busy("Late parcels", "Asking carriers about 31 parcels", 0.35, [busy("Northern route", "18 parcels", 0.14), busy("Alpine route", "13 parcels", 0.11)]),
  busy("Catalogue texts", "Writing 64 product texts", 2.4, [
    busy("Sofas", "Text 9 of 14", 0.55),
    busy("Tables", "Text 12 of 20", 0.62),
    busy("Beds", "Text 4 of 11", 0.4),
    busy("Fact check", "Checking sizes and materials", 0.7, [busy("Sizes", "Sofa 6 of 14", 0.2), busy("Materials", "Oak or oak veneer", 0.24), busy("Care labels", "Reading 20 labels", null)]),
    busy("Danish", "Translating 25 texts", 0.48),
    busy("Polish", "Translating 25 texts", 0.51),
    busy("Dutch", "Translating 25 texts", 0.45),
  ]),
  busy("Invoice check", "Going through 88 invoices", 0.8, [busy("Totals", "Invoice 52 of 88", 0.33), busy("Doubles", "Looking for invoices sent twice", 0.21), done("VAT numbers", "88 numbers looked up", 0.12)]),
  busy("Spam filter", "Reading new mail", 0.15),
  busy("Reviews", "Sorting 540 reviews", 0.5, [busy("Complaints", "77 so far", 0.3), busy("Praise", "301 so far", 0.24), busy("Questions", "19 so far", 0.09)]),
  busy("Site speed", "Measuring 40 pages", 0.4, [busy("Phones", "Page 22 of 40", 0.16), busy("Pictures", "Making 130 pictures smaller", 0.27)]),
  busy("Weekend shifts", "Planning 26 people", 0.3, [busy("Holiday requests", "Reading 7 requests", 0.08)]),
  busy("Supplier search", "Looking for beech lids", 0.9, [
    busy("Offers", "Comparing 5 offers", 0.42, [busy("Denmark", "Reading one offer", 0.1), busy("Estonia", "Reading two offers", 0.13), busy("Poland", "Reading two offers", 0.12)]),
    busy("Certificates", "Checking wood labels", 0.26),
  ]),
  busy("Newsletter", "Draft for 9,400 readers", 0.7, [busy("Subject lines", "Trying 12 of them", 0.1), busy("Links", "Opening every link", 0.07), done("Pictures", "Picked 4 pictures", 0.15)]),
]

const idOf = (above: string, name: string) => `${above}/${name}`

function flatten(list: Start[], time: number, above = ""): FleetAgent[] {
  return list.flatMap((start, index) => {
    const id = above ? idOf(above, start.name) : start.name
    const ago = (seconds: number) => new Date(time - seconds * 1000)
    const agent: FleetAgent = {
      id,
      name: start.name,
      status: start.done ? "done" : "working",
      now: start.now,
      startedAt: ago((above ? 300 : 900) + index * 70),
      lastSeenAt: ago((index * 1.7) % 5),
      quietLimit: 14,
      cost: start.cost ?? undefined,
      ...(above && { startedBy: above }),
      ...(start.done && { endedAt: ago(40 + index * 9) }),
      ...(start.done === "checked" && { checkedBy: above }),
    }
    return [agent, ...flatten(start.helpers ?? [], time, id)]
  })
}

const BLUR = "Returns backlog/Match orders/Photo check/Blur check"
const PRICES = "Autumn prices/Shelves/Read price list"
const ALPINE = "Late parcels/Alpine route"

type Change = (agents: FleetAgent[], time: number) => FleetAgent[]
const set =
  (id: string, change: Partial<FleetAgent>): Change =>
  (agents, time) =>
    agents.map((agent) => (agent.id === id ? { ...agent, lastSeenAt: new Date(time), ...change } : agent))
const add =
  (above: string, name: string, now: string): Change =>
  (agents, time) => {
    const id = idOf(above, name)
    if (agents.some((agent) => agent.id === id)) return agents
    const fresh = { id, name, now, startedBy: above, status: "working" as const, startedAt: new Date(time), lastSeenAt: new Date(time), quietLimit: 14, cost: 0.01 }
    return [...agents, fresh]
  }

/** What happens, and at which beat. */
const story: Record<number, Change[]> = {
  3: [add("Late parcels", "Lost parcels", "Asking about 2 parcels")],
  5: [set(BLUR, { status: "failed", endedAt: new Date(), problem: "It can’t open 24 of the 38 photos. The file type is new to it." })],
  7: [add("Reviews", "Reply drafts", "Writing 12 replies"), add("Site speed", "Tablets", "Page 1 of 40")],
  9: [
    set("Stock count", {
      status: "done",
      endedAt: new Date(),
      now: "8,555 items in three warehouses",
      unchecked: ["if the 60 lamps in transit were counted twice"],
    }),
  ],
  12: [
    set("Supplier search/Offers", {
      asks: { question: "The offer from Estonia is 11% cheaper but takes three weeks longer. Should I keep it in?", since: new Date(), options: ["Keep it", "Leave it out"] },
    }),
  ],
  15: [set("Newsletter/Subject lines", { status: "done", now: "Picked 3 of 12", endedAt: new Date(), checkedBy: "Newsletter" })],
}

/** These go quiet and never say why. */
const silent: Record<string, number> = { [PRICES]: 4, [ALPINE]: 9 }

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Twelve jobs with about fifty helpers. They keep reporting while the page is open. */
export function FleetDemo({ className }: { className?: string }) {
  const [agents, setAgents] = useState(() => flatten(jobs, Date.now()))
  const quiet = useRef({ ...silent })

  useEffect(() => {
    let beat = 0
    const timer = setInterval(() => {
      beat++
      const time = Date.now()
      setAgents((all) => {
        const next = all.map((agent, index) => {
          if (agent.status !== "working" || beat >= (quiet.current[agent.id] ?? Infinity)) return agent
          // Each one has its own rhythm, so they don't all report at once.
          if ((beat + index * 7) % (3 + (index % 4)) !== 0) return agent
          return { ...agent, lastSeenAt: new Date(time - ((index * 37) % 400)), cost: agent.cost === undefined ? undefined : agent.cost + 0.001 }
        })
        return (story[beat] ?? []).reduce((list, change) => change(list, time), next)
      })
    }, 900)
    return () => clearInterval(timer)
  }, [])

  const update = async (change: Change) => {
    await wait(500)
    setAgents((all) => change(all, Date.now()))
  }

  return (
    <FleetOverview
      title="This morning"
      agents={agents}
      formatCost={(cost) => `€${cost.toFixed(2)}`}
      onAnswer={(id, answer) => update(set(id, { asks: undefined, now: `Goes on with your answer: ${answer}` }))}
      onRetry={(id) => {
        delete quiet.current[id]
        return update(set(id, { status: "working", now: "Trying again", problem: undefined, endedAt: undefined, startedAt: new Date() }))
      }}
      onStop={(_, ids) => update((all, time) => ids.reduce((list, id) => set(id, { status: "stopped", asks: undefined, endedAt: new Date(time), problem: "You stopped it." })(list, time), all))}
      onCheck={(id) => update(set(id, { checkedBy: YOU }))}
      className={className}
    />
  )
}
