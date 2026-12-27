# Documentation

Run `npm run dev` and open the address that the terminal shows, with `/docs/` at the end. `npm run build` writes one file per page to `dist/docs`, with its own title and description for search engines. To put the website online, see [going live](going-live.md).

## Add a component

1. Add it to `registry.json`, as usual, and to the list of the `all` item at its end, which installs everything. The menu, search, props, types, functions, files and install command come from there and from its source.
2. Add one file, `src/docs/examples/<name>.tsx`, with a default export. It is both the live preview and the code people copy. Its first line is not shown and picks the group in the menu:

   ```tsx
   // docs: answers
   ```

   The groups are in `src/docs/catalog.ts`. Without a known group, the component shows under "Other".
3. Write its guide, `docs/components/<name>.md`: a title, when to use it, code, then a list of what to know. The page takes its usage and "Good to know" from there.
4. Add a line for it to the list in [docs/components](components/README.md).
5. Run `npm run pictures`, so it gets its place on the front page's wall.

The main `README.md` stays short. It names the groups, not every component.

`npm run registry` fails if a component is missing in `all`, and `tests/docs.test.tsx` if anything else is missing.

## The rest of the website

- **Front page:** `src/site/front-page.tsx`. `world.tsx` is the product that runs at the top, comes apart and lands on the wall. `story.ts` says what happens in it at which second. The parts below are `break-it.tsx`, `change-it.tsx` and `keep-it.tsx`.
- **The wall:** `wall.tsx` shows a picture of every component. Opened, the real component takes the place of its picture, so only one runs. Phones get `rails.tsx` instead, rows of real components where only those in view run.
- **Pictures on the wall:** `npm run pictures` takes new ones in light and dark for every component whose code, example or theme changed. It needs Google Chrome. `npm run pictures -- --all` takes them all.
- **Demo:** `src/demo`. A link such as `/demo/#agent-vote` opens one component there.
- **Titles and descriptions:** `src/site/site.json` for the guides, `registry.json` for the components. `scripts/docs-plugin.mjs` puts them into every page, together with the icons, the share image, `sitemap.xml` and `robots.txt`.
- **Share image:** `public/share.png`, a picture of `src/site/share-image.html` at 1200 × 630. Open that page with `npm run dev` and take a new one if the look changes.
- **README picture:** `npm run readme-picture` takes `docs/readme-light.png` and `docs/readme-dark.png` from `src/site/readme-picture.tsx`. GitHub shows the one that fits the reader's theme. It needs Google Chrome.
- **Visitor count:** `src/site/analytics.ts` starts Vercel Web Analytics on the front page, the documentation and the demo, only at the public address. Never use it in `registry`.

## Try the install files before they are online

Keep `npm run dev` running. In another project, add a component from the address in the terminal:

```bash
npx shadcn@latest add <address from the terminal>/r/approval-bar.json
```

While you run your own copy, every page shows its install command with that address. Run `npm run registry` after changing a component.

## How installing works

`npx shadcn@latest add iamaminmajid/starkui/<name>` reads `registry.json` and the source straight from `main` on GitHub, so **a push to `main` is a release**. In `registryDependencies`, write other components the same way: `iamaminmajid/starkui/<name>`.

The build also writes every component to `/r/<name>.json` on the website. There, `scripts/web-dependencies.mjs` turns those names into website addresses.

## Rename

The name is in `src/site/site.json`, `404.html`, `scripts/docs-plugin.mjs` and the demo's sidebar. The install address comes from `repository` in `package.json`, and the website and short name from `homepage` and `name` in `registry.json`. After changing them, `npm run registry` lists everything that still has the old one.
