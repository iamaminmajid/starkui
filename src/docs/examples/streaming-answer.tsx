// docs: answers | Markdown in answers
import { useEffect, useState } from "react"

import { SourcesProvider, type Source } from "@/registry/default/components/sources"
import { StreamingAnswer } from "@/registry/default/components/streaming-answer"

const sources: Source[] = [
  { id: "email", title: "Email", excerpt: "“The lid arrived cracked right through.”" },
  { id: "stock", title: "Warehouse", excerpt: "No answer after 3 tries.", checked: false },
]

const answer = `The lid arrived **cracked**, so Mira can choose: [[email]]

- a new lid, sent today
- her €84.00 back

I could not check if a new lid is in stock. [[stock]]`

export default function Example() {
  const [length, setLength] = useState(0)
  const streaming = length < answer.length

  useEffect(() => {
    if (!streaming) return
    const next = setTimeout(() => setLength(length + 6), 45)
    return () => clearTimeout(next)
  }, [length, streaming])

  return (
    <SourcesProvider sources={sources}>
      <StreamingAnswer text={answer.slice(0, length)} streaming={streaming} />
    </SourcesProvider>
  )
}
