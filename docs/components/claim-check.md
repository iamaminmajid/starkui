# Claim Check

Shows a text with a verdict on every claim. Clicking a claim opens the exact passage below it. Installs two files: the screen, and `lib/claims.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
const [page, setPage] = useState({ text, claims })

<SourcesProvider sources={sources}>
  <ClaimCheck {...page} onChange={setPage} person="Lea" sourceTexts={{ policy: fullPolicyText }} />
  <SourceList />
</SourcesProvider>
```

```ts
// What your checker returns for each claim
{
  id: "days",
  text: "Tell us within 30 days of delivery.", // the exact words from the text
  verdict: "contradicted", // or "supported", "unchecked", "no-claim"
  evidence: [{ sourceId: "policy", quote: "reported within 14 days of delivery" }],
  correction: { from: "30 days", to: "14 days" },
}
```

- **It shows verdicts, it doesn't make them.** Your own model or service checks the text. Better not the same call that wrote it.
- **Backed up means a source says the same.** It doesn't mean the source is right.
- Anything the checker skipped shows as not checked. Use `"no-claim"` for words with nothing to check, such as a greeting.
- Headings and table heads only count when they contain a number. Leftovers inside a checked sentence count from five words, or with a number. Code is never checked.
- A verdict without a checked source counts as not checked. With `sourceTexts`, so does one whose quote is not in the source.
- When someone changes the words of a claim, its verdict is gone. The new words show as not checked.
- `onChange` returns the text **and** the claims. Store both, and take the person's name from your server's login.
- Set `checking` while claims are still coming in. If the check breaks off, set it to `false`: the rest then shows as not checked.
- Before publishing, check on the server that `readClaims(page, { sources, sourceTexts }).open` is empty.
