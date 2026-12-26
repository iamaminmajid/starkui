// docs: history | What it had in view
import { useState } from "react"

import { InView } from "@/registry/default/components/in-view"
import type { KeptItem, ViewItem, ViewStep } from "@/registry/default/lib/in-view"

const items: ViewItem[] = [
  { id: "peanuts", kind: "instruction", name: "No peanuts, for Noor", from: "Ben", text: "Noor is allergic to peanuts. Nothing with peanuts, please." },
  { id: "ask", kind: "message", name: "Dinner for eight on Friday", from: "Ben", text: "Plan a dinner for eight people on Friday." },
  { id: "recipes", kind: "file", name: "Family recipes" },
  { id: "shop", kind: "tool", name: "What the shop has" },
]

const steps: ViewStep[] = [
  { id: "start", label: "Got the task", inView: [{ id: "peanuts", size: 20 }, { id: "ask", size: 15 }] },
  { id: "read", label: "Read the recipes", inView: [{ id: "peanuts", size: 20 }, { id: "ask", size: 15 }, { id: "recipes", size: 6200 }] },
  {
    id: "menu",
    label: "Suggested the menu",
    answer: true,
    inView: [{ id: "ask", size: 15 }, { id: "recipes", size: 6200 }, { id: "shop", size: 3100, estimated: true }],
    removed: [{ id: "peanuts", reason: "To make room for what the shop has." }],
  },
]

export default function Example() {
  const [kept, setKept] = useState<KeptItem[]>([])

  return <InView title="Friday dinner" limit={10000} items={items} steps={steps} kept={kept} onKeptChange={setKept} />
}
