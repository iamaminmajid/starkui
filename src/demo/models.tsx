import { useEffect, useRef, useState } from "react"
import { ArrowUp, ImagePlus, X } from "lucide-react"

import { ModelPicker, type AutoChoice } from "@/registry/default/components/model-picker"
import { AUTO, fitOf, type ModelChoice, type PickerModel, type RequestNeed, type ThinkingLevel } from "@/registry/default/lib/model-picker"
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

export function ModelsDemo({ className }: { className?: string }) {
  const [choice, setChoice] = useState<ModelChoice>({ model: "tern-code", thinking: "short" })
  const [attached, setAttached] = useState(true)
  const [text, setText] = useState("Why does the total on this receipt not match our booking?")
  const [auto, setAuto] = useState<AutoChoice>({ description: "Picks the cheapest one that can do it" })
  const [message, setMessage] = useState("")
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const needs = attached ? [picture] : []
  const chosen = demoModels.find((model) => model.id === choice.model)
  const blocked = chosen !== undefined && fitOf(chosen, needs).state !== "ready"

  const send = () => {
    if (choice.model !== AUTO) {
      setMessage(`Sent to ${chosen?.name}. This demo gives no answers.`)
      return
    }
    setMessage("")
    setAuto((now) => ({ ...now, choosing: true, used: undefined }))
    timer.current = setTimeout(() => {
      setAuto((now) => ({
        ...now,
        choosing: false,
        used: attached ? { model: "alder", thinking: "off", why: "the cheapest one that reads pictures." } : { model: "wren", why: "it is a short question." },
      }))
      setMessage("Auto has chosen. This demo gives no answers.")
    }, 1800)
  }

  return (
    <div className={cn("text-sm", className)}>
      <div className="rounded-2xl border bg-card p-3 text-card-foreground shadow-lift">
        {attached && (
          <div className="mb-2 inline-flex items-center gap-2 rounded-lg border py-1 pr-1 pl-2.5 text-[0.8125rem]">
            receipt-0412.jpg
            <button type="button" aria-label="Remove receipt-0412.jpg" onClick={() => setAttached(false)} className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
              <X aria-hidden className="size-3.5" />
            </button>
          </div>
        )}
        <textarea aria-label="Your question" rows={2} value={text} onChange={(event) => setText(event.target.value)} className="block w-full resize-none bg-transparent px-1 text-[0.9375rem]/6 outline-none max-sm:text-base" />
        <div className="mt-2 flex items-center gap-1">
          <button type="button" aria-label="Attach a picture" disabled={attached} onClick={() => setAttached(true)} className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40">
            <ImagePlus aria-hidden className="size-4" />
          </button>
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
          <button
            type="button"
            aria-label="Send"
            disabled={blocked || auto.choosing || !text.trim()}
            onClick={send}
            className="ml-auto grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-40"
          >
            <ArrowUp aria-hidden className="size-4" />
          </button>
        </div>
      </div>
      <p role="status" className="mt-3 min-h-5 px-1 text-[0.8125rem]/5 text-muted-foreground">
        {blocked && chosen ? <span className="text-attention">{fitOf(chosen, needs).problems.join(". ")}. Choose another model or remove the picture.</span> : message}
      </p>
    </div>
  )
}
