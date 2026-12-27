# Number Trace

The person clicks a number in the answer and sees its calculation and the rows behind it. The component calculates the number again, and marks it if the answer says something else. Installs two files: the screen, and `lib/number-trace.ts` with the rules. The rules file has no React in it, so your server can use the same one.

Your model writes numbers as links, such as `[3.6%](#figure-refund_rate)`. Tell it to link only the number, without the words around it.

```tsx
const euro = { style: "currency", currency: "EUR" } as const
const figures: Figure[] = [
  {
    id: "refunds",
    label: "Refunds in December",
    format: euro,
    type: "rows",
    how: "sum", // or "average", "count", "min", "max"
    rows: [
      { id: "20871", label: "Order #20871", value: 84 },
      { id: "20655", label: "Order #20655", value: 318, leftOut: "Test order" },
    ],
    rest: { count: 41, value: 3120 }, // rows you don't send, with their total
  },
  { id: "sales", label: "Sales", format: euro, type: "source", value: 89000, source: { title: "Sales report", detail: "page 2" } },
  { id: "refund_rate", label: "Refund rate", format: { style: "percent" }, type: "formula", formula: "refunds / sales" },
]

<NumberTraceProvider
  text={text}
  figures={figures}
  streaming={streaming}
  onCorrect={(mention, corrected) => setText(replaceFigure(text, mention, corrected))}
>
  <StreamingAnswer text={text} streaming={streaming} components={figureComponents} />
  <NumberTrace />
</NumberTraceProvider>
```

```ts
// On the server, before an answer goes out
const { differs, unchecked } = checkAnswer(text, figures)
```

- **Take the rows, values and `rest.value` from your database, never from the model.** Otherwise a made-up number matches made-up rows.
- **A match means the math is right.** It doesn't mean these are the right rows, or that the sentence around the number is true.
- Use `value: null` when a value is missing, never 0. The number then shows as not checked, and so does everything calculated from it.
- Use `leftOut` for rows that don't count. The person sees them with the reason. A row that is counted twice is reported.
- The answer may round: "4%" matches 3.6%, but "€12,000" does not match €12,480. Write "€12k" for that.
- Percentages are fractions, so 3.6% is `0.036`.
- "Fell by 12%" matches a result of −12%. The person is told that the words have to say it.
- Set `locale` to how the model writes numbers. "1.234" is one thousand in German and about one in English.
- Money and percentages without a link are listed as not checked. **Other numbers without a link are not noticed**, because most are dates or order numbers.
- After a correction, read the sentence again. "More than last year" may no longer be true.
