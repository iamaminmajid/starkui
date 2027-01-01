// docs: working
import { useState } from "react"

import { BrowserControlRoom } from "@/registry/default/components/browser-control-room"
import type { RoomBrowser } from "@/registry/default/lib/browser-control-room/room"

const me = { id: "mia", name: "Mia" }
const size = { width: 960, height: 600, seenAt: Date.now() }

const start: RoomBrowser[] = [
  {
    ...size,
    id: "permit",
    job: "Renew the parking permit",
    agent: "Errands agent",
    address: "city.example/permits",
    status: "asking",
    holder: { kind: "agent" },
    ask: { title: "Type the code from your phone", why: "The city sends it only to you.", since: Date.now() - 40_000 },
  },
  { ...size, id: "paper", job: "Order printer paper", agent: "Office agent", address: "paper.example/cart", status: "working", holder: { kind: "agent" }, doing: "Comparing two sizes" },
  {
    ...size,
    id: "train",
    job: "Book a seat to Ghent",
    agent: "Travel agent",
    address: "rail.example/done",
    status: "done",
    holder: { kind: "agent" },
    claims: [{ id: "seat", text: "Booked seat 42 at a window" }],
  },
]

export default function Example() {
  const [browsers, setBrowsers] = useState(start)
  const change = (id: string, next: Partial<RoomBrowser>) => setBrowsers((all) => all.map((browser) => (browser.id === id ? { ...browser, ...next } : browser)))

  return (
    <BrowserControlRoom
      title="Errands"
      browsers={browsers}
      me={me}
      // Show the live page here, such as with <RemoteScreen>. This is only a drawing of one.
      renderScreen={(browser, { driving, report }) => (
        <div className="flex size-full flex-col gap-6 bg-white p-14 text-black">
          <p className="text-4xl font-semibold">{browser.job}</p>
          <p className="text-2xl">{browser.address}</p>
          <button type="button" disabled={!driving} onClick={() => report({ kind: "click", target: "Continue" })} className="mt-auto w-fit rounded-xl bg-black px-8 py-4 text-2xl text-white">
            Continue
          </button>
        </div>
      )}
      // Stop the agent first, then change who is in control.
      onTake={async (id) => change(id, { holder: { kind: "person", ...me, since: Date.now() } })}
      onHandBack={(id) => change(id, { holder: { kind: "agent" }, status: "working", ask: undefined, doing: "Reading the page again" })}
      onCheck={(id, claimId) =>
        setBrowsers((all) =>
          all.map((browser) => (browser.id === id ? { ...browser, claims: browser.claims?.map((claim) => (claim.id === claimId ? { ...claim, checkedBy: me.name } : claim)) } : browser))
        )
      }
      staleAfter={Infinity}
      className="h-160"
    />
  )
}
