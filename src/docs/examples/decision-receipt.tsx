// docs: history | Decision receipt
import { useEffect, useState } from "react"

import { DecisionReceipt } from "@/registry/default/components/decision-receipt"
import { fingerprintReceipt, type DecisionReceipt as Receipt } from "@/registry/default/lib/decision-receipt"

const receipt: Receipt = {
  id: "R-2041",
  title: "Refund Mira Osei",
  agent: "Support",
  approval: { type: "person", name: "Lea Brandt", at: "2026-12-24T09:15:00Z" },
  reason: "€84 is over the limit of €50.",
  details: [
    { label: "Amount", value: "€84.00" },
    { label: "To", value: "Original card" },
  ],
  evidence: [
    { id: "email", text: "The lid arrived cracked.", source: { title: "Email", excerpt: "“Cracked right through.”" }, opened: true },
    { id: "stock", text: "No replacement is on its way.", source: { title: "Warehouse", excerpt: "No answer.", checked: false } },
  ],
  outcome: "done",
  result: "€84.00 went back to the original card.",
}

export default function Example() {
  const [fingerprint, setFingerprint] = useState<string>()

  // Make the fingerprint on your server when the action ends, and store it apart from the receipt.
  useEffect(() => void fingerprintReceipt(receipt).then(setFingerprint, () => {}), [])

  return (
    <DecisionReceipt
      receipt={receipt}
      later={[
        { id: "1", evidenceId: "stock", text: "No replacement was sent.", by: "Jonas Adeyemi", at: "2026-12-25T07:40:00Z" },
      ]}
      fingerprint={fingerprint}
    />
  )
}
