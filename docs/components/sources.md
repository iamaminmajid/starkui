# Sources

```tsx
<SourcesProvider sources={sources}>
  <p>
    The lid is cracked. <SourceTag sourceId="email" />
  </p>
  <SourceList />
</SourcesProvider>
```

- **Set `checked: false` when the agent could not open or read a source.** It then shows in orange as not checked. Without it, a source counts as checked.
- Put the exact passage in `excerpt`, taken from the document by your code. A passage the model wrote from memory proves nothing.
- A tag for an unknown `sourceId` shows nothing, so a made-up source disappears without a warning. Compare the ids on your server if that matters.
- Tags and the list must be inside the same `SourcesProvider`. In a `StreamingAnswer`, write `[[email]]` instead of using the tag.
