import { useState } from "react"

import { ApprovalBar } from "@/registry/default/components/approval-bar"
import { MistakeTrace } from "@/registry/default/components/mistake-trace"
import { traceMistake, type MistakeStep } from "@/registry/default/lib/mistake-trace"

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// Made-up run. The quote was sent, and then the customer asked why it is cheaper than the website.
const startSteps: MistakeStep[] = [
  { id: "request", label: "Read the request", value: "120 desks", check: "right", checkedBy: "the customer’s email", from: [] },
  { id: "search", label: "Searched for the price list", value: "Prices_final.xlsx", agentSays: "right", note: "Two files matched. It opened the first one.", from: [] },
  { id: "discount", label: "Looked up the discount", value: "10%", check: "right", checkedBy: "the sales terms, section 2", from: ["request"] },
  {
    id: "price",
    label: "Read the price of a desk",
    value: "€150",
    expected: "€165",
    check: "wrong",
    checkedBy: "the 2026 price list",
    note: "€150 is the price for 2025. It either opened the old file or read the wrong column.",
    from: ["search"],
  },
  { id: "delivery", label: "Booked the delivery", value: "14 January", check: "right", checkedBy: "the carrier", from: ["request"], result: true },
  { id: "total", label: "Worked out the total", value: "€16,200", expected: "€17,820", check: "wrong", checkedBy: "a recount", from: ["request", "discount", "price"] },
  { id: "second", label: "Quote for Café Morgenrot", value: "6 desks, €900", from: ["price"], result: true },
  { id: "quote", label: "Quote for Halden Logistics", value: "€16,200", expected: "€17,820", check: "wrong", checkedBy: "the customer", from: ["total"], result: true },
  { id: "deal", label: "Deal in the sales system", value: "€16,200", expected: "€17,820", check: "wrong", checkedBy: "a recount", from: ["total"], result: true },
  { id: "forecast", label: "Sales forecast for January", value: "€84,300", from: ["deal"], result: true },
]

export function MistakeDemo({ className }: { className?: string }) {
  const [steps, setSteps] = useState(startSteps)
  const trace = traceMistake(steps, "quote")!
  const cause = trace.causes[0]!
  const sent = trace.reached.length + 1

  return (
    <div className={className}>
      <p className="mb-5 max-w-155 text-sm/5.5 text-muted-foreground max-md:px-2">
        Halden Logistics asked why their quote is cheaper than the website. It is: the quote is €1,620 too low.
      </p>
      <MistakeTrace steps={steps} wrong="quote" onStepsChange={setSteps} />
      <ApprovalBar
        key={cause.step.id}
        title={`Run it again from “${cause.step.label}”`}
        description={`Writes new drafts for ${sent} results. Nothing is sent or saved.`}
        warning={
          cause.certain ? undefined : (
            <>
              <b className="font-semibold">Not checked:</b> {cause.unchecked.map((step) => `“${step.label}”`).join(" and ")}. If that is wrong, the new run repeats the mistake.
            </>
          )
        }
        approveLabel="Run again"
        runningTitle="Running it again"
        doneTitle={`${sent} new drafts are ready`}
        onApprove={() => wait(1400)}
        onReject={() => {}}
        rejectedText="The wrong results are still there."
        className="mx-auto mt-5 max-w-161"
      />
    </div>
  )
}
