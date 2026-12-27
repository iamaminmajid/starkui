# Plan and Reality

For the time after the start. The plan is a dotted line, and what the agent did is drawn over it while it works. Use `plan-review` to approve a plan, and `agent-steps` if there is no plan. Installs two files: the screen, and `lib/plan-and-reality.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<PlanAndReality
  state="done"
  plan={[
    { id: "read", label: "Read the price list" },
    { id: "prices", label: "Update 40 prices" },
    { id: "check", label: "Compare 5 prices in the shop" }, // never done, so it shows as skipped
  ]}
  steps={[
    { id: "1", planned: "read", label: "Read the price list", status: "done" },
    {
      id: "2",
      planned: "prices",
      label: "Update 37 prices",
      matches: false,
      reason: "3 products are no longer sold",
      changes: "37 prices are live in the shop",
      canUndo: true,
      agreedBy: "Jonas",
      status: "done",
    },
    { id: "3", planned: null, label: "Hide 3 products", status: "done" }, // not planned, and no reason
  ]}
  onAskWhy={(id) => askAgent(id)}
/>
```

- **Store the plan at the start and don’t update it.** If the agent rewrites its plan and you pass the new one, the differences disappear. What `finalPlan()` from plan review returns fits as it is.
- **Leave out what you don’t know.** Without `reason`, `changes`, `canUndo` or `agreedBy`, a difference shows as something to check. Use `planned: null` for a step that really wasn’t planned, and leave `planned` out if nobody said.
- Pass steps in the order they happened. Add one when it starts, and update it when it ends.
- `matches` says if a step did what the plan says. Without it, only the same wording counts as the same step. If the agent fills it in itself, it can be wrong.
- Reasons are the agent’s own words. Nobody checked them. Set `reasonOnRequest` if it only gave one after a person asked, and the screen says so.
- While the run goes on, a step the agent went past says “Not done yet”. It only counts as skipped once the run is over, or when you list it in `skipped`.
- If two steps changed places, one of them counts as moved: the one with a reason, or else the later one.
- This only shows differences. To stop an agent from leaving its plan, check each step on your server before it runs.
- `comparePlan(plan, steps, skipped, state)` returns the same facts for your server.
