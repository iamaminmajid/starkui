// docs: basics | Prompt box
import { useEffect, useState } from "react"
import { File, User } from "lucide-react"

import { PromptBox, type PromptMenu } from "@/registry/default/components/prompt-box"

const menus: PromptMenu[] = [
  {
    trigger: "@",
    label: "People and files",
    items: [
      { id: "lea", label: "Lea Brandt", detail: "Support", icon: <User />, group: "People" },
      { id: "jonas", label: "Jonas Keller", detail: "Warehouse", icon: <User />, group: "People" },
      { id: "returns", label: "Returns policy.pdf", detail: "4 pages", icon: <File />, group: "Files" },
    ],
  },
  {
    trigger: "/",
    label: "Commands",
    onlyAtStart: true,
    items: [
      { id: "summarize", label: "summarize", detail: "Make it short" },
      { id: "translate", label: "translate", detail: "Into another language" },
    ],
  },
]

export default function Example() {
  const [sent, setSent] = useState<string[]>([])
  const [answering, setAnswering] = useState(false)

  // Stands in for your model.
  useEffect(() => {
    if (!answering) return
    const timer = setTimeout(() => setAnswering(false), 6000)
    return () => clearTimeout(timer)
  }, [answering])

  return (
    <div className="space-y-5">
      <ol aria-label="Sent" className="min-h-12 space-y-1 text-sm text-muted-foreground">
        {sent.length === 0 && <li>Send something, then write the next message during the answer.</li>}
        {sent.slice(-3).map((text, index) => (
          <li key={index} className="truncate">
            Sent: <span className="text-foreground">{text}</span>
          </li>
        ))}
      </ol>
      <PromptBox
        menus={menus}
        answering={answering}
        onStop={() => setAnswering(false)}
        onSend={(message) => {
          setSent((all) => [...all, message.text || "Pasted text"])
          setAnswering(true)
        }}
      />
    </div>
  )
}
