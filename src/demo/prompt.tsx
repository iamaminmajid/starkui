import { useEffect, useRef, useState } from "react"
import { File, FileSpreadsheet, User } from "lucide-react"

import { AttachButton, AttachmentRow, FileAttachments } from "@/registry/default/components/file-attachments"
import { ModelPicker } from "@/registry/default/components/model-picker"
import { PromptBox, type PromptItem, type PromptMenu } from "@/registry/default/components/prompt-box"
import { StreamingAnswer } from "@/registry/default/components/streaming-answer"
import { describeWaiting, keepProgress, type Attachment } from "@/registry/default/lib/file-attachments"
import type { ModelChoice } from "@/registry/default/lib/model-picker"
import { countLines, newDraft, type PromptDraft } from "@/registry/default/lib/prompt-draft"
import { demoLevels, demoModels } from "@/demo/models"
import { demoRules, plans, usePlayedFiles } from "@/demo/play-files"
import { cn } from "@/lib/utils"

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const people: PromptItem[] = [
  { id: "lea", label: "Lea Brandt", detail: "Support", icon: <User />, group: "People" },
  { id: "jonas", label: "Jonas Keller", detail: "Warehouse", icon: <User />, group: "People" },
  { id: "mira", label: "Mira Osei", detail: "Customer", icon: <User />, group: "People" },
  { id: "yuki", label: "田中 ゆき", detail: "Supplier, Osaka", keywords: "Tanaka Yuki", icon: <User />, group: "People" },
  { id: "returns", label: "Returns policy.pdf", detail: "4 pages", icon: <File />, group: "Files" },
  { id: "stock", label: "Stock December.xlsx", detail: "212 rows", icon: <FileSpreadsheet />, group: "Files" },
  { id: "halden", label: "Halden price list.pdf", detail: "2 pages", icon: <File />, group: "Files" },
]

type Message = PromptDraft<Attachment>
type Turn = { id: number; message: Message; answer: string; state: "answering" | "done" | "stopped" }

function answerTo(message: Message) {
  if (message.attachments.some((file) => file.id === "lease")) {
    return "The lease runs until **30 June 2028**. You can leave earlier with six months’ notice, on page 12.\n\n**Not checked:** I read pages 1 to 40 of 212. Later pages can change this, and I have not seen them."
  }
  if (message.attachments.length > 0) {
    return `I got ${message.attachments.map((file) => file.name).join(" and ")}, but this demo has no model behind it.\n\n**Not checked:** nobody read ${message.attachments.length === 1 ? "this file" : "these files"}, and ${message.attachments.length === 1 ? "it" : "they"} never left your browser.`
  }
  const names = message.mentions.filter((mention) => mention.trigger === "@").map((mention) => mention.label)
  if (message.pastes[0]) {
    return `I read all ${countLines(message.pastes[0].text)} lines you pasted. Most of it is about late parcels, and two people ask for their money back.\n\n**Not checked:** I don’t know whether those two were already refunded, because I can’t see payments here.`
  }
  if (names.length > 0) {
    return `I looked at ${names.join(" and ")}. We have **14 storage sets** left, which lasts about a week, and the next delivery takes six days.\n\n**Not checked:** I could not reach the warehouse, so the number is from yesterday evening. Someone should count again before you order.`
  }
  return "We have **14 storage sets** left. Last January we sold 52, most of them in the first half of the month, so I would order 40 now.\n\n**Not checked:** I only looked at last year. I don’t know if a sale is planned this January, and that would change the number."
}

const linkButton = "rounded-md font-medium transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"

