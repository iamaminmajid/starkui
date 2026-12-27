# Memory Review

Installs three files: the screen, `sources`, and `lib/agent-memory.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<MemoryReview
  memories={[
    {
      id: "city",
      text: "Halden Logistics is in Hamburg.",
      about: "Halden Logistics",
      learned: "read",
      learnedAt: "2026-09-21",
      sources: [{ id: "order", title: "Order HL-204", excerpt: "Deliver to: Speicherstraße 14, Hamburg" }],
      doubts: [{ text: "A newer email says they are moving to Bremen", at: "2026-12-23" }],
      used: { runs: 9 },
    },
  ]}
  onConfirm={(memory) => confirm(memory.id, memory.text)}
  onFix={(memory, text) => fix(memory.id, text)}
  onDelete={(memory, { block }) => remove(memory.id, block)}
  blocked={blocked}
  onAllow={(item) => allow(item.id)}
/>
```

- **The screen only shows what you pass in.** Remove a deleted memory everywhere the agent looks, such as a search index or a cache. Reject `onDelete` if you aren't sure that worked; the row then says the agent may still remember it.
- `confirmMemory()`, `fixMemory()` and `deleteMemory()` return the new list. Fixing or deleting also marks everything that names the memory in `basedOn`, so a person checks it again.
- A guess, a memory without a source, and one with an open doubt show as not checked. **That doesn't stop the agent from using them.** Use `findProblem()` on your server if it should.
- Nothing looks for doubts by itself. Add one when a newer source disagrees, or when a customer tells the agent how to treat them.
- A check counts only for the text the person saw. If the agent rewrites a memory, it needs a new check.
- Leave out `used` if you don't know it. The screen then says it was not recorded.
- "Don’t learn this again" keeps the deleted sentence in `blocked`, and your agent has to follow that list. Leave out `blocked` to hide the option, for example when the sentence itself has to be gone.
