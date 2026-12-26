import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from "react"
import { Landmark, ReceiptText, ScrollText } from "lucide-react"

import { AgentSteps } from "@/registry/default/components/agent-steps"
import { AssumedAnswer, AssumptionList, AssumptionsProvider } from "@/registry/default/components/assumptions"
import { SourceList, SourcesProvider } from "@/registry/default/components/sources"
import type { Assumption, AssumptionAnswers, AssumptionResult } from "@/registry/default/lib/assumptions"
import type { DemoRun } from "@/demo/runs"
import { useDemoRun } from "@/demo/use-demo-run"

type Values = Record<string, string>
export type AssumptionsState = { values: Values; answers: AssumptionAnswers; played: boolean }

export const startAssumptions: AssumptionsState = {
  values: { contract: "Employed", cost: "4000", terms: "30", sales: "0" },
  answers: {},
  played: false,
}

const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
const reserve = 25000
const euro = (amount: number) => `${amount < 0 ? "−" : ""}€${Math.abs(Math.round(amount)).toLocaleString("en")}`

const formatValue = (value: string, { id }: Assumption) => {
  if (id === "cost") return `${euro(Number(value))} a month`
  if (id === "rate") return `€${value} an hour`
  if (id === "terms") return `${value} days`
  if (id === "sales") return Number(value) === 0 ? "Same as this year" : `${Number(value) > 0 ? "+" : "−"}${Math.abs(Number(value))}%`
  return value
}

const limits: Record<string, [number, number]> = { cost: [1, 20000], rate: [1, 200], terms: [0, 180], sales: [-100, 100] }
const checkValue = (value: string, { id }: Assumption) => {
  const limit = limits[id]
  if (!limit) return /^(employed|through an agency)$/i.test(value) ? undefined : "This example only knows the two contracts above."
  const number = Number(value)
  return number >= limit[0] && number <= limit[1] ? undefined : `Enter a number from ${limit[0]} to ${limit[1].toLocaleString("en")}.`
}

/** Stands in for the model. A small forecast with made-up numbers, so every value really changes the answer. */
function forecast(values: Values): { text: string; assumptions: Assumption[]; results: AssumptionResult[] } {
  const agency = values.contract!.toLowerCase() !== "employed"
  const rate = values.rate ?? "32"
  const cost = values.cost ?? "4000"
  const people = 2 * (agency ? 160 * Number(rate) : Number(cost))
  const income = 52000 * (1 + Number(values.sales) / 100)
  // 40% of the income is invoiced. Paying later than today's 30 days moves that money back once.
  let balance = 41000 - ((Number(values.terms) - 30) / 30) * 0.4 * 52000
  let lowest = { amount: Infinity, month: "" }
  months.forEach((month, index) => {
    balance += income - 45500 - (index >= 2 ? people : 0)
    if (balance < lowest.amount) lowest = { amount: balance, month }
  })
  const enough = lowest.amount >= reserve
  const person = agency ? "[[assume:rate]]" : "[[assume:cost]]"

  return {
    text: [
      enough
        ? `**Yes, you can hire two people from March.** Your balance stays above the ${euro(reserve)} you want to keep. [[rules]]`
        : `**Not from March, as things stand.** Your balance would fall below the ${euro(reserve)} you want to keep. [[rules]]`,
      `The lowest point is ${euro(lowest.amount)} in ${lowest.month}. You have €41,000 today, [[bank]] and this counts on customers paying on time. [[assume:terms]]`,
      `The two people cost ${euro(people)} a month together. ${person} I took this year’s sales [[sales]] and used them for next year. [[assume:sales]]`,
    ].join("\n\n"),
    results: [
      { label: "Two people from March", value: enough ? "Yes" : "No" },
      { label: "Lowest balance", value: euro(lowest.amount) },
      { label: "Lowest in", value: lowest.month },
    ],
    assumptions: [
      { id: "terms", label: "Customers pay after", value: values.terms!, unit: "days", options: ["14", "30", "45", "60"], reason: "It is what your invoices say.", affects: "Decides when money arrives, so it moves the lowest balance most.", whereToCheck: "the payment dates of your last ten invoices." },
      agency
        ? { id: "rate", label: "Agency price", value: rate, unit: "€ an hour", options: ["28", "32", "36"], reason: "No offer from an agency was in the files.", affects: "Counts for 320 hours every month.", whereToCheck: "ask an agency for an offer." }
        : { id: "cost", label: "Cost per person", value: cost, unit: "€ a month", options: ["3500", "4000", "4500"], reason: "Based on your current warehouse team, with taxes.", affects: "Counts twice, every month from March.", whereToCheck: "your payroll office." },
      { id: "sales", label: "Sales next year", value: values.sales!, unit: "%", options: ["-10", "0", "5"], reason: "There is no plan for next year in the files.", affects: "Changes the income of every month." },
      { id: "contract", label: "Contract", value: values.contract!, options: ["Employed", "Through an agency"], reason: "You wrote “hire”.", affects: "Changes what each person costs." },
    ],
  }
}

