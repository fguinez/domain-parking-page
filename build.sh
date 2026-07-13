#!/usr/bin/env sh
# Cloudflare Workers "Build command": assembles ./dist = index.html + config.js.
#
# config.js is generated here from BUILD variables (set in the Cloudflare dashboard →
# your Worker → Settings, "Build" variables & secrets: CONTACT_EMAIL, WEB3FORMS_KEY).
# That's how your personal data stays out of this public repo — it's injected at build
# time, never committed. Then `npx wrangler deploy` uploads ./dist (see wrangler.jsonc).
set -e

mkdir -p dist
cp index.html dist/

cat > dist/config.js <<EOF
// Generated at build time from Cloudflare build variables — never committed.
window.LANDING_CONFIG = {
  contactEmail: "${CONTACT_EMAIL}",
  web3formsKey: "${WEB3FORMS_KEY}"
};
EOF

echo "Built dist/ — index.html + config.js (contactEmail=${CONTACT_EMAIL:-<unset>})"
