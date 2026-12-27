# Incident View

For one serious problem, possibly across several runs. `run-history` lists every failed run; this explains one. Installs two files: the screen, and `lib/incident.ts` with the data types and rules. The rules file has no React in it, so your server can use the same one.

```tsx
<IncidentView
  incident={{
    title: "The billing agent charged 23 customers twice",
    stops: [{ id: "retry", label: "Run “Retry failed payments”", state: "running" }],
    effects: [{ id: "double", label: "Customers charged twice", state: "wrong", count: 23 }],
    runs: [{ id: "r1", title: "Retry failed payments", agent: "Billing", startedAt: "2026-12-26T09:06:00Z", running: true }],
    events: [{ id: "e1", label: "Charged the first customer again", at: "2026-12-26T09:11:00Z", runId: "r1", kind: "wrong" }],
  }}
  onStop={(stop) => stopOnServer(stop.id)}
  onCheckStop={(stop) => lookUpAgain(stop.id)}
  onEffectChange={(effect, state) => save(effect.id, { state, checkedBy: me.name })}
  onClose={({ effects, causeKnown }) => close(effects, causeKnown)}
/>
```

- **The buttons only call your functions.** Store the result, then pass the new `incident`. Nothing shows as stopped before your data says so.
- **Leave out what you don't know.** Without `stops`, `effects` or `cause`, the person is told that it isn't known. An empty `effects` list means nothing was affected.
- Use `unconfirmed` when someone tried to stop something but nothing confirms it. The incident can't be closed until everything is `stopped`.
- `fixed` or `unaffected` without `checkedBy` is only the agent's word, so it stays open until a person confirms it.
- It can be closed with effects still open or an unknown cause. It keeps saying so, and `onClose` gets both.
- Mark the moments that matter with `kind`. They give the times at the top and the dark part of each run. Other steps are folded away, except unchecked ones.
- `incidentToText()` turns it into plain text for a ticket or report. The Copy button uses it too.
