import { useEffect, useRef, useState } from "react"

import { AgentOrgChart } from "@/registry/default/components/agent-org-chart"
import type { OrgAgent, OrgMove, OrgPerson } from "@/registry/default/lib/agent-org"

const day = 24 * 60 * 60_000
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000)

// Made-up people at a made-up shop for lamps and shelves.
const people = (): OrgPerson[] => [
  { id: "marta", name: "Marta Voss", role: "Operations", canCheck: 40 },
  { id: "jonas", name: "Jonas Adeyemi", role: "Customer service", managerId: "marta", canCheck: 30 },
  { id: "ines", name: "Ines Calder", role: "Warehouse", managerId: "marta", canCheck: 36 },
  { id: "tomas", name: "Tomas Reuter", role: "Purchasing", managerId: "marta", canCheck: 25, away: { until: new Date(Date.now() + 9 * day) } },
  { id: "priya", name: "Priya Nair", role: "Finance", managerId: "marta", canCheck: 24, away: { until: new Date(Date.now() + 2 * day), coverId: "marta" } },
  { id: "samir", name: "Samir Haddad", role: "Online shop", managerId: "marta", canCheck: 32 },
]

type Work = { id: string; name: string; owner?: string; checks?: number; does: string[]; question?: [string, number]; stopped?: boolean }

const work: Work[] = [
  { id: "plan", name: "Week plan", owner: "marta", checks: 3, does: ["Comparing weeks", "Planning Monday"] },
  { id: "report", name: "Morning report", owner: "marta", checks: 1, does: [] },

  { id: "refunds", name: "Refunds", owner: "jonas", checks: 14, does: ["Order 4417", "Checking a photo", "Working out €84"] },
  { id: "replies", name: "Email replies", owner: "jonas", checks: 11, does: ["Email to Ida Holm", "Email to Otto Reis", "Reading 6 emails"] },
  { id: "damage", name: "Damages", owner: "jonas", checks: 8, does: ["Seeing 3 photos", "Asking for a photo"] },
  { id: "sorting", name: "Inbox sorting", owner: "jonas", checks: 4, does: ["Sorting 31 emails", "Sorting 12 emails"] },
  { id: "calls", name: "Call notes", owner: "jonas", checks: 5, does: ["Writing up a call"] },
  { id: "reviews", name: "Reviews", owner: "jonas", checks: 3, does: [], question: ["May I offer a voucher to someone who left one star?", 4] },
  { id: "returns", name: "Return labels", owner: "jonas", checks: 1, does: ["Making 5 labels", "Making 2 labels"] },

  { id: "routes", name: "Van routes", owner: "ines", checks: 6, does: ["Planning van 2", "Planning van 3"] },
  { id: "stock", name: "Stock count", owner: "ines", checks: 9, does: ["Counting C4", "Counting C5", "Counting D1"] },
  { id: "packing", name: "Packing lists", owner: "ines", checks: 4, does: ["Packing 18 orders", "Packing 7 orders"] },
  { id: "late", name: "Late parcels", owner: "ines", checks: 5, does: ["Tracing 4 parcels", "Asking a carrier"] },
  { id: "shifts", name: "Shift swaps", owner: "ines", checks: 2, does: [], stopped: true },

  { id: "orders", name: "Reordering", owner: "tomas", checks: 7, does: [], question: ["Order 400 beech lids at €2.10, or wait for the offer from Lindqvist?", 190] },
  { id: "suppliers", name: "Supplier mail", owner: "tomas", checks: 6, does: ["Reading an offer", "Comparing 3 offers"] },
  { id: "prices", name: "Price watch", owner: "tomas", checks: 2, does: ["Reading 40 prices", "Reading 65 prices"] },
  { id: "contracts", name: "Contract dates", owner: "tomas", checks: 1, does: [], question: ["The Nordfracht contract renews on Thursday. Should I cancel it?", 55] },

  { id: "invoices", name: "Invoices", owner: "priya", checks: 12, does: ["Reading invoice 881", "Reading invoice 882"] },
  { id: "bank", name: "Bank matching", owner: "priya", checks: 5, does: [], question: ["Two payments of €310 fit the same invoice. Which one is it?", 12] },
  { id: "reminders", name: "Reminders", owner: "priya", checks: 4, does: ["Writing 3 letters"] },
  { id: "expenses", name: "Expenses", owner: "priya", checks: 3, does: [] },

  { id: "texts", name: "Product texts", owner: "samir", checks: 6, does: ["Writing: lamps", "Writing: shelves"] },
  { id: "photos", name: "Photo cut-outs", owner: "samir", checks: 5, does: ["Cutting 12 photos", "Cutting 8 photos"] },
  { id: "search", name: "Shop search", owner: "samir", checks: 2, does: ["Fixing 4 results"] },
  { id: "links", name: "Broken links", owner: "samir", checks: 1, does: ["Trying 900 links", "Trying 300 links"] },
  { id: "translate", name: "Translations", owner: "samir", checks: 4, does: ["Into Danish", "Into Dutch"] },

  // Whoever started these did not say who answers for them, or has left.
  { id: "newsletter", name: "Newsletter", checks: 5, does: ["Picking products", "Writing a title"] },
  { id: "forecast", name: "Sales forecast", owner: "bea", does: ["Reading sales"] },
  { id: "discounts", name: "Discounts", checks: 4, does: [], question: ["Can I extend the 20% on lamps until Sunday?", 75] },
]

const startAgents = (): OrgAgent[] =>
  work.map(({ id, name, owner, checks, does, question, stopped }) => ({
    id,
    name,
    ownerId: owner,
    checks,
    stopped,
    now: does[0],
    questions: question && [{ id: `${id}-question`, text: question[0], askedAt: ago(question[1]) }],
  }))

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Thirty agents and six people. In your app, both lists come from your server. */
export function OrgDemo({ className }: { className?: string }) {
  const [staff] = useState(people)
  const [agents, setAgents] = useState(startAgents)
  const alive = useRef(true)

  useEffect(() => {
    alive.current = true
    let step = 0
    // One agent at a time goes on to the next thing.
    const timer = setInterval(() => {
      step += 1
      setAgents((all) => {
        const busy = all.filter((agent) => agent.now !== undefined && (work.find((entry) => entry.id === agent.id)!.does.length ?? 0) > 1)
        const next = busy[(step * 5) % busy.length]
        return all.map((agent) => {
          if (agent.id !== next?.id) return agent
          const { does } = work.find((entry) => entry.id === agent.id)!
          return { ...agent, now: does[(does.indexOf(agent.now!) + 1) % does.length] }
        })
      })
    }, 1300)
    return () => {
      alive.current = false
      clearInterval(timer)
    }
  }, [])

  const change = (ids: string[], to: Partial<OrgAgent>) =>
    alive.current && setAgents((all) => all.map((agent) => (ids.includes(agent.id) ? { ...agent, ...to } : agent)))

  const handOver = async (moves: OrgMove[]) => {
    await wait(900)
    for (const move of moves) change([move.agentId], { ownerId: move.to, accepted: false })
    // People who are away can't say yes. The others do after a moment, and then answer what waits.
    const reached = moves.filter((move) => !staff.find((person) => person.id === move.to)?.away).map((move) => move.agentId)
    void (async () => {
      await wait(4000)
      change(reached, { accepted: true })
      await wait(3000)
      const answered = work.filter((entry) => entry.question && reached.includes(entry.id)).map((entry) => entry.id)
      change(answered, { questions: undefined, now: "Going on" })
    })()
  }

  return <AgentOrgChart people={staff} agents={agents} me="marta" onHandOver={handOver} className={className} />
}
