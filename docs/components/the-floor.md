# The Floor

For many agents that share the work, such as claims or orders, when somebody has to see where it piles up and since when. For who passes what to whom, use `agent-map`. Installs the building with its drawing, the files in `lib/the-floor` with the rules, and `agent-map`, which it shares two helpers with.

```tsx
<TheFloor
  title="Bike claims"
  rooms={[
    { id: "intake", name: "Intake" },
    { id: "photos", name: "Photo check", waitLimit: 600 },
    { id: YOU, name: "You" },
  ]}
  agents={[{ id: "pia", name: "Photo agent", room: "photos", now: "Looking at a lock" }]}
  work={[
    {
      id: "c1",
      title: "Stolen bike, Ida Holm",
      moves: [{ to: "intake", sentAt: "2026-12-28T09:30:00Z", arrivedAt: "2026-12-28T09:30:05Z" }],
    },
  ]}
  updatedAt={lastNews}
  action={(jam) => (jam.type === "stopped" ? { label: "Restart", onClick: () => restart(jam.room.id) } : undefined)}
/>
```

- **Set `arrivedAt` only when the room confirmed that it got the work.** Work that was sent and never confirmed shows as lost.
- Use `YOU` from `lib/agent-map` as the id of your own room. Work that reaches it needs you.
- Work counts as stuck after 15 minutes of waiting or 30 minutes of working. Change that for each room with `waitLimit` and `workLimit`, in seconds.
- Keep all `moves`, oldest first. They are what rewinding the day shows. What an agent was doing in the past is not shown, because nobody recorded it.
- Send `updatedAt`. Without news for 60 seconds, the screen says that it may be out of date.
- Put what nobody could verify in `unchecked`. With a `since` time, it also shows at the right moment when rewinding.
- A tall pile is drawn with fewer sheets. The number next to it is always the full one.
- It is 46rem tall. Give it another height with `className`, at least 34rem.
