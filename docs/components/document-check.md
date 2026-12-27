# Document Check

For when the agent reads values from an invoice, contract or form. Installs two files: the screen, and `lib/document-check.ts` with the rules.

```tsx
const [answers, setAnswers] = useState<DocumentAnswers>({})
const left = openFields(fields, answers).length

<DocumentCheck
  title="Invoice NP-2231.pdf"
  pages={[{ width: 595, height: 842, content: <img src="/invoice-1.png" alt="Page 1" /> }]}
  fields={[
    { id: "total", label: "Total", value: "€4,141.20", spot: { page: 1, x: 0.82, y: 0.56, width: 0.1, height: 0.02 } },
    { id: "order", label: "Order no.", value: null },
  ]}
  answers={answers}
  onAnswersChange={setAnswers}
  locked={status !== "waiting"}
/>
<ApprovalBar title="Pay the invoice" approveLabel="Pay" disabled={left > 0} onStatusChange={setStatus} onApprove={() => pay(finalValues(fields, answers))} />
```

- **Use `finalValues()`, never `fields`.** It takes what the person decided, and otherwise what the agent read. Check on your server too that `openFields()` is empty.
- `spot` uses fractions of the page from 0 to 1, measured from the top left. A value without a usable spot always shows as not checked, because nobody can see where it came from.
- Write what the agent wasn't sure of in `doubt`. A field without a doubt was read clearly, but no person has checked it.
- It doesn't check whether a value makes sense, such as a wrong account number. Compare it with your own data and put the result in `doubt`.
- `content` is any image, SVG or canvas. Turn PDF pages into one of these first. On narrow screens the open field shows it a second time, cut to the right spot.
