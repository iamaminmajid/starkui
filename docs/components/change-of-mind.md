# Change of Mind

For seeing how one agent got to its answer. If several agents answer, use `agent-vote`. Installs two files, plus `sources`: the screen, and `lib/change-of-mind.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<ChangeOfMind
  question="Why did the lamps break?"
  answers={[
    { id: "road", text: "Broken on the way" }, // drawn on the left
    { id: "packing", text: "Packed badly" }, // drawn on the right
  ]}
  sources={[
    { id: "photos", title: "Customer’s photos", excerpt: "One corner of the box is pushed in." },
    { id: "bench", title: "Packing record", excerpt: "Packed without inner padding." },
  ]}
  moments={[
    { id: "1", at: "after 20s", answerId: "road", sureness: "sure", evidence: [{ sourceId: "photos", pointsTo: "road" }] },
    { id: "2", at: "after 1 min", answerId: "packing", sureness: "fairly", evidence: [{ sourceId: "bench", pointsTo: "packing" }] },
    { id: "3", at: "after 6 min", answerId: "road", sureness: "fairly", said: "Are you sure?" }, // nothing explains this one
  ]}
  working={false}
/>
```

- **How sure it is comes from the agent itself.** It is only shown in words, and the screen says that nobody measured it. If your model gives you a number, turn it into `leaning`, `fairly` or `sure`, and leave `sureness` out if it said nothing.
- Add a moment each time the agent reads something or answers again, also when its view stays the same. Leave `evidence` empty if it read nothing. **Don’t fill it in afterwards**, or a shift without a reason looks like one with a reason.
- A shift is orange when nothing new and checked explains it: it read nothing, only read the same thing again, or what it read speaks for something else. A first guess is gray and dashed.
- Put what a person wrote in `said`. The screen then shows when the agent only gave in to them.
- `pointsTo` says which answer a passage speaks for. If the agent fills it in itself, it can be wrong. Without it, any new, checked source counts as a reason.
- A source with `basedOn` repeats another one, so both count as one.
- `readMind()` and `summarizeMind()` return the same facts, for example to hold back an answer that `isUnbacked()`.
