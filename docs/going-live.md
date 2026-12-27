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
| `/r/<name>.json` | What `npx shadcn add @starkui/<name>` downloads. **Keep these addresses**, because every project that uses StarkUI has them saved |
| `/license.txt` | The MIT license, copied from `LICENSE` |
| `/404.html` | Shown for unknown addresses |

`npm run preview` shows the result on your computer. Install commands there already say https://starkui.com, so they only work once the site is online.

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
npx shadcn@latest registry add "@starkui=https://starkui.com/r/{name}.json"
```

```bash
npx shadcn@latest add @starkui/approval-bar
```

## Later

- **A new version:** build and upload again. Projects keep the files they have until someone adds a component again.
- **Another domain:** change `homepage` in `registry.json` and the address in `README.md`, then build. `npm run registry` fails if the two differ.
