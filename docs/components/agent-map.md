# Agent Map

A map of your agents, with work that moves along the lines when it is handed over. Installs three files: the screen, `lib/agent-map.ts` with the rules, and `lib/agent-map-layout.ts`, which places the agents. The last two have no React in them, so your server can use the rules too, for example to send an alert.

```tsx
<AgentMap
  agents={[
    { id: "photos", name: "Photos", waitLimit: 180 },
    { id: "refunds", name: "Refunds" },
    { id: YOU, name: "You", person: true },
  ]}
  routes={[
    { from: "photos", to: "refunds" },
    { from: "refunds", to: YOU },
  ]}
  work={[
    {
      id: "w1",
      title: "Broken shelf, Anke Vogt",
      hops: [
        { to: "photos", sentAt: "2026-12-28T09:00:00Z", arrivedAt: "2026-12-28T09:00:01Z", startedAt: "2026-12-28T09:00:05Z" },
        { from: "photos", to: "refunds", sentAt: "2026-12-28T09:02:00Z" },
      ],
      unchecked: ["if the photo shows this shelf or an older one"],
    },
  ]}
  updatedAt={lastMessageFromServer}
  action={(jam) => (jam.reason.type === "needs-you" ? { label: "Review", onClick: openApprovals } : undefined)}
/>
```

- **Add a hop for every handover** and keep the old ones. The last hop says where the work is, and a new one makes it move.
- **Set `arrivedAt` only when the receiver confirmed it.** Until then the work stops halfway. After 60 seconds it counts as lost. Change that with `arriveLimit`.
- Work also counts as stuck when it waits for you, waits or takes longer than `waitLimit` or `workLimit` of an agent, goes back and forth between the same two agents 4 times, or was sent to an agent that stopped or that you did not list.
- **Work with something in `unchecked` stays orange wherever it goes**, also after it finished. Remove an entry when someone checked it.
- List agents in the order work normally goes. If work can go in a loop, that order decides which way is back.
- Pass the `routes` you expect. Otherwise the map only knows a line once something used it, and rearranges.
- Set `updatedAt` on every message from your server. Without news for 30 seconds the map says so, and judges nothing after the last news.
- Take finished work out of `work` when nobody needs to see it anymore. The map is made for about 12 agents.
- When there is not enough width, work flows from top to bottom.
- For what was in a handover, use `context-trail`. For the health of each agent, use `agent-board`.
