// docs: answers | Search trail
import { useState } from "react"

import { SearchTrail } from "@/registry/default/components/search-trail"
import type { TrailStep } from "@/registry/default/lib/search-trail"

const start: TrailStep[] = [
  { id: "web", kind: "search", label: "grass paper leaflet printing", place: "Web", state: "done", read: { seen: 10, of: 214 } },
  { id: "prices", from: "web", kind: "page", label: "Amsel, price list", state: "done", read: "all", found: "5,000 copies: €640", used: true },
  {
    id: "terms",
    from: "prices",
    kind: "page",
    label: "Terms of delivery",
    state: "done",
    read: { seen: 2, of: 19 },
    found: "Usually ready after 12 working days",
    used: true,
  },
  { id: "nordlicht", from: "web", kind: "page", label: "Nordlicht Print", state: "failed", problem: "No reply after 30 seconds." },
  { id: "partners", from: "web", kind: "page", label: "Paper mill’s list of printers", state: "unopened", why: "It already had a printer by then." },
  { id: "cheap", kind: "search", label: "grass leaflet discount", place: "Web", state: "done", read: { seen: 0, of: 0 } },
]

export default function Example() {
  const [steps, setSteps] = useState(start)

  const change = (id: string, next: Partial<TrailStep>) =>
    setSteps((all) => all.map((step) => (step.id === id ? { ...step, ...next } : step)))

  // Stands in for your agent. Tell it where to go, then report what it does there.
  const send = async (step: TrailStep) => {
    change(step.id, { state: "working", problem: undefined, why: undefined, asked: true })
    setTimeout(() => change(step.id, { state: "done", read: "all" }), 2000)
  }

  return (
    <SearchTrail
      question="Who can print 5,000 leaflets on grass paper?"
      steps={steps}
      answer="Amsel prints them for €640. They are ready after 12 working days."
      onSend={send}
    />
  )
}
