# Two-Person Approval

For actions that are too risky for one person, such as paying to a new bank account. Installs the screen and `lib/two-person-approval.ts` with the rules, and uses the approval bar. The rules file has no React in it, so your server can use the same one.

```tsx
<TwoPersonApproval
  me={currentUser} // from your server's login
  request={{
    id: "pay-1187",
    title: "Pay €18,400.00 to Nordfracht",
    approveLabel: "Pay",
    reason: "The bank account is new.",
    undoable: false,
    details: [{ label: "Account", before: "DE•• 4410", value: "LT•• 7302" }],
    points: [
      { id: "unpaid", text: "It was not paid before.", source: { title: "Payments", excerpt: "No payment found." } },
      { id: "account", text: "The account is theirs.", source: { title: "Email", excerpt: "Only named here.", checked: false } },
    ],
    requestedBy: { id: "priya", name: "Priya Nair" },
    approvers: [{ id: "lea", name: "Lea Brandt" }, { id: "jonas", name: "Jonas Keller" }],
  }}
  approvals={approvals}
  rejection={rejection}
  result={result}
  onApprove={(answer) => saveApproval(answer)}
  onReject={(answer) => saveRejection(answer)}
  onWithdraw={() => removeMyApproval()}
/>
```

```ts
// On the server, right before the action. The screen alone protects nothing.
if (!canRun(request, approvals, rejection)) throw new Error("Needs two people")
```

- **Take the person and the time from your server**, never from the browser. `answer` holds only `version`, `checks`, `note` and `place`.
- **An approval only counts for the exact request that person saw.** Store the `version` from `answer`. If the request changes, earlier approvals stop counting and the screen says so.
- The first approval starts nothing. The second one starts the action after the countdown, so run it once on your server, even if two people approve at the same moment.
- Whoever is in `requestedBy` can't approve. Leave out `approvers` only if everyone who can open the request may approve it.
- A person who finds a problem can only reject. Things nobody checked show a warning, but don't block the approval.
- "I checked this" is what the person said, not proof.
- Without `result`, two approvals show as "Not confirmed that it was carried out".
