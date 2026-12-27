# Tool Call

Installs two files: the card, and `lib/tool-call.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<ToolCall
  call={{
    id: "c1",
    title: "Refund €84.00",
    tool: "payments.refund",
    status: "done",
    input: { payment_id: "pay_7Qd21", amount: 8400 },
    output: { status: "succeeded" },
    effect: {
      type: "changed",
      changes: [{ label: "Payment status", before: "Paid", after: "Refunded" }],
      confirmed: "it read the payment again after the refund.",
    },
  }}
  labels={{ amount: "Amount in cents" }}
  onCheckedChange={(checked) => saveCheck("c1", checked)}
/>
```

- **Leave out `effect` when you don't know.** The card then says "Changes not known". It never guesses that nothing changed, also not after an error.
- Use `status: "unanswered"` when no answer came back, for example after a timeout.
- Only use `{ type: "read" }` for tools that you know can't change anything. Don't take it from the tool's own description.
- Leave out `confirmed` if the agent only trusted the answer. The change then shows as not checked.
- Set `notRead` when the agent only got part of the answer, such as "The agent read 20 of 64 emails."
- **Remove secrets on your server.** The card hides fields named like a password, token or key, and the ones in `hiddenKeys`, but the browser still receives them. It doesn't search inside text, so pass objects, not JSON as text.
- In `onCheckedChange`, store who checked it and pass the call back with `checkedBy`. Take the name from your server's login, not from the browser.
