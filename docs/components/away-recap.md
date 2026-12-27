# Away Recap

For when a person comes back. A short summary that leads into `approval-inbox`, `run-history` and `agent-board`. Installs two files: the screen, and `lib/away-recap.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<AwayRecap
  since={user.caughtUpTo}
  until={loadedAt}
  items={[
    {
      id: "r-81",
      title: "Email 212 people",
      agent: "Operations",
      outcome: "needs-you",
      at: "2026-12-26T07:40:00Z",
      deadline: "2026-12-26T09:00:00Z",
      unchecked: ["The last day to change an address."],
    },
    { id: "r-74", title: "Compare carrier prices", outcome: "failed", at: "2026-12-25T21:10:00Z", unchecked: [] },
  ]}
  gaps={[{ from: "2026-12-26T01:10:00Z", to: "2026-12-26T02:25:00Z", reason: "The server was down." }]}
  onOpenNeedsYou={() => open("/approvals")}
  onCaughtUp={(until) => saveCaughtUpTo(until)}
/>
```

- **In `onCaughtUp`, store the time you get, not the current time.** It becomes the next `since`. Otherwise anything that happened while the person was reading is never shown.
- **Pass `gaps`** when nothing was recorded for a while. Without them, the recap can’t say that something may be missing.
- Pass everything that still waits for the person, also from before they left. The recap keeps those and drops older work that is done or failed.
- Use `outcome: "unconfirmed"` when a request got no answer. It counts as something that needs the person.
- Finished work with nothing in `unchecked` is folded into one line. Work without `unchecked` shows as not checked.
- Pass `since={null}` if you don’t know when the person was last here. The recap then says so.
- Leave out runs that a person rejected or stopped. There is no outcome for them.
