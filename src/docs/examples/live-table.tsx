// docs: working | Live table
import { useState } from "react"

import { LiveTable } from "@/registry/default/components/live-table"
import type { ByCell, CellCorrection, TableCell } from "@/registry/default/lib/live-table"

const start: ByCell<TableCell> = {
  brisa: {
    seats: {
      status: "found",
      value: "80",
      sources: [{ id: "rooms", title: "Rooms page", excerpt: "The garden room has 80 seats." }],
    },
    price: {
      status: "found",
      value: "€900",
      sources: [{ id: "post", title: "Blog post", meta: "2023", excerpt: "We paid €900 for the evening." }],
      doubt: "The post is three years old.",
    },
  },
  kontor: {
    seats: {
      status: "found",
      value: "45",
      sources: [{ id: "plan", title: "Floor plan", meta: "Page 1", excerpt: "Main hall: 45 seats" }],
    },
    price: { status: "missing", looked: ["Their website", "Price list 2026"], note: "The price is only given by phone." },
  },
  // The agent works on one of these. The other one is not in here yet.
  moosach: { seats: { status: "working", doing: "Reading the floor plan" } },
}

export default function Example() {
  const [cells, setCells] = useState(start)
  const [corrections, setCorrections] = useState<ByCell<CellCorrection>>({})

  return (
    <LiveTable
      title="Rooms for the summer party"
      rowsLabel="Place"
      rows={[
        { id: "brisa", label: "Casa Brisa" },
        { id: "kontor", label: "Altes Kontor" },
        { id: "moosach", label: "Halle Moosach" },
      ]}
      columns={[
        { id: "seats", label: "Seats" },
        { id: "price", label: "Price", question: "price for one evening" },
      ]}
      cells={cells}
      running
      corrections={corrections}
      onCorrectionsChange={setCorrections}
      onAskAgain={(row, column) => setCells({ ...cells, [row]: { ...cells[row], [column]: { status: "working", doing: "Looking again" } } })}
    />
  )
}
