# Fleet Overview

For dozens of agents that start helpers of their own. From far away you see how the work is split up and where trouble is. Opening an agent zooms into its helpers. Installs three files: the screen, `lib/fleet-overview.ts` with the rules, and `lib/fleet-overview-layout.ts`, which places the agents. The last two have no React in them, so your server can use the rules too, for example to send an alert.

```tsx
<FleetOverview
  title="This morning"
  agents={[
    { id: "returns", name: "Returns", status: "working", now: "Sorting 212 returns", lastSeenAt: "2026-12-28T09:00:05Z", cost: 1.2 },
    { id: "photos", name: "Photo check", startedBy: "returns", status: "working", lastSeenAt: "2026-12-28T09:00:03Z", cost: 0.6 },
    { id: "blur", name: "Blur check", startedBy: "photos", status: "failed", problem: "It can’t open 24 of the 38 photos." },
    { id: "stock", name: "Stock count", status: "done", now: "7,100 items counted", cost: 0.5 },
    { id: "leipzig", name: "Leipzig", startedBy: "stock", status: "done", cost: 0.3 },
  ]}
  onAnswer={(id, answer) => sendAnswer(id, answer)}
  onRetry={(id) => retry(id)}
  onStop={(id, ids) => stopAll(ids)}
  onCheck={(id) => save(id, { checkedBy: YOU })}
/>
```

- **Update `lastSeenAt` whenever an agent does anything.** Each time, it pulses and a dot travels to the agent that started it. Nothing else makes it move. It gets paler while it is quiet, and after 60 seconds it counts as not reporting. Change that with `quietLimit`, for all agents or for a slow one.
- Not reporting does not mean broken. It only means that nobody knows. If no agent reports at all, the overview says that the connection may be down.
- **Done is not taken at its word.** A finished agent is marked when something below it failed, still runs, was stopped, went quiet or was never checked. Set `checkedBy` on a helper when another agent or a person checked its result. An agent that checked itself does not count.
- A check settles everything that had ended below that agent. When another agent took over a failed one, set `replacedBy`, and the failure stops counting.
- An agent that nobody else started has nobody above it to check it. So it stays marked until `checkedBy` is set.
- **Leave out `cost` when you don’t know it.** Totals then say “at least”. Costs show in dollars. Change that with `formatCost`. A bigger agent cost more, in four steps.
- `onStop` also gets the ids of all helpers that may still be running. Stopping asks first. If one of your functions throws, the overview says that it did not go through.
- Send all agents of the jobs you want to show, also the finished ones. Take a job out when nobody needs it anymore. It is made for about 60 agents.
- **Keyboard.** The picture is one tab stop. Arrow keys move, Enter opens and Escape goes back. “Show list” has the same agents as text.
- For who is stuck, without the helpers, use `agent-board`. For one job and what was handed over, use `agent-team`.
