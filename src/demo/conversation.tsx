import { useCallback, useEffect, useRef, useState } from "react"
import { ArrowUp, FileText, Mail, Package } from "lucide-react"

import { AgentSteps, type AgentStep } from "@/registry/default/components/agent-steps"
import { Conversation } from "@/registry/default/components/conversation"
import { SourceList, SourcesProvider, type Source } from "@/registry/default/components/sources"
import { StreamingAnswer } from "@/registry/default/components/streaming-answer"
import { isAnswering, parentOf, readThread, type AnswerStatus, type ConversationMessage, type ShownVersions } from "@/registry/default/lib/conversation"

// Made-up data.
type ChatMessage = ConversationMessage & { steps?: AgentStep[]; sources?: Source[] }

const jarSources: Source[] = [
  { id: "catalog", title: "Product data", meta: "Jars", icon: <Package />, excerpt: <><strong>3 litres, clip lid with a silicone seal.</strong> Holds about 1.8 kg of flour.</> },
  { id: "returns", title: "Returns, autumn", meta: "41 cases", icon: <FileText />, excerpt: <>Only <strong>2 of 41 returns</strong> were about the clip lid. 17 were about the bamboo lid.</> },
  { id: "washer", title: "Email to the maker", icon: <Mail />, checked: false, excerpt: <><strong>No answer yet</strong> on whether the seal can go in the dishwasher.</> },
]

const start: ChatMessage[] = [
  { id: "q1", parentId: null, from: "person", text: "Which jar should I recommend for flour?", time: "10:38" },
  { id: "a1", parentId: "q1", from: "ai", text: "The **1-litre jar with a bamboo lid** is the one people buy most. It holds about 600 g of flour." },
  { id: "q1b", parentId: null, from: "person", text: "Which jar should I recommend to someone who buys flour in 2 kg bags and wants it to stay dry?", time: "10:39" },
  {
    id: "a1b",
    parentId: "q1b",
    from: "ai",
    sources: jarSources,
    text: "The **3-litre jar with the clip lid**. It takes most of a 2 kg bag, about 1.8 kg, and its seal keeps moisture out. [[catalog]]\n\nPeople rarely send it back because of the lid, which can’t be said of the bamboo one. [[returns]]\n\nI could not find out if the seal can go in the dishwasher. [[washer]]",
  },
]

type Script = { text: string; steps?: Omit<AgentStep, "status">[]; sources?: Source[]; stopsAt?: number; status?: AnswerStatus; reason?: string }

const suggestions = ["Compare our three jars", "Write that as a short email", "Is it in stock in Bremen?"]

const scripts: Record<string, Script[]> = {
  [suggestions[0]!]: [
    {
      text: "Here are the three we sell:\n\n| Jar | Lid | Flour | Price |\n|---|---|---|---|\n| 1 litre | Bamboo | 600 g | €9.50 |\n| 2 litres | Beech | 1.2 kg | €12.90 |\n| 3 litres | Clip, with a seal | 1.8 kg | €16.40 |\n\nThe **clip lid** is the only one with a seal. The two wooden lids keep dust out, but not moisture, so flour can clump in a damp kitchen.\n\nFor someone who bakes every week, the 3-litre jar is worth the extra €3.50. For sugar or pasta, the 2-litre one is enough.",
      stopsAt: 330,
      status: "cut-off",
      reason: "It reached the length limit.",
    },
  ],
  [suggestions[1]!]: [
    { text: "Hello Ida,\n\nfor a 2 kg bag of flour I’d take our 3-litre jar with the clip lid. It holds about 1.8 kg, and its seal keeps the flour dry. It costs €16.40.\n\nKind regards,\nLea" },
    { text: "Hello Ida,\n\ntake the 3-litre jar with the clip lid. It fits most of a 2 kg bag and keeps it dry.\n\nLea" },
  ],
  [suggestions[2]!]: [
    { text: "", steps: [{ id: "stock", label: "Asked the warehouse system", detail: "no answer after 3 tries", seconds: 12 }], status: "failed", reason: "The warehouse system did not respond." },
    { text: "Yes. Bremen has **23 of the 3-litre jars**, enough for about two weeks.", steps: [{ id: "stock", label: "Asked the warehouse system", detail: "23 jars", seconds: 3 }] },
  ],
}

