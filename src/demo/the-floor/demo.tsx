import { useEffect, useState } from "react"

import { TheFloor } from "@/registry/default/components/the-floor"
import { decideAll, restart, rooms, sendAgain, startOffice, step } from "@/demo/the-floor/day"

/** Work goes faster than in real life here, so there is something to see. */
const PACE = 0.5

export default function FloorDemo() {
  const [office, setOffice] = useState(startOffice)
  useEffect(() => {
    const timer = setInterval(() => setOffice((now) => step(now, new Date(now.now.getTime() + 1000), PACE)), 1000)
    return () => clearInterval(timer)
  }, [])

  return (
    <TheFloor
      className="h-[calc(100dvh-4.375rem)] max-md:h-[calc(100dvh-5rem)]"
      title="Bike claims"
      about="Made-up claims, people and times. The buttons change the made-up office, nothing else."
      rooms={rooms}
      agents={office.agents}
      work={office.work}
      now={office.now}
      action={(jam) => {
        if (jam.type === "needs-you") return { label: "Approve all", onClick: () => setOffice(decideAll) }
        if (jam.down.length > 0) return { label: "Restart agent", onClick: () => setOffice((now) => restart(now, jam.room.id)) }
        if (jam.type === "lost") return { label: "Send again", onClick: () => setOffice((now) => sendAgain(now, jam.places.map((place) => place.work.id))) }
      }}
    />
  )
}
