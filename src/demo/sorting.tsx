import { useEffect, useState } from "react"

import { RequestSorting } from "@/registry/default/components/request-sorting"
import { HELD, moveRequests, placeOf, SORTER, YOU, type SortingRequest } from "@/registry/default/lib/request-sorting"
import { earlier, incoming, teams, type Script } from "@/demo/sorting-requests"

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000)

const start = (): SortingRequest[] =>
  earlier.map(({ to, reason, between, done, bounce: _, ...request }, index) => {
    const at = minutesAgo((earlier.length - index) * 3)
    return { ...request, receivedAt: at, moves: [{ to, by: SORTER, at, reason, between }], ...(done && { doneAt: at }) }
  })

/** What happens, and after how many milliseconds. Swap this for events from your own agents. */
function plan(change: (update: (all: SortingRequest[]) => SortingRequest[]) => void): [number, () => void][] {
  const edit = (id: string, next: (request: SortingRequest) => SortingRequest) => () =>
    change((all) => all.map((request) => (request.id === id ? next(request) : request)))
  const sorted = ({ id, to, reason, between }: Script) =>
    // A person may have sorted it already.
    edit(id, (request) => (request.moves.length ? request : { ...request, moves: [{ to, by: SORTER, at: new Date(), reason, between }] }))
  const step = 4200

  return [
    ...incoming.flatMap((script, index): [number, () => void][] => {
      const reads = 900 + index * step
      const { id, from, channel, text, words, kind, unchecked, bounce } = script
      return [
        // Three are there at the start, so there is always something to read next.
        [Math.max(0, reads - step * 2.4), () => change((all) => [...all, { id, from, channel, text, receivedAt: new Date(), moves: [] }])],
        [reads, edit(id, (request) => ({ ...request, readingAt: new Date() }))],
        [reads + 1900, edit(id, (request) => ({ ...request, words, kind, unchecked }))],
        [reads + 3100, sorted(script)],
        ...(bounce
          ? [[reads + 8200, () => change((all) => (placeOf(all.find((request) => request.id === id)!) === bounce.by ? moveRequests(all, [id], { ...bounce, at: new Date() }) : all))] as [number, () => void]]
          : []),
      ]
    }),
    // Each team finishes what has waited longest. The double charges stay, so there is something to find.
    ...Array.from({ length: 11 }, (_, index): [number, () => void] => [
      6500 + index * 5300,
      () =>
        change((all) => {
          const team = teams[[0, 3, 1, 2, 0, 4][index % 6]!]!.id
          const next = all.find((request) => placeOf(request) === team && !request.doneAt && request.kind !== "Charged twice")
          return next ? all.map((request) => (request === next ? { ...request, doneAt: new Date() } : request)) : all
        }),
    ]),
  ]
}

/** An agent sorts the mail, chats and tickets of a made-up furniture shop. Plays once, then waits for the person. */
export function SortingDemo({ className }: { className?: string }) {
  const [requests, setRequests] = useState(start)

  useEffect(() => {
    setRequests(start())
    const timers = plan(setRequests).map(([after, run]) => setTimeout(run, after))
    return () => timers.forEach(clearTimeout)
  }, [])

  return (
    <RequestSorting
      title="Customer requests"
      teams={teams}
      requests={requests}
      onMove={(ids, to) =>
        setRequests((all) => moveRequests(all, ids, { to, by: YOU, at: new Date(), ...(to === HELD && { reason: "Not decided yet." }) }))
      }
      className={className}
    />
  )
}
