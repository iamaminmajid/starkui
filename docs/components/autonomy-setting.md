# Autonomy Setting

One level for everything, where `agent-permissions` sets one kind of action at a time. Each past action is a mark that moves between “Does it alone”, “Asks first” and “Not allowed” as the level changes. Installs two files, plus `agent-permissions`: the screen, and `lib/autonomy.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<AutonomySetting
  levels={[
    { id: "asks", label: "Asks first", rules: { refund: { mode: "ask" } } },
    { id: "routine", label: "Routine alone", rules: { refund: { mode: "allow", limit: 50 } } },
  ]}
  value={level}
  onValueChange={setLevel}
  saved={saved}
  onSave={(id) => saveLevel(id)}
  kinds={[{ id: "refund", label: "Refund an order", limit: { default: 50, prefix: "€" } }]}
  exceptions={{ delete: { mode: "never" } }}
  actions={[{ id: "1", title: "Refund Emil Berg €24", kind: "refund", amount: 24, day: "2026-12-14" }]}
  days={["2026-12-14", "2026-12-15"]}
/>
```

```ts
// On the server, before every action. The screen alone protects nothing.
const decision = decide(rulesFor(level, exceptions).refund, 84) // "allow", "ask" or "never"
```

- **Leave out what the log doesn’t have.** Without a `kind`, or without an amount where a limit needs one, an action shows as “Can’t tell” and the number of questions becomes a range. Never fill in 0.
- `exceptions` are the rules someone set by hand. They win over every level, so pass company rules here too.
- Add `person` when someone refused or undid an action. The screen warns if the agent would now do it alone.
- It sorts what the agent did. With other rules it may have acted differently, and the screen says so.
- Pass every action of the period, not a selection. Up to about 150 stay easy to read.
- Check on your server that this person may change the level.
