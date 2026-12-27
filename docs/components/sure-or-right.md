# Sure or Right

For agents that say how sure they are. It compares that with how often a person found them right, and lets someone choose how sure the agent must be before its work skips review. To pick what to check, use `spot-check`. To choose which actions run alone, use `autonomy-setting`. Installs two files: the screen, and `lib/sure-or-right.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<SureOrRight
  cases={[
    { id: "1", title: "Halden Tools, €1,450", answer: "Small equipment", sure: 0.94, verdict: "wrong", note: "Over €800, so it has to be written off.", by: "Lea" },
    { id: "2", title: "Lumen Cloud, €84", answer: "Software", sure: 0.97 }, // nobody checked it
  ]}
  noun={["invoice", "invoices"]}
  minutesEach={2}
  line={line}
  onLineChange={setLine}
  saved={saved}
  onSave={(next) => saveLine(next)}
/>
```

```ts
// On your server, for every new case. Without a sureness, or with null as the line, a person always checks.
const needsPerson = !skipsReview(invoice.sure, line)
```

- **Leave `verdict` out if nobody checked.** Those cases are counted apart and never as right. The same goes for `"unsure"`, when a person looked but could not tell.
- **Check cases at random.** If people only looked at the odd ones, the agent looks worse than it is, and the other way around. The screen can't see how they were picked.
- `sure` goes from 0 to 1. Anything else, such as 92, counts as not said, and a person always checks it.
- The likely range is a 95% Wilson range. A group is only called too sure if what it said lies outside that range, and never with fewer than 10 checked.
- It counts known mistakes from the past, not how bad they are. The next month can be different, so keep checking some of what skips review.
- The line moves in steps of five points, because finer steps would only fit the past.
- Up to a few hundred cases stay easy to read. Check on your server that this person may move the line.
