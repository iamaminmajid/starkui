import { useEffect, useRef, useState } from "react"

import { PromptBox, type PromptBoxHandle } from "@/registry/default/components/prompt-box"
import { FollowUpPrompts, SuggestedPrompts } from "@/registry/default/components/suggested-prompts"
import { StreamingAnswer } from "@/registry/default/components/streaming-answer"
import { newDraft } from "@/registry/default/lib/prompt-draft"
import type { PickedPrompt, PromptBlank, SuggestedPrompt } from "@/registry/default/lib/suggested-prompts"

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const blanks: Record<string, PromptBlank> = {
  customer: {
    options: [
      { id: "lindgren", label: "Café Lindgren", detail: "2 open orders" },
      { id: "seeblick", label: "Hotel Seeblick", detail: "1 open order" },
      { id: "holm", label: "Ida Holm", detail: "1 return" },
      { id: "lind", label: "Rosa Lind", detail: "called today" },
      { id: "moser", label: "Hanna Moser", detail: "moving house" },
      { id: "brandt", label: "Brandt & Sons", detail: "1 unpaid invoice" },
      { id: "oeko", label: "Ökomarkt Graz", detail: "3 open orders" },
      { id: "vesna", label: "Vesna Kovač", detail: "new" },
      { id: "north", label: "Northside Kitchen", detail: "no open orders" },
    ],
  },
  period: {
    label: "time",
    options: [
      { id: "yesterday", label: "yesterday" },
      { id: "week", label: "last week" },
      { id: "month", label: "this month" },
    ],
    date: { max: "2026-12-27" },
  },
}

const ideas: SuggestedPrompt[] = [
  { id: "invoice", text: "Compare this invoice with what we ordered", looksAt: ["invoice 2291 from Glaswerk Linz", "order 40718"] },
  { id: "delay", text: "Tell [customer] that the delivery comes on [new date]", looksAt: ["open orders from [customer]", "your last 3 emails to them"], blanks: { "new date": { date: { min: "2026-12-27" } } } },
  { id: "complaints", text: "What did people complain about [period]?", looksAt: ["support tickets", "reviews in the shop"], missing: { text: "Reviews are only here since 1 December." } },
  { id: "meeting", text: "Prepare me for my next meeting", looksAt: ["your calendar", "notes from the last meeting"], missing: { text: "It can’t see your calendar.", blocks: true, fixLabel: "Connect calendar" } },
  { id: "stock", text: "Which products run out before [day]?", looksAt: ["stock as of this morning", "sales of the last 90 days"], blanks: { day: { date: { min: "2026-12-27" }, options: [{ id: "newyear", label: "New Year" }, { id: "jan", label: "the end of January" }] } } },
  { id: "reply", text: "Say no to [request] in a friendly way", looksAt: ["the email you have open"] },
]

const later: SuggestedPrompt[] = [
  { id: "late", text: "Which invoices are more than 30 days late?", looksAt: ["all unpaid invoices"] },
  { id: "summary", text: "Sum up everything about [customer] in five lines", looksAt: ["orders, tickets and calls of [customer]"] },
  { id: "price", text: "Find a cheaper supplier for [product]", looksAt: ["your price lists", "public supplier websites"] },
]

type Answer = { text: string; next: SuggestedPrompt[] }

const answers: Record<string, Answer> = {
  invoice: {
    text: "The invoice is **€84.00 higher** than the order.\n\n- 40 large lids cost €6.10 each instead of €4.00.\n- Everything else matches.\n\n**Not checked:** if Glaswerk Linz announced a new price by phone.",
    next: [
      { id: "ask", text: "Write to Glaswerk Linz about the €84.00", looksAt: ["this answer", "order 40718"] },
      { id: "before", text: "Did this happen before [period]?", looksAt: ["their older invoices"] },
      { id: "paid", text: "Is it already paid?", looksAt: ["the bank account"], missing: { text: "It can’t see the bank account.", blocks: true, fixLabel: "Connect it" } },
    ],
  },
  complaints: {
    text: "Most people wrote about **late parcels** (14 of 31 tickets), then about **broken lamps** (6).\n\n**Not checked:** reviews from before 1 December, because they are not here.",
    next: [
      { id: "lamps", text: "Which lamps broke?", looksAt: ["the 6 tickets"] },
      { id: "carrier", text: "Were the late parcels all with one carrier?", looksAt: ["14 tracking pages"] },
    ],
  },
}

