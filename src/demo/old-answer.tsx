import { useEffect, useMemo, useState } from "react"

import { ApprovalBar, type ApprovalStatus } from "@/registry/default/components/approval-bar"
import { SourceList, SourcesProvider } from "@/registry/default/components/sources"
import { DatedAnswer, StaleSources, StaleSourcesProvider, type StaleSourceAction } from "@/registry/default/components/stale-sources"
import { reviewSources, type AcceptedSources, type DatedSource, type LatestLook } from "@/registry/default/lib/source-freshness"

// Made-up data. A quote the agent wrote on 22 December, opened again four days later.
const now = new Date("2026-12-26T10:12:00Z")
const readAt = "2026-12-22T09:41:00Z"

export const quoteRun = { id: "oslo-quote", title: "Ship 24 lamps to Oslo", detail: "Sales, 22 December" }

export type OldAnswerState = { sources: DatedSource[]; price: string; total: string; accepted: AcceptedSources }

export const startOldAnswer: OldAnswerState = {
  price: "€18.40",
  total: "€441.60",
  accepted: {},
  sources: [
    {
      id: "prices",
      title: "Nordfracht price list",
      passage: "Norway, parcels up to 15 kg: €18.40 each. Pickup is included from 10 parcels.",
      readAt,
      updatedAt: "2026-10-01",
      usedFor: [
        { text: "Each parcel costs €18.40.", wouldSay: "Each parcel costs €21.90." },
        { text: "For all 24 that is €441.60.", wouldSay: "For all 24 that is €525.60." },
      ],
    },
    {
      id: "customs",
      title: "Customs guide for Norway",
      passage: "Shipments worth less than NOK 5,000 don’t need an export declaration.",
      readAt,
      updatedAt: "2023-03-14",
      goodForDays: 365,
      usedFor: [{ text: "No export declaration is needed." }],
    },
    {
      id: "transit",
      title: "Nordfracht delivery times",
      passage: "Oslo and Bergen: 3 to 4 working days.",
      readAt,
      usedFor: [{ text: "Delivery takes 3 to 4 working days." }],
    },
    {
      id: "weights",
      title: "Product data, desk lamp",
      passage: "Packed weight: 12.3 kg.",
      readAt,
      updatedAt: "2026-11-03",
      usedFor: [{ text: "A packed lamp weighs 12.3 kg." }],
    },
  ],
}

/** What the second look finds, in the order it comes in. */
const looks: [string, LatestLook][] = [
  ["weights", { status: "changed", at: "2026-12-26T10:11:00Z", changedAt: "2026-12-23T15:20:00Z", passage: "Packed weight: 12.3 kg." }],
  ["customs", { status: "same", at: "2026-12-26T10:11:00Z" }],
  [
    "prices",
    {
      status: "changed",
      at: "2026-12-26T10:11:00Z",
      changedAt: "2026-12-24T07:00:00Z",
      changedBy: "Nordfracht",
      passage: "Norway, parcels up to 15 kg: €21.90 each. Pickup is included from 20 parcels.",
    },
  ],
  ["transit", { status: "failed", at: "2026-12-26T10:11:00Z", why: "The page did not load after 3 tries, so nobody knows if the times are still right." }],
]

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

type OldAnswerDemoProps = {
  state: OldAnswerState
  onStateChange: (change: (state: OldAnswerState) => OldAnswerState) => void
  outcome?: "done" | "rejected"
  onOutcome: (outcome: "done" | "rejected") => void
}

