# Templates

Each folder here is one complete parking page: a single self-contained `index.html`
with its fonts embedded and no external requests. `build.sh` copies the one named by the
`TEMPLATE` build variable into `./dist` next to a generated `config.js`.

| Name | Look |
| --- | --- |
| `classic` | The original page: the domain set large over a row of specs, on cream paper with a vermilion accent. The default. |
| `letter` | A short letter from the owner, in Piazzolla. The offer form is a sentence you fill in. |
| `sign` | A hand-lettered orange "SE VENDE" sign with tear-off strips that copy the email. |
| `steps` | A plain public-service page: the purchase step by step, ownership proof and FAQ. |

## Shared contract

Every template reads `window.LANDING_CONFIG` from `config.js` and must behave the same way
for these fields:

| Field | Build variable | Type | Behavior |
| --- | --- | --- | --- |
| `contactEmail` | `CONTACT_EMAIL` | string | Where offers and `mailto` links go. Empty, not an email or the `tu-correo@ejemplo.com` placeholder: the page shows no address and its errors ask to try again later. |
| `web3formsKey` | `WEB3FORMS_KEY` | string | Web3Forms access key. Empty or `YOUR_ACCESS_KEY`: the form never calls Web3Forms and falls back to `mailto`. |
| `ownerName` | `OWNER_NAME` | string, optional | Shown in first person ("I'm Ana"). Empty or missing: every text reads anonymously, with no gaps. |
| `replyBusinessDays` | `REPLY_BUSINESS_DAYS` | number, optional | Promise a reply within N business days (weekends and Chilean holidays skipped). `0`, empty or missing: no reply promise anywhere. |
| `ownerTimeZone` | `OWNER_TIME_ZONE` | string, optional | IANA zone used to count the reply date from the owner's today (never shown). Default `America/Santiago`. Only used when `replyBusinessDays` is set; `sign` only states the number of days. |
| `otherDomains` | `OTHER_DOMAINS` | string, optional | Domains to list under "Otros dominios en venta", separated by commas or spaces. Empty or missing: no section, and the build is the same as without this feature. Never fill it in from anything else: it would reveal the owner's portfolio. |

Template-specific fields (ignored by the others):

| Template | Field | Build variable | Behavior |
| --- | --- | --- | --- |
| `letter` | `letterDate` | `LETTER_DATE` | `YYYY-MM-DD` date line at the top of the letter. Empty: no date line. |
| `letter` | `signatureUrl` | `SIGNATURE_URL` | URL of a scan of your signature (dark ink on white). Empty: no image. |
| `steps` | `minOffer` | `MIN_OFFER` | Minimum offer in USD. `0` or empty: no minimum published. |

Every template also must:

- Detect the domain from `location.hostname` (or `?domain=` for previews), decode punycode
  to Unicode and reduce subdomains to the registrable domain.
- Be bilingual (ES/EN), follow the browser language and remember the visitor's choice in
  `localStorage` (`landing_lang`), and support light and dark themes (`landing_theme`).
- Offer ownership proof: a link to the WHOIS for the domain's TLD, and the offer to publish
  a word chosen by the buyer in the domain's public DNS (linked through dns.google).
- Offer a protected purchase through Escrow.com
  (<https://www.escrow.com/domains/how-it-works>) without mentioning fees, limits or timeframes.
- Confirm an offer only when Web3Forms answers `"success": true`. Anything else, or a filled honeypot,
  shows an error with a `mailto` that already carries the offer and follows later edits to it. Keep
  that link within 2,000 characters by shortening the message, with a notice. After 15 seconds without
  a reply, stop waiting and say that the offer may not have arrived, not that it wasn't sent.
- Keep the confirmation and the errors in the page's language when the visitor switches it.
- Ship the default `contactEmail: "tu-correo@ejemplo.com"` in the page's config. `build.sh` replaces it
  with the contact email, so the page still works if `config.js` does not load.
- Work without JavaScript, or with inline scripts blocked: a script in the head adds the class `js` to
  `<html>`. Without it, hide the form and the buttons and show the `class="nojs"` block, whose
  placeholder address `build.sh` also replaces. Copy that block from another template: without an email,
  `build.sh` looks for its exact sentences. Declare the form `method="post"` so typed data never
  reaches the URL.
- Have no serious or critical axe violations (colour contrast included) in either theme.
- Never show a city or any other location of the owner.
- Never use the em dash character.

## Other domains section

The section is not in the templates. When `otherDomains` has some domain, `build.sh` adds
[`more-domains.html`](./more-domains.html) after `</main>` and the template's own `more-domains.css` to its
head. For that, a template needs, each alone on its line and unindented, `</main>` and the
`<script>document.documentElement.classList.add("js");</script>` of its head. It also needs the current
domain in the form's `domain` field once its script has run, and `lang` on `<html>` to follow the language.

The suite in [`tests/`](../tests/) checks most of this contract on every pull request (not the copy
rules about locations and Escrow.com, nor how the template-specific fields look). A new template
must be added to `TEMPLATES` in `tests/site.mjs` and, with its confirmation element, to
`CONFIRMATION` in `tests/contract.spec.mjs`.