const fallback: Script[] = [
  { text: "This demo has no model behind it, so I can’t answer that. Your message, its versions and this answer still behave like real ones: try editing it, or ask me to answer again." },
  { text: "Still no model here, but now there are two versions of this answer. Step between them with the arrows below." },
]

/** A long history, to see that it stays fast. */
function longHistory(): ChatMessage[] {
  return Array.from({ length: 200 }, (_, index): ChatMessage[] => [
    { id: `old-q${index}`, parentId: index === 0 ? null : `old-a${index - 1}`, from: "person", text: `What sold best in week ${index + 1}?` },
    {
      id: `old-a${index}`,
      parentId: `old-q${index}`,
      from: "ai",
      text: `In week ${index + 1} it was the **${index % 3 === 0 ? "3-litre jar" : index % 3 === 1 ? "desk lamp" : "storage set"}**, with ${40 + ((index * 37) % 60)} sold.\n\n- Most orders came from the web shop.\n- ${2 + (index % 5)} were sent back.\n\nThe week before, it was ${30 + ((index * 23) % 60)}.`,
    },
  ]).flat()
}

const copyText = (message: ChatMessage) => message.text.replace(/\s*\[\[[\w-]+\]\]/g, "")

/** Outside the component, so a new word only renders the answer it belongs to. */
function renderAnswer({ text, status, steps, sources = [] }: ChatMessage) {
  if (!text && !steps) return null
  return (
    <SourcesProvider sources={sources}>
      {steps && <AgentSteps steps={steps} working={status === "waiting"} className="mb-3" />}
      <StreamingAnswer text={text} streaming={status === "streaming"} />
      {sources.length > 0 && status !== "streaming" && <SourceList className="-mx-2.5 mt-3" />}
    </SourcesProvider>
  )
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Stands in for your server. Swap it for your own event stream. */
function useDemoChat() {
  const [messages, setMessages] = useState(start)
  const [shown, setShown] = useState<ShownVersions>({})
  const running = useRef<string | null>(null)
  const change = (id: string, next: (message: ChatMessage) => Partial<ChatMessage>) =>
    setMessages((all) => all.map((message) => (message.id === id ? { ...message, ...next(message) } : message)))

  useEffect(() => () => void (running.current = null), [])

  const write = async (id: string, script: Script, begin: number) => {
    const end = begin === 0 ? (script.stopsAt ?? script.text.length) : script.text.length
    for (let length = begin; length < end; length += 5) {
      if (running.current !== id) return
      change(id, () => ({ status: "streaming", text: script.text.slice(0, Math.min(length + 5, end)) }))
      await wait(26)
    }
    if (running.current !== id) return
    running.current = null
    const complete = end === script.text.length && script.status !== "failed"
    change(id, () => (complete ? { status: "done", reason: undefined, sources: script.sources } : { status: script.status, reason: script.reason }))
  }

  const answer = async (questionId: string | null, question: string, attempt: number) => {
    const list = scripts[question] ?? fallback
    const script = list[Math.min(attempt, list.length - 1)]!
    const id = crypto.randomUUID()
    running.current = id
    setMessages((all) => [...all, { id, parentId: questionId, from: "ai", text: "", status: "waiting" }])
    await wait(900)
    for (const step of script.steps ?? []) {
      if (running.current !== id) return
      change(id, () => ({ steps: [{ ...step, status: "running" }] }))
      await wait(1800)
      if (running.current !== id) return
      change(id, () => ({ steps: [{ ...step, status: script.status === "failed" ? "failed" : "done" }] }))
    }
    await write(id, script, 0)
  }

  const ask = (text: string, parentId: string | null) => {
    const id = crypto.randomUUID()
    const time = new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
    setMessages((all) => [...all, { id, parentId, from: "person", text, time }])
    void answer(id, text, 0)
  }

  const retry = (message: ChatMessage) => {
    const questionId = parentOf(messages, message.id)
    const question = messages.find((item) => item.id === questionId)
    const attempts = messages.filter((item) => parentOf(messages, item.id) === questionId).length
    void answer(questionId, question?.text ?? "", attempts)
  }

  const goOn = (message: ChatMessage) => {
    const question = messages.find((item) => item.id === parentOf(messages, message.id))
    const script = (scripts[question?.text ?? ""] ?? fallback).find((item) => item.text.startsWith(message.text))
    if (!script) throw new Error("Nothing to continue.")
    running.current = message.id
    void write(message.id, script, message.text.length)
  }

  const stop = (message: ChatMessage) => {
    running.current = null
    change(message.id, () => ({ status: "stopped" }))
  }

  const reset = (next: ChatMessage[]) => {
    running.current = null
    setMessages(next)
    setShown({})
  }

  return { messages, shown, setShown, ask, retry, goOn, stop, change, reset }
}

/** A plain field that shows where your prompt box goes. */
function PromptField({ busy, onSend }: { busy: boolean; onSend: (text: string) => void }) {
  const [text, setText] = useState("")
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (!text.trim() || busy) return
        onSend(text.trim())
        setText("")
      }}
      className="flex items-center gap-2 rounded-2xl border bg-card p-2 pl-4.5 shadow-lift transition-colors has-[input:focus]:border-foreground/50"
    >
      <input
        aria-label="Ask something"
        placeholder="Ask something"
        value={text}
        onChange={(event) => setText(event.target.value)}
        className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-sm"
      />
      <button
        type="submit"
        aria-label="Send"
        disabled={!text.trim() || busy}
        className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <ArrowUp aria-hidden className="size-4" />
      </button>
    </form>
  )
}

