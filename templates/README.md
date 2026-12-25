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
| `contactEmail` | `CONTACT_EMAIL` | string | Where offers and `mailto` links go. |
| `web3formsKey` | `WEB3FORMS_KEY` | string | Web3Forms access key. Without a valid key the form falls back to `mailto`. |
| `ownerName` | `OWNER_NAME` | string, optional | Shown in first person ("I'm Ana"). Empty or missing: every text reads anonymously, with no gaps. |
| `replyBusinessDays` | `REPLY_BUSINESS_DAYS` | number, optional | Promise a reply within N business days (weekends and Chilean holidays skipped). `0`, empty or missing: no reply promise anywhere. |
| `ownerTimeZone` | `OWNER_TIME_ZONE` | string, optional | IANA zone used to count the reply date from the owner's today (never shown). Default `America/Santiago`. Only used when `replyBusinessDays` is set; `sign` only states the number of days. |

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
- Confirm an offer only when Web3Forms answers `"success": true`. Anything else shows an error
  with a `mailto` that already carries the offer. After 15 seconds without a reply, stop waiting
  and say that the offer may not have arrived, not that it wasn't sent.
- Work without JavaScript: hide the form and the buttons, declare it `method="post"` so typed data never reaches
  the URL, and show a `<noscript>` with `tu-correo@ejemplo.com`, which `build.sh` replaces with
  the contact email. Keep each `<noscript>` and `</noscript>` tag on its own line.
- Have no serious or critical axe violations (colour contrast included) in either theme.
- Never show a city or any other location of the owner.
- Never use the em dash character.

The suite in [`tests/`](../tests/) checks most of this contract on every pull request (not the copy
rules about locations and Escrow.com, nor how the template-specific fields look). A new template
must be added to `TEMPLATES` in `tests/site.mjs` and, with its confirmation element, to
`CONFIRMATION` in `tests/contract.spec.mjs`.
