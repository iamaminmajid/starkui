// A made-up night train company, and a small stand-in for an agent.
// It picks pieces by looking for words in the question. The numbers are never written here, the dashboard calculates them.
import type { BuildRequest } from "@/registry/pro/self-building-dashboard/agent-tools"
import type { BuildEvent } from "@/registry/pro/self-building-dashboard/dashboard"
import type { Dataset, Filter, Measure, Query, Row } from "@/registry/pro/self-building-dashboard/data"
import type { Build } from "@/registry/pro/self-building-dashboard/use-builder"

/** Always gives the same row of numbers. */
export function fixedRandom(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

const routes = [
  { name: "Vienna – Rome", beds: 210, fill: 0.86, price: 92, late: 14 },
  { name: "Berlin – Paris", beds: 240, fill: 0.78, price: 104, late: 31 },
  { name: "Zurich – Prague", beds: 160, fill: 0.7, price: 79, late: 9 },
  { name: "Hamburg – Milan", beds: 200, fill: 0.63, price: 98, late: 22 },
  { name: "Brussels – Venice", beds: 180, fill: 0.55, price: 88, late: 17 },
]
const causes = ["Track works", "Waiting for a crossing train", "Border check", "Engine fault", "Weather"]
const topics = ["Sleep", "Staff", "Breakfast", "Punctuality", "Cleanliness"]
const until = "2026-12-29"
const euro = { style: "currency", currency: "EUR", maximumFractionDigits: 0 } as const

function makeRows() {
  const random = fixedRandom(41)
  const trips: Row[] = []
  const reviews: Row[] = []
  const last = Date.parse(until)
  for (let back = 181; back >= 0; back--) {
    const date = new Date(last - back * 86_400_000)
    const weekday = date.getUTCDay()
    const day = date.toISOString().slice(0, 10)
    // Quiet in autumn, busy before Christmas, and fuller at the weekend.
    const season = 1 + 0.16 * Math.cos((back - 8) / 29) + (weekday === 5 || weekday === 0 ? 0.13 : 0)
    routes.forEach((route, index) => {
      if (random() < 0.03) return
      const passengers = Math.min(route.beds, Math.round(route.beds * route.fill * season * (0.88 + random() * 0.2)))
      const works = index === 1 && back < 45
      const delay = Math.max(0, Math.round(route.late * (weekday === 5 ? 1.7 : 1) * (works ? 1.9 : 1) * -Math.log(1 - random() * 0.97) - 5))
      const cause = delay <= 10 ? "None" : works && random() < 0.7 ? "Track works" : causes[Math.floor(random() ** 1.5 * causes.length)]!
      // A border station didn't send its times for some nights.
      const lost = index === 4 && back < 30 && random() < 0.45
      trips.push({ date: day, route: route.name, passengers, beds: route.beds, revenue: Math.round(passengers * route.price * (0.92 + random() * 0.16)), delay: lost ? null : delay, cause: lost || (delay > 10 && random() < 0.07) ? null : cause })
      for (let n = 0; n < 2; n++) {
        if (random() > 0.45) continue
        const topic = delay > 30 && random() < 0.6 ? "Punctuality" : topics[Math.floor(random() * topics.length)]!
        reviews.push({ date: day, route: route.name, topic, stars: Math.max(1, Math.min(5, Math.round(4.7 - delay / 34 - random() * 1.7))) })
      }
    })
  }
  return { trips, reviews }
}

const { trips, reviews } = makeRows()

export const datasets: Dataset[] = [
  {
    id: "trips",
    one: "trip",
    many: "trips",
    until,
    rows: trips,
    fields: [
      { id: "date", label: "date", type: "date", about: "The evening it left" },
      { id: "route", label: "route", type: "text" },
      { id: "passengers", label: "passengers", type: "number" },
      { id: "beds", label: "beds", type: "number", about: "How many beds the train had" },
      { id: "revenue", label: "revenue", type: "number", format: euro },
      { id: "delay", label: "delay", type: "number", format: { style: "unit", unit: "minute", maximumFractionDigits: 0 }, about: "Minutes late at the last stop" },
      { id: "cause", label: "cause", type: "text", about: "Why it was late" },
    ],
  },
  {
    id: "reviews",
    one: "review",
    many: "reviews",
    until,
    rows: reviews,
    fields: [
      { id: "date", label: "date", type: "date" },
      { id: "route", label: "route", type: "text" },
      { id: "topic", label: "topic", type: "text" },
      { id: "stars", label: "stars", type: "number", format: { maximumFractionDigits: 1 } },
    ],
  },
]

// ---- The stand-in for an agent ----

const last = (days: number) => ({ field: "date", days })
const trip = (measure: Measure, more: Partial<Query> = {}): Query => ({ data: "trips", measure, period: last(30), ...more })
const review = (measure: Measure, more: Partial<Query> = {}): Query => ({ data: "reviews", measure, period: last(90), ...more })
const onTime: Measure = { how: "share", where: [{ field: "delay", op: "below", value: 11 }] }
const revenue: Measure = { how: "sum", field: "revenue" }
const delay: Measure = { how: "average", field: "delay" }
const filled: Measure = { how: "ratio", field: "passengers", per: "beds", percent: true }
const stars: Measure = { how: "average", field: "stars" }
const isLate: Filter = { field: "delay", op: "above", value: 10 }
const byRoute = { field: "route" }
const byDay = { field: "date", step: "day" as const }
const byWeek = { field: "date", step: "week" as const }

const assumed = "On time means at most 10 minutes late."
const pieces = {
  revenue: { id: "revenue", title: "Revenue", view: "line", size: { w: 6, h: 6 }, query: trip(revenue, { by: byWeek, period: last(90) }) },
  filled: { id: "filled", title: "Beds filled", view: "number", size: { w: 3, h: 3 }, compare: true, query: trip(filled, { by: byDay }) },
  ontime: { id: "ontime", title: "Trains on time", view: "number", size: { w: 3, h: 3 }, compare: true, unsure: assumed, query: trip(onTime, { by: byDay }) },
  passengers: { id: "passengers", title: "Passengers", view: "number", size: { w: 3, h: 3 }, compare: true, query: trip({ how: "sum", field: "passengers" }, { by: byDay }) },
  stars: { id: "stars", title: "Average stars", view: "number", size: { w: 3, h: 3 }, compare: true, query: review(stars, { by: byDay, period: last(30) }) },
  routes: { id: "routes", title: "Revenue per route", view: "bars", size: { w: 6, h: 5 }, query: trip(revenue, { by: byRoute }) },
  delay: { id: "delay", title: "Average delay per route", view: "bars", size: { w: 6, h: 5 }, query: trip(delay, { by: byRoute }) },
  summary: {
    id: "summary",
    title: "In short",
    view: "note",
    size: { w: 12, h: 2 },
    text: "The trains earned {earned} in the last month, with {beds} of the beds filled. Trains were {late} late on average.",
    values: { earned: trip(revenue), beds: trip(filled), late: trip(delay) },
  },
  causes: { id: "causes", title: "What made trains late", view: "bars", size: { w: 6, h: 5 }, query: trip({ how: "count" }, { by: { field: "cause" }, where: [isLate] }) },
  nights: { id: "nights", title: "Average delay by night", view: "grid", size: { w: 8, h: 6 }, query: trip(delay, { by: byRoute, across: { field: "date", step: "weekday" }, period: last(90) }) },
  worst: { id: "worst", title: "Latest arrivals", view: "table", size: { w: 6, h: 5 }, columns: ["date", "route", "delay", "cause"], sort: { field: "delay", down: true }, query: trip({ how: "count" }) },
  delays: { id: "delays", title: "Average delay", view: "line", size: { w: 6, h: 5 }, query: trip(delay, { by: byWeek, period: last(180) }) },
  others: { id: "others", title: "Other companies on time", view: "number", size: { w: 4, h: 3 }, said: { value: 0.71, format: { style: "percent" }, from: "a report it remembers from its training" } },
  topics: { id: "topics", title: "What guests write about", view: "bars", size: { w: 6, h: 5 }, query: review({ how: "count" }, { by: { field: "topic" } }) },
  moods: { id: "moods", title: "Stars by route and topic", view: "grid", size: { w: 8, h: 6 }, query: review(stars, { by: byRoute, across: { field: "topic" }, period: undefined }) },
  mood: { id: "mood", title: "Average stars", view: "line", size: { w: 6, h: 5 }, query: review(stars, { by: byWeek }) },
  bad: { id: "bad", title: "Trips with one star", view: "table", size: { w: 6, h: 5 }, columns: ["date", "route", "topic", "stars"], sort: { field: "date", down: true }, query: review({ how: "count" }, { where: [{ field: "stars", op: "below", value: 2 }] }) },
  perguest: { id: "perguest", title: "Revenue per passenger", view: "bars", size: { w: 6, h: 5 }, query: trip({ how: "ratio", field: "revenue", per: "passengers" }, { by: byRoute }) },
  profit: { id: "profit", title: "Profit per route", view: "bars", query: trip({ how: "sum", field: "profit" }, { by: byRoute }) },
  money: { id: "money", title: "Revenue by night", view: "grid", size: { w: 8, h: 5 }, query: trip({ how: "average", field: "revenue" }, { by: byRoute, across: { field: "date", step: "weekday" }, period: last(90) }) },
}

type Plan = { words: RegExp; steps: (string | ((typeof pieces)[keyof typeof pieces] & { before?: string }))[]; answer: string }
const plans: Plan[] = [
  {
    words: /late|delay|on time|punctual|slow/i,
    steps: ["Looking at how late the trains were", pieces.nights, { ...pieces.ontime, size: { w: 4, h: 3 } }, "Comparing with other companies", pieces.others, "Looking for the causes", pieces.causes, pieces.delays, pieces.delay, pieces.worst],
    answer: "Here is which routes and nights ran late, and what was behind it.",
  },
  {
    words: /guest|review|star|happy|passengers? (say|think)|customer|complain/i,
    steps: ["Reading the reviews", { ...pieces.mood, size: { w: 8, h: 5 } }, { ...pieces.stars, id: "stars", title: "Average stars, last month", size: { w: 4, h: 5 } }, pieces.topics, pieces.bad, "Splitting the stars by route", { ...pieces.moods, size: { w: 12, h: 6 } }],
    answer: "This is what guests wrote, per route and per topic.",
  },
  {
    words: /earn|money|revenue|profit|income|sales/i,
    steps: ["Adding up the revenue", { ...pieces.revenue, title: "Revenue per week", size: { w: 8, h: 6 } }, { ...pieces.filled, size: { w: 4, h: 3 } }, { ...pieces.passengers, size: { w: 4, h: 3 } }, "Looking for the profit", pieces.profit, pieces.routes, pieces.perguest, { ...pieces.money, size: { w: 12, h: 5 } }],
    answer: "This is what each route brings in. I could not work out the profit.",
  },
  {
    words: /how are|overview|doing|summary|everything|start/i,
    steps: ["Looking at what is in your data", pieces.revenue, pieces.filled, pieces.ontime, "Asking the reviews", pieces.passengers, pieces.stars, "Comparing the routes", pieces.routes, pieces.delay, "Writing it up", { ...pieces.summary, before: "revenue" }],
    answer: "Here is the last month, with the weeks before it for comparison.",
  },
]

export const asks = ["How are the night trains doing?", "Why are trains late?", "What do guests say?", "What do we earn?"]

/** Reads "stars per topic" or "delay by route", with the names of your own fields. */
function readOwn(ask: string): { id: string; title: string; view: string; query: Query } | null {
  const text = ask.toLowerCase()
  for (const dataset of datasets) {
    const value = dataset.fields.find((field) => field.type === "number" && text.includes(field.label))
    const split = /\b(?:per|by|for each)\s+(\w+)/.exec(text)?.[1]
    if (!value || !split) continue
    const step = (["day", "week", "month", "weekday"] as const).find((known) => known === split)
    const field = step ? "date" : dataset.fields.find((entry) => entry.type === "text" && entry.label.startsWith(split.replace(/s$/, "")))?.id
    if (!field) continue
    const adds = value.id === "revenue" || value.id === "passengers"
    return {
      id: `own-${value.id}-${split}`,
      title: `${value.label[0]!.toUpperCase()}${value.label.slice(1)} per ${split}`,
      view: step && step !== "weekday" ? "line" : "bars",
      query: { data: dataset.id, measure: { how: adds ? "sum" : "average", field: value.id }, by: { field, ...(step && { step }) }, period: last(90) },
    }
  }
  return null
}

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms)
    signal.addEventListener("abort", () => (clearTimeout(timer), reject(signal.reason)), { once: true })
  })

