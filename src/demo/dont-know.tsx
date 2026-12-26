import { useEffect, useMemo, useState } from "react"

import { AgentSteps } from "@/registry/default/components/agent-steps"
import { DontKnow } from "@/registry/default/components/dont-know"
import { HumanHandoff, type HandoffStatus } from "@/registry/default/components/human-handoff"
import { SourceList, SourcesProvider, type Source } from "@/registry/default/components/sources"
import type { DontKnowAnswer, PersonToAsk } from "@/registry/default/lib/dont-know"
import type { Handoff, HandoffAnswers } from "@/registry/default/lib/human-handoff"
import type { DemoRun } from "@/demo/runs"
import { useDemoRun } from "@/demo/use-demo-run"

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export const dontKnowRun = { id: "dont-know", title: "Check a discount", detail: "Sales, 20 min ago" }

export const startAnswer: DontKnowAnswer = {
  question: "Does Halden Logistics keep the 8% discount in January?",
  text: "Halden gets 8% off until 31 December. [[agreement]] I found nothing about what happens after that, and the new price list doesn’t mention them. [[prices]]",
  terms: ["Halden", "discount", "8%", "2027"],
  places: [
    { id: "contracts", label: "Contracts", scope: "3 with Halden", read: "all", found: "The newest agreement ends on 31 December." },
    { id: "email", label: "Emails with Halden", scope: "126 since January", read: "all" },
    { id: "prices", label: "Price list 2027", scope: "12 pages", read: "all", found: "Lists prices, but no customer discounts." },
    { id: "notes", label: "Meeting notes", scope: "9 of 14", read: "part", problem: "5 are photos of handwriting." },
    { id: "folder", label: "Sales folder", read: "none", problem: "It did not answer after 3 tries." },
  ],
  missing: [
    { id: "agreement", label: "An agreement for 2027", why: "Or a written note that the old one was extended." },
  ],
  people: [
    {
      id: "jonas",
      name: "Jonas Weber",
      role: "Account manager",
      because: "Signed the current agreement.",
      unchecked: "may be away until 5 January.",
      contact: "jonas.weber@example.com",
    },
    { id: "lea", name: "Lea Brandt", role: "Head of sales", because: "Has to approve every discount over 5%.", contact: "lea.brandt@example.com" },
  ],
}

const sources: Source[] = [
  { id: "agreement", title: "Agreement", meta: "Section 4", excerpt: <>“The discount of 8% applies <strong>until 31 December 2026</strong>.”</> },
  { id: "prices", title: "Price list", meta: "2027", excerpt: "Halden is not named on any of the 12 pages. There is no section about discounts." },
]

const run: Pick<DemoRun, "steps" | "sources" | "answer"> = {
  steps: [
    { id: "1", label: "Read the contracts", detail: "3 with Halden", seconds: 14, source: "agreement" },
    { id: "2", label: "Searched the emails", detail: "126", seconds: 31 },
    { id: "3", label: "Read the new price list", seconds: 9, source: "prices" },
    { id: "4", label: "Read the meeting notes", detail: "5 of 14 can’t be read", seconds: 22, failed: true },
    { id: "5", label: "Opened the sales folder", detail: "no answer after 3 tries", seconds: 30, failed: true },
  ],
  sources,
  answer: startAnswer.text,
}

export type DontKnowState = {
  answer: DontKnowAnswer
  handoff?: Handoff
  handoffStatus?: HandoffStatus
  handoffAnswers?: HandoffAnswers
}
export const startDontKnow: DontKnowState = { answer: startAnswer }

const changePerson = (state: DontKnowState, id: string, next: Partial<PersonToAsk>): DontKnowState => ({
  ...state,
  answer: { ...state.answer, people: state.answer.people.map((person) => (person.id === id ? { ...person, ...next } : person)) },
})

