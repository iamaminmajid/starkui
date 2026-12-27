# Agent Board

Every agent that is running now. Installs two files: the screen, and `lib/agent-board.ts` with the rules. The rules file has no React in it, so your server can use the same one, for example to send an alert.

```tsx
<AgentBoard
  agents={[
    {
      id: "a1",
      task: "Match payments to invoices",
      agent: "Billing",
      startedAt: "2026-12-26T09:00:00Z",
      step: "Matching payments from 18 December",
      signals: ["2026-12-26T09:03:10Z", "2026-12-26T09:03:18Z"],
      unchecked: ["3 payments have no invoice number"],
    },
    { id: "a2", task: "Close the books", agent: "Billing", waitsFor: "a1" },
    { id: "a3", task: "Refund Mira Osei", agent: "Support", asks: { question: "May I refund €84.00?", action: "Review" } },
  ]}
  updatedAt={lastMessageFromServer}
  onAnswer={(agent) => openRun(agent.id)}
  onGiveTime={(agent, until) => saveGivenUntil(agent.id, until)}
/>
```

- **An agent that hangs can’t say so.** The board calls it stuck when it is quiet for more than 2 minutes, tries the same step 4 times, waits for an agent that is gone, or waits in a circle. Change the first two with `quietLimit` and `attemptLimit`, and set `quietLimit` on an agent whose step is slow.
- **Send `signals` for real activity only**, such as a tool call or new text. A timer that says “still here” hides a stuck agent.
- Set `updatedAt` on every message from your server, also when nothing changed. Without news for 30 seconds the board says it is not live, and it stops calling quiet agents stuck.
- Times are compared with the clock of the person’s computer. If that clock is wrong, the board is too.
- `onAnswer` only opens something. Ask there with an `approval-bar` or an `agent-question`.
- `givenUntil` hides a stuck agent until that time. It does not change what the agent does.
- Rows stay in place while the pointer moves over them, so nothing jumps away under a click.
- Take an agent out of the list when it ends, and show it in `run-history`.
- Add your own buttons with `renderActions`, and what opens below a working agent with `renderDetails`.
