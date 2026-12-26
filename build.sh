#!/usr/bin/env sh
# Cloudflare Workers "Build command": assembles ./dist = templates/$TEMPLATE/index.html + config.js.
#
# TEMPLATE picks the look (a folder under templates/, default "classic"). config.js is
# generated here from BUILD variables (Cloudflare dashboard → your Worker → Settings →
# Builds → Variables and secrets), so your personal data stays out of this public repo.
# Then `npx wrangler deploy` uploads ./dist (see wrangler.jsonc).
#
# Locally, if CONTACT_EMAIL is unset and ./config.js exists, that file is used as is.
set -e

TEMPLATE="${TEMPLATE:-classic}"
SRC="templates/${TEMPLATE}/index.html"

if [ ! -f "$SRC" ]; then
  echo "Unknown TEMPLATE \"${TEMPLATE}\". Available:" >&2
  for d in templates/*/; do [ -f "${d}index.html" ] && echo "  $(basename "$d")" >&2; done
  exit 1
fi

# Quote a value as a JS string literal ("" when empty). Line breaks (a stray \r pasted into the dashboard) are dropped.
str() { printf '"%s"' "$(printf '%s' "$1" | tr -d '\r\n' | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g')"; }
# A non-negative integer, or null when empty. Anything else warns and becomes null.
num() {
  v="$(printf '%s' "$2" | tr -d '[:space:]')"
  case "$v" in
    '') printf 'null' ;;
    *[!0-9]*) echo "Warning: $1=\"$2\" is not a whole number; ignoring it." >&2; printf 'null' ;;
    *) printf '%s' "$v" ;;
  esac
}

rm -rf dist
mkdir -p dist
cp "$SRC" dist/index.html

# Escape a value for the replacement side of sed's s|…|…|.
sed_text() { sed -e 's/[\\&|]/\\&/g'; }
# Write the contact email into the page, which needs it when JavaScript or config.js does not load.
# Without one, the text shown without JavaScript names no address.
page_email() {
  email="$(printf '%s' "$1" | tr -d '\r\n' | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//')"
  case "$(printf '%s' "$email" | tr '[:upper:]' '[:lower:]')" in
    tu-correo@ejemplo.com|*[[:space:]]*|*@*@*) email='' ;;
    ?*@?*.?*) ;;
    *) email='' ;;
  esac
  if [ -z "$email" ]; then
    echo "Warning: no contact email found; the page will show none." >&2
    sed -e '/class="nojs"/,/<\/div>/{' \
      -e 's|escríbeme a <a .*te interesa\.|activa JavaScript y recarga la página.|' \
      -e 's|email me at <a .*you want\.|turn on JavaScript and reload the page.|' \
      -e '}' "$SRC" > dist/index.html
    return 0
  fi
  js="$(str "$email" | sed -e 's/</\\u003c/g' | sed_text)"
  html="$(printf '%s' "$email" | sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g' -e 's/"/\&quot;/g' | sed_text)"
  sed -e "s|contactEmail: \"tu-correo@ejemplo\.com\"|contactEmail: ${js}|" -e "s|tu-correo@ejemplo\.com|${html}|g" "$SRC" > dist/index.html
}

# Add the "other domains for sale" section to the page. Only called when the owner lists some domain:
# otherwise dist/ is exactly what it would be without this feature.
add_more_domains() {
  sed -e '/^<script>document\.documentElement\.classList\.add("js");<\/script>$/{' -e 'a\
<style>
' -e "r templates/${TEMPLATE}/more-domains.css" -e 'a\
</style>
' -e '}' -e '/^<\/main>$/r templates/more-domains.html' dist/index.html > dist/index.tmp
  mv dist/index.tmp dist/index.html
}
# Keep the domain names of a list separated by commas, semicolons or spaces. Anything else warns and is left out.
domain_list() {
  printf '%s\n' "$1" | tr ',;\t\r ' '\n\n\n\n\n' | while IFS= read -r name; do
    [ -n "$name" ] || continue
    # Letters outside ASCII are valid in a name; curly quotes, dashes, symbols and emoji (UTF-8 bytes C2, E2 and F0) are not.
    ascii="$(printf '%s' "$name" | LC_ALL=C tr '\302\342\360' '!!!' | LC_ALL=C tr '\200-\377' '[x*]')"
    ok=''
    case "$ascii" in
      *[!A-Za-z0-9.-]*|.*|-*|*..*|*.-*|*-.*|*-) ;;
      *.*) case "${ascii##*.}" in [A-Za-z]*[A-Za-z0-9]) ok=1 ;; esac ;;
    esac
    if [ -n "$ok" ]; then printf '%s ' "$name"
    else printf 'Warning: OTHER_DOMAINS has "%s", which is not a domain name like ejemplo.cl; ignoring it.\n' "$name" >&2; fi
  done | sed -e 's/ $//'
}

if [ -z "${CONTACT_EMAIL}" ] && [ -f config.js ]; then
  cp config.js dist/config.js
  settings="$(sed -e 's/^[[:space:]]*\/\/.*//' -e 's/\/\*[^*]*\*\**\([^/*][^*]*\*\**\)*\///g' -e 's/[[:space:],]\/\/.*\/\*.*//' -e '/\/\*/,/\*\//d' -e 's/[[:space:],]\/\/.*//' config.js)"
  key="contactEmail[\"']\{0,1\}[[:space:]]*:[[:space:]]*"
  page_email "$(printf '%s\n' "$settings" | sed -n -e "s/.*${key}\"\([^\"]*\)\".*/\1/p" -e "s/.*${key}'\([^']*\)'.*/\1/p" | head -n 1)"
  # Any value that is not plainly empty adds the section, which hides itself when it has nothing to list.
  others="$(printf '%s' "$settings" | tr '\r\n' '  ' | sed -n -e "s/.*otherDomains[\"']\{0,1\}[[:space:]]*:[[:space:]]*//p")"
  case "$(printf '%s' "$others" | tr -d '[:space:]')" in
    ''|'""'*|"''"*|'[]'*) ;;
    *) add_more_domains ;;
  esac
  echo "Built dist/ with template \"${TEMPLATE}\" and the local config.js"
  exit 0
fi

page_email "${CONTACT_EMAIL}"
OTHERS="$(domain_list "${OTHER_DOMAINS}")"
OTHERS_LINE=''
if [ -n "$OTHERS" ]; then
  add_more_domains
  OTHERS_LINE=",
  otherDomains: $(str "$OTHERS")"
fi

cat > dist/config.js <<EOF
// Generated at build time from Cloudflare build variables; never committed.
window.LANDING_CONFIG = {
  contactEmail: $(str "${CONTACT_EMAIL}"),
  web3formsKey: $(str "${WEB3FORMS_KEY}"),
  ownerName: $(str "${OWNER_NAME}"),
  replyBusinessDays: $(num REPLY_BUSINESS_DAYS "${REPLY_BUSINESS_DAYS}"),
  letterDate: $(str "${LETTER_DATE}"),
  signatureUrl: $(str "${SIGNATURE_URL}"),
  minOffer: $(num MIN_OFFER "${MIN_OFFER}"),
  ownerTimeZone: $(str "${OWNER_TIME_ZONE:-America/Santiago}")${OTHERS_LINE}
};
EOF

echo "Built dist/ with template \"${TEMPLATE}\" (contactEmail=${CONTACT_EMAIL:-<unset>})"
