# Going live

The website is a folder of plain files. It needs no server code, no database and no environment variables, so any host for static sites works.

## Before you start: put the code on GitHub

Only needed if the host builds from GitHub. Create an empty repository there, without a README or license, because both are already here. Then push only `main`:

```bash
git remote add origin https://github.com/<you>/<repository>.git
```

```bash
git push -u origin main
```

Don't use `git push --all` or `--mirror`. They would also publish every other branch on your computer.

## 1. Build it

```bash
npm ci
npm run build
```

Everything is then in `dist`:

| Path | What it is |
|---|---|
| `/` | Front page |
| `/docs/` | Documentation, with one file per page |
| `/demo/` | The example app |
| `/r/<name>.json` | The install files, for `npx shadcn add https://starkui.com/r/<name>.json` and the short name `@starkui`. **Keep these addresses**, because projects can have them saved |
| `/license.txt` | The MIT license, copied from `LICENSE` |
| `/404.html` | Shown for unknown addresses |

`npm run preview` shows the result on your computer. Install commands read from GitHub, so they give what you last pushed to `main`, not what you just built.

## 2. Give it to a host

If the host builds from GitHub, set:

- **Build command:** `npm run build`
- **Output folder:** `dist`
- **Node version:** the newest 22 or 24. The build works from 22.18, with warnings before 22.22.2
- **Framework:** none, or Vite. If the host asks if this is a single-page app, say no. Otherwise it answers unknown addresses with the front page.

Or upload the content of `dist` yourself.

The site has to be at the top of a domain, not in a folder such as `example.com/starkui/`.

Netlify, Cloudflare Pages, Vercel and GitHub Pages find `404.html` by themselves. Two hosts need one more thing:

- **Cloudflare Workers**, which Cloudflare may offer instead of Pages, needs a `wrangler.jsonc` file with `"assets": { "directory": "./dist", "not_found_handling": "404-page" }`. Otherwise unknown addresses show an empty page.
- **GitHub Pages** only builds this site with a GitHub Actions workflow that runs the two commands above and uploads `dist`. Without one it would publish the source files.

On your own nginx, add `error_page 404 /404.html;`.

## 3. Connect starkui.com

Add the domain in the host's settings, then set the DNS records it shows you at the company where you bought the domain. Use `starkui.com` as the main address and send `www.starkui.com` there. HTTPS has to work before you share the site.

## 4. Check it

Open a page directly, such as https://starkui.com/docs/components/approval-bar/, and an address that doesn't exist. Then install something in an empty test project:

```bash
npx shadcn@latest add iamaminmajid/starkui/approval-bar
```

```bash
npx shadcn@latest add https://starkui.com/r/evidence-map.json
```

The first one only needs GitHub. The second one checks the files on the website.

## 5. Optional: count visitors

On Vercel, open the project, choose **Analytics** in the sidebar and press **Enable**. It starts with the next deployment. The site only loads the script at the address in `homepage`, with or without `www.`, so previews and your own computer are not counted. On another host, remove `src/site/analytics.ts` and its three uses.

## 6. Optional: get into shadcn’s directory

shadcn has a [list of libraries](https://ui.shadcn.com/docs/directory). Once StarkUI is on it, `npx shadcn@latest add @starkui/approval-bar` works in every project without setup, and people can find it there. The shadcn team reviews each request. Do this only when https://starkui.com/r/registry.json opens, because they check it.

1. Fork [shadcn-ui/ui](https://github.com/shadcn-ui/ui) on GitHub.
2. In `apps/v4/registry/directory.json`, add this entry in alphabetical order:

   ```json
   {
     "name": "@starkui",
     "homepage": "https://starkui.com",
     "url": "https://starkui.com/r/{name}.json",
     "description": "React components for AI products, from the prompt box to teams of agents, with answers, sources, approvals and run history.",
     "logo": "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32' fill='var(--foreground)'><path fill-rule='evenodd' d='M9.6 0h12.8A9.6 9.6 0 0 1 32 9.6v12.8a9.6 9.6 0 0 1-9.6 9.6H9.6A9.6 9.6 0 0 1 0 22.4V9.6A9.6 9.6 0 0 1 9.6 0ZM16 9.6a6.4 6.4 0 1 0 0 12.8 6.4 6.4 0 0 0 0-12.8Z'/></svg>"
   }
   ```

3. Run `pnpm install` and `pnpm validate:registries` in the fork.
4. Open a pull request to `shadcn-ui/ui`.

## Later

- **A new version:** build and upload again. Projects keep the files they have until someone adds a component again.
- **Another domain:** change `homepage` in `registry.json` and the links in `README.md`, then build.
- **Another place on GitHub:** change `repository` in `package.json`, then replace the old address in `registry.json`, `README.md` and `docs`. `npm run registry` lists what is left in the first two.
