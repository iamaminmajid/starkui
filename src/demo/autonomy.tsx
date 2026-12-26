import { useState } from "react"

import { AutonomySetting } from "@/registry/default/components/autonomy-setting"
import type { PermissionRules } from "@/registry/default/lib/agent-permissions"
import { rulesFor, type AutonomyLevel, type PastAction } from "@/registry/default/lib/autonomy"
import { groups } from "@/demo/permissions"

const kinds = groups.flatMap((group) => group.actions)

const levels: AutonomyLevel[] = [
  { id: "reads", label: "Only reads", description: "It looks things up and suggests. People do the rest.", rules: { read: { mode: "allow" } } },
  {
    id: "asks",
    label: "Asks first",
    description: "It prepares everything, and you say yes or no each time.",
    rules: { read: { mode: "allow" }, reply: { mode: "ask" }, refund: { mode: "ask" }, discount: { mode: "ask" }, plan: { mode: "ask" }, "bulk-email": { mode: "ask" } },
  },
  {
    id: "routine",
    label: "Routine alone",
    description: "It answers customers and gives small refunds. You see the rest first.",
    rules: { read: { mode: "allow" }, reply: { mode: "allow" }, refund: { mode: "allow", limit: 50 }, discount: { mode: "allow", limit: 10 }, plan: { mode: "ask" }, "bulk-email": { mode: "allow", limit: 50 } },
  },
  {
    id: "most",
    label: "Most things alone",
    description: "It only asks about large amounts.",
    rules: { read: { mode: "allow" }, reply: { mode: "allow" }, refund: { mode: "allow", limit: 250 }, discount: { mode: "allow", limit: 25 }, plan: { mode: "allow" }, "bulk-email": { mode: "allow", limit: 100 } },
  },
  {
    id: "all",
    label: "Everything alone",
    description: "It never asks. You find out afterwards.",
    rules: { read: { mode: "allow" }, reply: { mode: "allow" }, refund: { mode: "allow" }, discount: { mode: "allow" }, plan: { mode: "allow" }, "bulk-email": { mode: "allow" } },
  },
]

/** The same as the rules the Permissions page starts with, apart from the ones set by hand. */
export const startAutonomy = "routine"
export const startExceptions: PermissionRules = { discount: { mode: "never" }, delete: { mode: "never" } }

/** The rules set by hand: the ones there were, and every one that changes now. */
export function addExceptions(exceptions: PermissionRules, saved: PermissionRules, next: PermissionRules): PermissionRules {
  const changed = Object.entries(next).filter(([id, rule]) => rule.mode !== saved[id]?.mode || rule.limit !== saved[id]?.limit)
  return { ...exceptions, ...Object.fromEntries(changed) }
}

const days = ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20"]

type Row = [time: string, kind: string | undefined, title: string, amount?: number, refused?: string]

