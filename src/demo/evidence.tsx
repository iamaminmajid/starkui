import { useEffect, useState } from "react"

import { AgentSteps, type AgentStep } from "@/registry/default/components/agent-steps"
import { EvidenceMap } from "@/registry/default/components/evidence-map"
import type { Claim } from "@/registry/default/lib/claims"
import type { MapSource } from "@/registry/default/lib/evidence-map"
import { cn } from "@/lib/utils"

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const steps: (AgentStep & { status: "done" | "failed" })[] = [
  { id: "1", label: "Read the supplier’s offer", detail: "4 pages", seconds: 11, status: "done" },
  { id: "2", label: "Searched for tests of bamboo", detail: "5 pages read", seconds: 38, status: "done" },
  { id: "3", label: "Opened the food safety certificate", detail: "file is damaged", seconds: 7, status: "failed" },
  { id: "4", label: "Wrote the answer", seconds: 16, status: "done" },
]

const text = `Yes, bamboo lids look like the better choice.

A bamboo lid costs €3.10, a beech lid €4.60. [[offer]] Bamboo is harder than beech. [[lab]] [[database]] It swells 40% less when it gets wet. [[brochure]] [[magazine]] [[blog]] Our beech lids start to crack after about two years. [[returns]] [[workshop]]

With bamboo, returns for cracked lids would drop by a third. [[returns]] The lids are safe for food. [[certificate]] Customers won’t notice the difference.

The supplier can deliver 4,000 lids by the end of March. [[offer]] Our current oil doesn’t soak into bamboo, so we need a new one. [[workshop]]`

const sources: MapSource[] = [
  { id: "offer", title: "Supplier’s offer", meta: "12 Dec" },
  { id: "lab", title: "Lab test", meta: "2024" },
  { id: "database", title: "Wood database" },
  { id: "brochure", title: "Supplier’s brochure" },
  { id: "magazine", title: "Trade magazine", basedOn: "brochure" },
  { id: "blog", title: "Kitchen blog", basedOn: "magazine" },
  { id: "returns", title: "Returns", meta: "2024 to 2026" },
  { id: "workshop", title: "Workshop notes" },
  { id: "certificate", title: "Food certificate", checked: false },
]

/** Full texts, so every quote from the checker is looked up. */
const sourceTexts = {
  offer: "Bamboo lid, 32 cm: €3.10 each. For comparison, your beech lid: €4.60. We can deliver up to 2,500 lids by the end of March, the rest in May.",
  lab: "Brinell hardness, mean of 20 samples: bamboo 4.0, beech 3.4.",
  database: "Moso bamboo is harder than European beech along the grain.",
  brochure: "Our bamboo swells 40% less than beech when it gets wet.",
  magazine: "According to the manufacturer, bamboo swells 40% less than beech.",
  blog: "Did you know? It swells 40% less!",
  returns: "Cracked beech lids: median age at return 25 months. 118 of 340 returns were cracked lids.",
  workshop: "Beech lids crack after two years or so. Tried our oil on a bamboo sample: it stays on top and does not soak in.",
}

const claims: Claim[] = [
  { id: "better", text: "Yes, bamboo lids look like the better choice.", verdict: "no-claim" },
  { id: "price", text: "A bamboo lid costs €3.10, a beech lid €4.60.", verdict: "supported", evidence: [{ sourceId: "offer", quote: "Bamboo lid, 32 cm: €3.10 each. For comparison, your beech lid: €4.60." }] },
  {
    id: "hard",
    text: "Bamboo is harder than beech.",
    verdict: "supported",
    evidence: [
      { sourceId: "lab", quote: "bamboo 4.0, beech 3.4" },
      { sourceId: "database", quote: "Moso bamboo is harder than European beech" },
    ],
  },
  {
    id: "swell",
    text: "It swells 40% less when it gets wet.",
    verdict: "supported",
    evidence: [
      { sourceId: "brochure", quote: "swells 40% less than beech when it gets wet" },
      { sourceId: "magazine", quote: "According to the manufacturer, bamboo swells 40% less" },
      { sourceId: "blog", quote: "It swells 40% less!" },
    ],
  },
  {
    id: "crack",
    text: "Our beech lids start to crack after about two years.",
    verdict: "supported",
    evidence: [
      { sourceId: "returns", quote: "median age at return 25 months" },
      { sourceId: "workshop", quote: "Beech lids crack after two years or so." },
    ],
  },
  // The checker made this quote up. The map looks it up in the returns and doesn't find it.
  { id: "third", text: "With bamboo, returns for cracked lids would drop by a third.", verdict: "supported", evidence: [{ sourceId: "returns", quote: "a third fewer returns with bamboo" }] },
  { id: "food", text: "The lids are safe for food.", verdict: "supported", evidence: [{ sourceId: "certificate" }] },
  { id: "notice", text: "Customers won’t notice the difference.", verdict: "unchecked", note: "I found nothing about this. Nobody has asked customers yet." },
  {
    id: "deliver",
    text: "The supplier can deliver 4,000 lids by the end of March.",
    verdict: "contradicted",
    evidence: [{ sourceId: "offer", quote: "up to 2,500 lids by the end of March" }],
    correction: { from: "4,000", to: "2,500" },
  },
  { id: "oil", text: "Our current oil doesn’t soak into bamboo, so we need a new one.", verdict: "supported", evidence: [{ sourceId: "workshop", quote: "it stays on top and does not soak in" }] },
]

export type EvidenceDemoProps = {
  /** Skips the agent's work and shows the finished map right away. */
  instant?: boolean
  className?: string
}

export function EvidenceDemo({ instant = false, className }: EvidenceDemoProps) {
  const [shown, setShown] = useState<AgentStep[]>(instant ? steps : [])
  const [found, setFound] = useState(instant ? claims.length : -1)

  useEffect(() => {
    if (instant) return
    let stopped = false
    const play = async () => {
      for (let i = 0; i < steps.length; i++) {
        const step = steps[i]!
        setShown([...steps.slice(0, i), { ...step, status: "running" }])
        await wait(step.status === "failed" ? 1000 : 600)
        if (stopped) return
        setShown(steps.slice(0, i + 1))
      }
      for (let i = 0; i <= claims.length; i++) {
        setFound(i)
        await wait(i === 0 ? 900 : 520)
        if (stopped) return
      }
    }
    void play()
    return () => {
      stopped = true
    }
  }, [instant])

  return (
    <div className={cn("@container", className)}>
      <div className="mb-1.5 text-xs text-muted-foreground">Lea Brandt</div>
      <p className="mb-6.5 w-fit max-w-[88%] rounded-2xl rounded-bl-md bg-muted px-4 py-2.5 text-sm/5.5">Should we switch our lids from beech to bamboo?</p>
      <AgentSteps steps={shown} working={found < 0} className="mb-6" />
      {found >= 0 && (
        <EvidenceMap
          text={text}
          claims={claims.slice(0, found)}
          sources={sources}
          sourceTexts={sourceTexts}
          checking={found < claims.length}
          className="animate-agent-rise motion-reduce:animate-none"
        />
      )}
    </div>
  )
}
