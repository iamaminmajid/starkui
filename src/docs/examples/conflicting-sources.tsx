// docs: deciding | Conflicting sources
import { useState } from "react"

import { ConflictingSources } from "@/registry/default/components/conflicting-sources"
import { noChoice } from "@/registry/default/lib/document-conflicts"

export default function Example() {
  const [choice, setChoice] = useState(noChoice)

  return (
    <ConflictingSources
      title="Which document counts for Jonas?"
      reason="The help page is newer, but I can’t tell if it replaces the terms."
      documents={[
        { id: "help", title: "Help page", facts: [{ label: "Last changed", value: "3 December 2026" }, { label: "Approved by" }] },
        {
          id: "terms",
          title: "Terms",
          facts: [
            { label: "Last changed", value: "12 January 2025" },
            { label: "Approved by", value: "Legal" },
          ],
          unread: "Page 10 is a scan I couldn’t read.",
        },
      ]}
      conflicts={[
        {
          id: "days",
          question: "How long can it be sent back?",
          passages: {
            help: { says: "30 days", text: "You have 30 days to change your mind.", leadsTo: "Jonas has 9 days left." },
            terms: {
              says: "14 days",
              text: "The withdrawal period is 14 days from delivery.",
              place: "Section 7.1",
              leadsTo: "Jonas is 7 days late.",
            },
          },
        },
      ]}
      choice={choice}
      onChoiceChange={setChoice}
    />
  )
}
