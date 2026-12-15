#!/usr/bin/env bash
# Cloudflare Workers build (free plan) via @opennextjs/cloudflare.
#
# Next 16 (Turbopack) emits CSS under .next/static/chunks, so .next/static/css
# does not exist. With experimental.optimizeCss on, OpenNext copies
# .next/standalone/.next/static/css and fails if that folder is missing.
# Workaround: run the OpenNext build; if it stops there, create the empty
# folder and finish the bundle from the existing Next.js build.
set -u
set -o pipefail
log="$(mktemp)"
if npx opennextjs-cloudflare build 2>&1 | tee "$log"; then
  rm -f "$log"; exit 0
fi
if grep -q "standalone/.next/static/css" "$log" && [ -f .next/standalone/.next/server/pages-manifest.json ]; then
  rm -f "$log"
  echo "cf-build: creating empty .next/standalone/.next/static/css and rebundling"
  mkdir -p .next/standalone/.next/static/css
  exec npx opennextjs-cloudflare build --skipNextBuild
fi
rm -f "$log"
exit 1
