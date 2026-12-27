# Run History

Installs two files: the screen, and `lib/run-history.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<RunHistory
  runs={[
    {
      id: "r1",
      title: "Refund Mira Osei",
      agent: "Support",
      startedAt: "2026-12-24T09:12:00Z",
      outcome: "done",
      result: "€84.00 went back to the original card.",
      cost: 0.11,
      approval: { type: "person", name: "Lea Brandt", at: "2026-12-24T09:15:00Z" },
      openPoints: [{ id: "1", label: "If a replacement was already sent", detail: "The warehouse did not answer." }],
    },
  ]}
  onCheckedChange={(run, point, checked) => saveCheck(run.id, point.id, checked)}
/>
```

- **Leave out what you don't know.** A run without `cost` is named next to the total. A run without `approval` shows as not checked.
- Use `outcome: "unconfirmed"` when a request got no answer. It stays under "Not checked" until you pass a new outcome.
- `cost` is what the AI cost, not the money it moved. It shows in US dollars unless you pass `formatCost`.
- In `onCheckedChange`, store who checked it and pass the runs back with `checkedBy`. Take the name from your server's login, not from the browser.
- Set `onLoadOlder` while older runs exist. Counts, totals and search only cover the runs you passed in, and the screen says "loaded so far".
