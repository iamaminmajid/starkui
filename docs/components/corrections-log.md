# Corrections Log

Installs two files: the screen, and `lib/corrections.ts` with the rules. The rules file has no React in it, so your server can use the same one, for example to warn someone when a mistake returns.

```tsx
<CorrectionsLog
  from="2026-11-26"
  to="2026-12-26T23:59:59"
  periodLabel="in the last 30 days"
  coverage={{ checked: 48, total: 79 }}
  mistakes={[
    {
      id: "part-refund",
      label: "Refunds the full order when one item is broken",
      fix: { text: "Refund only the damaged item.", at: "2026-12-12", checkedSince: 21 },
    },
  ]}
  corrections={[
    {
      id: "c1",
      at: "2026-12-25T11:00:00",
      person: "Lena",
      run: { id: "r1", title: "Refund Tomas Lind" },
      field: "Refund amount",
      before: "€126.00",
      after: "€42.00",
      mistakeId: "part-refund",
      sortedBy: "agent",
    },
  ]}
  onSort={(id, mistakeId) => saveKind(id, mistakeId)}
  onSaveFix={(mistakeId, text) => saveFix(mistakeId, text)}
/>
```

- **Set `sortedBy: "agent"` when the AI picked the kind of mistake.** It shows as not checked until a person confirms or changes it. In `onSort`, store it with `sortedBy: "person"`.
- **Pass `coverage`**, or the log can't say how much work nobody checked. Mistakes in that work never show up here.
- `onSaveFix` only gives you the text. Your app has to add it to the agent’s instructions, then pass it back as `fix`.
- A fix shows as "not checked since" until `checkedSince` is above 0. That is how many runs a person checked after the fix.
- Set `workedAt` if the agent did the work long before it was corrected. Otherwise old work that is corrected after a fix looks like the mistake came back.
- A mistake without a fix is marked from 3 runs on. Change that with `repeatsFrom`. Several corrections in one run count once.
