# domain-parking-page

A catalog of **bilingual (ES/EN) "domain for sale" parking pages**. Each template is one
static page you deploy on **any domain** you own and want to sell: it auto-detects the
current domain from `window.location.hostname` and renders it, so the *same build* works
everywhere: `fran.cl`, `abc.com`, whatever you point it at.

Every template has the same single job (get an interested visitor to **make an offer**, no
fixed price) and reads the same settings. Pick one with the `TEMPLATE` build variable;
switching looks is a one-variable change.

## Templates

| `classic` (default) | `letter` |
| --- | --- |
| ![classic template](./docs/templates/classic-desktop.png) | ![letter template](./docs/templates/letter-desktop.png) |
| The original page: the domain set large over a row of specs, on cream paper with a vermilion accent. | A short letter from the owner. The offer form is a sentence you fill in. |
| **`sign`** | **`steps`** |
| ![sign template](./docs/templates/sign-desktop.png) | ![steps template](./docs/templates/steps-desktop.png) |
| A hand-lettered orange "SE VENDE" sign with tear-off strips that copy your email. | A plain public-service page: the purchase step by step, ownership proof and FAQ. |

Phone and dark-mode captures of each one are in [`docs/templates/`](./docs/templates/).
Regenerate them all with `sh scripts/screenshots.sh` (needs macOS for `sips`, and Google Chrome;
set `CHROME` to use another browser path).

## What every template does

