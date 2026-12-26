// docs: overview | Away recap
import { useState } from "react"

import { AwayRecap } from "@/registry/default/components/away-recap"

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 60 * 60 * 1000)

export default function Example() {
  const [since, setSince] = useState(() => hoursAgo(15))
  const [until] = useState(() => new Date())

  return (
    <AwayRecap
      since={since}
      until={until}
      items={[
        {
          id: "r-81",
          title: "Email 212 people",
          agent: "Operations",
          outcome: "needs-you",
          at: hoursAgo(2),
          deadline: hoursAgo(-1),
          unchecked: ["The last day to change an address."],
        },
        { id: "r-74", title: "Compare carrier prices", agent: "Operations", outcome: "failed", at: hoursAgo(12), unchecked: [] },
        {
          id: "r-77",
          title: "Refund Tomas Lind",
          agent: "Support",
          outcome: "done",
          at: hoursAgo(5),
          result: "€42.00 went back to the original card.",
          unchecked: ["If he already got a new lamp."],
        },
        { id: "r-78", title: "Sort 64 emails", agent: "Support", outcome: "done", at: hoursAgo(4), unchecked: [] },
      ]}
      gaps={[{ from: hoursAgo(9), to: hoursAgo(8), reason: "The server was down." }]}
      onOpenItem={() => {}}
      // Store the time you get here, not the current time.
      onCaughtUp={setSince}
    />
  )
}
