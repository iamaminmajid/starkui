import { useMemo, useRef, useState } from "react"

import { PromptBox, type PromptBoxHandle } from "@/registry/default/components/prompt-box"
import { useVoiceInput, VoiceButton, VoiceInput, VoicePanel } from "@/registry/default/components/voice-input"
import { newDraft } from "@/registry/default/lib/prompt-draft"
import { scriptedVoice, type ScriptedStep } from "@/registry/default/lib/scripted-voice"
import { between } from "@/registry/default/lib/voice-input"
import { cn } from "@/lib/utils"

const booking: ScriptedStep[] = [
  { say: [{ text: "Move the delivery for the" }, { text: "Kessler", confidence: 0.4, first: "castle" }, { text: "order to" }, { text: "Thursday,", could: ["Tuesday"], first: "Tuesday" }] },
  { say: "and ask the driver to use the back entrance." },
  { wait: 0.6 },
  { say: [{ text: "Then tell the" }, { text: "customer", first: "costume" }, { text: "it will be there before" }, { text: "nine.", could: ["five"], first: "five" }] },
]

type Case = { label: string; steps: ScriptedStep[]; microphone?: "ok" | "missing" | "refused"; pauseAfter?: number }
const cases: Record<string, Case> = {
  works: { label: "All goes well", steps: booking },
  lost: {
    label: "Connection drops",
    steps: [{ say: "Order twelve boxes of the wide tape" }, { wait: 0.4 }, { connection: "lost" }, { say: "and four rolls of paper, the thick kind," }, { connection: "on" }, { say: "for the warehouse in Lyon." }],
  },
  gone: { label: "Connection is gone", steps: [{ say: "Please cancel the order from this morning" }, { say: "and refund the" }, { error: "connection" }] },
  noise: { label: "Loud room", steps: [{ room: 0.6 }, { wait: 3 }, { say: [{ text: "Is the" }, { text: "red", confidence: 0.3 }, { text: "one still in" }, { text: "stock?", could: ["store"] }] }, { wait: 2 }, { say: "I need six.", unheard: true }, { wait: 5 }] },
  silence: { label: "Nobody talks", steps: [], pauseAfter: 12 },
  missing: { label: "No microphone", steps: [], microphone: "missing" },
  refused: { label: "Not allowed", steps: [], microphone: "refused" },
}

/** The small button in a real prompt box. */
function InPromptBox({ script, pauseAfter }: { script: ReturnType<typeof scriptedVoice>; pauseAfter?: number }) {
  const box = useRef<PromptBoxHandle>(null)
  const [draft, setDraft] = useState(() => newDraft())
  const [sent, setSent] = useState("")
  const voice = useVoiceInput({ ...script, pauseAfter, onDone: ({ text }) => box.current?.insert(between(draft.text, text) + text) })
  const talking = voice.stage !== "idle"

  return (
    <div>
      <PromptBox
        handle={box}
        draft={draft}
        onDraftChange={setDraft}
        placeholder={talking ? "" : "Ask for something"}
        attachments={voice.open && <VoicePanel voice={voice} className="-mx-3" />}
        voiceInput={<VoiceButton voice={voice} />}
        blocked={talking && "Finish what you’re saying first."}
        onSend={(message) => setSent(message.text)}
      />
      <p role="status" className="mt-2 min-h-5 px-1 text-[0.8125rem]/5 text-muted-foreground">
        {sent && `Sent: ${sent}`}
      </p>
    </div>
  )
}

/** Voice input, large and inside a prompt box, with a made-up voice. */
export function VoiceDemo({ className }: { className?: string }) {
  const [name, setName] = useState("works")
  const [sent, setSent] = useState("")
  const { steps, microphone, pauseAfter } = cases[name]!
  const large = useMemo(() => scriptedVoice(steps, { microphone }), [steps, microphone])
  const small = useMemo(() => scriptedVoice(steps, { microphone }), [steps, microphone])

  return (
    <div className={cn("space-y-6", className)}>
      <div className="space-y-2.5">
        <p className="text-[0.8125rem]/5 text-pretty text-muted-foreground">The voice here is scripted. Your microphone stays off, and no sound is recorded or sent.</p>
        <div role="group" aria-label="What happens" className="flex flex-wrap gap-1.5">
          {Object.entries(cases).map(([id, item]) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === name}
              onClick={() => {
                setName(id)
                setSent("")
              }}
              className="h-8 rounded-lg border px-3 text-[0.8125rem] font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-pressed:border-foreground/30 aria-pressed:bg-card aria-pressed:text-foreground pointer-coarse:h-11"
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
      <div>
        <VoiceInput key={name} {...large} pauseAfter={pauseAfter} title="What should happen with the order?" holdKey="Control" onSend={(result) => setSent(result.text)} />
        <p role="status" className="mt-2 min-h-5 px-1 text-[0.8125rem]/5 text-muted-foreground">
          {sent && `Sent: ${sent}`}
        </p>
      </div>
      <div className="space-y-2">
        <h3 className="px-1 text-[0.8125rem] font-medium">Inside a prompt box</h3>
        <InPromptBox key={name} script={small} pauseAfter={pauseAfter} />
      </div>
    </div>
  )
}
