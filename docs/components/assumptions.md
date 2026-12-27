# Assumptions

For an answer that rests on guesses. The person changes one, your app makes a new answer, and the list shows what that did. Installs two files: the screen, and `lib/assumptions.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
const [answer, setAnswer] = useState(firstAnswer) // { text, assumptions, results }
const [answers, setAnswers] = useState<AssumptionAnswers>({})

<SourcesProvider sources={sources}>
  <AssumptionsProvider
    assumptions={answer.assumptions} // [{ id: "terms", label: "Customers pay after", value: "30", unit: "days", options: ["30", "60"], reason: "It is what your invoices say." }]
    results={answer.results} // [{ label: "Lowest balance", value: "€39,000" }]
    answers={answers}
    onAnswersChange={setAnswers}
    onUpdate={async (values, { signal }) => {
      const next = await askAgain(question, values, { signal }) // values: { terms: "60", … }
      if (!signal.aborted) setAnswer(next)
    }}
  >
    <AssumedAnswer text={answer.text} />
    <AssumptionList />
  </AssumptionsProvider>
</SourcesProvider>
```

- Write `[[assume:terms]]` after a claim that depends on an assumption. Source tags work as usual.
- **Return the values the new answer really used** in `assumptions`, not the ones you sent. If they differ, the list says the change was ignored. It can't look inside the model, so it only knows what you return.
- `values` holds every value, also the ones nobody touched. If the new answer changes one of those anyway, the list says so.
- Keep each `id` the same between answers. That is how new, dropped and changed assumptions are found.
- A second change aborts the first and sends both. Check `signal` before you store a late answer.
- If you stream, set the new `assumptions` together with the first new text, and pass `streaming`. Resolve `onUpdate` when it is complete.
- `results` are compared word for word. Leave them out if you have none; the list then only shows the change itself.
- Taking a change back is not a check. The value then still counts as not checked.
- Typed values can be anything. Use `checkValue` to refuse them in the browser, and check them again on your server.
- **The list only has what the agent admits to.** It always says that there may be more.