/** Lives next to the run list, so a reply also arrives while you look at something else. */
export function useDontKnow() {
  const [state, setState] = useState(startDontKnow)
  const { people } = state.answer
  const waitingFor = people.find((person) => person.asked && !person.reply)?.name
  const replied = people.find((person) => person.reply)?.name

  // Jonas replies a few seconds after he was asked. Lea doesn't.
  const jonasAsked = people.some((person) => person.id === "jonas" && person.asked && !person.reply)
  useEffect(() => {
    if (!jonasAsked) return
    const reply = { text: "Yes, until the end of March. We agreed on the phone, the paper is still with them." }
    const timer = setTimeout(() => setState((all) => changePerson(all, "jonas", { reply })), 5000)
    return () => clearTimeout(timer)
  }, [jonasAsked])

  return { state, setState, waitingFor, replied }
}

export type DontKnowDemoProps = {
  /** Skips the agent's work and shows the answer right away. */
  instant?: boolean
  state: DontKnowState
  onStateChange: (change: (state: DontKnowState) => DontKnowState) => void
  onSolved?: () => void
}

export function DontKnowDemo({ instant = false, state, onStateChange, onSolved }: DontKnowDemoProps) {
  const { steps, sourceIds, text, phase } = useDemoRun(run, instant)
  const [activeId, setActiveId] = useState<string | null>(null)
  const shownSources = useMemo(() => sources.filter((source) => sourceIds.includes(source.id)), [sourceIds])
  const { answer, handoff } = state

  const change = (next: (answer: DontKnowAnswer) => Partial<DontKnowAnswer>) =>
    onStateChange((all) => ({ ...all, answer: { ...all.answer, ...next(all.answer) } }))

  return (
    <SourcesProvider sources={shownSources} activeId={activeId} onActiveIdChange={setActiveId}>
      <div className="min-h-0 flex-1 lg:grid lg:grid-cols-[minmax(0,1fr)_19.75rem]">
        <main className="relative min-h-0 overflow-auto px-4 pt-7 pb-10 md:px-6">
          <div className="mx-auto max-w-155">
            <div className="mb-1.5 text-xs text-muted-foreground">You asked</div>
            <p className="mb-6.5 w-fit max-w-[88%] rounded-2xl rounded-bl-md bg-muted px-4 py-2.5 text-sm/5.5">
              I’m writing the January invoice for Halden. Do they still get 8% off?
            </p>
            <AgentSteps steps={steps} working={phase === "working"} className="mb-6" />
            {handoff ? (
              <HumanHandoff
                handoff={handoff}
                meta="Handed over by you"
                defaultStatus={state.handoffStatus}
                onStatusChange={(handoffStatus) => {
                  onStateChange((all) => ({ ...all, handoffStatus }))
                  if (handoffStatus === "solved") onSolved?.()
                }}
                defaultAnswers={state.handoffAnswers}
                onAnswersChange={(handoffAnswers) => onStateChange((all) => ({ ...all, handoffAnswers }))}
                onTakeOver={() => wait(400)}
                onSolved={() => wait(700)}
              />
            ) : (
              phase !== "working" && (
                <DontKnow
                  answer={{ ...answer, text }}
                  streaming={phase !== "ready"}
                  onAsk={async (person) => {
                    await wait(700)
                    onStateChange((all) => changePerson(all, person.id, { asked: "just now" }))
                  }}
                  onSearchAgain={async (place) => {
                    await wait(1600)
                    // The folder opens this time. Handwriting stays unreadable.
                    if (place.id !== "folder") throw new Error("Still not readable")
                    change(({ places }) => ({
                      places: places.map((item) =>
                        item.id === "folder" ? { id: "folder", label: "Sales folder", scope: "38 files", read: "all" } : item
                      ),
                    }))
                  }}
                  onHandOff={async (next) => {
                    await wait(500)
                    // This agent only reads, so nothing was changed.
                    onStateChange((all) => ({ ...all, handoff: { ...next, changes: [] } }))
                  }}
                />
              )
            )}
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
