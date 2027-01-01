# Option Space

For names, texts or pictures an AI makes in large numbers, when they all start to feel the same. For a few finished results side by side, use `compare-attempts`. Installs the map with its parts, and two files in `lib/option-space`.

```tsx
<OptionSpace
  title="Night train names"
  what={{ one: "name", many: "names" }}
  defaultIdeas={ideas}
  defaultDirections={{ across: { from: "safe", to: "bold" }, up: { from: "short", to: "long" } }}
  suggestions={[{ from: "cold", to: "warm" }]}
  judge={async function* ({ direction, ideas, examples, signal }) {
    yield* askWhereTheySit(direction, ideas, examples, signal)
  }}
  make={async function* ({ words, nearest, ideas, signal }) {
    for await (const text of askForIdea(words, nearest, ideas, signal)) yield { text }
  }}
  onUse={(kept) => save(kept)}
  unchecked="Nobody checked if these names are taken."
/>
```

- **Where an idea sits is the AI’s opinion.** Send `give` when it isn’t sure, and the map shows how far off it could be. Send `at: null` when it can’t say, and the idea shows as not placed.
- People can move an idea. Their place always wins, and comes back to `judge` in `examples`, so the AI can learn from it.
- `judge` runs again for every new direction, for all ideas. Yield them one by one, so the map fills while people watch.
- `make` gets the spot in words and the closest ideas. Each piece you yield replaces the one before, so send the whole text so far.
- After making an idea, the map asks `judge` where it really sits. That can be somewhere else than the spot the person picked.
- Use `unchecked` for what nobody checked about all ideas, and the field with the same name for a single one.
- `defaultIdeas` is only read once. Use a `key` to start over, and `onIdeasChange` to store them.
- It is 46rem tall. Give it another height with `className`, at least 34rem.
