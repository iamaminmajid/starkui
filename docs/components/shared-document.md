# Shared Document

For text that several agents and people write at the same time. For one agent’s finished draft use `draft-review`, and for two agents about to change the same record use `collision-warning`. Installs two files: the screen, and `lib/shared-document.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<SharedDocument
  title="Letter to our shops"
  document={{
    blocks: [
      {
        id: "b1",
        passages: [
          { id: "oak", text: "Oak goes up to €139.00.", by: ["prices"], check: { by: "lena" } },
          { id: "lids", text: "Bamboo lids stay at €2.80.", by: ["prices"], doubt: "If this also holds after March." },
        ],
      },
    ],
    suggestions: [{ id: "s1", by: "sales", passageId: "lids", replace: "€2.80", text: "€2.60" }],
  }}
  writers={[
    { id: "prices", name: "Prices", kind: "agent", doing: "Reading", cursor: { passageId: "oak", offset: 8 } },
    { id: "sales", name: "Sales", kind: "agent", doing: "Waiting for you", cursor: { suggestionId: "s1" } },
    { id: "lena", name: "Lena", kind: "person" },
    { id: "you", name: "You", kind: "person" },
  ]}
  you="you"
  onAction={(action) => send(action)}
/>
```

- Send the whole document again whenever something changes. While a text grows, set `writing: true` on it. Nobody can check or accept it until that is gone.
- **Run `applyAction` on your server with the document as it is there.** Each action carries the text the person saw. If the text changed in the meantime, nothing happens, so nobody approves words they never read.
- `replace` must be the exact words, and they must appear once in the passage. If they are gone, the edit shows as too late and can only be dismissed.
- **Two open suggestions for one passage are a clash.** The person picks one, keeps the sentence or writes their own. If the edits change different words, using them together is offered too.
- Accepting an edit is not the same as checking the sentence. It stays checked only if it was before, and if the edit had no `doubt`.
- An agent can’t check its own text. A check by another agent shows as half checked and still counts as not checked. Text that only people wrote needs no check.
- **Remove `check` when your server changes a text in any other way.** The component can’t know that the check was for older words.
- Agents get a shape by their place in `writers`, so keep the order and keep writers who left. After six agents the shapes repeat.
- For people who asked for less motion, cursors jump and new text appears when it is complete.
