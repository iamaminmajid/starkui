// docs: settings | Corrections log
import { useState } from "react"

import { CorrectionsLog } from "@/registry/default/components/corrections-log"
import type { Correction, Mistake } from "@/registry/default/lib/corrections"

const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000)

const startMistakes: Mistake[] = [
  {
    id: "part-refund",
    label: "Refunds the full order when one item is broken",
    fix: { text: "Refund only the damaged item.", at: daysAgo(14), checkedSince: 21 },
  },
  { id: "tone", label: "Answers in the wrong language" },
]

const amount = { field: "Refund amount", mistakeId: "part-refund" }

const startCorrections: Correction[] = [
  { id: "c1", at: daysAgo(1), person: "Lena", run: { id: "r1", title: "Refund Tomas Lind" }, before: "€126.00", after: "€42.00", sortedBy: "agent", ...amount },
  { id: "c2", at: daysAgo(17), person: "Jonas", run: { id: "r2", title: "Refund Ines Duarte" }, before: "€98.00", after: "€31.00", sortedBy: "person", ...amount },
  {
    id: "c3",
    at: daysAgo(6),
    person: "Lena",
    run: { id: "r3", title: "Answer Marek Horak" },
    field: "Reply",
    before: "Hallo Marek, …",
    after: "Dobrý den, …",
    mistakeId: "tone",
    sortedBy: "person",
  },
]

export default function Example() {
  const [corrections, setCorrections] = useState(startCorrections)
  const [mistakes, setMistakes] = useState(startMistakes)

  return (
    <CorrectionsLog
      from={daysAgo(30)}
      to={new Date()}
      periodLabel="in the last 30 days"
      coverage={{ checked: 48, total: 79 }}
      mistakes={mistakes}
      corrections={corrections}
      onSort={(id, mistakeId) =>
        setCorrections((all) => all.map((item) => (item.id === id ? { ...item, mistakeId, sortedBy: "person" } : item)))
      }
      // Your app has to add the text to the agent’s instructions too.
      onSaveFix={(id, text) =>
        setMistakes((all) => all.map((item) => (item.id === id ? { ...item, fix: { text, at: new Date(), checkedSince: 0 } } : item)))
      }
    />
  )
}
