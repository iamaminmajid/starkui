import { useState } from "react"
import { RotateCcw } from "lucide-react"

import { TwoFutures } from "@/registry/pro/two-futures/two-futures"
import { withValues, type Future } from "@/registry/pro/two-futures/two-futures-lib"
import { finishedFuture, firstRun, fixedRandom, reorderAgent } from "./reorder-agent"

export const title = "Two Futures"
export const summary = "Pull one step out of an agent’s run, change it, and compare what would have happened."
export const useWhen = "you make tools for agent developers, and one of them asks if a different step would have saved a bad run."

const run = firstRun(fixedRandom(11))
const need = run.steps[3]!
const start: Future[] = [finishedFuture(run, withValues(need, { weeks: "2" }), "Stock should last: 2 weeks", fixedRandom(987654321))]
const agent = reorderAgent(Math.random)

export default function TwoFuturesDemo() {
  const [round, setRound] = useState(0)
  const [used, setUsed] = useState(false)
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-9">
      <TwoFutures
        key={round}
        title="Order stock for spring"
        run={run}
        defaultFutures={start}
        rerun={agent}
        onKeep={async () => {
          await new Promise((resolve) => setTimeout(resolve, 900))
          setUsed(true)
        }}
      />
      <footer className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs/5 text-muted-foreground">
        <p className="mr-auto max-w-prose">
          {used ? "In this demo nothing was ordered. " : ""}The shop is made up and no AI model is running. Every future is really calculated, and the delivery time and wording vary by chance.
        </p>
        <button
          type="button"
          onClick={() => {
            setRound(round + 1)
            setUsed(false)
          }}
          className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <RotateCcw aria-hidden className="size-4 stroke-[1.75]" /> Reset the demo
        </button>
      </footer>
    </div>
  )
}
