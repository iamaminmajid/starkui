# Crowd Test

For a support or phone agent that you test with many simulated customers, to see where they get stuck before a new version goes live. For a comparison case by case, use `test-results`. Installs the station, and three files in `lib/crowd-test` with the rules and the drawing.

```tsx
<CrowdTest
  title="Order support, version 12"
  steps={[
    { id: "hello", name: "Say hello" },
    { id: "find", name: "Find the order" },
    { id: "solve", name: "Solve it" },
  ]}
  customers={results}
  running={running}
  onJudge={(id, result) => saveResult(id, result)}
  onRerun={(ids) => runAgain(ids)}
/>
```

- It shows the results of a test. It doesn’t simulate customers and doesn’t run your agent.
- **“Helped” counts only with `checkedBy`**, such as an order record. Without it, the customer counts as not checked, and the share of helped customers shows as a range.
- Use the same words in `reason` for the same cause. Customers are grouped by it.
- Use `kind` for what customers have in common, such as “No order number”. The screen shows which kind gets stuck most.
- Simulated customers are not real ones. A good result here doesn’t prove that real people get through.
- Pass a longer list as more results come in, with `running` on. Give customers that run again a later `startedAt`, and they walk in once more.
- Above 1,500 people, only some are drawn. The numbers always count everyone.
- `parseCrowdFile` reads results from a JSON file and says in words what is wrong with it.
- It is 46rem tall. Give it another height with `className`, at least 34rem.
