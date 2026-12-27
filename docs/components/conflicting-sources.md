# Conflicting Sources

For when two documents say different things and a person has to decide which one counts. If agents gave different answers, use `agents-disagree` instead. Installs two files: the screen, and `lib/document-conflicts.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
const [choice, setChoice] = useState(noChoice)

<ConflictingSources
  title="Which document counts for Jonas?"
  reason="The help page is newer, but I can’t tell if it replaces the terms."
  documents={[
    { id: "help", title: "Help page", facts: [{ label: "Last changed", value: "3 December 2026" }, { label: "Approved by" }] },
    { id: "terms", title: "Terms", facts: [{ label: "Last changed", value: "12 January 2025" }], unread: "Page 10 is a scan I couldn’t read." },
  ]}
  conflicts={[
    {
      id: "days",
      question: "How long can it be sent back?",
      passages: {
        help: { says: "30 days", text: "You have 30 days to change your mind.", leadsTo: "Jonas has 9 days left." },
        terms: { says: "14 days", text: "The withdrawal period is 14 days from delivery.", place: "Section 7.1", leadsTo: "Jonas is 7 days late." },
      },
    },
  ]}
  choice={choice}
  onChoiceChange={setChoice}
/>
```

```ts
// What the agent carries on with. `text` is null while nobody has decided, so don't let it guess.
const answers = whatCounts(conflicts, choice)
```

- **`says` must be the exact words in `text`.** If they are not in there, the person is told that it is the AI's wording. Your code should still check that `text` is really in the document.
- It never suggests a winner. Put what helps to decide in `facts`, and leave out a `value` you couldn't find. It then shows as not known.
- Use `unread` for parts the agent couldn't read. It stays in orange after everything is decided, because there may be more disagreements in there.
- If a passage changes later, the decision on it no longer holds and the conflict is open again.
- `offerNextTime` lets the person use the same document next time. Only turn it on if your agent follows `choice.nextTime`. Check it with `documentForNextTime()`, and ask again when a document has changed.
- Set `locked` once the agent acts on the decision, or it can still be changed.
- Two documents at a time. The text is plain, without tables or images.
