# Agent Profile

One agent on one page. It sums up `agent-permissions` and `corrections-log`, and links to them. Installs two files, plus `agent-permissions`: the screen, and `lib/agent-profile.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<AgentProfile
  name="Support"
  purpose="Answers customers about orders and refunds."
  owner="Lea Brandt"
  groups={groups} // the same as for AgentPermissions
  rules={rules}
  records={{ refund: { total: 26, checked: 14, corrected: 5 }, read: null }}
  access={[
    { id: "orders", label: "Orders", level: "change", lastUsed: "2026-12-26T09:00:00Z" },
    { id: "carrier", label: "Carrier account", level: "unknown", detail: "The carrier does not say what this key allows." },
  ]}
  periods={[
    { from: "2026-12-14", total: 18, checked: 10, corrected: 2 },
    { from: "2026-12-20", total: 19, checked: 11, corrected: 4 },
  ]}
  mistakes={summarizeMistakes(mistakes, corrections)} // from the corrections log, optional
  onOpenPermissions={(actionId) => openPermissions(actionId)}
  onOpenCorrections={(mistakeId) => openLog(mistakeId)}
/>
```

- **Leave out what you don't know.** An action without a record, an agent without an owner and access with `level: "unknown"` all show in orange. Use `null` in `records` for actions with nothing to correct, such as reading.
- `total` counts everything it did, `checked` what a person looked at, and `corrected` the checked ones they had to fix. Count each run once.
- An action that the agent does alone is pointed out when one in five checks needed a correction. Change that with `oftenFrom`. With fewer than 5 checks (`minChecked`) it isn't judged at all.
- **Take `access` from the systems themselves**, not from what the agent says about itself. The profile only shows it and blocks nothing.
- It shows one agent's rules. If your agents have different rules, pass the ones for this agent.
