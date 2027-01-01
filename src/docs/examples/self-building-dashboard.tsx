// docs: working
import { SelfBuildingDashboard } from "@/registry/default/components/self-building-dashboard"
import type { Dataset, Query } from "@/registry/default/lib/self-building-dashboard/data"
import type { Build } from "@/registry/default/lib/self-building-dashboard/use-builder"

const shops = ["Bremen", "Ghent", "Oslo"]

const sales: Dataset = {
  id: "sales",
  one: "sale",
  many: "sales",
  until: "2026-12-28",
  fields: [
    { id: "date", label: "date", type: "date" },
    { id: "shop", label: "shop", type: "text" },
    { id: "amount", label: "amount", type: "number", format: { style: "currency", currency: "EUR", maximumFractionDigits: 0 } },
  ],
  rows: Array.from({ length: 168 }, (_, index) => ({
    date: new Date(Date.UTC(2026, 10, 3 + Math.floor(index / 3))).toISOString().slice(0, 10),
    shop: shops[index % 3]!,
    amount: 120 + (index % 3) * 45 + ((index * 37) % 90) + index,
  })),
}

const revenue: Query = { data: "sales", measure: { how: "sum", field: "amount" } }

/** Your agent says what to show. The dashboard calculates every number from the rows. */
const build: Build = async function* () {
  yield { type: "say", text: "Looking at the last eight weeks" }
  yield { type: "piece", piece: { id: "weeks", title: "Revenue per week", view: "line", lead: true, query: { ...revenue, by: { field: "date", step: "week" } } } }
  yield { type: "piece", piece: { id: "total", title: "Revenue", view: "number", query: revenue } }
  yield { type: "piece", piece: { id: "goal", title: "Goal for December", view: "number", said: { value: 24000, format: { style: "currency", currency: "EUR", maximumFractionDigits: 0 }, from: "An email from October" } } }
  yield { type: "piece", piece: { id: "shops", title: "Revenue per shop", view: "bars", query: { ...revenue, by: { field: "shop" } } } }
  yield { type: "say", text: "Revenue grew almost every week." }
}

export default function Example() {
  return (
    <SelfBuildingDashboard
      title="Three shops"
      datasets={[sales]}
      build={build}
      startWith="How are the shops doing?"
      className="h-180"
    />
  )
}
