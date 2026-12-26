import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from "react"
import { Calculator, FileText, Search, Star } from "lucide-react"

import { AgentSteps } from "@/registry/default/components/agent-steps"
import { SourceList, SourcesProvider, type Source } from "@/registry/default/components/sources"
import { SpendingLimit, type SpendingState } from "@/registry/default/components/spending-limit"
import { StreamingAnswer } from "@/registry/default/components/streaming-answer"
import { checkNextStep, type StepCost } from "@/registry/default/lib/spending-limit"

export const spendingRun = {
  id: "boxes",
  title: "Compare box suppliers",
  detail: "Purchasing, now",
}

// `label` is what it did, `task` what it is going to do, where the two differ.
const plan = [
  { id: "contract", label: "Read our contract", detail: "€0.62 a box", seconds: 9, maxCost: 0.1, cost: 0.06, source: "contract" },
  { id: "search", label: "Looked for suppliers", task: "Look for suppliers", detail: "5 found", seconds: 41, maxCost: 0.4, cost: 0.31 },
  { id: "prices", label: "Read their price lists", detail: "5 lists", seconds: 87, maxCost: 0.9, cost: 0.72, source: "prices" },
  // The tool answered, but never said what it cost.
  { id: "year", label: "Worked out the yearly price", task: "Work out the yearly price", detail: "48,000 boxes", seconds: 18, maxCost: 0.25, source: "year" },
  { id: "reviews", label: "Read reviews and delivery times", detail: "nothing on Kartonwerk", seconds: 64, maxCost: 0.8, cost: 0.64, source: "reviews", failed: true },
  { id: "write", label: "Wrote the comparison", task: "Write the comparison", seconds: 15, maxCost: 0.2, cost: 0.11 },
]

const sources: Source[] = [
  { id: "contract", title: "Our contract", meta: "Page 2", icon: <FileText />, excerpt: <><strong>€0.62 a box</strong>, 4,000 boxes a month, one month’s notice.</> },
  { id: "prices", title: "Price lists", meta: "5 suppliers", icon: <Search />, excerpt: <>Kartonwerk asks <strong>€0.49 a box</strong> from 4,000 a month. Packhaus asks €0.55.</> },
  { id: "year", title: "Yearly price", meta: "48,000 boxes", icon: <Calculator />, excerpt: <>€29,760 now, <strong>€23,520 with Kartonwerk</strong>, €26,400 with Packhaus.</> },
  { id: "reviews", title: "Reviews", checked: false, icon: <Star />, excerpt: <><strong>Nothing found on Kartonwerk.</strong> Ask them for two customers you can call.</> },
]

const answers = {
  done: "**Kartonwerk** is the cheapest. It would save €6,240 a year. [[year]] They ask €0.49 a box, and we pay €0.62 now. [[prices]]\n\nI found no reviews of them, so I can’t say if they deliver on time. [[reviews]]",
  stopped: "You stopped me before I read any reviews or delivery times.\n\nOn price alone, **Kartonwerk** is the cheapest at €0.49 a box. [[prices]] That would save €6,240 a year. [[year]]",
}

export type SpendingDemoState = { started: boolean; limit: number; finished: number; running: boolean; state: Extract<SpendingState, "running" | "done" | "stopped"> }
export const spendingStart: SpendingDemoState = { started: false, limit: 2, finished: 0, running: false, state: "running" }

const costsOf = ({ finished, running }: SpendingDemoState): StepCost[] =>
  plan.map(({ id, label, task = label, cost, maxCost }, index) => ({
    id,
    label: task,
    maxCost,
    status: index < finished ? "done" : index === finished && running ? "running" : "waiting",
    cost: index < finished ? cost : undefined,
  }))

