# Plan Review

For the time before the agent starts. The person sees each step, what it changes and what the agent couldn't check, then removes steps, rewrites them or asks to be asked first. Installs two files: the screen, and `lib/plan-review.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
const [edits, setEdits] = useState(noEdits)

<PlanReview
  title="Refund the shipping for late parcels"
  goal="I understood “late” as past the promised date."
  steps={[
    { id: "list", label: "List the late parcels", changes: null },
    {
      id: "skip",
      label: "Leave out people already refunded",
      changes: null,
      needs: ["list"],
      unchecked: "refunds promised by phone.",
      ifRemoved: "Some people could then be refunded twice.",
    },
    { id: "pay", label: "Refund the shipping", changes: "Pays back €6.90 each.", canUndo: false, asksFirst: true, needs: ["skip"] },
  ]}
  edits={edits}
  onEditsChange={setEdits}
  locked={status !== "waiting"}
/>
<ApprovalBar title="Start the plan" approveLabel="Start" disabled={!canStart(steps, edits)} onStatusChange={setStatus} onApprove={() => start(edits)} />
```

- **Run `finalPlan(steps, edits)`, never `steps`.** Send only `edits` from the browser. Your server builds the plan from the steps it stored, and checks `canStart()` again.
- **Leave out `changes` or `canUndo` if you don't know them.** They then show as not checked. `changes: null` means the step only reads.
- Fill in `needs`, or removing a step can break a later one without anyone noticing. A step whose input was removed blocks the start until the person puts it back, removes that step too, or runs it without.
- A rewritten step shows as not checked, and `finalPlan()` drops what the agent said about it. To have the agent check it, let it write a new plan and start again with `noEdits`.
- `asksFirst` is only a label. Really stop there and ask, for example with an approval bar. A person can add it to a step, but can't take away the agent's own.
- Steps can't be added or reordered yet.
