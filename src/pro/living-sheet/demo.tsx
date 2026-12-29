import { useState } from "react"

import { LivingSheet } from "@/registry/pro/living-sheet/living-sheet"
import { demoAgent, ideas } from "./agent"
import { coffeePlan } from "./sheet"

export const title = "Living Sheet"
export const summary = "A spreadsheet with an agent in it. See a change run through every formula before you accept it."
export const useWhen = "people in your finance, pricing or planning app ask “what if?” and want to see every number that moves."

export default function LivingSheetDemo() {
  const [cells, setCells] = useState(coffeePlan)
  return (
    <div className="flex flex-1 flex-col p-2 sm:p-5 lg:h-[calc(100dvh-3.5rem)] lg:flex-none">
      <LivingSheet
        title="Coffee subscription, first half of 2027"
        cells={cells}
        onCellsChange={setCells}
        onAsk={demoAgent}
        suggestions={ideas}
        watch={[{ cell: "H14", label: "Profit, half year" }, { cell: "G15", label: "Cash at the end of June" }, { cell: "B17" }, { cell: "B19" }]}
        widths={{ A: 150, H: 104 }}
        defaultWidth={88}
        freeze={1}
        className="lg:min-h-0 lg:flex-1"
      />
      <p className="px-2 pt-3 text-xs text-muted-foreground">The numbers are made up, and the agent follows a few rules instead of a model. The formulas and what follows from them are calculated in your browser.</p>
    </div>
  )
}
