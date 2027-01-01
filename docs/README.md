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

A large component keeps its inner parts in folders with its name, such as `components/living-sheet/` and `lib/living-sheet/`, so their short file names don’t clash in somebody’s project. Its page only shows the types and functions that its props or its guide use.

The main `README.md` stays short. It names the groups, not every component.

`npm run registry` fails if a component is missing in `all`, and `tests/docs.test.tsx` if anything else is missing.

## The rest of the website

- **Front page:** `src/site/front-page.tsx`. `world.tsx` is the product that runs at the top, comes apart and lands on the wall. `story.ts` says what happens in it at which second. The parts below are `break-it.tsx`, `change-it.tsx` and `keep-it.tsx`.
- **The wall:** `wall.tsx` shows a picture of every component. Opened, the real component takes the place of its picture, so only one runs. Phones get `rails.tsx` instead, rows of real components where only those in view run.
- **Pictures on the wall:** `npm run pictures` takes new ones in light and dark for every component whose code, example or theme changed. It needs Google Chrome. `npm run pictures -- --all` takes them all.
- **Demo:** `src/demo`. A link such as `/demo/#agent-vote` opens one component there.
- **Titles and descriptions:** `src/site/site.json` for the guides, `registry.json` for the components. `scripts/docs-plugin.mjs` puts them into every page, together with the icons, the share image, `sitemap.xml` and `robots.txt`.
- **Logo:** the shapes are in `src/site/logo.json`, and `logo.tsx` draws them. After a change, run `npm run logo` for the icons in `public`, the share image and the moving logo in the main `README.md`, then `npm run readme-picture`. `404.html` has its own copy of the shapes. It needs Google Chrome.
- **Share image:** `public/share.png`, a picture of `src/site/share-image.html` at 1200 × 630. `npm run logo` takes a new one.
- **README picture:** `npm run readme-picture` takes `docs/readme-light.png` and `docs/readme-dark.png` from `src/site/readme-picture.tsx`. GitHub shows the one that fits the reader's theme. It needs Google Chrome.
- **Visitor count:** `src/site/analytics.ts` starts Vercel Web Analytics on the front page, the documentation and the demo, only at the public address. Never use it in `registry`.
- **Install count:** `middleware.js` counts on Vercel which components people add, and `npm run installs` shows the numbers. Setup is in [going live](going-live.md).

## Try the install files before they are online

Keep `npm run dev` running. In another project, add a component from the address in the terminal:

```bash
npx shadcn@latest add <address from the terminal>/r/approval-bar.json
```

While you run your own copy, every page shows its install command with that address. Run `npm run registry` after changing a component.

## How installing works

StarkUI is in [shadcn’s directory](https://ui.shadcn.com/docs/directory), so `npx shadcn@latest add @starkui/<name>` works in every project without setup. It reads `/r/<name>.json` on the website, which the build writes for every component. **A push to `main` is a release**, because it updates the website.

`npx shadcn@latest add iamaminmajid/starkui/<name>` works too. It reads `registry.json` and the source straight from `main` on GitHub, without the website. In `registryDependencies`, write other components that way: `iamaminmajid/starkui/<name>`. For the website, `scripts/web-dependencies.mjs` turns those names into website addresses under `/r/with/`, a copy of the same files. That way only the component someone chose is counted.

## Rename

The name is in `src/site/site.json`, `404.html`, `scripts/docs-plugin.mjs` and the demo's sidebar. The website and the install name come from `homepage` and `name` in `registry.json`, and the GitHub address from `repository` in `package.json`. The install name also has to change in shadcn’s directory, see [going live](going-live.md). After changing them, `npm run registry` lists everything that still has the old one.
