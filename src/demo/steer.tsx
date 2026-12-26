import { useEffect, useRef, useState } from "react"
import { ClipboardList, Mail, Package, RotateCcw, TrendingUp } from "lucide-react"

import { AgentSteps, type AgentStep } from "@/registry/default/components/agent-steps"
import { ApprovalBar } from "@/registry/default/components/approval-bar"
import { SourceList, SourcesProvider, SourceTag, type Source } from "@/registry/default/components/sources"
import { SteerBar, SteerNotes, type SteerNote, type SteerPoint } from "@/registry/default/components/steer-run"
import { StreamingAnswer } from "@/registry/default/components/streaming-answer"
import { countUnsettled } from "@/registry/default/lib/steer-notes"
import { cn } from "@/lib/utils"

const task = "We’re running low on storage sets. Get prices and prepare an order that lasts until the end of January."

const suggestions = [
  "Order 40, not 60. And don’t contact Nordbox, we had trouble with them.",
  "Make sure we get the new lids.",
]

type Wish = "amount" | "nordbox" | "lids"

/** Stands in for a real agent, which would read the note itself. */
function understand(text: string): { id: Wish; text: string }[] {
  if (text === suggestions[0]) {
    return [
      { id: "amount", text: "Order 40 sets instead of 60" },
      { id: "nordbox", text: "Don’t contact Nordbox" },
    ]
  }
  if (text === suggestions[1]) return [{ id: "lids", text: "Order sets with the new lids" }]
  return []
}

const price = 11.2
const euros = (amount: number) => `€${amount.toFixed(2)}`

type Facts = { amount: number; nordbox: "open" | "skipped" | "asked"; lids: boolean }

function getSources({ amount, lids }: Facts): Record<string, Source> {
  return {
    stock: { id: "stock", title: "Stock", meta: "Now", icon: <Package />, excerpt: <><strong>14 storage sets</strong> left, about one week.</> },
    sales: { id: "sales", title: "Sales last January", icon: <TrendingUp />, excerpt: <><strong>52 sets sold</strong>, most of them in the first half.</> },
    halden: { id: "halden", title: "Halden price list", meta: "December", icon: <Mail />, excerpt: <><strong>€11.20 a set</strong>, delivered in 6 days. The list does not say which lid comes with it.</> },
    nordbox: { id: "nordbox", title: "Email to Nordbox", icon: <Mail />, checked: false, excerpt: <><strong>No answer yet.</strong> Their price may be lower.</> },
    order: {
      id: "order",
      title: "Order for Halden",
      meta: "Not sent",
      icon: <ClipboardList />,
      excerpt: <><strong>{amount} storage sets</strong>, {euros(amount * price)}.{lids && " Remark: “Please send the new lids.”"}</>,
    },
  }
}

type State = {
  steps: AgentStep[]
  sourceIds: string[]
  notes: SteerNote[]
  facts: Facts
  phase: "working" | "answering" | "ready"
  text: string
}

const startState: State = {
  steps: [],
  sourceIds: [],
  notes: [],
  facts: { amount: 60, nordbox: "open", lids: false },
  phase: "working",
  text: "",
}

function answerFor({ amount, nordbox }: Facts) {
  const other = nordbox === "asked" ? "Nordbox has not answered, so I could not compare prices. [[nordbox]]" : "I did not ask anyone else for a price."
  return `The order for Halden is ready: **${amount} storage sets for ${euros(amount * price)}**. [[order]]\n\nLast January we sold 52, and 14 are still here. [[sales]] ${other}`
}

