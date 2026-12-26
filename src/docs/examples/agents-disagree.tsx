// docs: together | Agents that disagree
import { useState } from "react"

import { AgentsDisagree } from "@/registry/default/components/agents-disagree"
import type { Settlements } from "@/registry/default/lib/agent-answers"

export default function Example() {
  const [settlements, setSettlements] = useState<Settlements>({})

  return (
    <AgentsDisagree
      question="When can we leave the warehouse?"
      agents={[
        { id: "contracts", name: "Contracts", detail: "Read the lease" },
        { id: "finance", name: "Finance", detail: "Read payments and emails" },
      ]}
      sources={[
        { id: "lease-4", title: "Lease", meta: "Section 4", excerpt: "Six months’ notice to the end of a month." },
        { id: "summary", title: "Summary of the lease", meta: "2023", excerpt: "Three months’ notice." },
        { id: "bank", title: "Payments", excerpt: "€4,200 on the first of every month." },
      ]}
      points={[
        {
          id: "date",
          label: "Earliest day we can leave",
          answers: [
            { id: "june", text: "30 June", positions: [{ agentId: "contracts", sourceIds: ["lease-4"] }] },
            { id: "march", text: "31 March", positions: [{ agentId: "finance", sourceIds: ["summary"] }] },
          ],
          possibleReason: "The summary may be older than the lease.",
        },
        {
          id: "rent",
          label: "Rent per month",
          answers: [
            {
              id: "rent",
              text: "€4,200",
              positions: [
                { agentId: "contracts", sourceIds: ["lease-4"] },
                { agentId: "finance", sourceIds: ["bank"] },
              ],
            },
          ],
        },
      ]}
      settlements={settlements}
      onSettlementsChange={setSettlements}
    />
  )
}