function Conversation() {
  const [turns, setTurns] = useState<Turn[]>([])
  const [offline, setOffline] = useState(false)
  const [model, setModel] = useState<ModelChoice>({ model: "alder", thinking: "short" })
  const end = useRef<HTMLDivElement>(null)
  const run = useRef(0)
  const last = turns.at(-1)
  const answering = last?.state === "answering"

  useEffect(() => () => void run.current++, [])
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "end" })
  }, [turns.length, last?.answer.length])

  const change = (id: number, more: Partial<Turn>) => setTurns((all) => all.map((turn) => (turn.id === id ? { ...turn, ...more } : turn)))

  const [draft, setDraft] = useState(() => newDraft<Attachment>())
  const { handlers, addPlan } = usePlayedFiles((next) => setDraft((now) => ({ ...now, attachments: next(now.attachments) })))
  const lease = plans.find((plan) => plan.file.id === "lease")!

  const send = async (message: Message) => {
    await wait(350)
    if (offline) throw new Error("Offline")
    const id = ++run.current
    setTurns((all) => [...all, { id, message, answer: "", state: "answering" }])
    void (async () => {
      const answer = answerTo(message)
      await wait(900)
      for (let length = 0; length < answer.length; length += 3) {
        if (run.current !== id) return
        change(id, { answer: answer.slice(0, length) })
        await wait(28)
      }
      if (run.current === id) change(id, { answer, state: "done" })
    })()
  }

  const menus: PromptMenu[] = [
    { trigger: "@", label: "People and files", items: people },
    {
      trigger: "/",
      label: "Commands",
      onlyAtStart: true,
      items: [
        { id: "summarize", label: "summarize", detail: "Make it short" },
        { id: "reply", label: "reply", detail: "Write an answer to this" },
        { id: "clear", label: "clear", detail: "Start with an empty page", onPick: () => { run.current++; setTurns([]) } },
      ],
    },
  ]

  return (
    <>
      <div className="min-h-0 flex-1 overflow-auto px-4 pt-7 pb-5 md:px-6">
        <div className="mx-auto max-w-155 space-y-7">
          {turns.length === 0 && (
            <div className="space-y-2 text-sm/6 text-muted-foreground">
              <p className="text-base font-medium text-foreground">Ask about stock, orders or customers</p>
              <p>Type @ to name a person or a file. Paste something long and it folds. Drop or paste a file, or{" "}
                <button type="button" onClick={() => addPlan(lease)} className={cn(linkButton, "text-foreground underline decoration-foreground/35 underline-offset-3")}>
                  add a lease with 212 pages
                </button>
                . Keep writing during an answer, and it waits in line.</p>
            </div>
          )}
          {turns.map((turn) => (
            <article key={turn.id}>
              <h3 className="mb-1.5 text-xs text-muted-foreground">You</h3>
              <div className="mb-5 w-fit max-w-[88%] rounded-2xl rounded-bl-md bg-muted px-4 py-2.5 text-sm/5.5 wrap-anywhere whitespace-pre-wrap">
                {turn.message.pastes.map((paste) => (
                  <span key={paste.id} className="block text-muted-foreground">
                    Pasted text, {countLines(paste.text)} lines
                  </span>
                ))}
                {turn.message.text || (turn.message.pastes.length === 0 && <span className="text-muted-foreground">No text, only {turn.message.attachments.length === 1 ? "a file" : "files"}</span>)}
              </div>
              {turn.message.attachments.length > 0 && (
                <FileAttachments locked files={turn.message.attachments} onAdd={() => {}} onRemove={() => {}} className="-mt-2.5 mb-5">
                  <AttachmentRow />
                </FileAttachments>
              )}
              <StreamingAnswer text={turn.answer} streaming={turn.state === "answering"} />
              {turn.state === "stopped" && <p className="mt-2 text-[0.8125rem] text-muted-foreground">You stopped this answer.</p>}
            </article>
          ))}
          <div ref={end} />
        </div>
      </div>
      <div className="px-2.5 pb-3 md:px-6 md:pb-5">
        <div className="mx-auto max-w-161">
          <FileAttachments files={draft.attachments} {...handlers} rules={demoRules} className="rounded-2xl">
            <PromptBox<Attachment>
              draft={draft}
              onDraftChange={(next) => setDraft((now) => ({ ...next, attachments: keepProgress(next.attachments, now.attachments) }))}
              attachments={<AttachmentRow />}
              attachButton={<AttachButton />}
              blocked={describeWaiting(draft.attachments)}
              modelPicker={
                <ModelPicker models={demoModels} levels={demoLevels} value={model} onValueChange={setModel} formatCost={(cost) => `€${cost.toFixed(2)}`} basis="Cost for 100 answers" />
              }
              menus={menus}
              answering={answering}
              onSend={send}
              onStop={() => {
                run.current++
                if (last) change(last.id, { state: "stopped" })
              }}
              placeholder="Ask about stock, orders or customers"
            />
          </FileAttachments>
          <label className="mt-2.5 flex w-fit items-center gap-2 pl-1 text-[0.8125rem] text-muted-foreground">
            <input type="checkbox" checked={offline} onChange={(event) => setOffline(event.target.checked)} className="size-3.5 accent-foreground" />
            Go offline, to see a message fail
          </label>
        </div>
      </div>
    </>
  )
}

