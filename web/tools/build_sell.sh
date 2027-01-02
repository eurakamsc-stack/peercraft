#!/bin/sh
# Builds the browser shop's screens into web/public/sell/ for the TEST site (web/wrangler.jsonc
# env.test "build"; web/src/testsite.js serves them). Not used for the real site.
set -e
cd "$(dirname "$0")/../.."
[ -x node_modules/.bin/vite ] || npm ci --ignore-scripts --no-audit --no-fund
(cd ui && VITE_TARGET=web npx vite build)
rm -rf web/public/sell
cp -r ui/dist-web web/public/sell
echo "browser shop screens: $(ls web/public/sell/assets | wc -l) files"
