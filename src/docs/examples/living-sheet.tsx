// docs: working
import { useState } from "react"

import { LivingSheet, type SheetRequest } from "@/registry/default/components/living-sheet"
import type { SheetCells } from "@/registry/default/lib/living-sheet/ripple"

const euros = { style: "money", currency: "EUR", digits: 0 } as const

const start: SheetCells = {
  A1: { input: "Workshop", strong: true },
  B1: { input: "Spring", strong: true, align: "right" },
  C1: { input: "Autumn", strong: true, align: "right" },
  A2: { input: "Seats" },
  B2: { input: "24" },
  C2: { input: "30", unsure: "The new room is not booked yet." },
  A3: { input: "Price" },
  B3: { input: "80", format: euros },
  C3: { input: "=B3", format: euros },
  A4: { input: "Income" },
  B4: { input: "=B2*B3", format: euros },
  C4: { input: "=C2*C3", format: euros },
  A5: { input: "Room" },
  B5: { input: "650", format: euros },
  C5: { input: "900", format: euros },
  A6: { input: "Left over", strong: true },
  B6: { input: "=B4-B5", format: euros, strong: true },
  C6: { input: "=C4-C5", format: euros, strong: true },
}

/** Your agent answers here. This one always suggests the same change. */
async function ask({ cells, show }: SheetRequest) {
  show({ doing: "Reading the prices", reading: "B3:C3" })
  await new Promise((resolve) => setTimeout(resolve, 900))
  return {
    id: "price",
    title: "Ask €95 for a seat",
    edits: [{ cell: "B3", input: "95", was: cells.B3?.input, why: "Similar workshops cost €90 to €110." }],
    unchecked: ["Whether as many people still come at this price."],
  }
}

export default function Example() {
  const [cells, setCells] = useState(start)

  return (
    <LivingSheet
      title="Workshops"
      cells={cells}
      onCellsChange={setCells}
      onAsk={ask}
      suggestions={["Raise the price of a seat"]}
      watch={[{ cell: "B6", label: "Spring" }, { cell: "C6", label: "Autumn" }]}
      columns={5}
      rows={12}
      className="h-160 rounded-2xl border"
    />
  )
}
