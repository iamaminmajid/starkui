# Context Trail

For agents that work one after another. Follows each fact from the agent that found it to the last one, and shows where it was lost, changed or passed on without its doubt. Installs two files: the screen, and `lib/context-trail.ts` with the data types and rules. The rules file has no React in it, so your server can use the same one.

```tsx
<ContextTrail
  trail={{
    agents: [
      { id: "read", name: "Reading", status: "done" },
      { id: "book", name: "Booking", status: "done", message: "Book a van for Thursday. 2 pallets." },
    ],
    facts: [
      {
        id: "door",
        text: "The back entrance is closed until 10:00.",
        foundBy: "read",
        source: { title: "Email", meta: "4 January" },
        received: { book: null },
        effect: "The van is planned for 8:00.",
      },
    ],
  }}
  onAcceptedChange={(factId, agentId, accepted) => saveAccepted(factId, agentId, accepted)}
  onRunAgain={(rerun) => startAgents(rerun)}
/>
```

- **It only knows the facts you pass in.** You have to list what each agent found and what the next one got. What the first agent overlooked can't show up here.
- In `received`, use `null` for lost and `{ leftOut: "…" }` when the agent gave a reason. **Leave the agent out when you don't know.** It then shows as not recorded, not as fine.
- Other words count as changed until someone compared the meaning. Set `sameMeaning` to who did. Don't let the agent that changed the words vouch for itself.
- A fact with `unchecked`, or without a `source`, must be passed on with `unchecked: true`. Otherwise the doubt counts as lost.
- `onRunAgain` gets the agents to start again and the facts to give them, in the first words and with the doubt. `startRerun()` returns the trail to show meanwhile. Running again doesn't undo what the agents already sent or changed.
- In `onAcceptedChange`, store who said it was fine in `fact.accepted`. Take the name from your server's login, not from the browser.
- `reviewTrail(trail).open` lists what nobody settled, so your server can stop an action until it is empty.
