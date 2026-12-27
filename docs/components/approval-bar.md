# Approval Bar

```tsx
<ApprovalBar
  title="Refund €84.00"
  description="Can’t be undone."
  approveLabel="Refund"
  onApprove={() => refund(orderId)}
  onReject={() => close(orderId)}
/>
```

- `onApprove` runs **after** the countdown. If the bar leaves the page before then, the action does not run.
- The countdown is only in the browser. Your server must still check permissions and ignore repeated requests.
- If `onApprove` fails, the bar says it was not confirmed, because the action may still have gone through.
- Set `rejectedText` if the agent already did something before it asked. The default says nothing was changed.
- Use `shortcut` on one approval bar per page.
- Pass `onReject` so a person can also say no. Without it, the bar has no Reject button.
- `disabled` blocks approving, for example while the subject of an email is empty.
