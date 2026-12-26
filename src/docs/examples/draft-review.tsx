// docs: approving | Drafts
import { useState } from "react"

import { DraftReview } from "@/registry/default/components/draft-review"

const original = {
  subject: "Your parcel arrives later",
  body: "Hello,\n\nyour parcel arrives on 29 December instead of 27 December. You can change the address until 27 December.\n\nSorry for the wait.",
}

export default function Example() {
  const [text, setText] = useState<Record<string, string>>(original)

  return (
    <DraftReview
      title="Email"
      details={[{ label: "To", value: "212 customers" }]}
      fields={[
        { id: "subject", label: "Subject" },
        { id: "body", label: "Message", multiline: true },
      ]}
      original={original}
      value={text}
      onValueChange={setText}
      doubts={[{ id: "1", fieldId: "body", text: "until 27 December", note: "No source for this date." }]}
    />
  )
}
