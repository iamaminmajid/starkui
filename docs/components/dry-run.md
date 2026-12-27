# Dry Run

For when a person wants to try an action before it is real. Installs two files: the screen, and `lib/dry-run.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<DryRun
  title="Close 14 inactive accounts"
  description="For real: 14 customers. Here: 3 made-up ones."
  version={action.version}
  cases={[
    {
      id: "expired",
      label: "Expired card",
      run: {
        id: "run-1",
        version: action.version,
        steps: [
          {
            id: "refund",
            label: "Refund the unused days",
            status: "worked",
            standIn: "Test mode of the payment provider",
            effects: [{ type: "change", label: "Refund", before: null, after: "€4.80", permanent: true }],
            differences: ["Test mode makes up the bank’s answer. A real bank can still refuse."],
          },
        ],
      },
    },
  ]}
  checks={checks}
  onRun={(caseId) => startDryRun(caseId)} // then pass the case back with a new run as each step ends
  onCheckedChange={(gap, checked) => saveCheck(gap.key, action.version, checked)}
/>
```

```ts
// On the server, before the real action.
const { clear, notTried, outdated, stopped, openGaps } = reviewDryRun(cases, checks, action.version)
```

- **The component doesn't protect your real data.** Your own code has to run the steps against copies, test modes or caught messages. Say in `standIn` which one it was.
- **Write `differences` yourself**, once for each stand-in. Don't let the agent judge how real its own test was.
- **Leave out what you don't know.** Without `standIn`, the step says it may have changed real data. Without `effects`, it says that what it changed was not recorded.
- Use `status: "not-tried"` with a `reason` for a step that has no test mode. Never skip it silently.
- Change `version` whenever the action changes. Older runs and checks then stop counting.
- When a step fails, the screen lists what would already be done by then. Add awkward cases, because that is where this shows up.
- Keep the same step `id` in every case. A difference with the same words then needs only one check.
- Doing well on test data is not an approval. Still ask with an approval bar, and pass it `onReject` so a person can say no.
