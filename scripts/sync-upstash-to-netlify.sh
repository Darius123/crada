#!/bin/sh
# Copies the Upstash credentials from .env.local to the linked Netlify site (values are never printed).
set -e
cd "$(dirname "$0")/.."
for k in UPSTASH_REDIS_REST_URL UPSTASH_REDIS_REST_TOKEN; do
  v=$(grep "^$k=" .env.local | head -1 | cut -d= -f2- | sed 's/^"//; s/"$//')
  [ -n "$v" ] || { echo "$k missing in .env.local"; exit 1; }
  netlify env:set "$k" "$v" >/dev/null || { echo "failed to set $k"; exit 1; }
  echo "set $k"
done
echo "Done. Redeploy for it to take effect: netlify deploy --prod --build"
