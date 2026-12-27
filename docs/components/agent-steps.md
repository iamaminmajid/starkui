# Agent Steps

```tsx
<AgentSteps
  working={run.status === "running"}
  steps={[
    { id: "1", label: "Read the email", status: "done", seconds: 4 },
    { id: "2", label: "Asked the warehouse", detail: "no answer after 3 tries", status: "failed", seconds: 31 },
    { id: "3", label: "Writing a reply", status: "running" },
  ]}
/>
```

- Send a step when it starts, then send it again with the same `id` when it ends.
- **Keep failed steps in the list.** The folded line then says how many failed. Say in the answer what could not be checked too.
- The time in the folded line is the sum of `seconds`. If steps ran at the same time, set `doneLabel` yourself.
- It shows what your app reports. It can't tell if a step really happened.
