# Two Futures

For people who build agents and ask if a different step would have saved a bad run. They pull out one step, change it, and compare both results. For going back in a real run, use `checkpoints`. Installs the view with its parts, the `diff` package, `approval-bar`, and the files in `lib/two-futures`.

```tsx
<TwoFutures
  title="Plan the spring reorder"
  run={run}
  rerun={async function* ({ before, step, changes, purpose }, signal) {
    for await (const event of playFrom(before, step, signal)) yield event
  }}
  onFuturesChange={saveFutures}
  onKeep={(future) => useResult(future.id)}
/>
```

- **A rerun must not do anything outside the run.** No emails, no orders. Send such a step with the status `held`, and the screen says that it didn’t happen.
- An agent can give another answer without any change. That is why people can play the run again unchanged, three times by default. What also changes then is marked as chance. Three runs are a hint, not a proof.
- Use the same step `id` in every rerun for the same step. Steps without `fields` can’t be changed.
- Send `reads` with the steps, or nobody can follow how a change led to a difference.
- Send each step when it starts and again when it ends, then the result. Throw an error if the run fails.
- `unchecked` on a step or a part of the result shows what the agent couldn’t verify.
- Without `onKeep` there is nothing to choose, only to compare.
- It is 46rem tall. Give it another height with `className`, at least 34rem.
