#!/usr/bin/env bash
# Load every plugin of this repository in one session and check that Claude Code lists each skill and
# agent under its full name, such as sdd-engineering:run-plan. Makes one short model request.
set -euo pipefail
cd "$(dirname "$0")/.."

args=()
for dir in plugins/*/; do args+=(--plugin-dir "$PWD/${dir%/}"); done

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
(cd "$work" && claude -p 'Reply with OK.' --model haiku --max-turns 1 \
  --output-format stream-json --verbose "${args[@]}" </dev/null >out.jsonl) || true

python3 - "$work/out.jsonl" <<'PY'
import json, pathlib, sys

events = [json.loads(line) for line in open(sys.argv[1], encoding="utf-8") if line.startswith("{")]
init = next((e for e in events if e.get("subtype") == "init"), None)
if init is None:
    sys.exit("ERROR: Claude Code didn't start a session")
missing = []
count = 0
for plugin in sorted(pathlib.Path("plugins").iterdir()):
    expected = [("skills", p.parent.name) for p in plugin.glob("skills/*/SKILL.md")]
    expected += [("agents", p.stem) for p in plugin.glob("agents/*.md")]
    for kind, name in expected:
        count += 1
        if f"{plugin.name}:{name}" not in init.get(kind, []):
            missing.append(f"{kind}: {plugin.name}:{name}")
for name in missing:
    print(f"ERROR: not available: {name}", file=sys.stderr)
if missing:
    sys.exit(1)
print(f"OK: {count} skills and agents available")
PY
