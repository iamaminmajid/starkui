import { useEffect, useState } from "react"

import { ApprovalBar, type ApprovalStatus } from "@/registry/default/components/approval-bar"
import { DocumentCheck, type DocumentPage } from "@/registry/default/components/document-check"
import { finalValues, openFields, type DocumentAnswers, type DocumentField, type DocumentSpot } from "@/registry/default/lib/document-check"

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// A4 in points. Spots are measured on the drawings below and turned into fractions.
const page = { width: 595, height: 842 }
const at = (number: number, x: number, y: number, width: number, height: number): DocumentSpot => ({
  page: number,
  x: x / page.width,
  y: y / page.height,
  width: width / page.width,
  height: height / page.height,
})

const lines = [
  ["Folding boxes, 40 × 30 × 20 cm", "1,200", "€1.90", "€2,280.00"],
  ["Paper tape, 50 m", "400", "€2.25", "€900.00"],
  ["Delivery to Bremen", "1", "€300.00", "€300.00"],
]

const paper = { viewBox: `0 0 ${page.width} ${page.height}`, fontFamily: "Helvetica, Arial, sans-serif", fontSize: 10, fill: "#26262a" }

const invoice: DocumentPage[] = [
  {
    ...page,
    content: (
      <svg {...paper} role="img" aria-label="Invoice from Nordhafen Packaging, page 1">
        <text x="48" y="74" fontSize="19" fontWeight="700">Nordhafen Packaging</text>
        <text x="48" y="92" fill="#6b6b72">Speicherweg 14, 28217 Bremen</text>
        <text x="48" y="156" fill="#6b6b72">Bill to</text>
        <text x="48" y="172">Lumen Home GmbH</text>
        <text x="48" y="187">Lagerstraße 3, 28195 Bremen</text>
        <text x="352" y="156" fill="#6b6b72">Invoice number</text>
        <text x="547" y="156" textAnchor="end">NP-2231</text>
        <text x="352" y="174" fill="#6b6b72">Invoice date</text>
        <text x="547" y="174" textAnchor="end">12 December 2026</text>
        <text x="352" y="192" fill="#6b6b72">Customer number</text>
        <text x="547" y="192" textAnchor="end">40718</text>
        <text x="48" y="262" fontSize="15" fontWeight="700">Invoice</text>
        <g fill="#6b6b72">
          <text x="48" y="296">Item</text>
          <text x="360" y="296" textAnchor="end">Quantity</text>
          <text x="450" y="296" textAnchor="end">Price</text>
          <text x="547" y="296" textAnchor="end">Amount</text>
        </g>
        <path d="M48 306H547M48 398H547M352 462H547" stroke="#c9c9ce" />
        {lines.map(([item, quantity, price, amount], index) => (
          <g key={item} transform={`translate(0 ${328 + index * 25})`}>
            <text x="48">{item}</text>
            <text x="360" textAnchor="end">{quantity}</text>
            <text x="450" textAnchor="end">{price}</text>
            <text x="547" textAnchor="end">{amount}</text>
          </g>
        ))}
        <text x="352" y="424">Net amount</text>
        <text x="547" y="424" textAnchor="end">€3,480.00</text>
        <text x="352" y="446">VAT 19%</text>
        <text x="547" y="446" textAnchor="end">€661.20</text>
        <text x="352" y="484" fontSize="12" fontWeight="700">Total</text>
        <text x="547" y="484" fontSize="12" fontWeight="700" textAnchor="end">€4,141.20</text>
        <text x="48" y="790" fill="#6b6b72">Payment details are on page 2.</text>
        <text x="547" y="790" fill="#6b6b72" textAnchor="end">1 / 2</text>
      </svg>
    ),
  },
  {
    ...page,
    content: (
      <svg {...paper} role="img" aria-label="Invoice from Nordhafen Packaging, page 2">
        <text x="48" y="74" fontSize="15" fontWeight="700">Payment</text>
        <text x="48" y="102">Please pay within 14 days of the invoice date, without deductions.</text>
        <text x="48" y="142" fill="#6b6b72">Account holder</text>
        <text x="160" y="142">Nordhafen Packaging</text>
        <text x="48" y="162" fill="#6b6b72">IBAN</text>
        <text x="160" y="162">DE02 1203 0000 0000 2020 51</text>
        <text x="48" y="182" fill="#6b6b72">Reference</text>
        <text x="160" y="182">NP-2231</text>
        <text x="48" y="232" fontSize="15" fontWeight="700">Terms</text>
        <text x="48" y="258">The goods stay our property until they are paid in full.</text>
        <text x="48" y="274">Please report damage within 7 days of delivery.</text>
        {/* The stamp covers part of the account number, which is why the agent isn't sure of it. */}
        <g transform="translate(306 160) rotate(-9)" fill="#3c4a5e" textAnchor="middle" fontWeight="700">
          <rect x="-62" y="-25" width="124" height="50" rx="4" fill="#fff" fillOpacity="0.55" stroke="#3c4a5e" strokeWidth="2.5" />
          <text y="-4" fontSize="13" letterSpacing="2">RECEIVED</text>
          <text y="14" fontSize="11" letterSpacing="1">14 DEC 2026</text>
        </g>
        <text x="547" y="790" fill="#6b6b72" textAnchor="end">2 / 2</text>
      </svg>
    ),
  },
]

