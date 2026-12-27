# Agent Team

Installs two files: the screen, and `lib/agent-team.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<AgentTeam
  lead={{
    id: "lead",
    name: "Lead",
    task: "Recommend one carrier",
    status: "done",
    parts: [{ id: "pick", title: "Take Nordfracht", content: "It is the cheapest.", uses: ["cost"] }],
  }}
  agents={[
    {
      id: "prices",
      name: "Prices",
      task: "Work out the cost per parcel",
      status: "done",
      steps: [{ id: "1", label: "Read 3 price lists", status: "done", seconds: 21 }],
      parts: [{ id: "cost", title: "Cost per parcel", content: "€4.10", checks: [{ by: "lead", how: "Worked it out again." }] }],
    },
  ]}
  onCheckedChange={(partId, checked) => saveCheck(partId, checked)} // add or remove a check with by: YOU
/>
```

```ts
// On the server, before acting on the result.
const { finished, unchecked, problems, missing, needsYou } = reviewTeam([lead, ...agents])
```

- **An agent that checks its own work doesn't count.** Only a check by another agent or a person does, and the newest one decides.
- **Remove a part's checks when you change its content.** The component can't see that a check is out of date.
- Say in `uses` which parts a result was made from. If one of them isn't confirmed, the result says so, also several handovers later.
- An agent that ends without handing anything over shows as missing, unless it checked the work of others.
- While the team works, unchecked parts stay gray. They turn orange when everyone has finished.
- Use `passed: false` for a check that found something wrong, and say what in `how`.
- Part ids must be unique across the whole team. One level only: agents can't have their own agents yet.
