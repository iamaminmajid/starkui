# Evidence Map

Shows what a whole answer stands on: claims on the left, sources on the right, and a line for each independent source behind a claim. To go through claims one by one and correct them, use `claim-check`. It takes the same data, so you can show both. Installs the screen and `lib/evidence-map.ts` with the rules, and brings `claim-check` along. The rules file has no React in it, so your server can use the same one.

```tsx
<EvidenceMap
  {...page} // text and claims, as in ClaimCheck
  sources={[
    { id: "brochure", title: "Supplier’s brochure" },
    { id: "magazine", title: "Trade magazine", basedOn: "brochure" }, // an id, or a name such as "Press release"
    { id: "certificate", title: "Food certificate", checked: false },
  ]}
  sourceTexts={{ brochure: fullBrochureText, magazine: fullArticleText }}
  onOpenClaim={(id) => openInText(id)} // optional
/>
```

- **Sources count as independent unless you say otherwise.** The map can’t see that one page copied another. Set `basedOn` and everything with the same origin counts once.
- **A line means a source says the same.** It doesn’t mean the source is right. Pick a source and leave it out to see which claims would have nothing left. This changes nothing in your data.
- A dotted line doesn’t count: the source wasn’t checked, no exact words were given, or the quote isn’t in it.
- Without `sourceTexts`, quotes are trusted. The map then names the sources whose quotes nobody compared.
- Anything the checker skipped shows as a gap. Set `checking` while claims are still coming in, and to `false` if the check breaks off.
- `readEvidence(page, { sources, sourceTexts })` returns the same facts for your server, and `fallsWithout(reading, [origin])` the claims that depend on one origin.