export function trainAgent(speed = 1): Build {
  return async function* ({ ask, pieces: now }: BuildRequest, signal): AsyncGenerator<BuildEvent> {
    await wait(700 * speed, signal)
    const own = readOwn(ask)
    if (own) {
      yield { type: "say", text: `Working out ${own.title.toLowerCase()}` }
      await wait(600 * speed, signal)
      yield { type: "piece", piece: own, ...(now[0] && { before: now[0].id }) }
      yield { type: "say", text: `I added “${own.title}”, and left the rest as it was.` }
      return
    }
    const plan = plans.find(({ words }) => words.test(ask))
    if (!plan) {
      yield { type: "say", text: "This demo agent only knows a few words. Try “delay per route” or “stars per topic”." }
      await wait(1600 * speed, signal)
      return
    }
    const wanted = plan.steps.filter((step) => typeof step !== "string")
    // Clears the table first. A pinned piece stays, whatever it asks for.
    const extra = now.filter((piece) => !wanted.some((step) => step.id === piece.id))
    if (extra.length > 0) yield { type: "say", text: "Making room" }
    for (const { id } of extra) yield { type: "remove", id }
    // Each piece goes in front of what was there, so the order is the order of the plan.
    const old = now.filter((piece) => wanted.some((step) => step.id === piece.id)).map((piece) => piece.id)
    for (const step of plan.steps) {
      if (typeof step === "string") {
        yield { type: "say", text: step }
        await wait(500 * speed, signal)
        continue
      }
      if (old.includes(step.id)) old.splice(old.indexOf(step.id), 1)
      const { before = old[0], ...piece } = step
      yield { type: "piece", piece, ...(before && { before }) }
      await wait(180 * speed, signal)
    }
    yield { type: "say", text: plan.answer }
  }
}
