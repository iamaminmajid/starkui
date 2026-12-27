# Agent Question

For when the agent can't decide alone. Every answer shows its result and its doubts before the person picks one.

```tsx
<AgentQuestion
  question="How should the present get to Graz?"
  reason="On time costs extra, and I have no rule for that."
  options={[
    {
      id: "new",
      label: "Send a second parcel",
      outcome: "Arrives 30 December. Costs us €6.90.",
      steps: [{ label: "Send a new set to Graz" }, { label: "Refund the shipping", asksFirst: true }],
      unchecked: "if the first parcel can still be stopped.",
      suggestedBecause: "it is the only way to be there in time.",
    },
    { id: "redirect", label: "Redirect the parcel", outcome: "Arrives 4 January. Free." },
  ]}
  untilAnswered="Until you answer, the parcel keeps going to Vienna."
  onAnswer={({ optionId, text }) => sendToAgent(optionId, text)}
/>
```

- **An answer is not an approval.** Mark steps that can't be undone with `asksFirst`, and really ask again with an approval bar. The label alone stops nothing.
- The suggestion is never picked for the person.
- With an own answer, `optionId` is `null` and `text` holds the person's words. Turn this off with `allowOwnAnswer={false}`.
- If `onAnswer` fails, the answer may still have arrived, so your server should ignore a second answer to the same question.
- `steps` is what the agent plans, not a promise. Show what it really did afterwards, for example with `AgentSteps`.
