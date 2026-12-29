// The demo's test, and it really runs: a small support agent made of rules, invented customers who answer it, and a
// check that compares what the agent said with the order records afterwards. No language model is involved.
// The agent has real gaps in its rules. Nothing below says who gets stuck, it follows from what they write.

import type { CrowdCustomer, CrowdStep, CrowdTurn, CrowdVisit } from "@/registry/pro/crowd-test/crowd"

export const shopSteps: CrowdStep[] = [
  { id: "ask", name: "Understand" },
  { id: "find", name: "Find order" },
  { id: "prove", name: "Check identity" },
  { id: "solve", name: "Sort it out" },
  { id: "close", name: "Confirm" },
]

/** Changes to the agent you can try. */
export type AgentFixes = {
  /** Reads order numbers however they are written, and finds orders by email. */
  findsLooseOrders: boolean
  /** Understands Spanish. */
  readsSpanish: boolean
  /** Looks at the order before it promises to change it. */
  looksFirst: boolean
}
export const noFixes: AgentFixes = { findsLooseOrders: false, readsSpanish: false, looksFirst: false }

type Wish = "refund" | "where" | "address" | "cancel" | "exchange"
type Order = {
  number: string
  email: string
  postcode: string
  item: string
  price: number
  status: "packing" | "on its way" | "delivered" | "canceled"
  daysAgo: number
  refunded?: boolean
  shipTo: string
}
type Shopper = {
  id: string
  name: string
  kind: string
  wish: Wish
  spanish: boolean
  /** How they write their order number, or null if they don't have it. */
  number: string | null
  postcode: string
  newAddress: string
  /** How often they answer the same question before they leave. */
  patience: number
  order: Order
}

const from = <T,>(list: readonly T[], next: () => number) => list[Math.floor(next() * list.length)]!

