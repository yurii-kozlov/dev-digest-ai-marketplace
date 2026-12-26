#!/usr/bin/env bash
# Run the smoke eval of sdd-engineering against exactly what the stable channel ships, or against
# the working copy with --current. Makes a few model requests.
#
# Usage: smoke_eval.sh [--current] [extra `claude plugin eval` options, such as --runs 3]
set -euo pipefail
cd "$(dirname "$0")/.."

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir "$work/plugins"

if [ "${1:-}" = "--current" ]; then
  shift
  cp -R plugins/. "$work/plugins"
else
  python3 scripts/build_channel.py "$work/stable"
  for archive in "$work"/stable/*.zip; do unzip -q "$archive" -d "$work/plugins"; done
fi
# The cases load the plugins from ../../../plugins, so the copy keeps the layout of the repository.
cp -R evals "$work/evals"
rm -rf "$work"/plugins/*/evals

claude plugin eval "$work" --trust-plugin --no-publish --ablation none --runs 1 \
  --model claude-sonnet-5-6 --output-dir "$work/results" --tag smoke "$@"