/** Plays an agent that reads new notes between its steps. Swap this for your own event stream. */
function useSteeredRun() {
  const [state, setState] = useState(startState)
  // Always the newest state, because the agent reads it in the middle of its work.
  const latest = useRef(state)
  const update = (change: (state: State) => State) => {
    latest.current = change(latest.current)
    setState(latest.current)
  }

  useEffect(() => {
    let stopped = false
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
    update(() => startState)

    const step = async (next: Omit<AgentStep, "status">, { ms = 3200, failed = false, source = "" } = {}) => {
      update((s) => ({ ...s, steps: [...s.steps, { ...next, status: "running" }] }))
      await wait(ms)
      if (stopped) return
      update((s) => ({
        ...s,
        steps: [...s.steps.slice(0, -1), { ...next, status: failed ? "failed" : "done", seconds: ms / 400 }],
        sourceIds: source && !s.sourceIds.includes(source) ? [...s.sourceIds, source] : s.sourceIds,
      }))
    }

    const setFacts = (facts: Partial<Facts>) => update((s) => ({ ...s, facts: { ...s.facts, ...facts } }))

    const report = (wish: Wish, result: Partial<SteerPoint>) =>
      update((s) => ({
        ...s,
        notes: s.notes.map((note) => ({
          ...note,
          points: note.points?.map((point) => (point.id === wish && point.status === "open" ? { ...point, ...result } : point)),
        })),
      }))

    const wants = (wish: Wish) =>
      latest.current.notes.some((note) => note.points?.some((point) => point.id === wish && point.status === "open"))

    const readNotes = async () => {
      if (stopped || latest.current.notes.every((note) => note.read)) return
      update((s) => ({
        ...s,
        notes: s.notes.map((note) =>
          note.read ? note : { ...note, read: true, points: understand(note.text).map((point) => ({ ...point, status: "open" })) }
        ),
      }))
      await wait(900)
      if (stopped) return
      if (wants("nordbox")) {
        const { nordbox } = latest.current.facts
        if (nordbox === "asked") {
          report("nordbox", { status: "not-followed", detail: "the email had already gone out before I read your note." })
        } else setFacts({ nordbox: "skipped" })
      }
    }

    const reportOrder = () => {
      report("amount", { status: "followed", proof: <>The order says {latest.current.facts.amount} sets. <SourceTag sourceId="order" /></> })
      report("lids", {
        status: "followed",
        detail: <>I asked for them in the order, but Halden’s list does not say which lid we get. <SourceTag sourceId="halden" /></>,
      })
    }

    const play = async () => {
      await step({ id: "stock", label: "Counted the stock", detail: "14 sets left" }, { source: "stock" })
      await readNotes()
      if (stopped) return
      await step({ id: "sales", label: "Looked at last January", detail: "52 sold" }, { source: "sales" })
      await readNotes()
      if (stopped) return
      await step({ id: "halden", label: "Looked up the price at Halden", detail: "€11.20 a set" }, { source: "halden" })
      await readNotes()
      if (stopped) return
      if (latest.current.facts.nordbox === "skipped") {
        await step({ id: "nordbox", label: "Left out Nordbox", detail: "because of your note" }, { ms: 1000 })
        report("nordbox", { status: "followed", proof: "No email went to Nordbox in this run." })
      } else {
        setFacts({ nordbox: "asked" })
        await step({ id: "nordbox", label: "Asked Nordbox for a price", detail: "no answer yet" }, { failed: true, source: "nordbox" })
      }
      await readNotes()
      if (stopped) return
      setFacts({ amount: wants("amount") ? 40 : 60, lids: wants("lids") })
      await step({ id: "order", label: "Filled in the order", detail: `${latest.current.facts.amount} sets, not sent` }, { source: "order" })
      if (stopped) return
      reportOrder()
      await readNotes()
      if (stopped) return
      if (wants("amount") || wants("lids")) {
        setFacts({ amount: wants("amount") ? 40 : latest.current.facts.amount, lids: wants("lids") || latest.current.facts.lids })
        await step({ id: "change", label: "Changed the order", detail: "because of your note" }, { ms: 2400 })
        if (stopped) return
        reportOrder()
      }
      await wait(350)
      if (stopped) return
      const answer = answerFor(latest.current.facts)
      for (let end = 0; end < answer.length; end += 5) {
        if (stopped) return
        update((s) => ({ ...s, phase: "answering", text: answer.slice(0, end) }))
        await wait(24)
      }
      if (!stopped) update((s) => ({ ...s, phase: "ready", text: answer }))
    }
    void play()
    return () => {
      stopped = true
    }
  }, [])

  const send = async (text: string) => {
    await new Promise((resolve) => setTimeout(resolve, 500))
    const { phase, steps } = latest.current
    if (phase !== "working") throw new Error("The run has ended.")
    const running = steps.findLast((step) => step.status === "running")
    update((s) => ({
      ...s,
      notes: [...s.notes, { id: crypto.randomUUID(), text, read: false, when: running ? `sent during step ${steps.length}` : undefined }],
    }))
  }

  const takeBack = async (id: string) => {
    if (latest.current.notes.find((note) => note.id === id)?.read) throw new Error("Already read.")
    update((s) => ({ ...s, notes: s.notes.filter((note) => note.id !== id) }))
  }

  const settle = (id: string, pointId?: string) =>
    update((s) => ({
      ...s,
      notes: s.notes.map((note) =>
        note.id !== id
          ? note
          : pointId
            ? { ...note, points: note.points?.map((point) => (point.id === pointId ? { ...point, settledBy: "you" } : point)) }
            : { ...note, settledBy: "you" }
      ),
    }))

  return { ...state, send, takeBack, settle }
}

