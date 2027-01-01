import { useState } from "react"

import { TwoFutures } from "@/registry/default/components/two-futures"
import { withValues, type Future } from "@/registry/default/lib/two-futures/two-futures-lib"
import { finishedFuture, firstRun, fixedRandom, reorderAgent } from "./reorder-agent"

const run = firstRun(fixedRandom(11))
const need = run.steps[3]!
const start: Future[] = [finishedFuture(run, withValues(need, { weeks: "2" }), "Stock should last: 2 weeks", fixedRandom(987654321))]
const agent = reorderAgent(Math.random)

export default function TwoFuturesDemo() {
  const [round, setRound] = useState(0)
  return (
    <TwoFutures
      key={round}
      className="h-[calc(100dvh-4.375rem)] max-md:h-[calc(100dvh-5rem)]"
      title="Order stock for spring"
      about={
        <>
          <p>A made-up shop, and no AI model is running. Every future is really calculated. Delivery time and wording vary by chance, and nothing gets ordered.</p>
          <button type="button" onClick={() => setRound(round + 1)} className="mt-1 rounded-sm font-medium text-foreground underline underline-offset-3 focus-visible:outline-2 focus-visible:outline-ring">
            Reset the demo
          </button>
        </>
      }
      run={run}
      defaultFutures={start}
      rerun={agent}
      onKeep={() => new Promise((resolve) => setTimeout(resolve, 900))}
    />
  )
}