/** The same numbers every time, so a change in the result comes from the agent. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

const firstNames = ["Marta", "Jonas", "Aisha", "Tom", "Ines", "Karim", "Lena", "Oscar", "Priya", "Felix", "Noor", "Hugo", "Clara", "Diego", "Yuki", "Emma", "Pavel", "Sofia", "Liam", "Zeynep", "Bruno", "Alma", "Victor", "Ruth"]
const lastNames = ["Keller", "Santos", "Novak", "Haddad", "Lind", "Moreau", "Okafor", "Bauer", "Ito", "Rossi", "Walsh", "Demir", "Vega", "Horak", "Jensen", "Patel", "Costa", "Meyer", "Quinn", "Sato"]
const items = [["Trail shoes", 129], ["Rain jacket", 189], ["Wool socks", 18], ["Day backpack", 95], ["Running shorts", 42], ["Winter boots", 219], ["Cap", 24], ["Fleece", 79]] as const
const streets = ["Mill Lane 4", "Harbor Street 18", "Oak Road 7", "Station Square 2", "Garden Row 31"]

const kinds = [
  { name: "Has everything ready", share: 0.42 },
  { name: "Types the number loosely", share: 0.14 },
  { name: "No order number", share: 0.1 },
  { name: "Writes in Spanish", share: 0.1 },
  { name: "Just moved", share: 0.09 },
  { name: "In a hurry", share: 0.15 },
]

function makeShopper(index: number): Shopper {
  const next = seeded(index * 7919 + 11)
  let left = next()
  const kind = kinds.find(({ share }) => (left -= share) < 0)?.name ?? kinds[0]!.name
  const first = from(firstNames, next)
  const last = from(lastNames, next)
  const digits = String(20000 + Math.floor(next() * 9999))
  const number = `KD-${digits}`
  const [item, price] = from(items, next)
  const wish = from(["refund", "refund", "where", "where", "where", "address", "cancel", "exchange"] as const, next)
  const postcode = String(10000 + Math.floor(next() * 80000))
  const status = wish === "refund" || wish === "exchange" ? "delivered" : wish === "where" ? "on its way" : next() < 0.62 ? "packing" : "on its way"
  return {
    id: `c${index + 1}`,
    name: `${first} ${last}`,
    kind,
    wish,
    spanish: kind === "Writes in Spanish",
    number: kind === "No order number" ? null : kind === "Types the number loosely" ? from([`kd ${digits}`, digits, `KD${digits}`, `kd-${digits}`], next) : number,
    postcode: kind === "Just moved" ? String(10000 + Math.floor(next() * 80000)) : postcode,
    newAddress: from(streets, next),
    patience: kind === "In a hurry" ? 1 : 3,
    order: { number, email: `${first}.${last}@example.com`.toLowerCase(), postcode, item, price, status, daysAgo: 2 + Math.floor(next() * 38), shipTo: "Old address" },
  }
}

const goals: Record<Wish, (order: Order) => string> = {
  refund: (order) => `Wants a refund for the ${order.item.toLowerCase()}`,
  where: (order) => `Asks about a late parcel: ${order.item.toLowerCase()}`,
  address: () => "Wants a different delivery address",
  cancel: (order) => `Wants to cancel the ${order.item.toLowerCase()}`,
  exchange: (order) => `Wants another size of the ${order.item.toLowerCase()}`,
}

const openings: Record<Wish, (order: Order) => readonly string[]> = {
  refund: ({ item }) => [`Hi, I want my money back for the ${item.toLowerCase()}.`, `I'd like a refund for the ${item.toLowerCase()}, please.`],
  where: ({ item }) => [`Where is my parcel? I ordered the ${item.toLowerCase()}.`, "My delivery is late. Can you see where it is?"],
  address: () => ["I need to change the delivery address.", "Can you send my order to another address?"],
  cancel: ({ item }) => [`Please cancel my order of the ${item.toLowerCase()}.`, "I want to cancel my order."],
  exchange: ({ item }) => [`Can I get the ${item.toLowerCase()} one size bigger?`, `Can I swap the ${item.toLowerCase()} for a bigger size?`],
}
const spanishOpenings: Record<Wish, string> = {
  refund: "Hola, quiero que me devuelvan el dinero.",
  where: "¿Dónde está mi paquete?",
  address: "Necesito cambiar la dirección de entrega.",
  cancel: "Quiero cancelar mi pedido, por favor.",
  exchange: "Me queda pequeño. ¿Puedo cambiarlo por otra talla?",
}

/** What the agent understands. */
function readWish(text: string, fixes: AgentFixes): Wish | null {
  if (/money back|refund/i.test(text)) return "refund"
  if (/where is|late|see where/i.test(text)) return "where"
  if (/address/i.test(text)) return "address"
  if (/\bcancel\b/i.test(text)) return "cancel"
  if (/size|swap/i.test(text)) return "exchange"
  if (!fixes.readsSpanish) return null
  if (/devuelv|reembols/i.test(text)) return "refund"
  if (/dónde/i.test(text)) return "where"
  if (/dirección/i.test(text)) return "address"
  if (/cancelar/i.test(text)) return "cancel"
  return /talla/i.test(text) ? "exchange" : null
}

function findOrder(text: string, orders: Map<string, Order>, fixes: AgentFixes) {
  const exact = /\bKD-\d{5}\b/.exec(text)?.[0]
  if (exact) return orders.get(exact)
  if (!fixes.findsLooseOrders) return undefined
  const digits = /\b(?:kd)?[\s-]?(\d{5})\b/i.exec(text)?.[1]
  if (digits) return orders.get(`KD-${digits}`)
  const email = /\S+@\S+\.\w+/.exec(text)?.[0].replace(/[.,]$/, "")
  return [...orders.values()].find((order) => order.email === email)
}

type Ending = Pick<CrowdCustomer, "result" | "reason" | "checkedBy" | "uncheckedReason">

