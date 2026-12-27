# Run Controls

Installs two files: the controls, and `lib/run-controls.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<RunControls
  state="stopped"
  steps={[
    { id: "orders", label: "Find the orders", status: "done", detail: "221 in Hamburg" },
    {
      id: "email",
      label: "Email the customers",
      status: "interrupted",
      effects: [
        { id: "sent", label: "Emailed 84 customers", undo: "no", happened: "yes" },
        { id: "moving", label: "Email to 4 more customers", undo: "no" },
      ],
    },
    { id: "close", label: "Close the questions", status: "waiting" },
  ]}
  onPause={() => pause(runId)}
  onResume={() => resume(runId)}
  onStop={() => stop(runId)}
  onRetry={({ fromStepId, leaveOut, again }) => retry(runId, fromStepId, leaveOut, again)}
/>
```

- **The component stops nothing itself.** Your server does, and then passes the new `state`. Use `pausing` and `stopping` until the agent has really stopped.
- **Retrying takes nothing back.** Your server must skip everything in `leaveOut`, or customers get the same email twice. Use `checkpoints` to put things back.
- Give everything a step did outside the run an `effect`. The screen can't warn about something it wasn't told about.
- Without `happened`, a finished step counts as having done it. For a step that failed or was cut off, nobody knows, so the person has to decide before a retry.
- Set `safeToRepeat` only if doing it twice changes nothing.
- `applyRetry()` gives you the steps for the new try and keeps what was already done. If a step does something again, give that a new effect `id`.
- Return a promise from each callback and reject it if the request failed. The person then sees that the agent may still be working.
- Leave out a callback to hide its button. Check on the server too that the person may do it.
