#!/bin/sh
# Fast filter in front of spec-guard.mjs. This hook runs in every session, so calls that don't
# mention the spec-creator agent leave here without starting Node.
input=$(cat)
case $input in
  *sdd-engineering:spec-creator*) ;;
  *) exit 0 ;;
esac
if ! command -v node >/dev/null 2>&1; then
  # Without Node the agent can't be identified reliably, so block only what is clearly its call.
  if printf '%s' "$input" | grep -Eq '"agent_type"[[:space:]]*:[[:space:]]*"sdd-engineering:spec-creator"'; then
    echo "spec-guard: blocked: Node.js is required to check what spec-creator writes" >&2
    exit 2
  fi
  exit 0
fi
printf '%s' "$input" | node "$(dirname "$0")/spec-guard.mjs"
