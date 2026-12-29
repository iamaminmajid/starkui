# Going live

The website is a folder of plain files. It needs no server code, no database and no environment variables, so any host for static sites works. Only the optional [install count](#6-optional-count-installs) uses a database.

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
| `/r/<name>.json` | The install files, for `npx shadcn add https://starkui.com/r/<name>.json` and the name `@starkui`. **Keep these addresses**, because projects can have them saved |
| `/r/with/<name>.json` | The same files, for what a component pulls in. These are not counted as installs |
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
npx shadcn@latest add @starkui/evidence-map
```

```bash
npx shadcn@latest add iamaminmajid/starkui/approval-bar
```

The first one checks the files on the website, and needs the entry in shadcn’s directory (step 7). The second one only needs GitHub.

## 5. Optional: count visitors

On Vercel, open the project, choose **Analytics** in the sidebar and press **Enable**. It starts with the next deployment. The site only loads the script at the address in `homepage`, with or without `www.`, so previews and your own computer are not counted. On another host, remove `src/site/analytics.ts` and its three uses.

## 6. Optional: count installs

Works on Vercel only. Without the database, or on another host, everything else works the same.

1. In Vercel, open the project, choose **Storage** and create an **Upstash for Redis** database on the **Free** plan. Connect it to this project for **Production**, without a prefix for the names.
2. In the project’s **Settings**, open **Environment Variables**. `KV_REST_API_URL`, `KV_REST_API_TOKEN` and `KV_REST_API_READ_ONLY_TOKEN` should be there. If they start with `UPSTASH_REDIS_REST_` instead, that works too.
3. Make a file called `.env.local` in the project folder. Git ignores it. Copy these two values into it:

   ```bash
   KV_REST_API_URL="…"
   KV_REST_API_READ_ONLY_TOKEN="…"
   ```

4. Deploy again. Counting starts with that deployment.

```bash
npm run installs
```

This shows about how often each component was installed today, in 7 days, in 30 days and in total. It counts requests from the shadcn command and divides them by three, because one install asks for a file about three times. Repeat installs and automatic builds count too. Installs from GitHub (`iamaminmajid/starkui/<name>`) don’t. Only the day, the name and the number are stored.

## 7. shadcn’s directory

StarkUI has been in shadcn’s [list of libraries](https://ui.shadcn.com/docs/directory) since 28 December 2026. That is why `npx shadcn@latest add @starkui/approval-bar` works in every project without setup. shadcn keeps checking that https://starkui.com/r/registry.json opens and that components install, and shows the result as a score.

To change the name, address, description or logo, edit the `@starkui` entry in `apps/v4/registry/directory.json` in a fork of [shadcn-ui/ui](https://github.com/shadcn-ui/ui), run `pnpm install` and `pnpm validate:registries`, and open a pull request. Sign the commit, or make it on github.com, because they close pull requests with unsigned commits. The [first request](https://github.com/shadcn-ui/ui/pull/13388) shows how it looks.

## Later

- **A new version:** build and upload again. Projects keep the files they have until someone adds a component again.
- **Another domain:** change `homepage` in `registry.json` and the links in `README.md`, then build. Change the address in shadcn’s directory too, or `@starkui` stops working.
- **Another place on GitHub:** change `repository` in `package.json`, then replace the old address in `registry.json`, `README.md`, `docs` and `src/site/front-page.tsx`. `npm run registry` lists what is left in `registry.json`.
