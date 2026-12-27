# Run Timeline

One run on a time axis that fills in while the agent works. Installs two files: the screen, and `lib/run-timeline.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<RunTimeline
  state="done"
  startedAt="2026-12-24T09:00:00Z"
  endedAt="2026-12-24T09:02:22Z"
  currency="EUR"
  steps={[
    { id: "1", label: "Split up the work", lane: "Lead", status: "done", startedAt: "2026-12-24T09:00:00Z", endedAt: "2026-12-24T09:00:20Z", cost: 0.02 },
    { id: "2", label: "Find hotel rooms", lane: "Travel", status: "done", startedAt: "2026-12-24T09:00:21Z", endedAt: "2026-12-24T09:02:22Z", usualSeconds: 45, cost: 0.34, after: ["1"] },
    { id: "3", label: "Check the fire rules", lane: "Stand", status: "done", startedAt: "2026-12-24T09:00:24Z", after: ["1"] }, // no end, no cost
  ]}
/>
```

- **Leave out what you don't know.** A step without `endedAt` fades out and says that it never reported an end. A step without `cost` turns the total into "At least". Use `cost: 0` only if it was free.
- A step without `startedAt` can't be placed. It is named below the timeline instead.
- Pass only steps that have started. Update a step when it ends or tries again; the clock runs by itself.
- `lane` is who did it. Steps that overlap in one lane get their own row.
- "Slow" compares a step with `usualSeconds`, such as the median of your last runs. It needs to take at least half as long again. Without it, no step is called slow.
- "Held it up" needs `after`. It shows after the run has ended, and says so if a missing end makes it uncertain.
- Use `kind: "person"` for time spent waiting for someone. It takes up time, but doesn't count as work.
- Times come from your server and the running clock from the browser. If they can differ, pass `now` and update it yourself.
- Amounts show in US dollars unless you pass `currency`. This only shows costs. To stop a run that gets too expensive, use `spending-limit`.
