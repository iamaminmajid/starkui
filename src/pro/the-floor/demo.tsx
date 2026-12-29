import { useEffect, useState } from "react"

import { TheFloor } from "@/registry/pro/the-floor/the-floor"
import { decideAll, restart, rooms, sendAgain, startOffice, step } from "@/pro/the-floor/day"

export const title = "The Floor"
export const summary = "A paper building where agents carry work between rooms, and piles grow where it is stuck."
export const useWhen = "many agents share the work, such as claims or orders, and a manager has to see where it piles up and since when."

/** Work goes faster than in real life here, so there is something to see. */
const PACE = 0.5

export default function FloorDemo() {
  const [office, setOffice] = useState(startOffice)
  useEffect(() => {
    const timer = setInterval(() => setOffice((now) => step(now, new Date(now.now.getTime() + 1000), PACE)), 1000)
    return () => clearInterval(timer)
  }, [])

  return (
    <div className="mx-auto w-full max-w-7xl p-3 sm:p-6">
      <TheFloor
        title="Bike claims"
        rooms={rooms}
        agents={office.agents}
        work={office.work}
        now={office.now}
        action={(jam) => {
          if (jam.type === "needs-you") return { label: "Approve all", onClick: () => setOffice(decideAll) }
          if (jam.down.length > 0) return { label: "Renew key and restart", onClick: () => setOffice((now) => restart(now, jam.room.id)) }
          if (jam.type === "lost") return { label: "Send again", onClick: () => setOffice((now) => sendAgain(now, jam.places.map((place) => place.work.id))) }
        }}
      />
      <p className="mt-3 px-1 text-xs text-muted-foreground">Made-up claims, people and times. The buttons change the made-up office, nothing else.</p>
    </div>
  )
}
