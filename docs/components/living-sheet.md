# Living Sheet

For plans, prices and budgets where people ask “what if?”. An agent suggests a change, and every number that would move shows its old and new value before anything is accepted. For a table the agent researches, use `live-table`. Installs the sheet with its parts, and two files in `lib/living-sheet` with the formulas and the rules. Both have no React in them, so your server can use them too.

```tsx
<LivingSheet
  title="Coffee plan"
  cells={cells}
  onCellsChange={setCells}
  onAsk={async ({ text, cells, signal, show }) => {
    show({ doing: "Reading the prices", reading: "B3:G3" })
    const answer = await askAgent(text, sheetAsText(cells), signal)
    return readProposal(answer, crypto.randomUUID())
  }}
  watch={[{ cell: "H14", label: "Profit" }]}
  freeze={1}
/>
```

- **Nothing the agent returns touches the sheet until a person applies it.** They can correct or leave out single edits first. `onApply` tells you what really went in.
- Cells hold what a person would type, such as `"1200"`, `"12%"` or `"=SUM(B2:B9)"`. The results are worked out on the screen and are not stored. Use `calculate` to get them on your server.
- It has its own formulas, not all of Excel. `functionNames` lists them, for example for your prompt.
- Return several proposals to let people compare them, or a text when there is nothing to change.
- **Send what the agent couldn’t check** as `unsure` on an edit, or as `unchecked` on the whole change. An unsure cell stays marked, and so does every result that rests on it, until a person checks it.
- Send `was` with every edit. If somebody changed the cell in the meantime, the person sees that.
- `readProposal` checks what a model sent and says in words what is wrong with it, so you can send that back to the model.
- Pass the same object back as `cells`. Undo stops where the cells were changed from outside.
- It is 46rem tall. Give it another height with `className`, at least 30rem.