const other: Answer = {
  text: "This demo has no real AI behind it, so it stops here. A real one would now look at what the suggestion named and answer.",
  next: [],
}

export function SuggestionsDemo() {
  const box = useRef<PromptBoxHandle>(null)
  const [prompts, setPrompts] = useState(ideas)
  const [saved, setSaved] = useState<SuggestedPrompt[]>([])
  const [hidden, setHidden] = useState<string[]>([])
  const [draft, setDraft] = useState(() => newDraft())
  const [picked, setPicked] = useState<PickedPrompt | null>(null)
  const [asked, setAsked] = useState<{ text: string; answer: Answer } | null>(null)
  const [length, setLength] = useState(0)
  const [dismissed, setDismissed] = useState(false)
  const total = asked?.answer.text.length ?? 0

  useEffect(() => {
    if (!asked || length >= total) return
    const timer = setTimeout(() => setLength((now) => now + 5), length === 0 ? 500 : 24)
    return () => clearTimeout(timer)
  }, [asked, length, total])

  const ask = (text: string, id?: string) => {
    setAsked({ text, answer: answers[id ?? ""] ?? other })
    setLength(0)
    setDismissed(false)
    setDraft(newDraft())
    setPicked(null)
    // The pressed suggestion is gone now, so focus goes back to the field.
    box.current?.focus()
  }

  const edit = (next: PickedPrompt) => {
    setPicked(next)
    setDraft(newDraft(next.text))
    box.current?.focus()
  }

  const connect = (prompt: SuggestedPrompt) =>
    setPrompts((now) => now.map((item) => (item.id === prompt.id ? { ...item, missing: undefined } : item)))

  // The box hides these while there is text in the field, so what people save and hide is kept out here.
  const suggestions = !asked && (
    <SuggestedPrompts
      prompts={prompts}
      blanks={blanks}
      saved={saved}
      hiddenIds={hidden}
      onHiddenChange={setHidden}
      onPick={edit}
      onSave={async (prompt) => {
        await wait(300)
        setSaved((now) => [...now, prompt])
      }}
      onDelete={(prompt) => setSaved((now) => now.filter((item) => item.id !== prompt.id))}
      onMore={async () => {
        await wait(1200)
        setPrompts((now) => [...now, ...later.filter((item) => !now.some((old) => old.id === item.id))])
      }}
      onFix={connect}
    />
  )

  return (
    <div className="mx-auto flex min-h-full max-w-155 flex-col justify-center gap-5">
      {asked && (
        <div className="flex-1">
          <div className="mb-5 flex items-start justify-between gap-4">
            <h2 className="text-lg/7 font-semibold tracking-tight text-pretty">{asked.text}</h2>
            <button
              type="button"
              onClick={() => setAsked(null)}
              className="shrink-0 rounded-md px-2 text-[0.8125rem]/7 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              Start again
            </button>
          </div>
          <StreamingAnswer text={asked.answer.text.slice(0, length)} streaming={length < total} />
          {length >= total && !dismissed && (
            <FollowUpPrompts
              prompts={asked.answer.next}
              blanks={blanks}
              onPick={(next) => ask(next.text, next.id)}
              onFix={(prompt) =>
                setAsked({ ...asked, answer: { ...asked.answer, next: asked.answer.next.map((item) => (item.id === prompt.id ? { ...item, missing: undefined } : item)) } })
              }
              onDismiss={() => {
                setDismissed(true)
                box.current?.focus()
              }}
              className="mt-6"
            />
          )}
        </div>
      )}
      <PromptBox
        handle={box}
        draft={draft}
        onDraftChange={setDraft}
        onSend={(message) => ask(message.text, picked?.text === message.text ? (picked.prompt.from ?? picked.id) : undefined)}
        answering={asked !== null && length < total}
        onStop={() => setAsked((now) => now && { ...now, answer: { text: now.answer.text.slice(0, length) || "Stopped.", next: [] } })}
        canQueue={false}
        placeholder="Ask anything"
        suggestions={suggestions}
      />
    </div>
  )
}
