# Agent Permissions

Installs two files: the screen, and `lib/agent-permissions.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<AgentPermissions groups={groups} rules={rules} onRulesChange={setRules} />
<PermissionChanges groups={groups} saved={saved} rules={rules} onSave={save} onDiscard={() => setRules(saved)} />
```

```ts
// On the server, before every action. The screen alone protects nothing.
const decision = decide(rules.refund, 84) // "allow", "ask" or "never"
```

- No rule means never. An unknown amount means ask.
- `whyAsked()` returns the reason for the approval bar, such as "€84 is over the limit of €50."
- Check on the server that the person may change permissions, and refuse changes to locked actions there too.
- A limit counts per action. Ten refunds of €50 all pass a €50 limit, so add your own daily limit if that matters.