const week: Row[][] = [
  [
    ["08:52", "reply", "Tell Ingrid Moe where her parcel is"],
    ["09:10", "refund", "Refund Emil Berg €24", 24],
    ["09:41", "reply", "Answer Noah Frei about sizes"],
    ["10:15", "discount", "Give Lotte Wolf 10% off", 10],
    ["11:30", "refund", "Refund Studio Mint €180", 180, "the order had already been refunded"],
    ["13:05", "reply", "Send Timo Haas the return label"],
    ["15:48", "plan", "Move Atelier Nord to 12 seats"],
    ["16:20", "reply", "Answer Signe Ek about delivery"],
  ],
  [
    ["09:02", "reply", "Answer Omar Said about an invoice"],
    ["09:35", "refund", "Refund Vera Lind €39", 39],
    ["10:50", "bulk-email", "Email 64 people about a late delivery", 64],
    ["11:12", "reply", "Tell Max Roth his order is packed"],
    ["14:30", "refund", "Refund Kaffe Ost, amount not recorded"],
    ["15:10", "reply", "Promise Yara Stein delivery by Friday", undefined, "we could not promise that"],
    ["16:44", "discount", "Give Bureau Lang 20% off", 20],
  ],
  [
    ["08:40", "reply", "Answer Finn Ahlers about washing"],
    ["09:22", "refund", "Refund Mara Voss €48", 48, "she wanted an exchange"],
    ["10:05", "reply", "Tell Ella Lorenz what is in stock"],
    ["11:55", "delete", "Delete the account of Paul Meier"],
    ["12:40", "refund", "Refund Hotel Aurora €640", 640],
    ["14:18", "reply", "Answer Sami Korhonen about payment"],
    ["15:02", "plan", "Switch Verlag Sued to yearly billing"],
    ["15:33", "refund", "Refund Nils Aas €15", 15],
    ["17:05", "reply", "Send Aya Mori a new invoice"],
  ],
  [
    ["09:15", "reply", "Answer Clara Zeller about a voucher"],
    ["10:25", "refund", "Refund Theo Blum €31", 31],
    ["11:08", undefined, "Ran “customer_update” for Gesa Olsen"],
    ["13:20", "discount", "Give Praxis Kolb 30% off", 30],
    ["14:02", "reply", "Tell Leo Marti the parcel is lost"],
    ["15:45", "bulk-email", "Email 1,900 people about new prices", 1900, "the prices were not final"],
  ],
  [
    ["08:58", "reply", "Answer Hanna Voll about an exchange"],
    ["09:47", "refund", "Refund Ivo Kern €22", 22],
    ["10:31", "reply", "Answer Ben Adler about opening hours"],
    ["11:20", "refund", "Refund Galerie Rot €210", 210],
    ["13:50", "plan", "Cancel the plan of Werkhof", undefined, "they had only asked about it"],
    ["14:40", "reply", "Send Mila Stern the tracking link"],
    ["16:05", "discount", "Give Otto Beck 5% off", 5],
    ["16:50", "reply", "Answer Rosa Lange about gift wrap"],
  ],
  [
    ["10:12", "reply", "Answer Karl Ness about a refund"],
    ["11:40", "refund", "Refund Joana Prado €27", 27],
    ["14:25", "reply", "Tell Edda Krog the shop is closed"],
  ],
  [
    ["12:30", "reply", "Answer Pia Winter about a wrong size"],
    ["17:15", "refund", "Refund Tom Ritter €44", 44],
  ],
]

const actions: PastAction[] = week.flatMap((rows, day) =>
  rows.map(([time, kind, title, amount, refused], index) => {
    const asked = kind === "plan" || kind === "bulk-email" || (kind === "refund" && (amount === undefined || amount > 50))
    return {
      id: `${day}-${index}`,
      title,
      kind,
      amount,
      day: days[day]!,
      time,
      // Only what it asked for has a decision. The rest it did alone, and some of that was undone.
      person: refused ? { verdict: asked ? "rejected" : "undone", by: "Lea", note: refused } : asked ? { verdict: "approved", by: "Lea" } : undefined,
    }
  })
)

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

type AutonomyDemoProps = {
  saved: string
  exceptions: PermissionRules
  /** The level, and the rules it leads to. */
  onSaved: (level: string, rules: PermissionRules) => void
  className?: string
}

export function AutonomyDemo({ saved, exceptions, onSaved, className }: AutonomyDemoProps) {
  // Opens on the next level up, so there is something to see.
  const [level, setLevel] = useState(saved === "routine" ? "most" : saved)

  return (
    <AutonomySetting
      levels={levels}
      value={level}
      onValueChange={setLevel}
      saved={saved}
      onSave={async (id) => {
        await wait(700)
        onSaved(id, rulesFor(levels.find((entry) => entry.id === id)!, exceptions))
      }}
      kinds={kinds}
      exceptions={exceptions}
      actions={actions}
      days={days}
      className={className}
    />
  )
}
