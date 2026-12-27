# Stale Sources

For an answer that is read again later, or that relies on something old. Every claim with such a source gets a flag, and a card shows what changed. Installs two files: the screen, and `lib/source-freshness.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
const [accepted, setAccepted] = useState<AcceptedSources>({})

<SourcesProvider sources={sources}>
  <StaleSourcesProvider
    sources={[
      {
        id: "prices", // the same id as in `sources`
        title: "Price list",
        passage: "Up to 15 kg: €18.40 each.",
        readAt: "2026-12-22T09:41:00Z",
        updatedAt: "2026-10-01",
        goodForDays: 365,
        latest: { status: "changed", at: "2026-12-26T10:11:00Z", changedAt: "2026-12-24T07:00:00Z", passage: "Up to 15 kg: €21.90 each." },
        usedFor: [{ text: "Each parcel costs €18.40.", wouldSay: "Each parcel costs €21.90." }],
      },
    ]}
    accepted={accepted}
    onAcceptedChange={setAccepted}
    onResolve={(source, action) => fixAnswer(source.id, action)}
  >
    <DatedAnswer text="Each parcel costs €18.40. [[prices]]" />
    <StaleSources />
  </StaleSourcesProvider>
</SourcesProvider>
```

```ts
// On the server, before acting on the answer.
const { open } = reviewSources(sources, accepted, new Date())
```

- **It doesn't look for changes itself.** Your app opens each source again and puts the result in `latest`. Set `checking` while that runs.
- Without a look after `readAt`, a source shows as "Changes not known". It is never shown as fine.
- A new version only gives a warning if the words in `passage` are different, or if you leave out the new `passage`. A new exception somewhere else in the document isn't noticed.
- **Age only gives a warning with `goodForDays`.** You decide how long each kind of source can be trusted. If its date is missing then, it shows as "No date".
- "The answer is still right" only counts for what the person saw. If the source or the sentences change again, the warning comes back.
- `onResolve` gets `"update"`, `"replace"` or `"recheck"`. Change the sources and the answer before it resolves. If it didn't help, return a sentence that says why.
- `wouldSay` is the agent's suggestion. The answer only changes when your app changes it.
- Set `locked` once the answer was sent, or it can still be changed.
