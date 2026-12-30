import { useState } from "react"
import { RotateCcw } from "lucide-react"

import type { Idea } from "@/registry/pro/option-space/option-space-lib"
import { OptionSpace } from "@/registry/pro/option-space/option-space"
import { judgeNames, makeName, nameDirections, spareCount, startDirections, startNames } from "./names"
import { judgePosters, makePoster, posterDirections, startPosterDirections, startPosters } from "./posters"

export const title = "Option Space"
export const summary = "The AI’s 40 ideas on a map whose directions you name. Point at an empty spot, and it makes the idea that is missing."
export const useWhen = "people use your naming, writing or design tool, and the AI’s ideas all feel the same."

const copy = (kept: Idea[]) => navigator.clipboard.writeText(kept.map((idea) => idea.text).join("\n"))
const focus = "focus-visible:outline-2 focus-visible:outline-ring"

export default function OptionSpaceDemo() {
  const [kind, setKind] = useState<"names" | "posters">("names")
  const [round, setRound] = useState(0)
  const shared = {
    className: "h-[calc(100dvh-3.5rem)]",
    title: "Night train",
    tools: (
      <div role="group" aria-label="What the ideas are" className="flex rounded-lg bg-foreground/6 p-0.5">
        {(["names", "posters"] as const).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={kind === option}
            onClick={() => setKind(option)}
            className={`h-6.5 rounded-md px-2.5 text-xs font-medium capitalize transition-colors ${focus} ${kind === option ? "bg-card shadow-xs" : "text-muted-foreground hover:text-foreground"}`}
          >
            {option}
          </button>
        ))}
      </div>
    ),
    about: (
      <>
        <p>
          {kind === "names"
            ? `No AI model is running. The names and most places were written by hand. New names come from a list of ${spareCount}. It knows the suggested directions and words close to them.`
            : "No AI model is running. Every poster is really drawn for the spot you pick, and placed by the numbers it was drawn from."}
        </p>
        <button type="button" onClick={() => setRound(round + 1)} className={`mt-2 flex h-7 items-center gap-1.5 rounded-md border px-2 font-medium text-foreground hover:bg-muted ${focus}`}>
          <RotateCcw aria-hidden className="size-3.5 stroke-[1.75]" /> Reset the demo
        </button>
      </>
    ),
  }
  return kind === "names" ? (
    <OptionSpace
      {...shared}
      key={`names${round}`}
      what={{ one: "name", many: "names" }}
      defaultIdeas={startNames}
      defaultDirections={startDirections}
      suggestions={[startDirections.across, ...nameDirections]}
      judge={judgeNames}
      make={makeName}
      onUse={copy}
      useLabel="Copy"
      unchecked="Nobody checked if any of these names are already taken."
    />
  ) : (
    <OptionSpace
      {...shared}
      key={`posters${round}`}
      what={{ one: "poster", many: "posters" }}
      defaultIdeas={startPosters}
      defaultDirections={startPosterDirections}
      suggestions={posterDirections}
      judge={judgePosters}
      make={makePoster}
      canAdd={false}
    />
  )
}
