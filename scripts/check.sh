#!/usr/bin/env bash
# The checks a change must pass before it is pushed: types, lint, tests, and
# (with --build) a production build. Read-only: it changes no files except
# Next's own build output, and never deploys.
#
#   scripts/check.sh            types + lint + tests
#   scripts/check.sh --build    the same, then `next build`
set -uo pipefail
cd "$(dirname "$0")/.."

failed=()
step() {
  local name="$1"; shift
  echo "── $name"
  if "$@"; then echo "   ok"; else echo "   FAILED: $name"; failed+=("$name"); fi
}

rm -rf .next/types .next/dev
step "typecheck" node_modules/.bin/tsc --noEmit -p .
step "lint" npx eslint src scripts --max-warnings 29
step "tests" npm test --silent
if [[ "${1:-}" == "--build" ]]; then step "build" npx next build; fi

if ((${#failed[@]})); then
  echo "Failed: ${failed[*]}"
  exit 1
fi
echo "All checks passed."
