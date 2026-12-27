# Approval Inbox

For when several requests wait for the same person. Installs the screen and `lib/approval-inbox.ts` with the rules, and uses the approval bar. The rules file has no React in it, so your server can use the same one.

```tsx
<ApprovalInbox
  requests={[
    {
      id: "r-81",
      title: "Refund €84.00",
      detail: "Support, for Mira Osei",
      approveLabel: "Refund",
      risk: "medium",
      undoable: false,
      unchecked: ["If a replacement is already on its way."],
      reason: whyAsked(action, rules.refund, 84),
      deadline: "2026-12-27T18:00:00Z",
      ifMissed: "The customer waits another day.",
    },
  ]}
  onApprove={(request) => approve(request.id)}
  onReject={(request) => reject(request.id)}
/>
```

- **You set `risk` and `undoable`.** Set them in your own code for each kind of action. Don't let the agent rate its own requests.
- Only requests that are low risk, can be undone, are fully checked and not overdue can be approved together. `whyAlone()` holds that rule. Anything missing or unclear has to be opened alone.
- `onApprove` runs once for each request, also when several are approved together. Return a promise. If it fails, the request stays and shows as not confirmed.
- If a request changes during the countdown, it is not approved. Your server should also refuse an approval for an older version.
- Overdue requests and those due within the hour come first. The rest is sorted by risk, then deadline.
- Nothing happens by itself when a deadline passes. `ifMissed` only tells the person what your app will do.
- Leaving the page during a countdown cancels it.
- Use a new `id` when the agent asks again. A handled `id` stays hidden.