const first = forecast(startAssumptions.values)
const run: Pick<DemoRun, "steps" | "sources" | "answer"> = {
  steps: [
    { id: "1", label: "Read the bank balance", detail: "today", seconds: 3, source: "bank" },
    { id: "2", label: "Read this year’s sales", detail: "12 months", seconds: 9, source: "sales" },
    { id: "3", label: "Read the finance rules", detail: "section 1", seconds: 4, source: "rules" },
  ],
  answer: first.text,
  sources: [
    { id: "bank", title: "Bank", meta: "Today", icon: <Landmark />, excerpt: <>Balance: <strong>€41,000</strong></> },
    { id: "sales", title: "Sales", meta: "2026", icon: <ReceiptText />, excerpt: <><strong>€52,000 a month</strong> on average, with €45,500 in costs. 40% is paid by invoice.</> },
    { id: "rules", title: "Finance rules", meta: "Section 1", icon: <ScrollText />, excerpt: <>Always keep at least <strong>€25,000</strong> in the account.</> },
  ],
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

type AssumptionsDemoProps = {
  /** Kept outside, so the changes are still there after looking at another page. */
  state: AssumptionsState
  onStateChange: Dispatch<SetStateAction<AssumptionsState>>
}

export function AssumptionsDemo({ state, onStateChange }: AssumptionsDemoProps) {
  const [instant] = useState(state.played)
  const { steps, sourceIds, text, phase } = useDemoRun(run, instant)
  /** How much of a new answer has arrived. Null when it is complete. */
  const [typed, setTyped] = useState<number | null>(null)
  const { text: full, assumptions, results } = useMemo(() => forecast(state.values), [state.values])
  const ready = phase === "ready"

  useEffect(() => {
    if (ready) onStateChange((all) => ({ ...all, played: true }))
  }, [ready, onStateChange])

  const update = async (values: Values, { signal }: { signal: AbortSignal }) => {
    await wait(1100)
    if (signal.aborted) return
    onStateChange((all) => ({ ...all, values }))
    const { length } = forecast(values).text
    for (let end = 0; end < length; end += 6) {
      setTyped(end)
      await wait(24)
      if (signal.aborted) return
    }
    setTyped(null)
  }

  return (
    <SourcesProvider sources={run.sources.filter((source) => sourceIds.includes(source.id))}>
      <AssumptionsProvider
        assumptions={assumptions}
        results={results}
        answers={state.answers}
        onAnswersChange={(answers) => onStateChange((all) => ({ ...all, answers }))}
        onUpdate={update}
        formatValue={formatValue}
        checkValue={checkValue}
      >
        <div className="min-h-0 flex-1 lg:grid lg:grid-cols-[minmax(0,1fr)_19.75rem]">
          <main className="min-h-0 overflow-auto px-4 pt-7 pb-7 md:px-6">
            <div className="mx-auto max-w-155">
              <div className="mb-1.5 text-xs text-muted-foreground">You, finance</div>
              <p className="mb-6.5 w-fit max-w-[88%] rounded-2xl rounded-bl-md bg-muted px-4 py-2.5 text-sm/5.5">
                Can we hire two people for the warehouse in March?
              </p>
              <AgentSteps steps={steps} working={phase === "working"} className="mb-4.5" />
              <AssumedAnswer
                text={!ready ? text : typed === null ? full : full.slice(0, typed)}
                streaming={!ready || typed !== null}
              />
              {ready && <AssumptionList className="mt-6" />}
            </div>
          </main>
          <aside aria-label="Sources" className="overflow-auto border-t px-3.5 py-5 lg:border-t-0 lg:border-l">
            <h2 className="mb-2.5 px-2.5 text-[0.8125rem] font-semibold">Sources</h2>
            <SourceList />
          </aside>
        </div>
      </AssumptionsProvider>
    </SourcesProvider>
  )
}