const original = [
  "We are sorry to inform you that, due to circumstances beyond our control at the Hamburg depot, there will unfortunately be a delay in the delivery of your order.",
  "The new delivery date that has been communicated to us by the carrier is 29 December.",
  "Should you no longer require the order, you have the possibility to cancel it free of charge.",
]
const shorter = [
  "Your order is late. The carrier closed its Hamburg depot, and we are sorry about that.",
  "The new delivery date is 29 December.",
  "If you don’t need the order any more, you can cancel it for free.",
]

function AboveDocument() {
  const [text, setText] = useState(original)
  const [line, setLine] = useState<number | null>(null)
  const [asked, setAsked] = useState("")
  const run = useRef(0)
  useEffect(() => () => void run.current++, [])

  const send = async (message: PromptDraft) => {
    const id = ++run.current
    setAsked(message.text)
    for (let at = 0; at < original.length; at++) {
      setLine(at)
      await wait(1400)
      if (run.current !== id) return
      setText((all) => all.map((old, index) => (index === at ? (old === shorter[at] ? original[at]! : shorter[at]!) : old)))
    }
    setLine(null)
  }

  return (
    <div className="min-h-0 flex-1 overflow-auto px-3 py-5 md:px-6">
      <div className="mx-auto max-w-155">
        <PromptBox
          compact
          label="Change this email"
          placeholder="Say what should be different"
          sendLabel="Change"
          canQueue={false}
          answering={line !== null}
          onStop={() => {
            run.current++
            setLine(null)
          }}
          onSend={(message) => void send(message)}
          menus={[{ trigger: "@", label: "People and files", items: people }]}
        />
        <article className="px-3 pt-7 text-[0.9375rem]/7">
          <h3 className="mb-3 text-base font-semibold">Your order arrives on 29 December</h3>
          {text.map((paragraph, index) => (
            <p key={index} className={cn("mb-3 rounded-lg transition-colors duration-300 motion-reduce:transition-none", line === index && "bg-muted text-muted-foreground shadow-[0_0_0_0.5rem_var(--muted)]")}>
              {paragraph}
            </p>
          ))}
          {asked && line === null && <p className="mt-6 text-[0.8125rem]/5 text-muted-foreground">Changed for “{asked}”. <strong className="font-medium text-attention">Not checked:</strong> the date was not compared with the carrier’s notice.</p>}
        </article>
      </div>
    </div>
  )
}

export function PromptDemo({ className }: { className?: string }) {
  const [place, setPlace] = useState<"conversation" | "document">("conversation")
  return (
    <main className={cn("flex min-h-0 flex-1 flex-col", className)}>
      <div role="group" aria-label="Where the prompt box is" className="flex gap-4 px-4 pt-3 text-[0.8125rem] text-muted-foreground md:px-6">
        {(["conversation", "document"] as const).map((name) => (
          <button key={name} type="button" aria-pressed={place === name} onClick={() => setPlace(name)} className={cn(linkButton, "py-1.5", place === name && "text-foreground")}>
            {name === "conversation" ? "In a conversation" : "Above a document"}
          </button>
        ))}
      </div>
      {place === "conversation" ? <Conversation /> : <AboveDocument />}
    </main>
  )
}
