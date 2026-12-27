# Human Handoff

For when the agent gives up. This is a handoff from an agent to a person, not from one agent to another. Installs two files: the screen, and `lib/human-handoff.ts` with the data types and rules. The rules file has no React in it, so your server can use the same one.

```tsx
<HumanHandoff
  handoff={{
    title: "Find the missing refund",
    reason: "I stopped because the bank only answers a named contact.",
    open: [{ id: "where", question: "Where is the money now?", who: "Priya in finance" }],
    changes: [{ id: "reply", label: "Told Tomas we are looking into it" }],
    known: [{ id: "sent", text: "We sent €129.00.", source: { title: "Payments", excerpt: "Status: sent." } }],
    tried: [{ id: "bank", label: "Asked the bank", result: "They refused.", outcome: "failed" }],
  }}
  onTakeOver={() => assignToMe()}
  onGiveBack={({ answers, unanswered }) => restartAgent(answers, unanswered)}
  onSolved={({ answers, unanswered }) => close(answers, unanswered)}
/>
```

- **Leave out `changes` if you don't know them.** The person is then told to check. An empty list means nothing was changed.
- A fact without a `source`, or with `checked: false`, shows as not checked.
- A person can mark it as solved with questions still open. It keeps saying so, and `unanswered` lists them.
- Giving back needs at least one answer, or the agent would get stuck in the same place. Leave out `onGiveBack` to hide the button.
- Two people can press "Take over" at once. Let your server decide, reject the second one, and pass `takenBy` to show who has it.
- `handoffToText()` turns it into plain text, for a ticket or the agent's next prompt. The Copy button uses it too.
