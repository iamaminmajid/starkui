# Documentation

`npm run dev`, then open http://localhost:5173/docs/. `npm run build` writes one file per page to `dist/docs`.

## Add a component

1. Add it to `registry.json`, as usual. The menu, search, props, types, functions, files and install command come from there and from its source.
2. Add one file, `src/docs/examples/<name>.tsx`, with a default export. It is both the live preview and the code people copy. Its first line is not shown and picks the group in the menu:

   ```tsx
   // docs: answers
   ```

   The groups are in `src/docs/catalog.ts`. Without a known group, the component shows under "Other".
3. Usage and "Good to know" come from the section in the main `README.md` whose heading is the component's title. If the heading is different, name it: `// docs: approving | Drafts`. If there is no section, write one in `src/docs/extra.md` under the component's name.

`tests/docs.test.tsx` fails if any of this is missing.

## Rename

The name is in `src/docs/site.ts`. The install address and prefix come from `homepage` and `name` in `registry.json`.
