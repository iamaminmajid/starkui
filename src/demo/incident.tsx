import { useState } from "react"

import { IncidentView } from "@/registry/default/components/incident-view"
import type { Incident, IncidentEffect, IncidentStop } from "@/registry/default/lib/incident"

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// Made-up incident. Times count back from now, so the demo never looks old.
const loaded = Date.now()
const ago = (minutes: number) => new Date(loaded - minutes * 60_000)

export const incidentRun = { id: "incident", title: "Customers charged twice", detail: "Billing, still going on" }

export const startIncident: Incident = {
  title: "The billing agent charged 23 customers twice",
  summary: "It charged open invoices a second time while the first payment was still on its way.",
  stops: [
    {
      id: "replies",
      label: "Support agent answers payment questions",
      detail: "It still tells people that the second charge is correct.",
      state: "running",
    },
    {
      id: "pending",
      label: "4 charges already sent to the payment provider",
      detail: "We asked to cancel them. The provider has not answered.",
      state: "unconfirmed",
    },
    { id: "retry", label: "Run “Retry failed payments”", detail: "By Lea Brandt. 31 invoices were left untouched.", state: "stopped" },
    { id: "alone", label: "The billing agent’s right to charge alone", detail: "It now has to ask every time.", state: "stopped" },
  ],
  effects: [
    {
      id: "double",
      label: "Customers charged twice",
      detail: "€2,914.00 too much in total.",
      state: "wrong",
      count: 23,
      items: [
        { id: "1", label: "Halden Logistics", detail: "€640.00" },
        { id: "2", label: "Priya Nair", detail: "€84.00" },
        { id: "3", label: "Café Morgenrot", detail: "€312.50" },
        { id: "4", label: "Tomás Rey", detail: "€126.00" },
      ],
    },
    {
      id: "told",
      label: "Customers told that the charge is correct",
      detail: "They asked, and the support agent gave them a wrong answer.",
      state: "wrong",
      count: 6,
    },
    {
      id: "transfer",
      label: "Customers who pay by bank transfer",
      detail: "The bank sends its list tomorrow at 8:00. Until then I can’t see if they paid twice.",
      state: "unknown",
    },
    {
      id: "books",
      label: "Double payments in the accounts",
      detail: "I removed the second entries.",
      state: "fixed",
      count: 23,
    },
  ],
  runs: [
    { id: "collect", title: "Collect open invoices", agent: "Billing", startedAt: ago(128), endedAt: ago(103) },
    { id: "retry", title: "Retry failed payments", agent: "Billing", startedAt: ago(103), endedAt: ago(41) },
    { id: "answer", title: "Answer payment questions", agent: "Support", startedAt: ago(92), running: true },
  ],
  events: [
    { id: "1", at: ago(128), runId: "collect", label: "Started to collect 54 open invoices" },
    { id: "2", at: ago(112), runId: "collect", label: "The payment provider got slow", detail: "Answers took up to 9 minutes" },
    { id: "3", at: ago(103), runId: "collect", label: "Listed 54 payments as failed", detail: "They were only late" },
    { id: "4", at: ago(98), runId: "retry", kind: "wrong", label: "Charged the first customer a second time", detail: "Halden Logistics, €640.00" },
    { id: "5", at: ago(74), runId: "answer", kind: "wrong", label: "Told a customer that the second charge is correct" },
    { id: "6", at: ago(66), runId: "answer", label: "Five more customers asked", detail: "All got the same answer" },
    { id: "7", at: ago(47), kind: "noticed", label: "Lea Brandt saw two charges for one invoice", detail: "No agent reported it" },
    { id: "8", at: ago(41), runId: "retry", kind: "stopped", label: "Lea Brandt stopped the retries" },
    { id: "9", at: ago(38), kind: "stopped", label: "Billing agent may no longer charge alone" },
    { id: "10", runId: "retry", checked: false, label: "Asked the provider to cancel 4 charges", detail: "Only the agent says so" },
  ],
  cause: {
    text: "The agent took a late answer for a failed payment, and charged again without looking up the first one.",
    source: {
      title: "The agent’s own explanation",
      checked: false,
      excerpt: "Nobody has compared this with the payment provider’s log.",
    },
  },
}

export type IncidentDemoProps = { incident: Incident; onIncidentChange: (change: (incident: Incident) => Incident) => void }

export function IncidentDemo({ incident, onIncidentChange }: IncidentDemoProps) {
  const setStop = (stop: IncidentStop, detail: string, event: string) =>
    onIncidentChange((old) => ({
      ...old,
      stops: old.stops?.map((item) => (item.id === stop.id ? { ...item, state: "stopped" as const, detail } : item)),
      runs: stop.id === "replies" ? old.runs.map((run) => (run.id === "answer" ? { ...run, running: false, endedAt: new Date() } : run)) : old.runs,
      events: [...old.events, { id: `stop-${stop.id}`, at: new Date(), kind: "stopped" as const, label: event }],
    }))

  const setEffect = (effect: IncidentEffect, state: IncidentEffect["state"]) =>
    onIncidentChange((old) => ({
      ...old,
      effects: old.effects?.map((item) => (item.id === effect.id ? { ...item, state, checkedBy: "you", detail: state === "unaffected" ? undefined : item.detail } : item)),
    }))

  return (
    <main className="min-h-0 flex-1 px-4 pt-7 md:overflow-auto md:px-6">
      <IncidentView
        className="mx-auto max-w-170"
        meta="Billing and Support, 3 runs"
        incident={incident}
        onStop={async (stop) => {
          await wait(1100)
          setStop(stop, "By you. New questions wait for a person.", "You stopped the wrong answers")
        }}
        onCheckStop={async (stop) => {
          await wait(1400)
          setStop(stop, "The provider confirmed it just now. No money was taken.", "The provider confirmed the 4 cancelled charges")
        }}
        onEffectChange={async (effect, state) => {
          await wait(500)
          setEffect(effect, state)
        }}
        onClose={async () => {
          await wait(700)
          onIncidentChange((old) => ({ ...old, closed: { by: "you", at: new Date() } }))
        }}
      />
    </main>
  )
}

/** Keeps its own state, for showing the incident alone. */
export function IncidentPreview() {
  const [incident, setIncident] = useState(startIncident)
  return <IncidentDemo incident={incident} onIncidentChange={setIncident} />
}
