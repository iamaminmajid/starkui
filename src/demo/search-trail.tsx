import { useEffect, useRef, useState } from "react"

import { SearchTrail } from "@/registry/default/components/search-trail"
import type { TrailStep } from "@/registry/default/lib/search-trail"

type State = { steps: TrailStep[]; answer?: string }
type Change = (state: State) => State

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const add =
  (...steps: TrailStep[]): Change =>
  (state) => ({ ...state, steps: [...state.steps, ...steps] })
const change =
  (id: string, next: Partial<TrailStep>): Change =>
  (state) => ({ ...state, steps: state.steps.map((step) => (step.id === id ? { ...step, ...next } : step)) })
const answer =
  (text: string): Change =>
  (state) => ({ ...state, answer: text })

const search = (id: string, label: string, place: string): TrailStep => ({ id, label, place, kind: "search", state: "working" })
const page = (id: string, from: string, label: string, place: string, more: Partial<TrailStep> = {}): TrailStep => ({
  id,
  from,
  label,
  place,
  kind: "page",
  state: "working",
  ...more,
})
const results = (seen: number, of: number) => ({ seen, of, unit: "results" })
const pages = (seen: number, of: number) => ({ seen, of })

const firstAnswer = "Druckerei Amsel in Kassel. 5,000 folded leaflets on grass paper cost €640 and are ready after 12 working days."

/** What the agent does, in order. Swap this for the calls your own agent makes. */
const events: Change[] = [
  add(search("web", "grass paper leaflet printing", "Web")),
  (state) => add(page("amsel", "web", "Amsel, grass paper", "amsel.example"))(change("web", { state: "done", read: results(10, 214) })(state)),
  (state) =>
    add(page("prices", "amsel", "Price list 2026", "amsel.example"))(
      change("amsel", { state: "done", read: "all", found: "Prints on grass paper from 1,000 copies", used: true })(state)
    ),
  (state) =>
    add(page("terms", "amsel", "Terms of delivery", "amsel.example", { read: pages(0, 19) }))(
      change("prices", { state: "done", read: "all", found: "5,000 copies, folded: €640", used: true })(state)
    ),
  change("terms", { read: pages(2, 19) }),
  (state) =>
    add(page("nordlicht", "web", "Nordlicht Print", "nordlicht.example"))(
      change("terms", { state: "done", found: "Usually ready after 12 working days", used: true, why: "It stopped at the first number of days it found." })(state)
    ),
  (state) =>
    add(
      page("partners", "nordlicht", "Paper mill’s list of printers", "graspapier.example", { state: "unopened", why: "Nordlicht links to it. The agent already had a printer by then." }),
      page("gruenblatt", "web", "Grünblatt Druck", "gruenblatt.example")
    )(change("nordlicht", { state: "done", read: "all", found: "Starts at 20,000 copies" })(state)),
  (state) =>
    add(page("blog", "web", "What grass paper feels like", "papierblog.example", { read: pages(1, 6) }))(
      change("gruenblatt", { state: "failed", problem: "No reply after 30 seconds." })(state)
    ),
  (state) => add(search("suppliers", "printer", "Our supplier list"))(change("blog", { state: "done" })(state)),
  (state) => add(page("linde", "suppliers", "Papierhaus Linde", "Our supplier list"))(change("suppliers", { state: "done", read: results(3, 3) })(state)),
  (state) =>
    add(
      page("login", "linde", "Linde, prices for customers", "linde.example", { state: "unopened", why: "It asks for our customer login, and the agent has none." }),
      search("cheap", "recycled grass leaflet Kassel discount", "Web")
    )(change("linde", { state: "done", read: "all" })(state)),
  (state) => add(search("mail", "leaflet quote", "Our emails"))(change("cheap", { state: "done", read: results(0, 0) })(state)),
  (state) =>
    add(page("old", "mail", "Leaflet 2024, from Jonas", "Our emails"))(change("mail", { state: "done", read: results(18, 18) })(state)),
  (state) =>
    add(page("zip", "mail", "quotes-2024.zip", "Our emails", { state: "unopened", why: "It does not open zip files by itself." }))(
      change("old", { state: "done", read: "all", found: "3,000 copies on normal paper, €410" })(state)
    ),
  answer(firstAnswer),
]

const longer = "Druckerei Amsel in Kassel. 5,000 folded leaflets on grass paper cost €640. From January to March they take 20 working days, not 12."

/** What happens when you send the agent somewhere. */
const trips: Record<string, Change[]> = {
  terms: [
    change("terms", { read: pages(9, 19) }),
    change("terms", { read: pages(16, 19) }),
    (state) => answer(longer)(change("terms", { state: "done", read: "all", found: "12 working days, but 20 from January to March" })(state)),
  ],
  partners: [
    (state) =>
      add(page("hollmann", "partners", "Hollmann, Göttingen", "hollmann.example"))(
        change("partners", { state: "done", read: "all", found: "Names Amsel and Hollmann" })(state)
      ),
    (state) =>
      add(page("hollmann-terms", "hollmann", "Hollmann’s delivery times", "hollmann.example", { state: "unopened", why: "Hollmann links to it." }))(
        change("hollmann", { state: "done", read: "all", found: "5,000 copies, folded: €590", used: true })(state)
      ),
    (state) => answer(`${state.answer} Hollmann in Göttingen asks €590, but I don’t know how long they take.`)(state),
  ],
  "hollmann-terms": [
    (state) =>
      answer("Hollmann in Göttingen. 5,000 folded leaflets on grass paper cost €590 and are ready after 10 working days. Amsel in Kassel asks €640.")(
        change("hollmann-terms", { state: "done", read: "all", found: "10 working days, all year", used: true })(state)
      ),
  ],
  gruenblatt: [change("gruenblatt", { state: "failed", problem: "Still no reply after 60 seconds." })],
  login: [change("login", { state: "failed", problem: "It asks for a password." })],
  zip: [change("zip", { state: "done", read: "all" })],
  blog: [change("blog", { read: pages(4, 6) }), change("blog", { state: "done", read: "all" })],
}

export type SearchTrailDemoProps = {
  /** Skips the search and shows the finished trail right away. */
  instant?: boolean
  className?: string
}

/** An agent looks for a printer. Afterwards you can send it to the places it left out. */
export function SearchTrailDemo({ instant = false, className }: SearchTrailDemoProps) {
  const [state, setState] = useState<State>(() => (instant ? events.reduce((now, event) => event(now), { steps: [] } as State) : { steps: [] }))
  const alive = useRef(true)

  useEffect(() => {
    alive.current = true
    let stopped = false
    const play = async () => {
      setState({ steps: [] })
      for (const event of events) {
        await wait(event === events[0] ? 500 : 1100)
        if (stopped) return
        setState(event)
      }
    }
    if (!instant) void play()
    return () => {
      stopped = true
      alive.current = false
    }
  }, [instant])

  const send = async (step: TrailStep) => {
    setState(change(step.id, { state: "working", problem: undefined, why: undefined, asked: true }))
    void (async () => {
      for (const event of trips[step.id] ?? []) {
        await wait(1500)
        if (!alive.current) return
        setState(event)
      }
    })()
  }

  return (
    <SearchTrail
      title="Find a printer"
      question="Who can print 5,000 care leaflets on grass paper by March?"
      steps={state.steps}
      answer={state.answer}
      // Sending works once the first search is over.
      onSend={state.answer ? send : undefined}
      className={className}
    />
  )
}
