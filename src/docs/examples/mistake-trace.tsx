// docs: undoing | Tracing a mistake
import { useState } from "react"

import { MistakeTrace } from "@/registry/default/components/mistake-trace"
import type { MistakeStep } from "@/registry/default/lib/mistake-trace"

const start: MistakeStep[] = [
  { id: "file", label: "Found the price list", value: "Prices.xlsx", from: [], agentSays: "right" },
  {
    id: "price",
    label: "Read the price",
    value: "€150",
    expected: "€165",
    check: "wrong",
    checkedBy: "the 2026 price list",
    from: ["file"],
  },
  { id: "quote", label: "Quote for Halden", value: "€18,000", expected: "€19,800", from: ["price"], result: true },
  { id: "shop", label: "Price in the shop", value: "€150", from: ["price"], result: true },
]

export default function Example() {
  const [steps, setSteps] = useState(start)

  return <MistakeTrace steps={steps} wrong="quote" onStepsChange={setSteps} person="Lea Brandt" />
}
