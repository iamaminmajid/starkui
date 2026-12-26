// docs: settings | Memory review
import { useState } from "react"

import { MemoryReview } from "@/registry/default/components/memory-review"
import { confirmMemory, deleteMemory, fixMemory, type BlockedMemory, type Memory } from "@/registry/default/lib/agent-memory"

const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000)

const start: Memory[] = [
  {
    id: "city",
    text: "Halden Logistics is in Hamburg.",
    about: "Halden Logistics",
    learned: "read",
    learnedAt: daysAgo(96),
    sources: [{ id: "order", title: "Order HL-204", excerpt: "Deliver to: Speicherstraße 14, Hamburg" }],
    doubts: [{ text: "A newer email says they are moving to Bremen", at: daysAgo(3) }],
    used: { runs: 9 },
  },
  {
    id: "invoice",
    text: "Halden wants invoices as a PDF.",
    about: "Halden Logistics",
    learned: "guess",
    learnedAt: daysAgo(30),
    used: { runs: 2 },
  },
]

export default function Example() {
  const [memories, setMemories] = useState(start)
  const [blocked, setBlocked] = useState<BlockedMemory[]>([])

  return (
    <MemoryReview
      memories={memories}
      onConfirm={(memory) => setMemories((all) => confirmMemory(all, memory.id, "Lea Brandt"))}
      onFix={(memory, text) => setMemories((all) => fixMemory(all, memory.id, text, "Lea Brandt"))}
      onDelete={(memory, { block }) => {
        setMemories((all) => deleteMemory(all, memory.id))
        if (block) setBlocked((all) => [...all, { id: memory.id, text: memory.text }])
      }}
      blocked={blocked}
      onAllow={(item) => setBlocked((all) => all.filter((entry) => entry.id !== item.id))}
    />
  )
}
