# Documentation

`npm run dev`, then open http://localhost:5173/docs/. `npm run build` writes one file per page to `dist/docs`, with its own title and description for search engines. To put the website online, see [going live](going-live.md).

## Add a component

1. Add it to `registry.json`, as usual. The menu, search, props, types, functions, files and install command come from there and from its source.
2. Add one file, `src/docs/examples/<name>.tsx`, with a default export. It is both the live preview and the code people copy. Its first line is not shown and picks the group in the menu:

   ```tsx
   // docs: answers
   ```

   The groups are in `src/docs/catalog.ts`. Without a known group, the component shows under "Other".
3. Usage and "Good to know" come from the section in the main `README.md` whose heading is the component's title. If the heading is different, name it: `// docs: approving | Drafts`. If there is no section, write one in `src/docs/extra.md` under the component's name.

`tests/docs.test.tsx` fails if any of this is missing.

## The rest of the website

- **Front page:** `src/site/front-page.tsx`. The tabs at the top are in `src/site/hero.tsx`. Below them, it shows one live component for each group. Each one loads shortly before it comes into view and pauses when it is far away.
- **Demo:** `src/demo`. A link such as `/demo/#agent-vote` opens one component there.
- **Titles and descriptions:** `src/site/site.json` for the guides, `registry.json` for the components. `scripts/docs-plugin.mjs` puts them into every page, together with the icons, the share image, `sitemap.xml` and `robots.txt`.
- **Share image:** `public/share.png`, a picture of `src/site/share-image.html` at 1200 × 630. Open that page with `npm run dev` and take a new one if the look changes.

## Rename

The name is in `src/site/site.json`, `404.html`, `scripts/docs-plugin.mjs` and the demo's sidebar. The install address and prefix come from `homepage` and `name` in `registry.json`.
