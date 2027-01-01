// A small stand-in for an agent. The shop and its numbers are made up, but every rerun really calculates its result.
// Like a real agent, it doesn't always give the same answer: the supplier's quote and the wording differ per run.
import { changedFields, type CellValue, type Future, type FutureStep, type ResultPart, type StepField } from "@/registry/default/lib/two-futures/two-futures-lib"
import type { Rerun } from "@/registry/default/lib/two-futures/use-futures"

type Product = { id: string; name: string; /** Sold per week over the last 30, 90 and 365 days. */ sold: [number, number, number]; stock: number; pack: number; cost: number }

const products: Product[] = [
  { id: "helmet", name: "Trail helmet", sold: [9, 6, 7], stock: 14, pack: 6, cost: 38 },
  { id: "tube", name: "Inner tube 28″", sold: [31, 24, 26], stock: 90, pack: 25, cost: 3.2 },
  { id: "light", name: "Rear light", sold: [4, 11, 8], stock: 22, pack: 10, cost: 12.5 },
  { id: "pads", name: "Brake pads", sold: [18, 13, 12], stock: 20, pack: 10, cost: 8.4 },
  { id: "chain", name: "Chain, 11 speed", sold: [8, 7, 6], stock: 9, pack: 5, cost: 21 },
  { id: "gloves", name: "Winter gloves", sold: [2, 9, 5], stock: 26, pack: 8, cost: 17 },
]
const suppliers = {
  nordvelo: { name: "Nordvelo", price: 1, days: [8, 9, 10, 11] },
  radhaus: { name: "Radhaus Express", price: 1.14, days: [2, 3] },
}
const windows = [
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
  { value: "365", label: "Last year" },
]
const openings = ["Here is the order for spring.", "The spring order is ready.", "I put the spring order together."]

const euro = { style: "currency", currency: "EUR", maximumFractionDigits: 0 } as const
const money = (value: number) => new Intl.NumberFormat("en", euro).format(value)

const plan: { id: string; label: string; seconds: number; reads: string[]; fields?: StepField[] }[] = [
  { id: "sales", label: "Read the sales", seconds: 1.4, reads: [], fields: [{ id: "window", label: "Look at", value: "90", type: "choice", options: windows }] },
  { id: "demand", label: "Estimated spring demand", seconds: 1.8, reads: ["sales"], fields: [{ id: "uplift", label: "More than now", value: "40", type: "number", unit: "%" }] },
  { id: "stock", label: "Counted the stock", seconds: 0.9, reads: [] },
  { id: "need", label: "Worked out what is short", seconds: 1.6, reads: ["demand", "stock"], fields: [{ id: "weeks", label: "Stock should last", value: "4", type: "number", unit: "weeks" }] },
  {
    id: "supplier",
    label: "Asked a supplier",
    seconds: 2.2,
    reads: ["need"],
    fields: [{ id: "supplier", label: "Supplier", value: "nordvelo", type: "choice", options: Object.entries(suppliers).map(([value, { name }]) => ({ value, label: name })) }],
  },
  { id: "budget", label: "Fitted the budget", seconds: 1.5, reads: ["need", "supplier"], fields: [{ id: "budget", label: "Spend at most", value: "3500", type: "number", unit: "euros" }] },
  { id: "note", label: "Wrote to the manager", seconds: 2.4, reads: ["budget", "supplier"], fields: [{ id: "extra", label: "Also tell them", value: "", type: "long" }] },
  { id: "send", label: "Sent the order", seconds: 0.7, reads: ["budget"] },
]

export type Random = () => number

