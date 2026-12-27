# Checkpoints

Installs two files: the screen, and `lib/checkpoints.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
const [checkpoints, setCheckpoints] = useState<Checkpoint[]>([
  { id: "start", label: "Run started", time: "09:02", steps: [{ id: "1", label: "Matched open orders", status: "done" }] },
  {
    id: "approved",
    label: "You approved the email",
    time: "09:11",
    steps: [
      {
        id: "2",
        label: "Sent the email",
        status: "done",
        effects: [{ id: "email", label: "Email to 212 customers", undo: "no", note: "You can only send a correction." }],
      },
    ],
  },
])

<Checkpoints
  checkpoints={checkpoints}
  onRewind={async (plan) => {
    const { undone } = await rewindOnServer(plan.to.id) // ids of what was really undone
    setCheckpoints(applyRewind(checkpoints, plan.to.id, { undone, time: "09:20" }))
  }}
/>
```

- **The component undoes nothing itself.** Your server stops the agent, puts things back and reports the ids that worked. Anything missing from `undone` shows as not confirmed.
- **Give every change outside the run an `effect`.** The screen can’t warn about a change it wasn’t told about.
- Use `undo: "unknown"` when you aren’t sure. The effects of a step that failed or is still running always count as unknown.
- After rewinding, tell your agent about `rewound.stays` and `rewound.unconfirmed`. Otherwise it may send the same email twice.
- If the agent does more during the countdown, the rewind is canceled and the person has to look again.
- Effect ids must be unique across the whole run.