/** One moment of work. A real server asks `checkNextStep` in the same place. */
function tick(run: SpendingDemoState): SpendingDemoState {
  if (run.state !== "running") return run
  if (run.running) return { ...run, running: false, finished: run.finished + 1 }
  if (run.finished === plan.length) return { ...run, state: "done" }
  return checkNextStep(run.limit, costsOf(run)).ok ? { ...run, running: true } : run
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const isPaused = (run: SpendingDemoState) => run.state === "running" && !run.running && !checkNextStep(run.limit, costsOf(run)).ok

/** Starts when the run is first opened, then keeps going while you look at something else. */
export function useSpendingRun(onEnd: (outcome: "done" | "rejected") => void) {
  const [run, setRun] = useState(spendingStart)
  const paused = isPaused(run)

  useEffect(() => {
    if (!run.started || run.state !== "running" || paused) return
    const timer = setTimeout(() => setRun(tick), run.running ? 1500 : 300)
    return () => clearTimeout(timer)
  }, [run, paused])

  useEffect(() => {
    if (run.state !== "running") onEnd(run.state === "done" ? "done" : "rejected")
  }, [run.state])

  return { run, setRun, working: run.started && run.state === "running" && !paused, paused: run.started && paused }
}

type SpendingDemoProps = {
  run: SpendingDemoState
  onRunChange: Dispatch<SetStateAction<SpendingDemoState>>
}

export function SpendingDemo({ run, onRunChange }: SpendingDemoProps) {
  const costs = useMemo(() => costsOf(run), [run])
  const paused = isPaused(run)
  const answer = run.state === "running" ? "" : answers[run.state]
  const [shown, setShown] = useState(answer.length)
  const [picked, setPicked] = useState<string | null>()

  useEffect(() => onRunChange((now) => ({ ...now, started: true })), [onRunChange])

  useEffect(() => {
    if (shown >= answer.length) return
    const timer = setTimeout(() => setShown((count) => count + 5), 24)
    return () => clearTimeout(timer)
  }, [shown, answer])

  const started = plan.slice(0, run.finished + (run.running ? 1 : 0))
  const found = useMemo(
    () => sources.filter((source) => plan.slice(0, run.finished).some((step) => step.source === source.id)),
    [run.finished]
  )
  const ready = answer !== "" && shown >= answer.length
  const unchecked = ready ? (found.find((source) => source.checked === false)?.id ?? null) : null

  return (
    <SourcesProvider sources={found} activeId={picked === undefined ? unchecked : picked} onActiveIdChange={setPicked}>
      <div className="min-h-0 flex-1 lg:grid lg:grid-cols-[minmax(0,1fr)_19.75rem]">
        <main className="flex min-h-0 flex-col">
          <div className="flex-1 overflow-auto px-4 pt-7 pb-5 md:px-6">
            <div className="mx-auto max-w-155">
              <div className="mb-1.5 text-xs text-muted-foreground">Amara in purchasing</div>
              <p className="mb-6.5 w-fit max-w-[88%] rounded-2xl rounded-bl-md bg-muted px-4 py-2.5 text-sm/5.5">
                Are we paying too much for boxes? We need 4,000 a month. Please compare a few suppliers.
              </p>
              <AgentSteps
                working={run.state === "running" && !paused}
                doneLabel={paused ? `Paused after ${run.finished} steps` : undefined}
                steps={started.map(({ id, label, detail, seconds, failed }, index) => ({
                  id,
                  label,
                  detail,
                  seconds,
                  status: index >= run.finished ? "running" : failed ? "failed" : "done",
                }))}
                className="mb-4.5"
              />
              {answer && <StreamingAnswer text={answer.slice(0, shown)} streaming={!ready} />}
            </div>
          </div>
          <div className="px-2.5 pb-3 md:px-6 md:pb-5">
            <SpendingLimit
              limit={run.limit}
              maxLimit={10}
              currency="EUR"
              costs={costs}
              state={run.state}
              onLimitChange={async (limit) => {
                await wait(500)
                onRunChange((now) => ({ ...now, limit }))
              }}
              onStop={async () => {
                await wait(500)
                onRunChange((now) => ({ ...now, state: "stopped" }))
              }}
              className="mx-auto max-w-161"
            />
          </div>
        </main>
        <aside aria-label="Sources" className="overflow-auto border-t px-3.5 py-5 lg:border-t-0 lg:border-l">
          <h2 className="mb-2.5 px-2.5 text-[0.8125rem] font-semibold">Sources</h2>
          <SourceList />
        </aside>
      </div>
    </SourcesProvider>
  )
}
