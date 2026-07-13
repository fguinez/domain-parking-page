# domain-parking-page

A **bilingual (ES/EN) "domain for sale" parking page** — one static page you deploy on
**any domain** you own and want to sell. A single `index.html` auto-detects the current
domain from `window.location.hostname` and renders it as the hero, so the *same file* works
everywhere: `fran.cl`, `abc.com`, whatever you point it at.

The page's single job: get an interested visitor to **make an offer** (no fixed price).

![The parking page rendered for a demo domain — hero, asset details, and the offer form](./docs/preview.png)

## What it does

- **Auto-detects the domain** — deploy the exact same file on every domain; each one shows itself.
- **Hero as an address** — the domain appears inside a browser-omnibox motif (lock · `https://` · domain · cursor).
- **Two ways to reach you** — a `mailto` button and an offer form (Web3Forms), with the form degrading to `mailto` if it fails.
- **Bilingual** — ES/EN toggle that adapts to the visitor's browser language and remembers their choice.
- **Light / dark themes** — follows the system preference, with a manual toggle.
- **Zero dependencies, offline** — everything inline; no CDNs, no external fonts, no build step.

## Your data stays out of the repo

The contact email and Web3Forms access key live only in **`config.js`, which is gitignored**. The
committed `index.html` ships with neutral placeholder fallbacks, and `config.example.js` is
the template.

```bash
cp config.example.js config.js   # then edit config.js with your real values
```

`config.js`:

```js
window.LANDING_CONFIG = {
  contactEmail: "you@example.com",
  web3formsKey: "abcd-1234-wxyz"   // from https://web3forms.com
};
```

> The deployed `mailto` exposes the email in the public page source — that's inherent to a
> contact page, so use a dedicated address. The `.gitignore` is what keeps it out of git history.

## Offer form (Web3Forms)

1. Go to <https://web3forms.com>, enter your email, and copy the Access Key it sends you (no account needed).
2. Put it in `config.js` (`web3formsKey`).

Without a valid key, submitting fails gracefully and offers the direct `mailto` instead.

## Local development

```bash
python3 -m http.server 8000
# http://localhost:8000            → shows the demo "tudominio.cl"
# http://localhost:8000/?domain=fran.cl   → force any domain to preview
```

On a real deployed domain the name fills in automatically (any TLD); the demo fallback only
appears on localhost / IPs / preview hosts.

## Deploy

Upload `index.html` **and `config.js`** to each domain's static host — or point all your
domains at one shared deployment:

- **Netlify / Cloudflare Pages / Vercel** — connect the repo and add `config.js` to the deploy
  (it's gitignored, so provide it as an untracked file or generate it in CI from a secret).
- **GitHub Pages** — same caveat: `config.js` isn't in the repo, so add it in the build.
- **Any bucket / server** — copy both files to the web root.

### Automated deploy (Cloudflare + GitHub, via Git integration)

Connect this repo to Cloudflare once and every push to `main` redeploys — Cloudflare
runs the build, no GitHub Actions or API tokens to manage. Because the page auto-detects
its domain, **all your domains ride on one Cloudflare Worker** — attach each as a custom
domain and every one updates on a single deploy. `config.js` is generated at build time
from Cloudflare **build variables**, so this public repo never carries personal data.

Two files drive it: [`wrangler.jsonc`](./wrangler.jsonc) serves `./dist` as static
assets, and [`build.sh`](./build.sh) assembles `./dist` (= `index.html` + a generated
`config.js`).

**One-time setup:**

1. Cloudflare dashboard → **Workers & Pages** → **Create** → **Import a repository** →
   pick this repo.
2. Set the commands:
   - **Build command:** `sh build.sh`
   - **Deploy command:** `npx wrangler deploy`
3. Add two **build** variables (in the setup wizard, or later under the Worker →
   Settings → Variables & Secrets → *Build*):
   | Variable | Value |
   | --- | --- |
   | `CONTACT_EMAIL` | the address for the `mailto` / offers |
   | `WEB3FORMS_KEY` | your Web3Forms access key |
4. Deploy. First push builds `./dist` and uploads it.

**Adding a domain** is a one-time step per domain: Worker → **Settings → Domains &
Routes** → add a custom domain and point its DNS at Cloudflare. Every attached domain
updates automatically on each push; you never redeploy per-domain.

> Forking? Point the Cloudflare import at your fork and set your own two build variables
> — nothing in the repo is account-specific except the Worker `name` in `wrangler.jsonc`.
