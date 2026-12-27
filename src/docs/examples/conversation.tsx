// docs: answers | Conversations
import { useEffect, useRef, useState } from "react"

import { Conversation } from "@/registry/default/components/conversation"
import { StreamingAnswer } from "@/registry/default/components/streaming-answer"
import { parentOf, type ConversationMessage } from "@/registry/default/lib/conversation"

const start: ConversationMessage[] = [
  { id: "q1", parentId: null, from: "person", text: "How do I get candle wax out of a glass jar?", time: "10:42" },
  {
    id: "a1",
    parentId: "q1",
    from: "ai",
    text: "Put the jar in the freezer for two hours. The wax shrinks and usually comes out in one piece.\n\nWash what is left with warm water and",
    status: "cut-off",
    reason: "It reached the length limit.",
  },
]

const rest = " a drop of dish soap. Don’t pour in boiling water: the glass can crack."
const answers = ["Freeze it for two hours, then push the wax out with a blunt knife.", "Two hours in the freezer. Then turn it over and tap the bottom."]

// Kept outside, so an answer that has finished doesn't render again.
const renderAnswer = ({ text, status }: ConversationMessage) =>
  text ? <StreamingAnswer text={text} streaming={status === "streaming"} /> : null

export default function Example() {
  const [messages, setMessages] = useState(start)
  const timer = useRef<ReturnType<typeof setInterval>>(undefined)
  useEffect(() => () => clearInterval(timer.current), [])

  const change = (id: string, next: Partial<ConversationMessage>) =>
    setMessages((all) => all.map((message) => (message.id === id ? { ...message, ...next } : message)))

  // Stands in for your model.
  const write = (id: string, before: string, text: string) => {
    let length = 0
    timer.current = setInterval(() => {
      length += 4
      const done = length >= text.length
      if (done) clearInterval(timer.current)
      change(id, { text: before + text.slice(0, length), status: done ? "done" : "streaming", reason: undefined })
    }, 50)
  }

  const answer = (parentId: string | null) => {
    const id = crypto.randomUUID()
    setMessages((all) => [...all, { id, parentId, from: "ai", text: "", status: "waiting" }])
    write(id, "", answers[messages.length % answers.length]!)
  }

  return (
    <Conversation
      messages={messages}
      renderAnswer={renderAnswer}
      onEdit={(message, text) => {
        const id = crypto.randomUUID()
        // The same parent makes it a new version of the old message.
        setMessages((all) => [...all, { id, parentId: parentOf(messages, message.id), from: "person", text }])
        answer(id)
      }}
      onRetry={(message) => answer(parentOf(messages, message.id))}
      onContinue={(message) => write(message.id, message.text, rest)}
      onStop={(message) => {
        clearInterval(timer.current)
        change(message.id, { status: "stopped" })
      }}
      onRate={(message, rating) => change(message.id, { rating })}
      className="h-110 rounded-2xl border bg-background"
    />
  )
}
