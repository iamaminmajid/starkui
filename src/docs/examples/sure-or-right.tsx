// docs: settings | Sure or right
import { useState } from "react"

import { SureOrRight } from "@/registry/default/components/sure-or-right"
import type { ReviewLine, SureCase } from "@/registry/default/lib/sure-or-right"

// Made-up results: how sure it was, how many were right, how many were wrong, how many nobody checked.
const results = [
  [0.97, 9, 2, 3],
  [0.92, 6, 3, 1],
  [0.86, 8, 4, 2],
  [0.74, 9, 3, 0],
  [0.63, 2, 1, 1],
] as const

const cases: SureCase[] = results.flatMap(([sure, right, wrong, unchecked]) =>
  Array.from({ length: right + wrong + unchecked }, (_, index): SureCase => {
    const verdict = index < right ? "right" : index < right + wrong ? "wrong" : undefined
    return {
      id: `${sure}-${index}`,
      title: `Email ${Math.round(sure * 100)}${index + 10}`,
      answer: "Delivery",
      sure,
      verdict,
      note: verdict === "wrong" ? "They want their money back, so Refund." : undefined,
      by: verdict && "Ada",
    }
  })
)

export default function Example() {
  const [saved, setSaved] = useState<ReviewLine>(null)
  const [line, setLine] = useState<ReviewLine>(0.9)

  return <SureOrRight cases={cases} line={line} onLineChange={setLine} saved={saved} onSave={setSaved} noun={["email", "emails"]} />
}
