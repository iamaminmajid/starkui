# Live Lanes

For watching several agents at the same moment: who works, who waits and for whom, and who has gone quiet. Installs two files: the lanes, and `lib/live-lanes.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<LiveLanes
  title="Filling the web shop"
  lanes={[
    {
      id: "photos",
      name: "Photos",
      signals: ["2026-12-26T14:00:52Z", "2026-12-26T14:00:55Z"],
      spans: [
        { type: "step", id: "p1", label: "Crop the mug photos", startedAt: "2026-12-26T14:00:00Z", endedAt: "2026-12-26T14:00:30Z", check: { by: "Lea Brandt" } },
        { type: "step", id: "p2", label: "Crop the bowl photos", startedAt: "2026-12-26T14:00:31Z" },
      ],
    },
    {
      id: "writer",
      name: "Writer",
      spans: [{ type: "wait", id: "w1", on: { agent: "photos" }, reason: "Needs the bowl photos", startedAt: "2026-12-26T14:00:40Z" }],
    },
  ]}
  handoffs={[{ id: "h1", from: "photos", to: "writer", label: "8 mug photos", at: "2026-12-26T14:00:30Z", step: "p1" }]}
  updatedAt={lastMessageAt}
  onAnswer={(lane, wait, yes) => sendAnswer(lane.id, wait.id, yes)}
/>
```

- **Send a signal whenever an agent does anything.** Quiet is worked out from the last one. An agent that sends none looks quiet after 120 seconds. Set `quietLimit` for steps that are slow to report.
- Quiet does not mean broken. It only means that nobody knows, and the lane says it that way.
- Send `updatedAt` with every message, also when no agent did anything. If your server stops sending, the lanes then say so instead of calling the agents quiet.
- A step without `check` counts as not checked, and so does one that an agent checked itself. Use `"not-needed"` for steps with nothing to check. A handover needs the `step` that made it, or it counts as not checked.
- A wait on `"you"` gets a yes and a no if you pass `onAnswer`. If your function throws, the lane says that the answer may not have arrived. End the wait in your data once the agent has the answer.
- Unchecked steps stay in the count and in the lane’s list after they moved out of the picture. If you remove old steps from `spans`, they are gone from both.
- The picture can be paused. For people who asked for less motion, it moves on every five seconds. Everything in it is also there as text.
- This is about right now. For one run from start to end, with times and costs, use `run-timeline`. For a longer list of agents, use `agent-board`.