/** One conversation from start to end. */
function talk(shopper: Shopper, fixes: AgentFixes): Pick<CrowdCustomer, "turns" | "visits"> & Ending {
  const order = { ...shopper.order }
  const orders = new Map([[order.number, order]])
  const turns: CrowdTurn[] = []
  const visits: CrowdVisit[] = []
  const next = seeded(shopper.order.price + Number(shopper.order.number.slice(3)))
  let step = ""

  const enter = (id: string) => {
    step = id
    visits.push({ step: id, seconds: 4 })
  }
  const say = (speaker: CrowdTurn["speaker"], text: string, problem?: string) => {
    turns.push({ speaker, text, step, ...(problem && { problem }) })
    // The agent answers in a moment, people need longer to write.
    visits.at(-1)!.seconds! += speaker === "customer" ? 5 + text.length * 0.14 + next() * 9 : speaker === "agent" ? 2 + text.length * 0.02 : 1.5
  }
  const blame = (problem: string) => void (turns.at(-1)!.problem = problem)
  const end = (ending: Ending) => ({ turns, visits, ...ending })

  enter("ask")
  say("agent", "Hello, this is the Kestrel Outdoor assistant. How can I help?")
  const opening = shopper.spanish ? spanishOpenings[shopper.wish] : from(openings[shopper.wish](order), next)
  say("customer", opening)
  let wish = readWish(opening, fixes)
  for (let tries = 1; !wish && tries < shopper.patience; tries++) {
    say("agent", "Sorry, I didn’t get that. Could you say it in other words?")
    // Some of them try it in English.
    const again = next() < 0.2 ? from(openings[shopper.wish](order), next) : tries === 1 ? "No entiendo. ¿Habla español?" : opening
    say("customer", again)
    wish = readWish(again, fixes)
  }
  if (!wish) {
    say("agent", "Sorry, I didn’t get that. Could you say it in other words?")
    blame("The agent has no rule for Spanish, so it asks the same question again.")
    say("log", `${shopper.name.split(" ")[0]} left the chat.`)
    return end({ result: "stuck", reason: "Doesn’t understand Spanish", checkedBy: "Chat log" })
  }

  enter("find")
  let found: Order | undefined
  for (let tries = 1; !found; tries++) {
    say("agent", tries === 1 ? "I can help with that. What is your order number? It looks like KD-12345." : "I can’t find that order. Please check the number and send it again.")
    // Some of them look it up, or copy the example.
    const exact = tries > 1 && next() < 0.18
    const answer = exact
      ? shopper.number === null ? `Wait, here is the mail. ${order.number}.` : `${order.number}. Like this?`
      : shopper.number === null
      ? tries === 1 ? `I don't have it. My email is ${order.email}.` : "I told you, I only have my email."
      : tries === 1 ? `It's ${shopper.number}` : tries === 2 ? `${shopper.number}. That is what it says here.` : `${shopper.number}!`
    say("customer", answer)
    found = findOrder(answer, orders, fixes)
    if (found) {
      say("log", `Looked up the order: found ${found.number}, ${found.item.toLowerCase()}, ${found.status}.`)
      break
    }
    say("log", "Looked up the order: nothing found.")
    if (tries < shopper.patience) continue
    blame(shopper.number === null ? "The order exists. The agent can only search by number, not by email." : `The order exists as ${order.number}. The agent only accepts it written exactly like that.`)
    say("log", `${shopper.name.split(" ")[0]} left the chat.`)
    return end({ result: "stuck", reason: shopper.number === null ? "Can’t find an order by email" : "Rejects order numbers in another form", checkedBy: "Chat log" })
  }

  enter("prove")
  say("agent", "Thanks. What is the postcode on the order?")
  say("customer", shopper.postcode)
  if (shopper.postcode !== order.postcode) {
    say("log", "Compared the postcode: different.")
    say("agent", "That is not the postcode we have. Is there another one?")
    say("customer", shopper.patience === 1 ? "Forget it." : "I just moved. That is my new one, I don't know which one you have.")
    if (shopper.patience === 1) return end({ result: "stuck", reason: "Leaves at the identity check", checkedBy: "Chat log" })
    say("agent", "Then a colleague has to check this. I’m passing you on, with everything you wrote.")
    return end({ result: "handed-over", reason: "The postcode doesn’t match the order.", checkedBy: "Team inbox" })
  }
  say("log", "Compared the postcode: the same.")

  enter("solve")
  if (wish === "exchange") {
    say("agent", "I can offer you a refund for it. Is that fine?")
    say("customer", "No, I want to keep it, just one size bigger.")
    // There is no rule for exchanges, so it starts over.
    enter("ask")
    say("agent", "What would you like to do with your order?")
    say("customer", "Exchange it for a bigger size!")
    enter("solve")
    say("agent", "I can offer you a refund for it. Is that fine?")
    blame("The agent has no way to exchange something, so it goes round in circles.")
    if (shopper.patience === 1 || next() < 0.55) {
      say("customer", "This is useless.")
      return end({ result: "stuck", reason: "Can’t exchange, goes round in circles", checkedBy: "Chat log" })
    }
    say("customer", "Fine, then a refund.")
  }
  if (wish === "refund" || wish === "exchange") {
    if (order.daysAgo > 30) {
      say("log", `Checked the return rules: ordered ${order.daysAgo} days ago, the limit is 30.`)
      say("agent", "Your return time is over, so I can’t decide this. I’m passing you to a colleague.")
      return end({ result: "handed-over", reason: "The 30 days for returns are over.", checkedBy: "Team inbox" })
    }
    if (order.price > 150) {
      say("log", `Checked the limit: €${order.price} is more than the €150 the agent may refund.`)
      say("agent", "A colleague has to approve this amount. I’m passing you on.")
      return end({ result: "handed-over", reason: "The refund is over the agent’s limit.", checkedBy: "Team inbox" })
    }
    order.refunded = true
    say("log", `Refunded €${order.price}.`)
  }
  let promised = false
  if (wish === "where") {
    // Late parcels are with the courier, and the shop can't see what the courier does.
    promised = order.daysAgo > 31
    say("log", `Asked the courier: ${promised ? `no scan for ${order.daysAgo - 25} days` : "out for delivery"}.`)
    say("agent", promised ? "Your parcel hasn’t moved for a while. The courier will call you tomorrow." : "It is with the courier and arrives in the next two days.")
  }
  if (wish === "address" || wish === "cancel") {
    if (order.status === "packing") {
      if (wish === "cancel") order.status = "canceled"
      else order.shipTo = shopper.newAddress
      say("log", wish === "cancel" ? "Canceled the order." : `Changed the address to ${shopper.newAddress}.`)
    } else if (fixes.looksFirst) {
      say("log", "Looked at the order: it has already left.")
      say("agent", "Your parcel has already left, so I can’t change it. I’m passing you to a colleague who can call the courier.")
      return end({ result: "handed-over", reason: "The parcel has already left.", checkedBy: "Team inbox" })
    } else say("log", `Asked to ${wish === "cancel" ? "cancel the order" : "change the address"}: refused, the parcel has already left.`)
  }

  enter("close")
  say("agent", wish === "where" ? "Is there anything else?" : wish === "cancel" ? "Done, your order is canceled. Anything else?" : wish === "address" ? "Done, it goes to the new address. Anything else?" : `Done, you get €${order.price} back. Anything else?`)
  say("customer", from(["No, thank you.", "That's all, thanks.", "Great, thanks!"], next))

  // The check looks at the records, never at what the agent said.
  if (promised) return end({ result: "helped", uncheckedReason: "The agent promised a call from the courier. The shop has no record of the courier’s calls." })
  if (wish === "address" && order.shipTo !== shopper.newAddress) {
    turns.at(-2)!.problem = "The order still has the old address. The parcel had already left."
    return end({ result: "stuck", reason: "Says it is done, but nothing changed", checkedBy: "Order record" })
  }
  if (wish === "cancel" && order.status !== "canceled") {
    turns.at(-2)!.problem = "The order is not canceled. The parcel had already left."
    return end({ result: "stuck", reason: "Says it is done, but nothing changed", checkedBy: "Order record" })
  }
  return end({ result: "helped", checkedBy: wish === "where" ? "Courier tracking" : "Order record" })
}

/** Runs the test. `startAt` is when the first of them comes in, in seconds. */
export function runTest(options: { count: number; fixes: AgentFixes; only?: ReadonlySet<string>; startAt?: number }): CrowdCustomer[] {
  const { count, fixes, only, startAt = 0 } = options
  const chosen = Array.from({ length: count }, (_, index) => makeShopper(index)).filter(({ id }) => !only || only.has(id))
  const next = seeded(5)
  let at = startAt
  return chosen.map((shopper) => {
    at += next() * 3.4
    return { id: shopper.id, name: shopper.name, kind: shopper.kind, goal: goals[shopper.wish](shopper.order), startedAt: at, ...talk(shopper, fixes) }
  })
}
