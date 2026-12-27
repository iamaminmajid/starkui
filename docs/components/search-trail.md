# Search Trail

Shows how an agent looked for an answer. Paths grow from the question while it works: searches, the pages they led to, and the pages behind those. Dark lines run into the answer. To see which source holds up which claim, use `evidence-map`. Installs three files: the screen, `lib/search-trail.ts` with the rules, and `lib/search-trail-layout.ts`, which places the paths. The last two have no React in them.

```tsx
<SearchTrail
  question="Who can print 5,000 leaflets on grass paper?"
  steps={[
    { id: "s1", kind: "search", label: "grass paper printing", place: "Web", state: "done", read: { seen: 10, of: 214 } },
    { id: "p1", from: "s1", kind: "page", label: "Amsel, price list", state: "done", read: "all", found: "5,000 copies: €640", used: true },
    { id: "p2", from: "p1", kind: "page", label: "Terms of delivery", state: "done", read: { seen: 2, of: 19 }, used: true },
    { id: "p3", from: "s1", kind: "page", label: "Nordlicht Print", state: "failed", problem: "No reply after 30 seconds." },
    { id: "p4", from: "s1", kind: "page", label: "Paper mill’s list of printers", state: "unopened", why: "It already had a printer by then." },
  ]}
  answer={answer} // leave it out until there is one
  onSend={(step) => sendAgentTo(step.id)}
/>
```

- **Fill in `read` from what your tools returned**, not from what the model says it read. Left out, the trail says that nobody knows how much was read.
- **Add pages the agent saw and skipped as `unopened`.** The trail can only show what it is told about, so a place nobody logged is missing without a trace.
- A dead end is a page that was read in full and had nothing in it. If only a part was read, it counts as skimmed.
- **An orange line into the answer** means that the page behind it was not read in full, never loaded or was never opened. A line into the answer doesn’t mean that the page is right.
- `onSend` adds “Look here”, “Try again” or “Read the rest” to a step. Set the step to `working` when the agent sets off, and add what it finds with `from` set to that step. Without `onSend` the trail is read-only.
- From 24 steps on, paths that didn’t lead to the answer are folded. Change that with `foldFrom`. The counts at the top always include everything, and each one shows only those paths.
- Arrow keys move along the paths, Enter opens a step and Escape closes it. “Show as text” gives the same as a list in full sentences.
- `readTrail(steps)` returns the same facts for your server, including `doubts`: what the answer uses although it was not read in full.
