// docs: answers
import { OptionSpace } from "@/registry/default/components/option-space"
import type { Directions, Idea } from "@/registry/default/lib/option-space/option-space-lib"
import type { Judge, Make } from "@/registry/default/lib/option-space/use-option-space"

const directions: Directions = { across: { from: "safe", to: "bold" }, up: { from: "short", to: "long" } }

const names: [string, number, number][] = [
  ["Corner Bakery", 0.08, 0.66],
  ["Daily Bread", 0.14, 0.5],
  ["The Flour Shop", 0.2, 0.74],
  ["Good Crust", 0.3, 0.44],
  ["Warm Loaf", 0.24, 0.36],
  ["Rise", 0.44, 0.1],
  ["Half Past Dough", 0.68, 0.8],
  ["Crumb", 0.52, 0.18],
  ["Oven Nine", 0.6, 0.38],
  ["Yeast of Eden", 0.9, 0.62],
]

const ideas: Idea[] = names.map(([text, across, up]) => ({
  id: text,
  text,
  by: "ai",
  places: [
    { ...directions.across, ai: { at: across, give: 0.08 } },
    { ...directions.up, ai: { at: up } },
  ],
}))

/** Your AI says where ideas sit. This one only knows how long a name is. */
const judge: Judge = async function* ({ direction, ideas }) {
  for (const { id, text } of ideas) yield direction.to === "long" ? { id, at: Math.min(1, text.length / 18) } : { id, at: null }
}

/** Your AI makes the idea that is missing at a spot. */
const make: Make = async function* ({ spot }) {
  yield { text: spot.up > 0.5 ? "Butter Makes It Better" : "Knead" }
}

export default function Example() {
  return (
    <OptionSpace
      title="Names for a bakery"
      what={{ one: "name", many: "names" }}
      defaultIdeas={ideas}
      defaultDirections={directions}
      judge={judge}
      make={make}
      unchecked="Nobody checked if any of these names are taken."
      className="h-160"
    />
  )
}