export function SteerDemo() {
  const [round, setRound] = useState(0)
  return <SteeredRun key={round} onRestart={() => setRound((count) => count + 1)} />
}

function SteeredRun({ onRestart }: { onRestart: () => void }) {
  const { steps, sourceIds, notes, facts, phase, text, send, takeBack, settle } = useSteeredRun()
  const [picked, setPicked] = useState<string | null>(null)
  const [sent, setSent] = useState<string[]>([])
  // The agent stops reading notes when it starts to write its answer.
  const working = phase === "working"
  const unsettled = countUnsettled(notes, working)
  const all = getSources(facts)

  const sendSuggestion = (suggestion: string) => {
    setSent((texts) => [...texts, suggestion])
    send(suggestion).catch(() => setSent((texts) => texts.filter((item) => item !== suggestion)))
  }

  return (
    <SourcesProvider sources={sourceIds.map((id) => all[id]!)} activeId={picked} onActiveIdChange={setPicked}>
      <div className="min-h-0 flex-1 lg:grid lg:grid-cols-[minmax(0,1fr)_19.75rem]">
        <main className="flex min-h-0 flex-col">
          <div className="relative flex-1 overflow-auto px-4 pt-7 pb-5 md:px-6">
            <div className="mx-auto max-w-155">
              <div className="mb-1.5 flex items-center justify-between text-xs text-muted-foreground">
                You
                <button
                  type="button"
                  onClick={onRestart}
                  className="flex items-center gap-1.5 rounded-md font-medium transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <RotateCcw aria-hidden className="size-3.5" /> Start again
                </button>
              </div>
              <p className="mb-6.5 w-fit max-w-[88%] rounded-2xl rounded-bl-md bg-muted px-4 py-2.5 text-sm/5.5">{task}</p>
              <AgentSteps steps={steps} working={working} className="mb-4.5" />
              <SteerNotes
                notes={notes}
                working={working}
                onTakeBack={async (note) => {
                  await takeBack(note.id)
                  setSent((texts) => texts.filter((item) => item !== note.text))
                }}
                onSettle={(note, point) => settle(note.id, point?.id)}
                className="mb-6"
              />
              <StreamingAnswer text={text} streaming={phase === "answering"} />
            </div>
          </div>
          <div className="px-2.5 pb-3 max-md:sticky max-md:bottom-0 md:px-6 md:pb-5">
            <div className="mx-auto max-w-161">
              {phase === "ready" ? (
                <ApprovalBar
                  title={`Order ${facts.amount} storage sets`}
                  description={`From Halden for ${euros(facts.amount * price)}.`}
                  warning={
                    unsettled > 0
                      ? `${unsettled} ${unsettled === 1 ? "thing" : "things"} from your notes ${unsettled === 1 ? "was" : "were"} not followed or not checked.`
                      : undefined
                  }
                  approveLabel="Order"
                  runningTitle="Sending the order"
                  doneTitle={`${facts.amount} storage sets ordered`}
                  rejectedText="Nothing was ordered."
                  onApprove={() => new Promise((resolve) => setTimeout(resolve, 1200))}
                />
              ) : (
                <>
                  {working && (
                    <div className="mb-2 flex flex-wrap gap-1.5">
                      {suggestions
                        .filter((suggestion) => !sent.includes(suggestion))
                        .map((suggestion) => (
                          <button
                            key={suggestion}
                            type="button"
                            onClick={() => sendSuggestion(suggestion)}
                            className={cn(
                              "rounded-lg border bg-background px-2.5 py-1.5 text-left text-[0.8125rem]/5 text-muted-foreground transition-colors",
                              "hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                            )}
                          >
                            {suggestion}
                          </button>
                        ))}
                    </div>
                  )}
                  <SteerBar working={working} onSend={send} />
                </>
              )}
            </div>
          </div>
        </main>
        <aside aria-label="Sources" className="overflow-auto border-t px-3.5 py-5 lg:border-t-0 lg:border-l">
          <h2 className="mb-2.5 px-2.5 text-[0.8125rem] font-semibold">Sources</h2>
          <SourceList />
        </aside>
      </div>
    </SourcesProvider>
  )
}
