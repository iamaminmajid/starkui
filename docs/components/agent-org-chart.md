# Agent Org Chart

People and the agents they answer for, with what each agent does right now. Shows where nobody can answer, and lets a person hand an agent to someone else after seeing what that changes. Installs three files: the screen, `lib/agent-org.ts` with the rules, and `lib/agent-org-layout.ts`, which places everyone. The last two have no React in them, so your server can use the rules too, for example to warn someone before they go on holiday.

```tsx
<AgentOrgChart
  me="marta"
  people={[
    { id: "marta", name: "Marta Voss", role: "Operations", canCheck: 40 },
    { id: "jonas", name: "Jonas Adeyemi", role: "Customer service", managerId: "marta", canCheck: 30 },
    { id: "priya", name: "Priya Nair", role: "Finance", managerId: "marta", away: { until: "2027-01-04", coverId: "marta" } },
  ]}
  agents={[
    { id: "refunds", name: "Refunds", ownerId: "jonas", checks: 14, now: "Checking a photo" },
    {
      id: "bank",
      name: "Bank matching",
      ownerId: "priya",
      checks: 5,
      questions: [{ id: "q1", text: "Which of these two payments is it?", askedAt: "2026-12-28T09:00:00Z" }],
    },
    { id: "newsletter", name: "Newsletter", now: "Picking products" },
  ]}
  onHandOver={(moves) => saveOwners(moves)}
/>
```

- **Three problems come first.** Agents without a responsible person, people who are away without cover, and people who get more to check than they can. An owner who is no longer in `people` counts as nobody.
- **Too much is measured in checks, not in agents.** `checks` is how many results of an agent need a person each day, and `canCheck` is how many that person can really look at. You have to supply both. Without `checks`, the number shows a plus sign and says which agent is not counted. Without `canCheck`, it is never called too much.
- **Questions follow the cover.** While someone is away, their questions and checks go to `coverId`, and further if that person is away too. If the chain ends or runs in a circle, nobody can answer. Being away ends by itself when `until` has passed.
- **Nothing happens before confirming.** A move first shows on the chart, with the new numbers. Several can be planned together. `onHandOver` gets all of them at once. Update `agents` before its promise resolves, or the agent jumps back for a moment.
- **Being given an agent is not the same as saying yes.** Set `accepted: false` on your server until the new person has confirmed. The chart shows that as open.
- **It fits the space it has.** Branches that don't fit show only what each agent does, as small squares. When not even that fits, such as on a phone, the chart turns into an outline from top to bottom. The branches that are open are chosen once, so nothing rearranges while you read.
- **Keyboard.** The chart is one tab stop. The arrow keys move through it and show or hide names, Enter opens the details and Escape goes back. Dragging an agent onto a person is only a shortcut for the mouse.
- **It is made for up to about ten people side by side.** More still work, but as an outline.