/** Does the whole job with the given values. */
function work(values: { [fieldId: string]: string }, random: Random) {
  const pick = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)]!
  const span = windows.findIndex((entry) => entry.value === values.window) as 0 | 1 | 2
  const supplier = suppliers[values.supplier as keyof typeof suppliers]
  const days = pick(supplier.days)
  const budget = Number(values.budget)

  const lines = products.map((product) => {
    const weekly = product.sold[span] * (1 + Number(values.uplift) / 100)
    const short = Math.max(0, weekly * Number(values.weeks) - product.stock)
    return { product, weekly, short, packs: Math.ceil(short / product.pack), price: product.cost * supplier.price }
  })
  const priceOf = (list: typeof lines) => list.reduce((sum, line) => sum + line.packs * line.product.pack * line.price, 0)
  const lasts = (line: (typeof lines)[number]) => (line.product.stock + line.packs * line.product.pack) / Math.max(0.01, line.weekly)
  const wanted = priceOf(lines)
  const short = lines.filter((line) => line.short > 0)
  // Takes packs away where the stock lasts longest, until the order fits.
  let cut = 0
  while (priceOf(lines) > budget && lines.some((line) => line.packs > 0)) {
    lines.filter((line) => line.packs > 0).reduce((a, b) => (lasts(a) >= lasts(b) ? a : b)).packs--
    cut++
  }
  const order = lines.filter((line) => line.packs > 0)
  const total = priceOf(lines)
  const first = lines.reduce((a, b) => (lasts(a) <= lasts(b) ? a : b))
  const best = lines.reduce((a, b) => (a.weekly >= b.weekly ? a : b))
  const extra = values.extra?.trim()
  const text = [
    `${pick(openings)} It costs ${money(total)} at ${supplier.name} and should arrive in ${days} days.`,
    `${first.product.name} runs out first, after about ${Math.round(lasts(first))} weeks.`,
    cut > 0 ? `I left out ${cut} ${cut === 1 ? "pack" : "packs"} to stay within ${money(budget)}.` : `That leaves ${money(budget - total)} of the budget.`,
    ...(extra ? [extra] : []),
  ].join(" ")

  const outputs: { [stepId: string]: string } = {
    sales: `${products.reduce((sum, product) => sum + product.sold[span], 0)} pieces sold per week, over ${windows[span]!.label.toLowerCase()}.`,
    demand: `${Math.round(lines.reduce((sum, line) => sum + line.weekly, 0))} pieces per week in spring. ${best.product.name} sells most.`,
    stock: `${products.reduce((sum, product) => sum + product.stock, 0)} pieces in the shop.`,
    need: short.length > 0 ? `${short.length} products are short: ${short.map((line) => line.product.name).join(", ")}.` : "Nothing is short.",
    supplier: `${supplier.name} can deliver in ${days} days, for ${money(wanted)}.`,
    budget: cut > 0 ? `${money(wanted)} was too much. Left out ${cut} ${cut === 1 ? "pack" : "packs"}, now ${money(total)}.` : `${money(total)} fits in ${money(budget)}.`,
    note: text,
    send: `Order for ${money(total)} to ${supplier.name}.`,
  }
  const result: ResultPart[] = [
    { id: "total", label: "Order total", type: "value", value: Math.round(total), format: euro, from: "budget" },
    { id: "arrives", label: "Arrives in", type: "value", value: days, format: { style: "unit", unit: "day", unitDisplay: "long" }, from: "supplier", unchecked: "The supplier’s own estimate" },
    { id: "first", label: "Runs out first", type: "value", value: first.product.name, from: "budget" },
    {
      id: "order",
      label: "Order",
      type: "rows",
      from: "budget",
      columns: [
        { id: "name", label: "Product" },
        { id: "pieces", label: "Pieces" },
        { id: "cost", label: "Cost", format: euro },
      ],
      rows: order.map((line): { id: string; cells: { [id: string]: CellValue } } => ({
        id: line.product.id,
        cells: { name: line.product.name, pieces: line.packs * line.product.pack, cost: Math.round(line.packs * line.product.pack * line.price) },
      })),
    },
    { id: "note", label: "Note to the manager", type: "text", text, from: "note" },
  ]
  return { outputs, result }
}

const valuesOf = (steps: FutureStep[]) => Object.fromEntries([...plan, ...steps].flatMap((step) => step.fields ?? []).map((field) => [field.id, field.value]))

/** The steps from a certain one on, done. A rerun never sends the order. */
function finish(from: number, first: FutureStep | undefined, outputs: { [stepId: string]: string }, rerun: boolean): FutureStep[] {
  return plan.slice(from).map((step, index) => ({
    ...step,
    fields: index === 0 && first ? first.fields : step.fields,
    output: outputs[step.id],
    status: rerun && step.id === "send" ? "held" : "done",
    unchecked: step.id === "stock" ? "The shop was last counted 11 days ago" : undefined,
  }))
}

export function firstRun(random: Random): Future {
  const { outputs, result } = work(valuesOf([]), random)
  return { id: "run", name: "What happened", status: "done", steps: finish(0, undefined, outputs, false), result }
}

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms)
    signal.addEventListener("abort", () => {
      clearTimeout(timer)
      reject(signal.reason)
    }, { once: true })
  })

/** `pace` is how long a second takes, in milliseconds. */
export function reorderAgent(random: Random, pace = 1000): Rerun {
  return async function* ({ parent, before, step, purpose }, signal) {
    const later = parent.steps.slice(before.length + 1)
    const { outputs, result } = work(valuesOf([...before, step, ...later]), random)
    const own = finish(before.length, step, outputs, true).map((entry) => ({ ...entry, fields: [step, ...later].find((other) => other.id === entry.id)?.fields ?? entry.fields }))
    for (const entry of own) {
      yield { type: "step", step: { ...entry, status: "running", output: undefined, seconds: undefined, unchecked: undefined } }
      await wait((entry.seconds ?? 1) * pace * (purpose === "control" ? 0.6 : 1), signal)
      yield { type: "step", step: entry }
    }
    yield { type: "result", result }
  }
}

/** Always gives the same numbers, so the demo opens the same way every time. */
export function fixedRandom(seed: number): Random {
  return () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
}

/** A future that was already played before the screen opened. */
export function finishedFuture(parent: Future, step: FutureStep, name: string, random: Random): Future {
  const at = parent.steps.findIndex((other) => other.id === step.id)
  const before = parent.steps.slice(0, at)
  const { outputs, result } = work(valuesOf([...before, step, ...parent.steps.slice(at + 1)]), random)
  return {
    id: `early-${step.id}`,
    name,
    status: "done",
    steps: [...before, ...finish(at, step, outputs, true)],
    result,
    origin: { parentId: parent.id, stepId: step.id, changes: changedFields(parent.steps[at]!, Object.fromEntries((step.fields ?? []).map((field) => [field.id, field.value]))) },
  }
}
