# Spending Limit

What the AI itself costs during a run. For limits on what an agent may do, such as refunds, use `agent-permissions`. Installs two files: the screen, and `lib/spending-limit.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<SpendingLimit
  limit={2}
  maxLimit={10}
  state="running"
  costs={[
    { id: "1", label: "Read the price lists", status: "done", cost: 1.31, maxCost: 1.5 },
    { id: "2", label: "Read the reviews", status: "waiting", maxCost: 0.8 },
  ]}
  onLimitChange={(limit) => saveLimit(limit)}
  onAllowUnknown={(stepIds) => allowUnknown(stepIds)}
  onStop={() => stopRun()}
/>
```

```ts
// On the server, before every step. The screen alone stops nothing.
const check = checkNextStep(limit, costs)
if (!check.ok) return waitForPerson(check)
```

- **It pauses before a step, not in the middle of one.** So the limit only holds if `maxCost` is true. Work it out from the token limit and price you send with the request, and include retries.
- **Leave out what you don't know.** A finished step without `cost` counts with its `maxCost` and shows as not reported. Without either, the run pauses and a person has to allow it. Then set `allowedUnknown` on that step.
- If steps run at the same time, check and mark each one as running in one go on your server. Otherwise two steps can both take the last of the money.
- Check on your server too that this person may raise the limit, and by how much. `maxLimit` only guides the screen.
- List the steps that haven't started, too. That is how it says early where the run may pause, and what finishing can cost.
- Amounts show in US dollars unless you pass `currency`, such as `"EUR"`.
- `cost` is what you pass in. Compare it with your provider's bill now and then, because this can't.
