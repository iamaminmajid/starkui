# Live Table

For questions an agent researches for many things at once, such as ten suppliers and six questions. For changes to records you already have, use `record-changes`. Installs two files: the table, and `lib/live-table.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<LiveTable
  title="Ten suppliers for glass jars"
  rowsLabel="Supplier"
  rows={[{ id: "bruhn", label: "Bruhn & Lott", detail: "Hamburg" }]}
  columns={[{ id: "price", label: "Price for 500", question: "price for 500 jars" }]}
  cells={{
    bruhn: {
      price: {
        status: "found",
        value: "€285",
        sources: [{ id: "list", title: "Price list", meta: "Page 4", excerpt: "330 ml, 500 pcs: €285" }],
      },
    },
  }}
  running={running}
  corrections={corrections}
  onCorrectionsChange={setCorrections}
  onAskAgain={(rowId, columnId, hint) => askAgent(rowId, columnId, hint)}
/>
```

- **A value without a source shows as unsure**, and so does one with a `doubt`. An empty value counts as not found. If a "missing" cell comes with a guess, the guess is not shown.
- Leave a cell out until the agent starts on it. Then send `working`, then `found` or `missing`. Send `looked` with a missing cell, so people know where not to search again.
- **Set `running` to false when the agent stops, also when it fails.** Cells without an answer then say "Not checked". Set it to true again when it looks at a cell once more.
- The agent never overwrites what a person entered. If it finds something else later, the cell says so and the person decides.
- `corrections` stays apart from `cells`. Use `readCell` to get the value that counts, for example for an export, and keep its `state` next to it.
- The value is marked in the passage only if it is there word for word. That helps to compare the two, but it doesn't prove that the source is right.
- The weakest row and column show once the agent has been at every cell. They have the smallest share of cells with a source or an entry from a person.
- Arrow keys, Home, End, Page Up and Page Down move between cells. Enter goes to the details and Escape goes back.
- Below 576 px it shows one column at a time, and the details stay at the bottom of the screen. Don't put it inside an element with `overflow: auto` or `hidden` that doesn't scroll itself, or the details stay below the table.
- It draws every row, so split tables with several hundred rows into pages.
