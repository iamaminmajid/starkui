import { useCallback, useEffect, useRef, useState } from "react"
import { FileText, Mail, Package } from "lucide-react"

import { AgentSteps, type AgentStep } from "@/registry/default/components/agent-steps"
import { Conversation } from "@/registry/default/components/conversation"
import { AttachButton, AttachmentRow, FileAttachments } from "@/registry/default/components/file-attachments"
import { ModelPicker } from "@/registry/default/components/model-picker"
import { PromptBox, type PromptBoxHandle } from "@/registry/default/components/prompt-box"
import { SourceList, SourcesProvider, type Source } from "@/registry/default/components/sources"
import { StreamingAnswer } from "@/registry/default/components/streaming-answer"
import { FollowUpPrompts, SuggestedPrompts } from "@/registry/default/components/suggested-prompts"
import { useVoiceInput, VoiceButton, VoicePanel } from "@/registry/default/components/voice-input"
import { isAnswering, parentOf, readThread, type AnswerStatus, type ConversationMessage, type ShownVersions } from "@/registry/default/lib/conversation"
import { describeAttachment, describeWaiting, keepProgress, type Attachment } from "@/registry/default/lib/file-attachments"
import type { ModelChoice } from "@/registry/default/lib/model-picker"
import { draftToText, newDraft, type PromptDraft } from "@/registry/default/lib/prompt-draft"
import { scriptedVoice } from "@/registry/default/lib/scripted-voice"
import type { PromptBlank, SuggestedPrompt } from "@/registry/default/lib/suggested-prompts"
import { between } from "@/registry/default/lib/voice-input"
import { demoLevels, demoModels } from "@/demo/models"
import { demoRules, usePlayedFiles } from "@/demo/play-files"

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

const compare: SuggestedPrompt = { id: "compare", text: "Compare our three jars", looksAt: ["product data", "prices of today"] }

const firstIdeas: SuggestedPrompt[] = [
  compare,
  { id: "first-stock", text: "Is the 3-litre jar in stock in [shop]?", looksAt: ["the warehouse system"] },
  { id: "reviews", text: "What do people say about the clip lid?", looksAt: ["reviews in the web shop"], missing: { text: "It can’t read the reviews yet.", blocks: true } },
]

const followUps: SuggestedPrompt[] = [
  { id: "email", text: "Write that as a short email", looksAt: ["this answer"] },
  { id: "stock", text: "Is it in stock in [shop]?", looksAt: ["the warehouse system"] },
  compare,
]

const blanks: Record<string, PromptBlank> = {
  shop: { options: [{ id: "bremen", label: "Bremen" }, { id: "graz", label: "Graz" }, { id: "linz", label: "Linz" }] },
}

const inStock = (shop: string, jars: number, note: string): Script => ({
  text: `Yes. ${shop} has **${jars} of the 3-litre jars**, ${note}.`,
  steps: [{ id: "stock", label: "Asked the warehouse system", detail: `${jars} jars`, seconds: 3 }],
})

const scripts: Record<string, Script[]> = {
  "Compare our three jars": [
    {
      text: "Here are the three we sell:\n\n| Jar | Lid | Flour | Price |\n|---|---|---|---|\n| 1 litre | Bamboo | 600 g | €9.50 |\n| 2 litres | Beech | 1.2 kg | €12.90 |\n| 3 litres | Clip, with a seal | 1.8 kg | €16.40 |\n\nThe **clip lid** is the only one with a seal. The two wooden lids keep dust out, but not moisture, so flour can clump in a damp kitchen.\n\nFor someone who bakes every week, the 3-litre jar is worth the extra €3.50. For sugar or pasta, the 2-litre one is enough.",
      stopsAt: 330,
      status: "cut-off",
      reason: "It reached the length limit.",
    },
  ],
  "Write that as a short email": [
    { text: "Hello Ida,\n\nfor a 2 kg bag of flour I’d take our 3-litre jar with the clip lid. It holds about 1.8 kg, and its seal keeps the flour dry. It costs €16.40.\n\nKind regards,\nLea" },
    { text: "Hello Ida,\n\ntake the 3-litre jar with the clip lid. It fits most of a 2 kg bag and keeps it dry.\n\nLea" },
  ],
  Bremen: [
    { text: "", steps: [{ id: "stock", label: "Asked the warehouse system", detail: "no answer after 3 tries", seconds: 12 }], status: "failed", reason: "The warehouse system did not respond." },
    inStock("Bremen", 23, "enough for about two weeks"),
  ],
  Graz: [inStock("Graz", 4, "so there may be none left by Friday")],
  Linz: [inStock("Linz", 11, "enough for about a week")],
}

