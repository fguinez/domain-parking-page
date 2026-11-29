#!/usr/bin/env sh
# Regenerates docs/templates/<name>-{desktop,dark,mobile}.png for every template, with
# sample data (no owner name) and the demo domain brisa.cl. Needs Google Chrome.
#   sh scripts/screenshots.sh            # all templates
#   sh scripts/screenshots.sh letter     # just one
set -e

CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
DOMAIN="${DOMAIN:-brisa.cl}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/docs/templates"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$OUT"

shoot() { # <url> <out.png> <width> <height> [extra chrome flags]
  url="$1"; png="$2"; w="$3"; h="$4"; shift 4
  "$CHROME" --headless=new --hide-scrollbars --user-data-dir="$(mktemp -d "$WORK/profile.XXXX")" \
    --virtual-time-budget=4000 --run-all-compositor-stages-before-draw \
    --accept-lang=es-CL --window-size="$w,$h" --screenshot="$png" "$@" "$url" >/dev/null 2>&1
}

if [ "$#" -gt 0 ]; then NAMES="$*"; else NAMES="$(cd "$ROOT/templates" && for d in */; do [ -f "${d}index.html" ] && echo "${d%/}"; done)"; fi

for name in $NAMES; do
  dir="$WORK/$name"
  mkdir -p "$dir"
  cp "$ROOT/templates/$name/index.html" "$dir/index.html"
  cat > "$dir/config.js" <<'EOF'
window.LANDING_CONFIG = {
  contactEmail: "hola@ejemplo.com",
  web3formsKey: "YOUR_ACCESS_KEY",
  ownerName: "",
  replyBusinessDays: 2,
  letterDate: "2026-11-12",
  signatureUrl: "",
  minOffer: 0,
  ownerTimeZone: "America/Santiago"
};
EOF
  # Headless Chrome won't go narrower than ~500px, so the phone view is a 390x844
  # iframe centered in a 500px window at 2x, then cropped (sips crops around the center).
  cat > "$dir/mobile.html" <<EOF
<!doctype html><meta charset="utf-8"><style>html,body{margin:0;overflow:hidden}
iframe{border:0;width:390px;height:844px;display:block;margin:0 auto}</style>
<iframe src="index.html?domain=$DOMAIN"></iframe>
EOF
  page="file://$dir/index.html?domain=$DOMAIN"
  shoot "$page" "$OUT/$name-desktop.png" 1440 900
  shoot "$page" "$OUT/$name-dark.png" 1440 900 --force-dark-mode
  shoot "file://$dir/mobile.html" "$OUT/$name-mobile.png" 500 844 --force-device-scale-factor=2
  sips -c 1688 780 "$OUT/$name-mobile.png" >/dev/null
  echo "docs/templates/$name-{desktop,dark,mobile}.png"
done
