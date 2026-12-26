// docs: approving | Documents
import { useState } from "react"

import { DocumentCheck } from "@/registry/default/components/document-check"
import type { DocumentAnswers, DocumentField } from "@/registry/default/lib/document-check"

/** Use an image of the page here. This one is drawn, so the example works on its own. */
const page = (
  <svg viewBox="0 0 595 420" className="block w-full bg-white" role="img" aria-label="Invoice, page 1">
    <g fill="#26262a" fontFamily="system-ui" fontSize="13">
      <text x="48" y="64" fontSize="20" fontWeight="600">Nordpack GmbH</text>
      <text x="48" y="112">Invoice NP-2231</text>
      <text x="400" y="112">12 December 2026</text>
      <path d="M48 150h499M48 292h499" stroke="#d6d6da" />
      <text x="48" y="186">2,000 boxes, 30 × 20 cm</text>
      <text x="478" y="186">€3,480.00</text>
      <text x="48" y="216">VAT 19%</text>
      <text x="488" y="216">€661.20</text>
      <text x="48" y="326" fontWeight="600">Total</text>
      <text x="474" y="326" fontWeight="600">€4,141.20</text>
    </g>
  </svg>
)

const fields: DocumentField[] = [
  { id: "number", label: "Invoice no.", value: "NP-2231", spot: { page: 1, x: 0.075, y: 0.235, width: 0.18, height: 0.045 } },
  { id: "total", label: "Total", value: "€4,141.20", spot: { page: 1, x: 0.785, y: 0.745, width: 0.13, height: 0.045 } },
  {
    id: "date",
    label: "Date",
    value: "12 December 2026",
    spot: { page: 1, x: 0.665, y: 0.235, width: 0.2, height: 0.045 },
    doubt: "It could also be 17 December. The print is faint.",
  },
  { id: "order", label: "Order no.", value: null },
]

export default function Example() {
  const [answers, setAnswers] = useState<DocumentAnswers>({})

  return (
    <DocumentCheck
      title="Invoice NP-2231.pdf"
      pages={[{ width: 595, height: 420, content: page }]}
      fields={fields}
      answers={answers}
      onAnswersChange={setAnswers}
    />
  )
}
