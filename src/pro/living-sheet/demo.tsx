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
    <LivingSheet
      className="h-[calc(100dvh-3.5rem)]"
      title="Coffee plan"
      about="Made-up numbers for half a year of a coffee subscription. The agent follows a few rules instead of a model. The formulas are real."
      cells={cells}
      onCellsChange={setCells}
      onAsk={demoAgent}
      suggestions={ideas}
      watch={[{ cell: "H14", label: "Half-year profit" }, { cell: "G15", label: "Cash in June" }, { cell: "B17" }, { cell: "B19" }]}
      widths={{ A: 150, H: 104 }}
      defaultWidth={88}
      freeze={1}
    />
  )
}
