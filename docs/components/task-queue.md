# Task Queue

What agents do next. Installs two files: the screen, and `lib/task-queue.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<TaskQueue
  limit={2}
  tasks={[
    { id: "stock", title: "Count the lids", agent: "Operations", state: "running", detail: "Comparing two lists" },
    { id: "send", title: "Send new lids", state: "waiting", needs: ["stock"] },
    { id: "remind", title: "Remind 9 customers", state: "waiting", unchecked: "if two of them already paid." },
    { id: "offer", title: "Offer a discount", state: "waiting", blockedBy: { type: "person", label: "how much it may be", action: "Answer" } },
  ]}
  onReorder={async (order) => {
    await saveOrder(order)
    setTasks((all) => applyOrder(all, order))
  }}
  onResolve={(task) => openQuestion(task.id)}
/>
```

```ts
// On the server, whenever an agent is free. The screen alone starts nothing.
const task = nextToStart(tasks, "Operations")
```

- **Three ways to move a task:** drag the handle, press it and use the arrow keys, or press it and use the buttons. With keys and buttons, nothing is saved before "Done".
- A task can't be moved ahead of one it needs. Check that on your server too.
- **Keep finished tasks in `tasks`** with `state: "done"` while others need them. If a needed task is missing from the list, the one that needs it shows as blocked, because nobody knows if the first one finished.
- `onReorder` gets the ids under "Next" only. Pass the new `tasks` before its promise resolves. If it rejects, the last known order comes back and the screen says so.
- Only `blockedBy` with `type: "person"` counts as "needs you". Use `"outside"` for things like a late reply.
- An agent can start a task while someone is moving it. The move then stops and nothing is saved, so your server should ignore ids that already started.
