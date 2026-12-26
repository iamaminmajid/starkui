import { AwayRecap } from "@/registry/default/components/away-recap"
import type { RecapItem } from "@/registry/default/lib/away-recap"
import { whyUnchecked } from "@/registry/default/lib/run-history"
import { ago, recent } from "@/demo/history"
import { demoRequests } from "@/demo/inbox"

// Made from the same data as the approvals and the run history, so all three always agree.
const openedAt = Date.now()
const minutesAgo = (minutes: number) => new Date(openedAt - minutes * 60_000)

/** How long each request has been waiting, in minutes. */
const waiting: Record<string, { minutes: number; about?: string }> = {
  hold: { minutes: 95, about: "Tom Reyes moved last week, and the parcel has his old address." },
  email: { minutes: 26, about: "It is about the closed Hamburg depot." },
  address: { minutes: 50, about: "Lena Fischer is away on the 29th and asked for one day later." },
  note: { minutes: 40, about: "Ana Duarte asked for the parcel to be left with a neighbor." },
  reminders: { minutes: 70, about: "Norde Studio paid today. The bank needs a few days to show it." },
  refund: { minutes: 4, about: "For Mira Osei." },
  seats: { minutes: 60, about: "For Halden Logistics." },
  invoice: { minutes: 130, about: "The billing contact of Halden Logistics asked for it this morning." },
  tags: { minutes: 3 * 24 * 60 },
}

const requests = demoRequests.map(({ id, runId, title, detail, reason, unchecked, due }) => ({
  id,
  runId,
  item: {
    id: `request-${id}`,
    title,
    agent: detail?.split(",")[0],
    outcome: "needs-you",
    at: waiting[id] && minutesAgo(waiting[id].minutes),
    result: waiting[id]?.about ?? reason,
    unchecked,
    deadline: due === undefined ? undefined : minutesAgo(-due),
  } satisfies RecapItem,
}))

const finished = recent.flatMap((run): RecapItem[] => {
  const { id, title, agent, outcome, result, startedAt, seconds = 0 } = run
  // A person ended these, so they are no news.
  if (outcome === "rejected" || outcome === "stopped") return []
  return [
    {
      id: `run-${id}`,
      title,
      agent,
      outcome,
      result,
      at: new Date(new Date(startedAt).getTime() + seconds * 1000),
      // The recap already says it when nobody knows if something worked.
      unchecked: whyUnchecked(run).slice(outcome === "unconfirmed" ? 1 : 0),
    },
  ]
})

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export type RecapDemoProps = {
  /** What was already handled, here or on another screen. */
  outcomes: Record<string, unknown>
  onOpenRun: (id: string) => void
  onOpenApprovals: () => void
  onOpenHistory: () => void
  onOpenBoard: () => void
  className?: string
}

export function RecapDemo({ outcomes, onOpenRun, onOpenApprovals, onOpenHistory, onOpenBoard, className }: RecapDemoProps) {
  const open = requests.filter(({ id }) => !outcomes[id])
  return (
    <AwayRecap
      items={[...open.map(({ item }) => item), ...finished]}
      since={ago(2, "07:30")}
      until={minutesAgo(0)}
      gaps={[{ from: ago(1, "19:14"), to: ago(1, "22:40"), reason: "The server was down." }]}
      working={3}
      onOpenItem={(item) => {
        const request = open.find((entry) => entry.item.id === item.id)
        if (!request) onOpenHistory()
        else if (request.runId) onOpenRun(request.runId)
        else onOpenApprovals()
      }}
      onOpenNeedsYou={onOpenApprovals}
      onOpenHistory={onOpenHistory}
      onOpenWorking={onOpenBoard}
      onCaughtUp={() => wait(600)}
      className={className}
    />
  )
}