- **Auto-detects the domain**: decodes punycode (`xn--and-6ma2c.cl` shows as `ñandú.cl`) and reduces subdomains to the registrable domain.
- **Two ways to reach you**: a `mailto` link and an offer form (Web3Forms), with the form degrading to `mailto` if it fails.
- **Ownership proof**: a link to the WHOIS for the domain's TLD, and an offer to publish a word the buyer picks in the domain's public DNS.
- **Protected purchase**: points buyers to [Escrow.com](https://www.escrow.com/domains/how-it-works), so they pay Escrow.com and you're paid once the domain is theirs.
- **Optional owner name and reply promise**: leave them empty and every text reads anonymously, with no promised timeframe.
- **Your other domains, only if you list them**: an optional "Otros dominios en venta" section, off by default (see [Other domains for sale](#other-domains-for-sale)).
- **Bilingual**: ES/EN toggle that adapts to the visitor's browser language and remembers their choice.
- **Light / dark themes**: follows the system preference, with a manual toggle.
- **Zero dependencies, offline**: fonts are embedded subsets; no CDNs and no external requests.

The shared contract each template must follow is in [`templates/README.md`](./templates/README.md).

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
  web3formsKey: "abcd-1234-wxyz",  // from https://web3forms.com
  ownerName: "",                   // optional: "Ana" makes the page say "I'm Ana"
  replyBusinessDays: 0             // optional: N promises a reply within N business days
};
```

`config.example.js` also lists `otherDomains` (see [Other domains for sale](#other-domains-for-sale)), the
few fields only some templates use (`letterDate`, `signatureUrl`, `minOffer`) and `ownerTimeZone`, used to
count the reply date.

> The deployed `mailto` exposes the email in the public page source; that's inherent to a
> contact page, so use a dedicated address. The `.gitignore` is what keeps it out of git history.

## Other domains for sale

Someone who came for one domain can discover your others in a small section at the end of the page.
It is **off by default**. To turn it on, set the `OTHER_DOMAINS` build variable (or `otherDomains` in a
local `config.js`) to the domains you want listed, and build again:

```
OTHER_DOMAINS=ejemplo.cl, ñandú.example, example.com
```

- **You choose every name.** The list is never filled in from the domains attached to the Worker, because
  that would reveal your whole portfolio.
- **Everything you list becomes public on every one of your pages.** The whole list is in `config.js`, which
  anyone can open, even the names a page is not showing. It also tells visitors that those domains have the
  same owner. Leave out any domain you don't want linked to the others.
- Separate the names with commas, semicolons, spaces or line breaks. Write accented names either way
  (`ñandú.example` or its `xn--` form): they are shown readable and linked in punycode,
  without a leading `www.`. Names with other characters, such as `paral·lel.cat`, need the `xn--` form.
- The current domain is never listed. Each page shows up to 6: the ones after it in your list, going around
  to the start. They stay the same until you change the list, and all of a long list gets shown somewhere.
- Links go to `https://<domain>/` in the same tab, with no tracking and no referrer. Nothing checks that the
  domain is attached to your deployment, so list only domains that already show a parking page, and remove
  a domain from the list when it sells.
- Something that can't be a domain name (a URL, an IP address, a name in curly quotes) is left out with a
  warning in the build log. With no valid name left, the page has no section. The browser console warns
  about the rest: an invalid `xn--` name, a part over 63 characters, and anything in a local `config.js`.
  A well-written name that is simply not yours can't be detected, so check the links.
- Without JavaScript the section is not shown, because the page can't tell which domain it is on.

To turn it off, delete the variable and build again: the result is the same as before turning it on.

## Offer form (Web3Forms)

1. Go to <https://web3forms.com>, enter your email, and copy the Access Key it sends you (no account needed).
2. Put it in `config.js` (`web3formsKey`).

Without a key, the form does not call Web3Forms and offers the direct `mailto` instead.

## Local development

```bash
TEMPLATE=letter sh build.sh      # copies templates/letter + your local config.js into ./dist
python3 -m http.server 8000 --directory dist
# http://localhost:8000                   → shows a demo domain
# http://localhost:8000/?domain=fran.cl   → force any domain to preview
```

Without `TEMPLATE`, the build uses `classic`.

On a real deployed domain the name fills in automatically (any TLD); the demo fallback only
appears on localhost / IPs / preview hosts.

## Tests

Playwright and axe check most of the [shared contract](./templates/README.md#shared-contract) on every
template, plus the `build.sh` variables. Web3Forms is always mocked: no offer is ever sent.

```bash
cd tests
npm ci
npx playwright install chromium
npm test
```

GitHub Actions runs them on each pull request and push to `main`. The package lives in
`tests/`, not in the root, so the site's build installs nothing.

## Deploy

Run `sh build.sh` and upload the two files in `./dist` (`index.html` **and `config.js`**) to each domain's static host, or point all your
domains at one shared deployment:

- **Netlify / Cloudflare Pages / Vercel**: connect the repo and add `config.js` to the deploy
  (it's gitignored, so provide it as an untracked file or generate it in CI from a secret).
- **GitHub Pages**: same caveat: `config.js` isn't in the repo, so add it in the build.
- **Any bucket / server**: copy both files to the web root.

### Automated deploy (Cloudflare + GitHub, via Git integration)

Connect this repo to Cloudflare once and every push to `main` redeploys; Cloudflare
runs the build, no GitHub Actions or API tokens to manage. Because the page auto-detects
its domain, **all your domains ride on one Cloudflare Worker**: attach each as a custom
domain and every one updates on a single deploy. `config.js` is generated at build time
from Cloudflare **build variables**, so this public repo never carries personal data.

Two files drive it: [`wrangler.jsonc`](./wrangler.jsonc) serves `./dist` as static
assets, and [`build.sh`](./build.sh) assembles `./dist` (= the chosen template's
`index.html` + a generated `config.js`).

**One-time setup:**

1. Cloudflare dashboard → **Workers & Pages** → **Create** → **Import a repository** →
   pick this repo.
2. Set the commands:
   - **Build command:** `sh build.sh`
   - **Deploy command:** `npx wrangler deploy && node scripts/for-sale-dns.mjs`
     (the second part is optional, see [For-sale DNS record](#for-sale-dns-record))
3. Add the **build** variables (in the setup wizard, or later under the Worker →
   Settings → Builds → *Variables and secrets*; not the runtime "Variables and secrets",
   which static-asset Workers can't use):
   | Variable | Value |
   | --- | --- |
   | `CONTACT_EMAIL` | the address for the `mailto` / offers |
   | `WEB3FORMS_KEY` | your Web3Forms access key |
   | `TEMPLATE` | optional: `classic` (default), `letter`, `sign` or `steps` |
   | `OWNER_NAME` | optional: your name, shown in first person |
   | `REPLY_BUSINESS_DAYS` | optional: promise a reply within N business days |
   | `LETTER_DATE`, `SIGNATURE_URL` | optional, `letter` only: date line and signature scan |
   | `OWNER_TIME_ZONE` | optional: time zone used to count the reply date (default `America/Santiago`) |
   | `OTHER_DOMAINS` | optional: your other domains to list on the page. Every name in it becomes public (see [Other domains for sale](#other-domains-for-sale)) |
   | `MIN_OFFER` | optional, `steps` only: minimum offer in USD |
4. Deploy. First push builds `./dist` and uploads it.

**Changing the look**: edit `TEMPLATE`, then trigger a new build (push any commit, or retry the
latest build from the dashboard). Every attached domain switches at once.

**Adding a domain** is a one-time step per domain: Worker → **Settings → Domains &
Routes** → add a custom domain and point its DNS at Cloudflare. Every attached domain
updates automatically on each push; you never redeploy per-domain.

### For-sale DNS record

[RFC 10023](https://www.rfc-editor.org/rfc/rfc10023) defines a TXT record that announces a
domain is for sale, readable by anyone who queries its DNS:

```
_for-sale.example.com.  TXT  "v=FORSALE1;furi=https://example.com/"
```

[`scripts/for-sale-dns.mjs`](./scripts/for-sale-dns.mjs) adds it, pointing at the parking
page, to every domain attached to the Worker. It runs after each deploy (see the deploy
command above), so a newly attached domain gets its record on the next push. A zone that
already has a `_for-sale` record is left alone (so you can hand-edit it, e.g. to add an
`fval=` price), and the script never deletes any: when a domain sells, remove its
`_for-sale` record by hand. If only a subdomain is attached, `furi` points at it.
Errors (a bad token, a Cloudflare outage) only print a warning: the page is already
deployed by then, so the build still passes. Check the build log if a record is missing.

1. Cloudflare dashboard → **My Profile → API Tokens → Create Token → Custom token** with
   **Zone → DNS → Edit** (all zones, or just your parked ones) and
   **Account → Workers Scripts → Read**.
2. Add it under Worker → **Settings → Builds → Variables and secrets** as a **Secret** named
   `FOR_SALE_DNS_TOKEN`. Without it the script skips.
3. If the token sees more than one account, also set `CLOUDFLARE_ACCOUNT_ID`.

To run it by hand (`--dry-run` only prints what it would add):

```bash
FOR_SALE_DNS_TOKEN=... node scripts/for-sale-dns.mjs --dry-run
```

> Forking? Point the Cloudflare import at your fork and set your own build variables.
> Nothing in the repo is account-specific except the Worker `name` in `wrangler.jsonc`.
