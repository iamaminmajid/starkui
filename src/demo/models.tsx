import { useEffect, useRef, useState } from "react"

import { AttachButton, AttachmentRow, FileAttachments } from "@/registry/default/components/file-attachments"
import { ModelPicker, type AutoChoice } from "@/registry/default/components/model-picker"
import { AUTO, fitOf, type ModelChoice, type PickerModel, type RequestNeed, type ThinkingLevel } from "@/registry/default/lib/model-picker"
import { PromptBox } from "@/registry/default/components/prompt-box"
import { describeWaiting, keepProgress, type Attachment } from "@/registry/default/lib/file-attachments"
import { newDraft, type PromptDraft } from "@/registry/default/lib/prompt-draft"
import { demoRules, usePlayedFiles } from "@/demo/play-files"
import { cn } from "@/lib/utils"

// Invented models with invented numbers.
export const demoModels: PickerModel[] = [
  { id: "wren", name: "Wren", goodFor: "Quick questions and short replies", goodAt: ["Writing"], time: 0.9, cost: 0.1, can: { picture: false } },
  {
    id: "alder",
    name: "Alder",
    goodFor: "Everyday work, a bit of everything",
    goodAt: ["Writing", "Code", "Pictures"],
    thinking: { off: { time: 2.6, cost: 0.7 }, short: { time: 8, cost: 1.6 }, long: { time: 21, cost: 3.4 } },
    can: { picture: true },
  },
  {
    id: "alder-max",
    name: "Alder Max",
    goodFor: "Hard problems with many steps",
    goodAt: ["Code", "Maths", "Long texts"],
    thinking: { short: { time: 14, cost: 4.2 }, long: { time: 38, cost: 9 }, longest: { time: 95, cost: { value: 19, estimated: true } } },
    can: { picture: true },
  },
  {
    id: "tern-code",
    name: "Tern Code",
    goodFor: "Writing and fixing code",
    goodAt: ["Code"],
    thinking: { off: { time: 3.1, cost: 1.1 }, short: { time: 11, cost: 2.5 }, long: { time: 30, cost: 5.2 } },
    can: { picture: false },
  },
  { id: "plover", name: "Plover", goodFor: "Reading photos, scans and charts", goodAt: ["Pictures"], time: 4.4, cost: 1.9, can: { picture: true } },
  { id: "heron", name: "Heron", goodFor: "Whole books and long contracts", goodAt: ["Long texts"], time: { value: 26, estimated: true }, cost: { value: 6, estimated: true }, can: { picture: true } },
  { id: "dunlin", name: "Dunlin", goodFor: "Runs on your own computer", goodAt: ["Writing"], time: 12, cost: 0 },
  { id: "siskin", name: "Siskin Preview", goodFor: "Stories and freer writing", goodAt: ["Writing"], can: { picture: true } },
  { id: "osprey", name: "Osprey", goodFor: "Proofs and exact sums", goodAt: ["Maths"], thinking: { long: { time: 52, cost: 12 }, longest: { time: 118, cost: 24 } }, can: { picture: true }, needsPlan: "Team plan" },
  { id: "curlew", name: "Curlew", goodFor: "Translating between 60 languages", goodAt: ["Writing", "Long texts"], time: 3.3, cost: 0.8, can: { picture: true }, unavailable: "Down for repairs until 15:00" },
]

export const demoLevels: ThinkingLevel[] = [
  { id: "off", label: "Off", description: "Answers at once." },
  { id: "short", label: "Short", description: "Makes a quick plan first." },
  { id: "long", label: "Long", description: "Works through it before answering." },
  { id: "longest", label: "Longest", description: "Tries several ways and compares them." },
]

const picture: RequestNeed = { id: "picture", label: "read the attached picture" }
const euros = (cost: number) => `€${cost.toFixed(2)}`