const fields: DocumentField[] = [
  { id: "supplier", label: "Supplier", value: "Nordhafen Packaging", spot: at(1, 48, 58, 196, 20), required: true },
  { id: "number", label: "Invoice no.", value: "NP-2231", spot: at(1, 506, 147, 41, 11), required: true },
  { id: "date", label: "Invoice date", value: "12 December 2026", spot: at(1, 463, 165, 84, 11), required: true },
  { id: "order", label: "Your order no.", value: null, doubt: "There is no order number on either page. You can add it or leave it empty." },
  { id: "net", label: "Net amount", value: "€3,480.00", spot: at(1, 500, 415, 47, 11), required: true },
  { id: "vat", label: "VAT", value: "€661.20", quote: "VAT 19% €661.20", spot: at(1, 352, 437, 195, 11), required: true },
  { id: "total", label: "Total", value: "€4,141.20", spot: at(1, 490, 474, 57, 13), required: true },
  {
    id: "due",
    label: "Pay by",
    value: "26 December 2026",
    quote: "within 14 days of the invoice date",
    spot: at(2, 48, 93, 291, 11),
    doubt: "The invoice gives no date. The agent counted 14 days from 12 December.",
    required: true,
  },
  {
    id: "iban",
    label: "IBAN",
    value: "DE02 1203 0000 0000 2020 51",
    spot: at(2, 160, 153, 139, 11),
    doubt: "A stamp covers the last digits. Compare them with an earlier invoice from this supplier.",
    required: true,
  },
]

export const documentRun = { id: "invoice", title: "Pay a packaging invoice", detail: "Finance, 9 min ago" }

type DocumentDemoProps = {
  instant: boolean
  answers: DocumentAnswers
  onAnswersChange: (answers: DocumentAnswers) => void
  outcome?: "done" | "rejected"
  onOutcome: (outcome: "done" | "rejected") => void
}

/** An invoice the agent has read. It can only be paid once a person has checked what the agent wasn't sure of. */
export function DocumentDemo({ instant, answers, onAnswersChange, outcome, onOutcome }: DocumentDemoProps) {
  const [count, setCount] = useState(instant ? fields.length : 0)
  const [reading, setReading] = useState(!instant)
  const [status, setStatus] = useState<ApprovalStatus>(outcome ?? "waiting")

  useEffect(() => {
    if (!reading) return
    const timer = setTimeout(() => (count < fields.length ? setCount(count + 1) : setReading(false)), 650)
    return () => clearTimeout(timer)
  }, [reading, count])

  const values = finalValues(fields, answers)
  const left = openFields(fields, answers).length

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <DocumentCheck
        title="Invoice NP-2231.pdf"
        pages={invoice}
        fields={fields.slice(0, count)}
        answers={answers}
        onAnswersChange={onAnswersChange}
        reading={reading}
        locked={status !== "waiting"}
        className="flex-1"
      />
      {!reading && (
        <div className="border-t px-2.5 py-3 max-md:sticky max-md:bottom-0 max-md:bg-background md:px-5">
          <ApprovalBar
            title={`Pay ${values.total}`}
            description={left > 0 ? `Check ${left} ${left === 1 ? "field" : "fields"} first.` : `To ${values.supplier}, by ${values.due}`}
            disabled={left > 0}
            approveLabel="Pay"
            runningTitle={`Paying ${values.total}`}
            doneTitle={`${values.total} paid`}
            onApprove={() => wait(1200)}
            defaultStatus={outcome}
            shortcut
            onStatusChange={(next) => {
              setStatus(next)
              if (next === "done") onOutcome("done")
            }}
            onReject={() => onOutcome("rejected")}
            className="mx-auto max-w-161"
          />
        </div>
      )}
    </main>
  )
}
