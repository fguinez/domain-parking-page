# domain-parking-page

A **bilingual (ES/EN) "domain for sale" parking page** — one static page you deploy on
**any domain** you own and want to sell. A single `index.html` auto-detects the current
domain from `window.location.hostname` and renders it as the hero, so the *same file* works
everywhere: `fran.cl`, `abc.com`, whatever you point it at.

The page's single job: get an interested visitor to **make an offer** (no fixed price).

## What it does

- **Auto-detects the domain** — deploy the exact same file on every domain; each one shows itself.
- **Hero as an address** — the domain appears inside a browser-omnibox motif (lock · `https://` · domain · cursor).
- **Two ways to reach you** — a `mailto` button and an offer form (Formspree), with the form degrading to `mailto` if it fails.
- **Bilingual** — ES/EN toggle that adapts to the visitor's browser language and remembers their choice.
- **Light / dark themes** — follows the system preference, with a manual toggle.
- **Zero dependencies, offline** — everything inline; no CDNs, no external fonts, no build step.

## Your data stays out of the repo

The contact email and Formspree ID live only in **`config.js`, which is gitignored**. The
committed `index.html` ships with neutral placeholder fallbacks, and `config.example.js` is
the template.

```bash
cp config.example.js config.js   # then edit config.js with your real values
```

`config.js`:

```js
window.LANDING_CONFIG = {
  contactEmail: "you@example.com",
  formspreeId:  "abcdwxyz"   // from https://formspree.io
};
```

> The deployed `mailto` exposes the email in the public page source — that's inherent to a
> contact page, so use a dedicated address. The `.gitignore` is what keeps it out of git history.

## Offer form (Formspree)

1. Create a free form at <https://formspree.io> and copy its ID.
2. Put it in `config.js` (`formspreeId`).

Without a valid ID, submitting fails gracefully and offers the direct `mailto` instead.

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
