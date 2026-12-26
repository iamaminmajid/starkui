// docs: undoing | Incidents
import { useState } from "react"

import { IncidentView } from "@/registry/default/components/incident-view"
import type { Incident } from "@/registry/default/lib/incident"

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60 * 1000)

const start: Incident = {
  title: "The billing agent charged 23 customers twice",
  summary: "It tried failed payments again, and some had already gone through.",
  stops: [{ id: "retry", label: "Run “Retry failed payments”", state: "running" }],
  effects: [
    { id: "double", label: "Customers charged twice", state: "wrong", count: 23 },
    { id: "invoices", label: "Invoices with a wrong total", state: "unknown", detail: "Nobody has compared them yet." },
  ],
  runs: [{ id: "r1", title: "Retry failed payments", agent: "Billing", startedAt: minutesAgo(48), running: true }],
  events: [
    { id: "e1", label: "Started trying failed payments again", at: minutesAgo(48), runId: "r1", checked: true },
    { id: "e2", label: "Charged the first customer again", at: minutesAgo(43), runId: "r1", kind: "wrong", checked: true },
    { id: "e3", label: "A customer wrote to support", at: minutesAgo(12), kind: "noticed", checked: true },
  ],
}

export default function Example() {
  const [incident, setIncident] = useState(start)

  return (
    <IncidentView
      incident={incident}
      onStop={async (stop) => {
        // Pass "stopped" only once your server knows that it really stopped.
        await new Promise((resolve) => setTimeout(resolve, 900))
        setIncident((now) => ({
          ...now,
          stops: now.stops?.map((item) => (item.id === stop.id ? { ...item, state: "stopped" } : item)),
          runs: now.runs.map((run) => ({ ...run, running: false, endedAt: new Date() })),
          events: [
            ...now.events,
            { id: "stopped", label: "Lea stopped the run", at: new Date(), runId: "r1", kind: "stopped", checked: true },
          ],
        }))
      }}
      onEffectChange={(effect, state) =>
        setIncident((now) => ({
          ...now,
          effects: now.effects?.map((item) => (item.id === effect.id ? { ...item, state, checkedBy: "Lea Brandt" } : item)),
        }))
      }
      onClose={() => setIncident((now) => ({ ...now, closed: { by: "Lea Brandt", at: new Date() } }))}
    />
  )
}
