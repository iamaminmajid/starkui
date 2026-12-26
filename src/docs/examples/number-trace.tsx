// docs: answers | Number trace
import { useState } from "react"

import { figureComponents, NumberTrace, NumberTraceProvider } from "@/registry/default/components/number-trace"
import { SourcesProvider } from "@/registry/default/components/sources"
import { StreamingAnswer } from "@/registry/default/components/streaming-answer"
import { replaceFigure, type Figure } from "@/registry/default/lib/number-trace"

const euro = { style: "currency", currency: "EUR" } as const

const figures: Figure[] = [
  {
    id: "refunds",
    label: "Refunds in December",
    format: euro,
    type: "rows",
    how: "sum",
    rows: [
      { id: "20871", label: "Order #20871", value: 84 },
      { id: "20903", label: "Order #20903", value: 126 },
      { id: "20655", label: "Order #20655", value: 318, leftOut: "Test order" },
    ],
    rest: { count: 41, value: 2994 },
  },
  {
    id: "sales",
    label: "Sales in December",
    format: euro,
    type: "source",
    value: 89000,
    source: { title: "Sales report", detail: "page 2" },
  },
  { id: "rate", label: "Refund rate", format: { style: "percent" }, type: "formula", formula: "refunds / sales" },
]

const answer = "You paid back [€3,204](#figure-refunds) in December. That is [4.6%](#figure-rate) of sales."

export default function Example() {
  const [text, setText] = useState(answer)

  return (
    <SourcesProvider sources={[]}>
      <NumberTraceProvider
        text={text}
        figures={figures}
        onCorrect={(mention, corrected) => setText(replaceFigure(text, mention, corrected))}
      >
        <StreamingAnswer text={text} components={figureComponents} />
        <NumberTrace className="mt-5" />
      </NumberTraceProvider>
    </SourcesProvider>
  )
}