/** The demo's answers to the suggestions. Questions about stock are found by their shop. */
const scriptsFor = (question = "") => scripts[question] ?? scripts[/in stock in (\w+)\?$/.exec(question)?.[1] ?? ""] ?? fallback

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

/** A message here is only text, so it names its files, and says what the AI has of each one. */
const withFiles = (message: PromptDraft<Attachment>) =>
  [draftToText(message), message.attachments.map((file) => `Attached: ${file.name} (${describeAttachment(file).toLowerCase()})`).join("\n")].filter(Boolean).join("\n\n")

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
    const list = scriptsFor(question)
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
    const script = scriptsFor(question?.text).find((item) => item.text.startsWith(message.text))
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

/** A made-up voice. The demo never opens your microphone. */
const askAloud = () => scriptedVoice([{ say: [{ text: "Is the 3-litre jar in stock in" }, { text: "Graz?", could: ["Linz"], first: "Linz?" }] }])

/** `plain` leaves out the buttons that only show other states, for the front page. */
export function ConversationDemo({ plain = false, className }: { plain?: boolean; className?: string }) {
  const [round, setRound] = useState(0)
  const [long, setLong] = useState(false)
  const [model, setModel] = useState<ModelChoice>({ model: "alder", thinking: "short" })
  const [draft, setDraft] = useState(() => newDraft<Attachment>())
  const { handlers } = usePlayedFiles((next) => setDraft((now) => ({ ...now, attachments: next(now.attachments) })))
  const { messages, shown, setShown, ask, retry, goOn, stop, change, reset } = useDemoChat()
  const thread = readThread(messages, shown)
  const last = thread.at(-1)?.message
  const box = useRef<PromptBoxHandle>(null)
  const [script] = useState(askAloud)
  const voice = useVoiceInput({ ...script, onDone: ({ text }) => box.current?.insert(between(draft.text, text) + text) })
  const talking = voice.stage !== "idle"
  const [dismissedAt, setDismissedAt] = useState<string>()
  const [hidden, setHidden] = useState<string[]>([])
  const asked = thread.map((item) => item.message.text)
  const next = last?.from === "ai" && (last.status ?? "done") === "done" && last.id !== dismissedAt ? followUps.filter((item) => !asked.includes(item.text)).slice(0, 2) : []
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
      empty={
        <SuggestedPrompts
          prompts={firstIdeas}
          blanks={blanks}
          hiddenIds={hidden}
          onHiddenChange={setHidden}
          onPick={({ text }) => {
            setDraft((now) => ({ ...now, ...newDraft(text), attachments: now.attachments }))
            box.current?.focus()
          }}
        />
      }
      prompt={
        <>
          {!plain && (
            <div className="mb-2 flex gap-1.5 max-md:-mx-2.5 max-md:overflow-x-auto max-md:px-2.5 max-md:py-0.5 md:flex-wrap">
              <button type="button" onClick={() => open([], false)} className={chip}>
                Start a new one
              </button>
              <button type="button" onClick={() => (long || messages.length === 0 ? open(start, false) : open(longHistory(), true))} className={chip}>
                {long || messages.length === 0 ? "Back to the short one" : "Open one with 400 messages"}
              </button>
            </div>
          )}
          <FileAttachments files={draft.attachments} {...handlers} rules={demoRules} className="rounded-2xl">
            <PromptBox<Attachment>
              draft={draft}
              onDraftChange={(next) => setDraft((now) => ({ ...next, attachments: keepProgress(next.attachments, now.attachments) }))}
              attachments={
                <>
                  {voice.open && <VoicePanel voice={voice} className="-mx-3" />}
                  <AttachmentRow />
                </>
              }
              voiceInput={<VoiceButton voice={voice} />}
              attachButton={<AttachButton />}
              blocked={talking ? "Finish what you’re saying first." : describeWaiting(draft.attachments)}
              answering={busy}
              // The answer has its own Stop button. After a stop or a failure, waiting messages should not just go out.
              holdQueue={last?.from === "ai" && last.status !== undefined && last.status !== "done"}
              onSend={(message) => ask(withFiles(message), last?.id ?? null)}
              placeholder={talking ? "" : "Ask something"}
              handle={box}
              suggestions={
                next.length > 0 && !talking && (
                  <FollowUpPrompts
                    prompts={next}
                    blanks={blanks}
                    onPick={({ text }) => {
                      ask(text, last?.id ?? null)
                      box.current?.focus()
                    }}
                    onDismiss={() => {
                      setDismissedAt(last?.id)
                      box.current?.focus()
                    }}
                  />
                )
              }
              modelPicker={
                <ModelPicker models={demoModels} levels={demoLevels} value={model} onValueChange={setModel} formatCost={(cost) => `€${cost.toFixed(2)}`} basis="Cost for 100 answers" />
              }
            />
          </FileAttachments>
        </>
      }
      className={className}
    />
  )
}
