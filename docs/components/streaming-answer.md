# Streaming Answer

`StreamingAnswer` supports headings, lists, checkboxes, tables, quotes, links and code blocks with a copy button. Half-received Markdown stays hidden until it can be shown properly.

```tsx
<SourcesProvider sources={sources}>
  <StreamingAnswer text={text} streaming={status === "streaming"} />
</SourcesProvider>
```

- **Source tags:** write `[[source-id]]` after a claim. It works in lists, bold text and tables. Inside code it stays as text.
- **HTML never runs**, and unsafe links are not clickable.
- **Images show as links.** Loading them by itself would let a tricked model leak data through an image address. If you trust your images, pass your own `img`:

```tsx
const components = { img: (props) => <img src={props.src} alt={props.alt} /> }

<StreamingAnswer text={text} components={components} />
```

Not supported yet: colored code, math, footnotes, and links whose address is defined elsewhere in the text.
