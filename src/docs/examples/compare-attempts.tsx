// docs: together | Compare attempts
import { useState } from "react"

import { CompareAttempts, type ComparedAttempt } from "@/registry/default/components/compare-attempts"
import type { Measure } from "@/registry/default/lib/attempts"

const measures: Measure[] = [
  { id: "words", label: "Length", better: "less", limit: 120, format: (value) => `${value} words` },
  { id: "answered", label: "Questions answered", better: "more", format: (value) => String(value) },
]

const preview = (text: string) => <p className="p-2 text-xs/4.5 text-muted-foreground">{text}</p>

const started: ComparedAttempt[] = [
  {
    id: "short",
    name: "Short and plain",
    approach: "Only what most customers ask.",
    status: "done",
    values: { words: { value: 64 }, answered: { value: 5 } },
    unchecked: ["Whether returns are free outside the EU"],
    preview: preview("Send it back within 30 days. We refund you as soon as it arrives. Print the label from your account."),
  },
  {
    id: "questions",
    name: "Questions and answers",
    approach: "One answer for each question from the inbox.",
    status: "done",
    values: { words: { value: 138 }, answered: { value: 9 } },
    preview: preview("Can I return a sale item? Yes, within 30 days. Who pays for the parcel? We do. When do I get my money?"),
  },
  {
    id: "table",
    name: "One table",
    approach: "Every case in its own row.",
    status: "working",
    now: "Writing row 4",
    // An estimate never counts as the best.
    values: { words: { value: 71 }, answered: { value: 6, checked: false } },
    preview: preview("Damaged: full refund. Wrong size: free exchange. Changed your mind: refund within 30 days."),
  },
]

export default function Example() {
  const [attempts, setAttempts] = useState(started)
  const [pickedId, setPickedId] = useState<string | null>(null)

  // Your server stops the agents here.
  const stop = (needed: (attempt: ComparedAttempt) => boolean) =>
    setAttempts((all) => all.map((attempt) => (attempt.status === "working" && !needed(attempt) ? { ...attempt, status: "stopped" } : attempt)))

  return (
    <CompareAttempts
      task="Write the returns page"
      attempts={attempts}
      measures={measures}
      pickedId={pickedId}
      onPick={(id) => {
        setPickedId(id)
        if (id) stop(() => false)
      }}
      onStop={(id) => stop((attempt) => attempt.id !== id)}
    />
  )
}
