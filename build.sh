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

# Write the contact email into the <noscript> blocks: without JavaScript, config.js never runs.
noscript_email() {
  if [ -z "$1" ]; then
    echo "Warning: no contact email found; visitors without JavaScript will see tu-correo@ejemplo.com." >&2
    return 0
  fi
  email="$(printf '%s' "$1" | tr -d '\r\n' | sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g' -e 's/"/\&quot;/g' -e 's/[\\&|]/\\&/g')"
  sed "/<noscript>/,/<\/noscript>/s|tu-correo@ejemplo\.com|${email}|g" "$SRC" > dist/index.html
}

if [ -z "${CONTACT_EMAIL}" ] && [ -f config.js ]; then
  cp config.js dist/config.js
  key="contactEmail[\"']\{0,1\}[[:space:]]*:[[:space:]]*"
  noscript_email "$(sed -n -e '/^[[:space:]]*\/\//d' -e "s/.*${key}\"\([^\"]*\)\".*/\1/p" -e "s/.*${key}'\([^']*\)'.*/\1/p" config.js | head -n 1)"
  echo "Built dist/ with template \"${TEMPLATE}\" and the local config.js"
  exit 0
fi

noscript_email "${CONTACT_EMAIL}"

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
  ownerTimeZone: $(str "${OWNER_TIME_ZONE:-America/Santiago}")
};
EOF

echo "Built dist/ with template \"${TEMPLATE}\" (contactEmail=${CONTACT_EMAIL:-<unset>})"
