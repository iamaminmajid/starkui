# Request Sorting

For an agent that reads incoming requests and sends each one to an agent or a team. A person can see why, and move a request somewhere else. Installs three files: the screen, `lib/request-sorting.ts` with the rules, and `lib/request-sorting-rails.ts` for the movement. The last two have no React in them, so your server can use the rules too.

```tsx
<RequestSorting
  teams={[
    { id: "refunds", name: "Refunds", now: "Checking a return" },
    { id: "invoices", name: "Invoices" },
    { id: "care", name: "Customer care", people: true },
  ]}
  requests={[
    {
      id: "r1",
      from: "Bakery Nowak",
      channel: "mail",
      text: "We were charged twice, once by card and once by bank transfer.",
      receivedAt: "2026-12-28T09:00:00Z",
      words: ["charged twice"],
      kind: "Charged twice",
      moves: [{ to: "refunds", by: SORTER, at: "2026-12-28T09:00:06Z", reason: "The customer wants money back." }],
      unchecked: ["If the bank transfer arrived"],
    },
  ]}
  onMove={(ids, to) => saveMove(ids, to)}
/>
```

- **Add a move for every place a request goes to** and keep the old ones. The last move says where it is, and a new one makes it travel there.
- **When the sorter isn’t sure, move the request to `HELD`** and put the teams it could not choose between in `between`. It then waits in sight for a person, instead of going to the best guess.
- When a team sends a request on, add a move with the id of that team as `by`. That is how the screen knows it was in the wrong place first.
- `onMove` gets the ids and the new place. Store it, then pass the requests back with the new move. `moveRequests` does that for your own state. If `onMove` rejects, nothing moves and the screen says so.
- **After a move, it lists what the sorter put in the old place for the same reason**: the same `kind`, or the same entry in `words`. That is a hint, not a finding, so nothing moves before the person picks it. Finished requests are listed too, but not picked. Keep them in `requests` as long as they should be found.
- `words` must be exact words from the text. The screen says so when the sorter names words that are not in it.
- Set `readingAt` when the sorter starts to read, and `words` and `kind` as soon as it has them. They show before the request leaves.
- Set `stopped` with a sentence when the sorter does not run. A person can still sort by hand.
- Dragging works with a mouse or a pen. With a keyboard or a finger, open a request and pick a team.
- Your server must still check that the person may move a request.
- For work that passes between agents, use `agent-map`. For what waits for a yes, use `approval-inbox`.
