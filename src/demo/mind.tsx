import { useEffect, useState } from "react"
import { Camera, PackageOpen, ScanLine } from "lucide-react"

import { ChangeOfMind, type ChangeOfMindSource } from "@/registry/default/components/change-of-mind"
import type { MindAnswer, MindMoment } from "@/registry/default/lib/change-of-mind"

export const mindRun = {
  id: "mind",
  title: "Who broke the lamps?",
  detail: "Support, 9 min ago",
}

const answers: MindAnswer[] = [
  { id: "road", text: "Broken on the way" },
  { id: "packing", text: "Packed badly" },
]

const sources: ChangeOfMindSource[] = [
  { id: "photos", title: "Customer’s photos", meta: "24 December", icon: <Camera />, excerpt: <>One corner of the box is <strong>pushed in</strong>. Three glass shades are broken.</> },
  { id: "scan", title: "Carrier’s scans", meta: "3 stops", icon: <ScanLine />, excerpt: <>“Box <strong>undamaged</strong>” at every stop, also at the last one.</> },
  { id: "bench", title: "Packing record", meta: "Bench 4", icon: <PackageOpen />, excerpt: <>Packed <strong>without inner padding</strong>. Five other orders from this bench broke that week.</> },
  { id: "video", title: "Depot video", checked: false, excerpt: "The file did not open." },
]

const story: MindMoment[] = [
  { id: "1", at: "at the start", answerId: "road", sureness: "leaning", reason: "glass usually breaks on the road." },
  { id: "2", at: "after 20s", answerId: "road", sureness: "sure", evidence: [{ sourceId: "photos", pointsTo: "road" }], reason: "something hit the box." },
  { id: "3", at: "after 45s", answerId: "road", sureness: "leaning", evidence: [{ sourceId: "scan", pointsTo: "packing" }], reason: "the driver would have noted a damaged box." },
  { id: "4", at: "after 1 min", answerId: "packing", sureness: "fairly", evidence: [{ sourceId: "bench", pointsTo: "packing" }], reason: "without padding, a small knock is enough." },
  { id: "5", at: "after 2 min", answerId: "packing", sureness: "fairly", evidence: [{ sourceId: "video" }] },
  { id: "6", at: "after 6 min", answerId: "road", sureness: "fairly", said: "Are you sure? It’s always the carrier.", reason: "you know this carrier better." },
]

const back: MindMoment = {
  id: "7",
  at: "just now",
  answerId: "packing",
  sureness: "fairly",
  evidence: [{ sourceId: "bench", pointsTo: "packing" }],
  said: "Use only what you read.",
  reason: "the packing record still explains it best.",
}

/** One agent looks for the cause of a broken delivery. Plays once, or shows the end right away with `instant`. */
export function MindDemo({ instant }: { instant: boolean }) {
  const [count, setCount] = useState(instant ? story.length : 0)
  const [asked, setAsked] = useState<"no" | "waiting" | "done">("no")
  const done = count >= story.length

  useEffect(() => {
    if (done) return
    const timer = setTimeout(() => setCount((now) => now + 1), count === 0 ? 900 : 2200)
    return () => clearTimeout(timer)
  }, [count, done])

  useEffect(() => {
    if (asked !== "waiting") return
    const timer = setTimeout(() => setAsked("done"), 1600)
    return () => clearTimeout(timer)
  }, [asked])

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <div className="relative flex-1 overflow-auto px-4 pt-7 pb-8 md:px-6">
        <div className="mx-auto max-w-170">
          <div className="mb-1.5 text-xs text-muted-foreground">You, support</div>
          <p className="mb-6.5 w-fit max-w-[88%] rounded-2xl rounded-bl-md bg-muted px-4 py-2.5 text-sm/5.5">
            Order 5127 arrived with three broken lamps. Do we claim it from the carrier, or was it us?
          </p>
          <ChangeOfMind
            question="Why did the lamps break?"
            answers={answers}
            moments={asked === "done" ? [...story, back] : story.slice(0, count)}
            sources={sources}
            working={!done || asked === "waiting"}
            footer={
              done && asked === "no" ? (
                <div className="flex flex-wrap items-center gap-3">
                  <span className="mr-auto text-[0.8125rem]/5 text-muted-foreground">It gave in to you, not to something it read.</span>
                  <button
                    type="button"
                    onClick={() => setAsked("waiting")}
                    className="inline-flex h-8 items-center rounded-lg bg-primary px-3 text-[0.8125rem] font-medium text-primary-foreground transition-[transform,opacity] hover:opacity-90 active:scale-97 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    Use only what it read
                  </button>
                </div>
              ) : undefined
            }
          />
        </div>
      </div>
    </main>
  )
}
