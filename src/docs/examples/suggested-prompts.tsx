// docs: basics | Suggested prompts
import { useState } from "react"

import { SuggestedPrompts } from "@/registry/default/components/suggested-prompts"
import type { SuggestedPrompt } from "@/registry/default/lib/suggested-prompts"

const prompts: SuggestedPrompt[] = [
  {
    id: "invoice",
    text: "Compare this invoice with what we ordered",
    looksAt: ["invoice 2291", "order 40718"],
  },
  {
    id: "delay",
    text: "Tell [customer] about the late delivery",
    looksAt: ["open orders from [customer]"],
    blanks: {
      customer: {
        options: [
          { id: "lindgren", label: "Café Lindgren", detail: "2 open orders" },
          { id: "holm", label: "Ida Holm", detail: "1 open order" },
        ],
      },
    },
  },
  {
    id: "meeting",
    text: "Prepare me for my next meeting",
    looksAt: ["your calendar"],
    missing: { text: "It can’t see your calendar.", blocks: true, fixLabel: "Connect calendar" },
  },
]

export default function Example() {
  const [saved, setSaved] = useState<SuggestedPrompt[]>([])
  const [message, setMessage] = useState("")

  return (
    <div className="space-y-4">
      <SuggestedPrompts
        prompts={prompts}
        saved={saved}
        onPick={({ text }) => setMessage(text)}
        onSave={(prompt) => setSaved([...saved, prompt])}
        onDelete={(prompt) => setSaved(saved.filter((item) => item.id !== prompt.id))}
        onFix={() => setMessage("Open your calendar settings here.")}
      />
      <input
        aria-label="Message"
        placeholder="Ask anything"
        value={message}
        onChange={(event) => setMessage(event.target.value)}
        className="h-11 w-full rounded-xl border bg-card px-3.5 text-base outline-none focus:border-foreground/50 md:text-sm"
      />
    </div>
  )
}
