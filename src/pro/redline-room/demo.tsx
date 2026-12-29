import { useCallback, useEffect, useRef, useState } from "react"
import { RotateCcw } from "lucide-react"

import { applyRoomAction, readRoom, type Clause, type Move, type Room, type RoomAction } from "@/registry/pro/redline-room/contract"
import { RedlineRoom, type RoomActivity } from "@/registry/pro/redline-room/redline-room"

export const title = "Redline Room"
export const summary = "Two sides and their agents negotiate a contract. Change one clause and every clause that hangs on it lights up."
export const useWhen = "two companies negotiate in your legal, insurance or purchasing app, and one new price affects other clauses."

const clause = (number: string, name: string, text: string): Clause => ({ id: `c${number}`, number, title: name, text, by: "ruth" })
const clauses: Clause[] = [
  clause("1", "Goods", "Halden Glass supplies glass storage jars (the “Goods”) to Nordlys Home, as listed in each order."),
  clause("2", "Length", "This agreement runs for 24 months from 1 February 2027 (the “Term”)."),
  clause("3", "Volume", "Nordlys Home buys at least 40,000 jars in each year of the Term (the “Minimum Volume”)."),
  clause("4", "Price", "The price is €1.85 per jar (the “Unit Price”). It stays the same for the whole Term."),
  clause("5", "Payment", "Nordlys Home pays each invoice within 30 days of delivery."),
  clause("6", "Delivery", "Halden Glass delivers within 14 days of each order (the “Delivery Time”)."),
  clause("7", "Late delivery", "For Goods that arrive after the Delivery Time, Nordlys Home pays 2% less than the Unit Price for each day, up to 10%."),
  clause("8", "Too few orders", "If Nordlys Home buys less than the Minimum Volume, it pays 15% of the Unit Price for each missing jar."),
  clause("9", "Damaged jars", "Nordlys Home reports damage within 10 days of delivery. Halden Glass sends new jars within the Delivery Time."),
  clause("10", "Limit of liability", "Neither side owes the other more than €74,000 for damages in one year."),
  clause("11", "Ending early", "Either side can end this agreement with 90 days’ notice. If Nordlys Home ends it in the first year, it still pays what clause 8 asks for."),
  clause("12", "Disputes", "If the limit in clause 10 is reached, either side can ask a court in Copenhagen to decide."),
]
const priceTheirs = "The price is €1.95 per jar (the “Unit Price”). It stays the same for the first 12 months of the Term."

let count = 0
const say = (clauseId: string, by: string, kind: Move["kind"], text: string, at: string, more: Partial<Move> = {}): Move => ({ id: `m${++count}`, clauseId, by, kind, text, at: `2026-12-${at}`, ...more })
const textOf = (id: string) => clauses.find((item) => item.id === id)!.text

