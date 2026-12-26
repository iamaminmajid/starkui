// docs: answers | Claim check
import { useState } from "react"

import { ClaimCheck } from "@/registry/default/components/claim-check"
import { SourcesProvider } from "@/registry/default/components/sources"
import type { CheckedText } from "@/registry/default/lib/claims"

const policy = "Damage has to be reported within 14 days of delivery. We pay for the return label."

const start: CheckedText = {
  text: "We pay for the return label. Tell us about damage within 30 days of delivery. Most refunds arrive in 3 days.",
  claims: [
    {
      id: "label",
      text: "We pay for the return label.",
      verdict: "supported",
      evidence: [{ sourceId: "policy", quote: "We pay for the return label." }],
    },
    {
      id: "days",
      text: "Tell us about damage within 30 days of delivery.",
      verdict: "contradicted",
      evidence: [{ sourceId: "policy", quote: "reported within 14 days of delivery" }],
      correction: { from: "30 days", to: "14 days" },
    },
    { id: "refunds", text: "Most refunds arrive in 3 days.", verdict: "unchecked", note: "No document says how long refunds take." },
  ],
}

export default function Example() {
  const [page, setPage] = useState(start)

  return (
    <SourcesProvider sources={[{ id: "policy", title: "Return policy", excerpt: policy }]}>
      <ClaimCheck {...page} onChange={setPage} person="Lea" sourceTexts={{ policy }} />
    </SourcesProvider>
  )
}
