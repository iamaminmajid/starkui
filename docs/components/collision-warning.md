# Collision Warning

For when two agents are about to change the same thing and neither has done it yet. If someone already changed the value after the agent read it, use `record-changes`. Installs two files: the screen, and `lib/agent-collision.ts` with the data types and rules. The rules file has no React in it, so your server can use the same one.

```tsx
<CollisionWarning
  collision={{
    thing: "Price of the oak storage set",
    now: "€129.00",
    changes: [
      {
        id: "sale",
        agent: "Winter sale",
        action: "Set the price to €99.00",
        held: true,
        ifFirst: { value: "€99.00", end: "€109.00" },
      },
      {
        id: "supplier",
        agent: "Supplier prices",
        action: "Raise the price by €10.00",
        held: true,
        unchecked: "when the increase starts.",
        ifFirst: { value: "€139.00", end: "€99.00", lost: true },
      },
    ],
  }}
  progress={progress}
  onDecide={(decision) => release(decision)}
/>
```

- **The warning stops nothing.** Your server has to notice the collision and hold both agents. Set `held: true` only once an agent really stopped; otherwise the screen says that it may still write.
- `value` is the result of that change alone, `end` is the result once both went. Set `lost` if the second change overwrites the first completely.
- **Leave out `ifFirst` if you can't work out the result.** It then shows as not known.
- Check `isCurrent(collision, decision)` on your server before you let an agent go. It is false if a plan or the value changed after the person decided.
- The second agent must read the value again before it writes, or it works with the old one.
- After the decision, pass `progress` with the value you read back. A value that differs from what the person was told, or that nobody read back, is marked.
- `skipSecond` means the other change should not happen at all. Hide that choice with `allowSkip={false}`.
- Two agents at a time. For three, settle two first, then show the next pair.
