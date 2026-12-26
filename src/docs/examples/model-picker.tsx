// docs: answers | Model picker
import { useState } from "react"

import { ModelPicker } from "@/registry/default/components/model-picker"
import type { ModelChoice, PickerModel } from "@/registry/default/lib/model-picker"

const models: PickerModel[] = [
  { id: "wren", name: "Wren", goodFor: "Quick questions and short replies", time: 0.9, cost: 0.1, can: { picture: false } },
  {
    id: "alder",
    name: "Alder",
    goodFor: "Everyday work, a bit of everything",
    thinking: { off: { time: 2.6, cost: 0.7 }, short: { time: 8, cost: 1.6 }, long: { time: 21, cost: 3.4 } },
    can: { picture: true },
  },
  {
    id: "alder-max",
    name: "Alder Max",
    goodFor: "Hard problems with many steps",
    thinking: { short: { time: 14, cost: 4.2 }, long: { time: 38, cost: { value: 9, estimated: true } } },
    can: { picture: true },
  },
  { id: "dunlin", name: "Dunlin", goodFor: "Runs on your own computer", time: 12, cost: 0 },
]

const levels = [
  { id: "off", label: "Off", description: "Answers at once." },
  { id: "short", label: "Short", description: "Makes a quick plan first." },
  { id: "long", label: "Long", description: "Works through it before answering." },
]

export default function Example() {
  const [choice, setChoice] = useState<ModelChoice>({ model: "alder", thinking: "short" })

  return (
    <ModelPicker
      models={models}
      value={choice}
      onValueChange={setChoice}
      auto={{ description: "Picks the cheapest one that can do it", used: { model: "wren", why: "it was a short question." } }}
      levels={levels}
      needs={[{ id: "picture", label: "read the attached picture" }]}
      formatCost={(cost) => `€${cost.toFixed(2)}`}
      basis="Cost for 100 answers"
    />
  )
}
