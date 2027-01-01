import { useState } from "react"

import { LivingSheet } from "@/registry/default/components/living-sheet"
import { demoAgent, ideas } from "./agent"
import { coffeePlan } from "./sheet"

export default function LivingSheetDemo() {
  const [cells, setCells] = useState(coffeePlan)
  return (
    <LivingSheet
      className="h-[calc(100dvh-4.375rem)] max-md:h-[calc(100dvh-5rem)]"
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