const start: Room = {
  title: "Supply agreement for glass jars",
  sides: [
    { id: "nordlys", name: "Nordlys Home" },
    { id: "halden", name: "Halden Glass" },
  ],
  members: [
    { id: "amin", name: "Amin", side: "nordlys", kind: "person" },
    { id: "ours", name: "Contracts agent", side: "nordlys", kind: "agent" },
    { id: "ruth", name: "Ruth Falk", side: "halden", kind: "person" },
    { id: "theirs", name: "Halden’s agent", side: "halden", kind: "agent" },
  ],
  clauses,
  moves: [
    ...["c1", "c2", "c3", "c4", "c6", "c7", "c8", "c10", "c11", "c12"].map((id, index) => say(id, "amin", "agree", textOf(id), `15T09:${10 + index}:00`)),
    say("c5", "ours", "draft", "Nordlys Home pays each invoice within 60 days of delivery.", "15T09:31:00", { reason: "We pay all our suppliers after 60 days." }),
    say("c5", "amin", "propose", "Nordlys Home pays each invoice within 60 days of delivery.", "15T09:40:00", { from: "m11", reason: "We pay all our suppliers after 60 days." }),
    say("c4", "theirs", "propose", priceTheirs, "28T16:05:00", { reason: "Energy for our ovens costs 11% more than in the spring." }),
    say("c9", "ours", "draft", "Nordlys Home reports damage within 21 days of delivery. Halden Glass sends new jars within the Delivery Time.", "28T16:20:00", {
      reason: "Pallets are often opened in the shops, more than a week after delivery.",
      doubt: "How long the shops really take. I only found dates for 6 of 48 shops.",
    }),
  ],
  links: [
    { id: "l1", from: "c10", to: "c4", because: "The limit is one year of jars: 40,000 × €1.85 = €74,000", relies: "€1.85", words: "€74,000", by: "ours" },
    { id: "l2", from: "c10", to: "c3", because: "The limit is one year of jars: 40,000 × €1.85 = €74,000", relies: "40,000", words: "€74,000", by: "ours", check: { by: "amin", right: true } },
  ],
  remarks: [
    {
      id: "r1",
      clauseId: "c4",
      by: "ours",
      about: priceTheirs,
      text: "That is €4,000 more a year at 40,000 jars. After 12 months the price would be open, because no clause says how it may change.",
      doubt: "The 11% for energy. Halden sent no figures.",
    },
  ],
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const euros = new Intl.NumberFormat("en-GB", { style: "currency", currency: "EUR", maximumFractionDigits: 0 })

/** Stands in for the other side and both agents. The rules it goes through are the real ones. */
function useTalks() {
  const [room, setRoom] = useState(start)
  const [activity, setActivity] = useState<RoomActivity[]>([])
  const now = useRef(room)
  const round = useRef(0)

  const apply = useCallback((action: RoomAction) => {
    now.current = applyRoomAction(now.current, action)
    setRoom(now.current)
  }, [])
  const busy = (entry: RoomActivity) => {
    setActivity((all) => [...all, entry])
    return () => setActivity((all) => all.filter((other) => other !== entry))
  }
  const move = (clauseId: string, by: string, kind: Move["kind"], text: string, more: Partial<Move> = {}) =>
    apply({ type: "move", move: { id: `s${++count}`, clauseId, by, kind, text, at: new Date().toISOString(), ...more } })

  const answer = async (clauseId: string) => {
    const mine = round.current
    const done = busy({ by: "theirs", clauseId, doing: "Reading your wording" })
    await wait(2600)
    done()
    if (mine !== round.current) return
    const { yours, theirs } = readRoom(now.current, "amin").byId.get(clauseId)!
    if (!yours) return
    const days = Number(yours.text.match(/(\d+) days/)?.[1])
    if (clauseId === "c5" && days > 45) {
      move(clauseId, "theirs", "propose", yours.text.replace(`${days} days`, "45 days"), { reason: "We can wait 45 days, but not longer." })
    } else if (yours.text !== theirs?.text || !theirs.person) move(clauseId, "ruth", "agree", yours.text)
    await follow(mine)
  }

  /** After a change that both sides agreed to, each side looks at what hangs on it. */
  const follow = async (mine: number) => {
    const limit = readRoom(now.current, "amin").byId.get("c10")!
    const price = Number(readRoom(now.current, "amin").byId.get("c4")!.current.match(/€(\d+\.\d+)/)?.[1])
    const jars = Number(readRoom(now.current, "amin").byId.get("c3")!.current.match(/([\d,]+) jars/)?.[1]?.replaceAll(",", ""))
    const amount = euros.format(price * jars)
    if (limit.changed.yours.length && !limit.drafts.length && price * jars > 0 && !limit.current.includes(amount)) {
      const done = busy({ by: "ours", clauseId: "c10", doing: "Working out the limit again" })
      await wait(2400)
      done()
      if (mine !== round.current) return
      move("c10", "ours", "draft", limit.current.replace(/€[\d,]+/, amount), {
        reason: `One year of jars is now ${jars.toLocaleString("en-GB")} × €${price.toFixed(2)} = ${amount}.`,
        doubt: "Whether the limit was meant to be one year of jars. The contract does not say so.",
      })
    }
    for (const item of readRoom(now.current, "ruth").clauses.filter((other) => other.why === "changed" && other.state === "yours")) {
      await wait(1400)
      if (mine !== round.current) return
      const latest = readRoom(now.current, "ruth").byId.get(item.clause.id)!
      if (latest.state === "yours" && latest.why === "changed") move(item.clause.id, "ruth", "agree", latest.current)
    }
  }

  const onAction = async (action: RoomAction) => {
    await wait(250)
    apply(action)
    if (action.type === "move" && (action.move.kind === "propose" || action.move.kind === "agree")) void answer(action.move.clauseId)
  }
  const restart = () => {
    round.current++
    now.current = start
    setActivity([])
    setRoom(start)
  }
  useEffect(() => () => void round.current++, [])
  return { room, activity, onAction, restart }
}

export default function RedlineRoomDemo() {
  const { room, activity, onAction, restart } = useTalks()
  const [turn, setTurn] = useState(0)
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-6 pb-6 sm:px-8 sm:pt-8">
      <RedlineRoom key={turn} room={room} you="amin" activity={activity} onAction={onAction} />
      <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 border-t pt-3 text-[0.8125rem]/5 text-muted-foreground">
        <p className="mr-auto max-w-3xl text-pretty">The contract is made up, and a script plays Halden Glass and both agents. The tracked changes, the links and who agreed to what are worked out for real.</p>
        <button
          type="button"
          onClick={() => {
            restart()
            setTurn((value) => value + 1)
          }}
          className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 font-medium transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <RotateCcw aria-hidden className="size-4" />
          Start again
        </button>
      </div>
    </div>
  )
}
