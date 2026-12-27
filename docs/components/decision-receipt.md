# Decision Receipt

Installs the screen, `lib/decision-receipt.ts` with the rules, and `run-history`, because both use the same types. The rules file has no React in it, so your server can use the same one.

```tsx
<DecisionReceipt
  receipt={{
    id: "R-2041",
    title: "Refund Mira Osei",
    agent: "Support",
    approval: { type: "person", name: "Lea Brandt", at: "2026-12-24T09:15:00Z" },
    reason: "€84 is over the limit of €50.",
    details: [{ label: "Amount", value: "€84.00" }],
    evidence: [
      { id: "email", text: "The lid arrived cracked.", source: { title: "Email", excerpt: "“Cracked right through.”" }, opened: true },
      { id: "stock", text: "No replacement is on its way.", source: { title: "Warehouse", excerpt: "No answer.", checked: false } },
    ],
    outcome: "done",
    result: "€84.00 went back to the original card.",
  }}
  later={[{ id: "1", evidenceId: "stock", text: "No replacement was sent.", by: "Jonas Adeyemi", at: "2026-12-25T07:40:00Z" }]}
  fingerprint={fingerprint}
  link="https://example.com/receipts/R-2041"
/>
```

```ts
// On your server, once the action has ended. Store the two apart from each other.
const receipt = receiptFromRun(run, { id: "R-2041", details, evidence })
const fingerprint = await fingerprintReceipt(receipt)
```

- **Leave out what was not recorded.** A missing approval, time or evidence shows in orange. Evidence without a `source`, or with `checked: false`, shows as not checked.
- **Never add later findings to the receipt.** Pass them as `later`. The receipt keeps saying that this was not known at the time.
- **The fingerprint only helps if it is out of reach.** Someone who can change both the receipt and the fingerprint can hide a change. It shows that something changed, not what, and it doesn't prove who approved.
- Take the name and time from your server's login and clock, not from the browser.
- `opened` says that the person opened the evidence, not that they read it. Leave it out if you don't record it.
- `link` only adds a copy button. Receipts can hold personal data, so your server must check who may open one.
- The print button prints only the receipt, with every passage open. "Save as PDF" in the print window makes a file. A PDF or copied text can be edited, so compare it with the original when it matters.
- Browsers only compare fingerprints on https and localhost. Elsewhere the receipt says that it could not be compared.
