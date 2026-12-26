// docs: answers | Stale sources
import { useState } from "react"

import { SourcesProvider } from "@/registry/default/components/sources"
import { DatedAnswer, StaleSources, StaleSourcesProvider } from "@/registry/default/components/stale-sources"
import type { AcceptedSources, DatedSource } from "@/registry/default/lib/source-freshness"

const day = 24 * 60 * 60 * 1000
const daysAgo = (days: number) => new Date(Date.now() - days * day)

const start: DatedSource = {
  id: "prices",
  title: "Price list",
  passage: "Up to 15 kg: €18.40 each.",
  readAt: daysAgo(4),
  latest: { status: "changed", at: daysAgo(0), changedAt: daysAgo(2), passage: "Up to 15 kg: €21.90 each." },
  usedFor: [{ text: "Each parcel costs €18.40.", wouldSay: "Each parcel costs €21.90." }],
}

export default function Example() {
  const [source, setSource] = useState(start)
  const [accepted, setAccepted] = useState<AcceptedSources>({})

  return (
    <SourcesProvider sources={[{ id: source.id, title: source.title, excerpt: source.passage }]}>
      <StaleSourcesProvider
        sources={[source]}
        accepted={accepted}
        onAcceptedChange={setAccepted}
        onResolve={async () => {
          // Change the sources and the answer before this resolves.
          setSource({
            ...source,
            passage: "Up to 15 kg: €21.90 each.",
            readAt: new Date(),
            latest: { status: "same", at: new Date() },
            usedFor: [{ text: "Each parcel costs €21.90." }],
          })
        }}
      >
        <DatedAnswer text={`${source.usedFor[0]!.text} [[prices]]`} />
        <StaleSources className="mt-5" />
      </StaleSourcesProvider>
    </SourcesProvider>
  )
}