const receipt: Attachment = {
  id: "receipt",
  name: "receipt-0412.jpg",
  size: 1_900_000,
  upload: { state: "done" },
  preview: (
    <svg viewBox="0 0 160 210" role="img" aria-label="Photo of a receipt for €48.60" fontFamily="Helvetica, Arial, sans-serif" fill="#26262a">
      <rect width="160" height="210" fill="#b7b2a8" />
      <path d="M30 14h100v182l-10-6-10 6-10-6-10 6-10-6-10 6-10-6-10 6-10-6-10 6Z" fill="#fff" />
      <text x="80" y="40" textAnchor="middle" fontSize="12" fontWeight="700">Café Lindgren</text>
      <path d="M42 62h46M42 78h38M42 94h50M42 110h32M104 62h14M104 78h14M104 94h14M104 110h14" stroke="#c9c9ce" strokeWidth="4" />
      <path d="M42 128h76" stroke="#26262a" />
      <text x="42" y="148" fontSize="12" fontWeight="700">Total</text>
      <text x="118" y="148" textAnchor="end" fontSize="12" fontWeight="700">€48.60</text>
    </svg>
  ),
}
const isPicture = ({ name, file }: Attachment) => file?.type.startsWith("image/") || /\.(jpe?g|png|gif|webp|avif|heic)$/i.test(name)

export function ModelsDemo({ className }: { className?: string }) {
  const [choice, setChoice] = useState<ModelChoice>({ model: "tern-code", thinking: "short" })
  const [draft, setDraft] = useState<PromptDraft<Attachment>>(() => ({ ...newDraft<Attachment>(), text: "Why does the total on this receipt not match our booking?", attachments: [receipt] }))
  const { handlers } = usePlayedFiles((next) => setDraft((now) => ({ ...now, attachments: next(now.attachments) })))
  const [auto, setAuto] = useState<AutoChoice>({ description: "Picks the cheapest one that can do it" })
  const [message, setMessage] = useState("")
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const needs = draft.attachments.some(isPicture) ? [picture] : []
  const chosen = demoModels.find((model) => model.id === choice.model)
  const fit = chosen && fitOf(chosen, needs)
  const problem = fit && fit.state !== "ready" ? `${fit.problems.join(". ")}. Choose another model${needs.length > 0 ? " or remove the picture" : ""}.` : undefined

  const send = ({ attachments }: PromptDraft<Attachment>) => {
    if (choice.model !== AUTO) {
      setMessage(`Sent to ${chosen?.name}. This demo gives no answers.`)
      return
    }
    const withPicture = attachments.some(isPicture)
    setMessage("")
    setAuto((now) => ({ ...now, choosing: true, used: undefined }))
    timer.current = setTimeout(() => {
      setAuto((now) => ({
        ...now,
        choosing: false,
        used: withPicture ? { model: "alder", thinking: "off", why: "the cheapest one that reads pictures." } : { model: "wren", why: "it is a short question." },
      }))
      setMessage("Auto has chosen. This demo gives no answers.")
    }, 1800)
  }

  return (
    <div className={cn("text-sm", className)}>
      <FileAttachments files={draft.attachments} {...handlers} rules={demoRules} className="rounded-2xl">
        <PromptBox<Attachment>
          draft={draft}
          onDraftChange={(next) => setDraft((now) => ({ ...next, attachments: keepProgress(next.attachments, now.attachments) }))}
          attachments={<AttachmentRow />}
          attachButton={<AttachButton />}
          blocked={describeWaiting(draft.attachments) ?? problem}
          answering={auto.choosing}
          answeringText="Choosing a model"
          canQueue={false}
          onSend={send}
          label="Your question"
          placeholder="Ask something"
          modelPicker={
            <ModelPicker
              models={demoModels}
              value={choice}
              onValueChange={setChoice}
              auto={auto}
              levels={demoLevels}
              needs={needs}
              onNeedsPlan={(model) => setMessage(`Your app would show the plans that include ${model.name}.`)}
              formatCost={euros}
              basis="Cost for 100 answers"
            />
          }
        />
      </FileAttachments>
      <p role="status" className="mt-3 min-h-5 px-1 text-[0.8125rem]/5 text-muted-foreground">
        {message}
        {!message && draft.attachments.length === 0 && (
          <button type="button" onClick={() => setDraft((now) => ({ ...now, attachments: [receipt] }))} className="rounded-sm underline underline-offset-3 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
            Add the receipt again
          </button>
        )}
      </p>
    </div>
  )
}
