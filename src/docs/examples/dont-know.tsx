// docs: answers | I don’t know
import { useState } from "react"

import { DontKnow } from "@/registry/default/components/dont-know"
import { SourcesProvider } from "@/registry/default/components/sources"
import type { DontKnowAnswer } from "@/registry/default/lib/dont-know"

const start: DontKnowAnswer = {
  question: "Does Halden keep the 8% discount in January?",
  text: "Halden gets 8% off until 31 December. [[agreement]] I found nothing about what happens after that.",
  places: [
    { id: "mail", label: "Emails with Halden", scope: "126 since January", read: "all" },
    { id: "folder", label: "Sales folder", read: "none", problem: "It did not answer after 3 tries." },
  ],
  terms: ["Halden", "discount"],
  missing: [{ id: "new", label: "An agreement for 2027" }],
  people: [
    {
      id: "jonas",
      name: "Jonas Weber",
      role: "Sales",
      because: "Signed the current agreement.",
      contact: "jonas@example.com",
    },
  ],
}

export default function Example() {
  const [answer, setAnswer] = useState(start)

  return (
    <SourcesProvider
      sources={[{ id: "agreement", title: "Agreement", meta: "2026", excerpt: "8% off all orders until 31 December 2026." }]}
    >
      <DontKnow
        answer={answer}
        onAsk={(person, message) => {
          // Send it from your server, then pass the message back as `asked`.
          setAnswer({
            ...answer,
            people: answer.people.map((item) => (item.id === person.id ? { ...item, asked: message } : item)),
          })
        }}
      />
    </SourcesProvider>
  )
}