export function OldAnswerDemo({ state, onStateChange, outcome, onOutcome }: OldAnswerDemoProps) {
  const { sources, price, total, accepted } = state
  const [status, setStatus] = useState<ApprovalStatus>(outcome ?? "waiting")
  const [activeId, setActiveId] = useState<string | null>(null)
  const change = (id: string, next: Partial<DatedSource>) =>
    onStateChange((all) => ({ ...all, sources: all.sources.map((source) => (source.id === id ? { ...source, ...next } : source)) }))

  // Looks at one source after the other, like a real check would.
  const next = looks.find(([id]) => !sources.find((source) => source.id === id)?.latest)
  const nextId = next?.[0]
  useEffect(() => {
    if (!next) return
    const timer = setTimeout(() => change(next[0], { latest: next[1] }), 800)
    return () => clearTimeout(timer)
  }, [nextId])

  const resolve = async (source: DatedSource, action: StaleSourceAction) => {
    await wait(1800)
    const at = now.toISOString()
    if (action === "update")
      return onStateChange((all) => ({
        ...all,
        price: "€21.90",
        total: "€525.60",
        sources: all.sources.map((item) =>
          item.id !== source.id
            ? item
            : {
                ...item,
                passage: "Norway, parcels up to 15 kg: €21.90 each. Pickup is included from 20 parcels.",
                readAt: at,
                updatedAt: "2026-12-24T07:00:00Z",
                latest: { status: "same", at },
                usedFor: [{ text: "Each parcel costs €21.90." }, { text: "For all 24 that is €525.60." }],
              }
        ),
      }))
    if (action === "recheck") return change(source.id, { latest: { status: "same", at } })
    return "I looked in 6 places and found no newer guide. Ask someone who knows customs, or check it yourself."
  }

  const text = [
    `Shipping the 24 desk lamps to Oslo costs **${total}** with Nordfracht. [[prices]]`,
    `- A packed lamp weighs 12.3 kg. [[weights]]\n- Each parcel costs ${price}. For all 24 that is ${total}. [[prices]]\n- Delivery takes 3 to 4 working days. [[transit]]\n- No export declaration is needed. [[customs]]`,
  ].join("\n\n")
  const list = useMemo(() => sources.map(({ id, title, passage }) => ({ id, title, excerpt: passage })), [sources])
  const open = reviewSources(sources, accepted, now).open.length

  return (
    <SourcesProvider sources={list} activeId={activeId} onActiveIdChange={setActiveId}>
      <StaleSourcesProvider
        sources={sources}
        accepted={accepted}
        onAcceptedChange={(next) => onStateChange((all) => ({ ...all, accepted: next }))}
        onResolve={resolve}
        checking={next !== undefined}
        locked={status !== "waiting"}
        now={now}
      >
        <div className="min-h-0 flex-1 lg:grid lg:grid-cols-[minmax(0,1fr)_19.75rem]">
          <main className="flex min-h-0 flex-col">
            <div className="flex-1 overflow-auto px-4 pt-7 pb-5 md:px-6">
              <div className="mx-auto max-w-155">
                <div className="mb-1.5 text-xs text-muted-foreground">You, 22 December</div>
                <p className="mb-6.5 w-fit max-w-[88%] rounded-2xl rounded-bl-md bg-muted px-4 py-2.5 text-sm/5.5">
                  What does it cost to ship the 24 desk lamps to Oslo?
                </p>
                <DatedAnswer text={text} />
                <StaleSources className="mt-6" />
              </div>
            </div>
            <div className="px-2.5 pb-3 md:px-6 md:pb-5">
              <ApprovalBar
                title={`Send the quote for ${total}`}
                description="Goes to Fjell Interiør in Oslo."
                warning={next ? "The sources are still being checked." : open > 0 ? `${open} ${open === 1 ? "source needs" : "sources need"} you first.` : undefined}
                approveLabel="Send"
                shortcut
                disabled={open > 0}
                defaultStatus={outcome}
                onReject={() => onOutcome("rejected")}
                onApprove={() => wait(1200)}
                onStatusChange={(next) => {
                  setStatus(next)
                  if (next === "done") onOutcome("done")
                }}
                className="mx-auto max-w-161"
              />
            </div>
          </main>
          <aside aria-label="Sources" className="overflow-auto border-t px-3.5 py-5 lg:border-t-0 lg:border-l">
            <h2 className="mb-2.5 px-2.5 text-[0.8125rem] font-semibold">Sources</h2>
            <SourceList />
          </aside>
        </div>
      </StaleSourcesProvider>
    </SourcesProvider>
  )
}