export function ConversationDemo({ className }: { className?: string }) {
  const [round, setRound] = useState(0)
  const [long, setLong] = useState(false)
  const { messages, shown, setShown, ask, retry, goOn, stop, change, reset } = useDemoChat()
  const thread = readThread(messages, shown)
  const last = thread.at(-1)?.message
  const busy = isAnswering(last)
  const rate = useCallback((message: ChatMessage, rating: ChatMessage["rating"]) => change(message.id, () => ({ rating })), [])

  const open = (next: ChatMessage[], isLong: boolean) => {
    reset(next)
    setLong(isLong)
    setRound((count) => count + 1)
  }
  const chip =
    "shrink-0 rounded-lg border bg-background px-2.5 py-1.5 text-left text-[0.8125rem]/5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-ring"

  return (
    <Conversation
      key={round}
      messages={messages}
      shown={shown}
      onShownChange={setShown}
      renderAnswer={renderAnswer}
      copyText={copyText}
      onEdit={(message, text) => ask(text, parentOf(messages, message.id))}
      onRetry={retry}
      onContinue={goOn}
      onStop={stop}
      onRate={rate}
      empty={<p className="text-muted-foreground">Ask something, or pick one of the questions below.</p>}
      prompt={
        <>
          <div className="mb-2 flex gap-1.5 max-md:-mx-2.5 max-md:overflow-x-auto max-md:px-2.5 max-md:py-0.5 md:flex-wrap">
            {suggestions.map((suggestion) => (
              <button key={suggestion} type="button" disabled={busy} onClick={() => ask(suggestion, last?.id ?? null)} className={chip}>
                {suggestion}
              </button>
            ))}
            <button type="button" onClick={() => (long ? open(start, false) : open(longHistory(), true))} className={`${chip} sm:ml-auto`}>
              {long ? "Back to the short one" : "Open one with 400 messages"}
            </button>
          </div>
          <PromptField busy={busy} onSend={(text) => ask(text, last?.id ?? null)} />
        </>
      }
      className={className}
    />
  )
}
