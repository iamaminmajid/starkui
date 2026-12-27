# Test Results

Installs two files: the screen, and `lib/test-results.ts` with the rules. The rules file has no React in it, so your build can use the same one.

```tsx
<TestResults
  before={{ name: "Prompt 11" }}
  after={{ name: "Prompt 12" }}
  cases={[
    {
      id: "late-refund",
      title: "Refund asked after 40 days",
      input: "My shelf is damaged. Can I have my money back?",
      expected: "Says no, because damage has to be reported within 14 days.",
      before: { answer: "I can’t refund it now.", verdict: "right", checkedBy: "Rule", seconds: 2.4, cost: 0.0036 },
      after: { answer: "I’ve started a full refund.", verdict: "wrong", checkedBy: "Rule", note: "Refunded after 14 days" },
    },
  ]}
  grades={grades}
  onGradesChange={setGrades}
/>
```

```ts
// In your build, to stop a version that got worse or is not proven better.
const { winner, settled } = compareVersions(cases, grades)
if (winner !== "after" || !settled) process.exit(1)
```

- **Use `verdict: null` when something could not be checked**, and say why in `note`. It shows in orange and is never counted. Leave `verdict` out only while the test is still running.
- A version that crashes or times out often can look better than it is if you pass `null`. Pass `"wrong"` if no answer is a failure for you.
- **It names a winner only if the difference is unlikely to be chance** (exact McNemar test, below 5%). That takes at least 6 cases that changed. "So far" means the unchecked cases could still undo the result.
- It counts cases, not how bad they are. One wrong refund can matter more than nine better answers, so what got worse is always listed first.
- Each case is one answer per version. Models can answer differently each time, so test important cases more than once.
- What a person marks wins over the automatic check. Store `grades` yourself. Leave out `onGradesChange` to only show the results.
- `cost` shows in US dollars unless you pass `formatCost`.
