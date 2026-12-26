import { useState } from "react"

import { SureOrRight } from "@/registry/default/components/sure-or-right"
import type { ReviewLine } from "@/registry/default/lib/sure-or-right"
import { bookedInvoices } from "@/demo/booked-invoices"

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export const startLine: ReviewLine = 0.95

export type SurenessDemoProps = { saved: ReviewLine; onSaved: (line: ReviewLine) => void; className?: string }

/** Invoices an agent booked last month, against what the bookkeepers found. */
export function SurenessDemo({ saved, onSaved, className }: SurenessDemoProps) {
  // Opens a little lower than the saved line, so there is something to compare.
  const [line, setLine] = useState<ReviewLine>(saved === startLine ? 0.85 : saved)

  return (
    <div className={className}>
      <SureOrRight
        cases={bookedInvoices}
        line={line}
        onLineChange={setLine}
        saved={saved}
        onSave={async (next) => {
          await wait(700)
          onSaved(next)
        }}
        noun={["invoice", "invoices"]}
        minutesEach={2}
      />
      <p className="mt-6 text-xs/5 text-muted-foreground">These invoices, companies and results are made up for this demo.</p>
    </div>
  )
}
