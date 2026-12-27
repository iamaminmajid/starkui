# I Don’t Know

For when the AI has no answer. Installs two files: the screen, and `lib/dont-know.ts` with the data types and rules. The rules file has no React in it, so your server can use the same one.

```tsx
<SourcesProvider sources={sources}>
  <DontKnow
    answer={{
      question: "Does Halden keep the 8% discount in January?",
      text: "Halden gets 8% off until 31 December. [[agreement]] I found nothing about what happens after that.",
      places: [
        { id: "mail", label: "Emails with Halden", scope: "126 since January", read: "all" },
        { id: "folder", label: "Sales folder", read: "none", problem: "It did not answer after 3 tries." },
      ],
      terms: ["Halden", "discount"],
      missing: [{ id: "new", label: "An agreement for 2027" }],
      people: [{ id: "jonas", name: "Jonas Weber", because: "Signed the current agreement.", contact: "jonas@example.com" }],
    }}
    onAsk={(person, message) => sendQuestion(person.id, message)}
    onSearchAgain={(place) => searchAgain(place.id)}
    onHandOff={(handoff) => createHandoff(handoff)}
  />
</SourcesProvider>
```

- **Set `read` from what your search really returned**, not from what the model says. Only if every place is `"all"` does it say that the answer is in none of them.
- Don’t put a guess in `text`. It would look like something the AI knows.
- `because` is the AI’s reason for naming a person. Put what it couldn’t confirm in `unchecked`.
- Nothing is sent before the person has seen the question and pressed Send. Look up the address on your server, don’t take it from the browser.
- If `onAsk` fails, the question may still have arrived, so your server should ignore a second one.
- Pass the answer back with `asked`, and later `reply`. A reply shows as not checked until you set `checked: true`, because one person saying it is not a source.
- `onHandOff` gives you the data for `HumanHandoff`. It leaves out `changes`, so add `changes: []` if your agent only reads.
- If searching again finds the answer, show a `StreamingAnswer` instead.
