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
const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"

export default function OptionSpaceDemo() {
  const [kind, setKind] = useState<"names" | "posters">("names")
  const [round, setRound] = useState(0)
  return (
    <div className="mx-auto w-full max-w-[88rem] px-4 py-5 sm:px-6 sm:py-7">
      <div role="group" aria-label="What the ideas are" className="mb-5 flex w-fit gap-1 rounded-xl bg-foreground/6 p-1">
        {(["names", "posters"] as const).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={kind === option}
            onClick={() => setKind(option)}
            className={`h-8 rounded-lg px-3 text-sm font-medium capitalize transition-colors ${focus} ${kind === option ? "bg-card shadow-xs" : "text-muted-foreground hover:text-foreground"}`}
          >
            {option}
          </button>
        ))}
      </div>
      {kind === "names" ? (
        <OptionSpace
          key={`names${round}`}
          title="A name for a night train"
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
          key={`posters${round}`}
          title="A poster for a night train"
          what={{ one: "poster", many: "posters" }}
          defaultIdeas={startPosters}
          defaultDirections={startPosterDirections}
          suggestions={posterDirections}
          judge={judgePosters}
          make={makePoster}
          canAdd={false}
        />
      )}
      <footer className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs/5 text-muted-foreground">
        <p className="mr-auto max-w-prose">
          {kind === "names"
            ? `No AI model is running. The names and most of their places were written by hand, and new names come from a list of ${spareCount}. It knows the suggested directions and words close to them.`
            : "No AI model is running. Every poster is really drawn for the spot you pick, and placed by the numbers it was drawn from."}
        </p>
        <button type="button" onClick={() => setRound(round + 1)} className={`flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-colors hover:bg-foreground/6 hover:text-foreground ${focus}`}>
          <RotateCcw aria-hidden className="size-4 stroke-[1.75]" /> Reset the demo
        </button>
      </footer>
    </div>
  )
}
