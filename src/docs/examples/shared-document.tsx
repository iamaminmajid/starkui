// docs: together | Shared document
import { useState } from "react"

import { SharedDocument, type DocumentWriter } from "@/registry/default/components/shared-document"
import { applyAction, type SharedText } from "@/registry/default/lib/shared-document"

const writers: DocumentWriter[] = [
  { id: "prices", name: "Prices", kind: "agent", doing: "Waiting for you", cursor: { suggestionId: "supplier" } },
  { id: "sales", name: "Sales", kind: "agent", doing: "Waiting for you", cursor: { suggestionId: "oslo" } },
  { id: "lena", name: "Lena", kind: "person", doing: "Reading", cursor: { passageId: "oak", offset: 21 } },
  { id: "you", name: "You", kind: "person" },
]

const start: SharedText = {
  blocks: [
    { id: "b1", kind: "heading", passages: [{ id: "title", text: "New prices", by: ["lena"] }] },
    {
      id: "b2",
      passages: [
        { id: "oak", text: "The oak storage set goes from €129.00 to €139.00.", by: ["prices"], check: { by: "lena" } },
        { id: "old", text: "Orders placed before 1 February keep the old price.", by: ["lena"] },
        { id: "lids", text: "Bamboo lids stay at €2.80.", by: ["prices"], doubt: "If this also holds after March." },
      ],
    },
  ],
  // Two edits of the same sentence are a clash.
  suggestions: [
    { id: "supplier", by: "prices", passageId: "old", replace: "before 1 February", text: "before 15 January", reason: "The supplier’s new price starts then." },
    { id: "oslo", by: "sales", passageId: "old", replace: "before 1 February", text: "before 1 March", doubt: "If this was promised to every shop." },
  ],
}

export default function Example() {
  const [document, setDocument] = useState(start)

  return (
    <SharedDocument
      title="Letter to our shops"
      document={document}
      writers={writers}
      you="you"
      // Your server runs the same function, then sends the new document to everyone.
      onAction={(action) => setDocument((now) => applyAction(now, action, "you", writers))}
      className="w-full"
    />
  )
}
