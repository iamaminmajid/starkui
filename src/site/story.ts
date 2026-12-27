import type { AgentStep } from "@/registry/default/components/agent-steps"
import type { Lane, LaneHandoff } from "@/registry/default/lib/live-lanes"

/**
 * The run at the top of the front page, as a function of time. The page can play it, stop it, jump and go back,
 * because every moment is worked out from the second it happens at. Everything in it is made up.
 */
export const prompt = "Find a place for our offsite in April. Twelve people, two nights, at most three hours by train."

export const answer =
  "Take **Seehaus Wieden**, 21 to 23 April. Everyone is free then. [[calendar]] It has 12 single rooms and a workshop room for **€3,480**. [[hotel]]\n\nThe longest train ride is 2 hours 40 minutes. [[trains]] The kitchen hasn’t said yet if it can cook vegan. [[kitchen]]"

/** Seconds at which something happens. */
export const at = { sent: 1.7, split: 3.4, answer: 8.4, ready: 11.4, end: 12 }

/** The agents live in a faster time than the page: four of their seconds for one of ours. */
const speed = 4
const epoch = Date.UTC(2026, 3, 1, 9)
const time = (second: number) => new Date(epoch + second * speed * 1000)

type Timed<T> = T & { from: number; to: number }

const leadSteps: Timed<Omit<AgentStep, "status">>[] = [
  { id: "calendar", label: "Read the team calendar", detail: "3 weeks are free", seconds: 6, from: 1.9, to: 2.7 },
  { id: "split", label: "Split the work", detail: "between 3 agents", seconds: 3, from: 2.7, to: at.split },
  { id: "compare", label: "Compared what came back", detail: "1 is missing", seconds: 5, from: 7.4, to: at.answer },
]

type Span = { id: string; from: number; to?: number; label: string; waitsFor?: string; checked?: string }
const laneSpans: { id: string; name: string; finishedAt?: number; spans: Span[] }[] = [
  {
    id: "travel",
    name: "Travel",
    finishedAt: 7,
    spans: [
      { id: "t1", label: "Look up train times", from: 3.5, to: 5.1, checked: "lead" },
      { id: "t2", label: "Check the last mile", from: 5.2, to: 7, checked: "lead" },
    ],
  },
  {
    id: "stay",
    name: "Stay",
    finishedAt: 7.3,
    spans: [
      { id: "s1", label: "Search 14 places", from: 3.7, to: 5.2, checked: "lead" },
      { id: "s2", label: "Compare 3 offers", from: 5.3, to: 7.3, checked: "lead" },
    ],
  },
  {
    id: "food",
    name: "Food",
    spans: [
      { id: "f1", label: "Read the menu", from: 3.9, to: 5.6, checked: "lead" },
      { id: "f2", label: "Asked about vegan dishes", from: 5.7, waitsFor: "the kitchen" },
    ],
  },
]

const sourceTimes = { calendar: 2.7, trains: 5.1, kitchen: 5.8, hotel: 7.3 }
export type SourceId = keyof typeof sourceTimes

export type Moment = {
  /** What stands in the prompt box. Empty once it was sent. */
  typed: string
  sent: boolean
  steps: AgentStep[]
  working: boolean
  lanes: Lane[]
  handoffs: LaneHandoff[]
  now: Date
  sources: SourceId[]
  text: string
  streaming: boolean
  /** The agent wants to book and waits for a person. */
  asks: boolean
}

export function momentAt(second: number): Moment {
  const typing = Math.min(1, second / (at.sent - 0.25))
  const answered = Math.min(1, Math.max(0, (second - at.answer) / (at.ready - at.answer)))
  return {
    typed: second < at.sent ? prompt.slice(0, Math.round(prompt.length * typing)) : "",
    sent: second >= at.sent,
    steps: leadSteps
      .filter((step) => second >= step.from)
      .map(({ from: _, to, ...step }) => ({ ...step, status: second >= to ? "done" : "running" })),
    working: second < at.answer,
    lanes:
      second < at.split
        ? []
        : laneSpans.map((lane) => {
            const spans = lane.spans.filter((span) => second >= span.from)
            return {
              id: lane.id,
              name: lane.name,
              finished: lane.finishedAt !== undefined && second >= lane.finishedAt,
              signals: Array.from({ length: 40 }, (_, index) => 3.5 + index * 0.35).filter((signal) => signal <= second).map(time),
              spans: spans.map((span) => {
                const times = { startedAt: time(span.from), endedAt: span.to !== undefined && second >= span.to ? time(span.to) : undefined }
                return span.waitsFor
                  ? { type: "wait" as const, id: span.id, on: { thing: span.waitsFor }, reason: span.label, ...times }
                  : { type: "step" as const, id: span.id, label: span.label, check: span.checked ? { by: span.checked } : undefined, ...times }
              }),
            }
          }),
    handoffs: second >= 5.2 ? [{ id: "near", from: "travel", to: "stay", label: "3 are close enough", at: time(5.2), step: "t1" }] : [],
    // The agents’ clock stops with the answer, so the picture stays readable.
    now: time(Math.min(second, at.answer + 0.4)),
    sources: (Object.keys(sourceTimes) as SourceId[]).filter((id) => second >= sourceTimes[id]),
    text: answer.slice(0, Math.round(answer.length * answered)),
    streaming: second < at.ready,
    asks: second >= at.end,
  }
}
