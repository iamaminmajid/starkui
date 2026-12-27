# Compare Attempts

For trying one task several ways and letting a person pick a result. If the agents answered a question and only some points differ, use `agents-disagree` instead. Installs two files: the screen, and `lib/attempts.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
const [pickedId, setPickedId] = useState<string | null>(null)

<CompareAttempts
  task="Plan Monday’s route"
  measures={[
    { id: "km", label: "Driving", better: "less", format: (value) => `${value} km` },
    { id: "cost", label: "Cost", better: "less", limit: 500, format: (value) => `€${value}` },
  ]}
  attempts={[
    {
      id: "one",
      name: "One van",
      status: "done",
      values: { km: { value: 238 }, cost: { value: 372 } },
      preview: <RouteMap id="one" />,
    },
    {
      id: "two",
      name: "Two vans",
      status: "working",
      now: "Placing stop 8 of 10",
      values: { km: { value: 230 }, cost: { value: 457, checked: false } },
      unchecked: ["Whether a second van is free"],
      preview: <RouteMap id="two" />,
    },
  ]}
  pickedId={pickedId}
  onPick={setPickedId}
  onStop={(id) => stopAgent(id)}
/>
```

```ts
tradeOffs(attempt, attempts, measures) // { gains, losses } next to the strongest other attempt
```

- **There is no overall winner.** “Best” is only said for one measure at a time, and a person weighs them.
- **Picking doesn’t stop the others by itself.** The button says that it does, so stop the agents that still work in `onPick`.
- `onPick` gets `null` when the person undoes the pick. Set `locked` once the result was used.
- A value with `checked: false` is an estimate. It is never the best, and it is listed as not checked.
- A value past its `limit` is never the best either. The person can still pick that attempt, after a warning.
- “Nothing reported” means that the attempt named nothing in `unchecked`. It doesn’t mean that everything was checked.
- `format` is also used for the difference between two values, so it has to work for small numbers.
- Send new `values` and a new `preview` while an attempt works. The bars move with them.
- Use two to four attempts. On a phone, a fourth one scrolls sideways.
