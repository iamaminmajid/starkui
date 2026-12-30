import { useRef, useState, type ChangeEvent } from "react"
import { Download, FolderOpen, Play } from "lucide-react"

import { parseCrowdFile, type CrowdFile } from "@/registry/pro/crowd-test/crowd"
import { CrowdTest } from "@/registry/pro/crowd-test/crowd-test"
import { noFixes, runTest, shopSteps, type AgentFixes } from "@/pro/crowd-test/shop-agent"

export const title = "Crowd Test"
export const summary = "Hundreds of simulated customers walk through your agent like a crowd through a station. Where it fails, they pile up."
export const useWhen = "you build a support or phone agent and want to know where people get stuck before a new version goes live."

const button =
  "inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border bg-background px-3 text-[0.8125rem] font-medium shadow-xs transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring max-sm:h-11 [&_svg]:size-3.5 [&_svg]:stroke-[1.75]"

const changes: { key: keyof AgentFixes; label: string }[] = [
  { key: "findsLooseOrders", label: "Find orders by email or a loosely typed number" },
  { key: "readsSpanish", label: "Understand Spanish" },
  { key: "looksFirst", label: "Look at the order before promising" },
]
const crowdSize = 480

type Run = CrowdFile & { number: number; own?: boolean }

/** A real test of a small rule-based agent. Change the agent, run it again, and see the crowd get through. */
export default function CrowdTestDemo() {
  const [fixes, setFixes] = useState<AgentFixes>(noFixes)
  const [run, setRun] = useState<Run>(() => ({ number: 1, title: "Kestrel Outdoor, order support", steps: shopSteps, customers: runTest({ count: crowdSize, fixes: noFixes }) }))
  const [problem, setProblem] = useState<string>()
  const file = useRef<HTMLInputElement>(null)

  const runAll = () => {
    setProblem(undefined)
    setRun({ number: run.number + 1, title: "Kestrel Outdoor, order support", steps: shopSteps, customers: runTest({ count: crowdSize, fixes }) })
  }
  const runAgain = (ids: string[]) => {
    const end = Math.max(...run.customers.map((customer) => (customer.startedAt ?? 0) + customer.visits.reduce((sum, visit) => sum + (visit.seconds ?? 0), 0)))
    const fresh = new Map(runTest({ count: crowdSize, fixes, only: new Set(ids), startAt: end }).map((customer) => [customer.id, customer]))
    setRun({ ...run, customers: run.customers.map((customer) => fresh.get(customer.id) ?? customer) })
  }
  const openFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const [chosen] = event.target.files ?? []
    event.target.value = ""
    if (!chosen) return
    try {
      const results = parseCrowdFile(await chosen.text())
      setRun({ number: run.number + 1, own: true, ...results, title: results.title ?? chosen.name })
      setProblem(undefined)
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "This file can’t be read.")
    }
  }
  const saveExample = () => {
    const link = document.createElement("a")
    link.href = URL.createObjectURL(new Blob([JSON.stringify({ title: run.title, steps: run.steps, customers: run.customers }, null, 2)], { type: "application/json" }))
    link.download = "crowd-test.json"
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
      <CrowdTest
        key={run.number}
        title={run.title ?? "Your results"}
        steps={run.steps}
        customers={run.customers}
        onJudge={(id, result) =>
          setRun({
            ...run,
            customers: run.customers.map((customer) =>
              customer.id === id ? { ...customer, result, checkedBy: "You", reason: result === "stuck" ? "You read it: not helped" : customer.reason } : customer
            ),
          })
        }
        // Only the demo's own agent can be run again from here.
        onRerun={run.own ? undefined : runAgain}
      />

      <div className="mt-8 grid gap-x-12 gap-y-8 border-t pt-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <fieldset>
          <legend className="text-sm font-semibold">Change the agent</legend>
          <p className="mt-1 text-[0.8125rem]/5 text-pretty text-muted-foreground">
            This demo really runs a small agent made of rules, without a language model. The shop and its customers are invented.
          </p>
          <div className="mt-3">
            {changes.map(({ key, label }) => (
              <label key={key} className="flex cursor-pointer items-center gap-2.5 py-1.5 text-[0.8125rem]/5 max-sm:min-h-11">
                <input type="checkbox" checked={fixes[key]} onChange={(event) => setFixes({ ...fixes, [key]: event.target.checked })} className="size-4 accent-primary" />
                {label}
              </label>
            ))}
          </div>
          <button type="button" onClick={runAll} className={`${button} mt-3`}>
            <Play aria-hidden />
            Run all {crowdSize} again
          </button>
        </fieldset>
        <div>
          <h3 className="text-sm font-semibold">Use your own results</h3>
          <p className="mt-1 text-[0.8125rem]/5 text-pretty text-muted-foreground">
            Open a JSON file with the results of your test. It stays in this browser. Save the example to see what goes in it.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <input ref={file} type="file" accept=".json,.jsonl,application/json" aria-label="Results file" className="sr-only" tabIndex={-1} onChange={(event) => void openFile(event)} />
            <button type="button" className={button} onClick={() => file.current?.click()}>
              <FolderOpen aria-hidden />
              Open a file
            </button>
            <button type="button" className={button} onClick={saveExample}>
              <Download aria-hidden />
              Save this run as a file
            </button>
          </div>
          <p role="alert" className="mt-2 text-[0.8125rem] text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden empty:hidden">
            {problem}
          </p>
        </div>
      </div>
    </div>
  )
}
