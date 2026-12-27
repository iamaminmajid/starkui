# Access Request

For one thing the agent needs once. Lasting rules belong in `agent-permissions`, and a single action belongs in an `approval-bar`. Installs two files: the screen, and `lib/access-request.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<AccessRequest
  request={{
    id: "payments-emil",
    title: "Open Emil’s payment records",
    agent: "Support",
    minutes: 60,
    parts: [
      { id: "payments", label: "See his payments", kind: "read", unchecked: "if this opens only Emil’s payments." },
      { id: "cancel", label: "Cancel a second charge", kind: "change", optional: true },
    ],
  }}
  reason="I need to see if the second charge is real."
  ifDenied="I ask finance to look."
  grant={grant}
  denied={denied}
  uses={uses}
  onAllow={(choice) => openAccess(choice)}
  onDeny={() => refuse()}
  onTakeBack={() => closeAccess()}
/>
```

```ts
// On your server
const grant = createGrant(request, choice, Date.now(), user.name) // never more than the agent asked for
if (!isAllowed(grant, "payments")) throw new Error("No access") // before every action
```

- **The screen closes nothing.** Your server has to close the access when the time is up, then set `grant.ended`. Until then the screen says that nobody confirmed it.
- Load `request` from your own storage in `createGrant()`, never from the browser. Use a new `id` for every request.
- A person can switch parts off or pick a shorter time, but never allow more than was asked. Parts with `optional` start switched off.
- **Pass `uses`**, or the screen says that nobody can tell what the agent did. Anything outside what was allowed is marked in orange.
- If `onAllow` fails, the access may be open anyway. So `onDeny` should also close anything that is open for this request.
- Set `endsWithTask` only if your server really closes the access when the agent is finished.
- Taking access back does not undo what the agent already read or changed.
- The countdown uses the clock of the person's computer. Only your server's clock decides.
