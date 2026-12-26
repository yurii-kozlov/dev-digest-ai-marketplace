#!/usr/bin/env python3
"""Run a project's checks and bind the results to the exact working tree.

  checks.py tree                         print the hash of the working tree (tracked + untracked)
  checks.py run OUT.json CMD [CMD ...]   run each command with bash from the repository root, one
                                         after another, and save the results. Exit 1 if any failed
  checks.py status OUT.json              exit 0 and print the results if they belong to the current
                                         tree, exit 1 if they are stale or missing

Any edit after a run makes its results stale, so old results are never taken as evidence.
Ignored files don't count. The real git index and working tree are never changed.
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

TAIL_LINES = 30


def git(*args, env=None):
    done = subprocess.run(["git", *args], capture_output=True, text=True, env=env)
    if done.returncode:
        sys.exit(f"git {args[0]} failed: {done.stderr.strip()}")
    return done.stdout.strip()


def tree_hash(root):
    with tempfile.TemporaryDirectory() as tmp:
        index = Path(tmp) / "index"
        real = Path(git("-C", root, "rev-parse", "--path-format=absolute", "--git-path", "index"))
        if real.exists():
            shutil.copy(real, index)
        env = {**os.environ, "GIT_INDEX_FILE": str(index)}
        git("-C", root, "add", "-A", env=env)
        return git("-C", root, "write-tree", env=env)


def show(result):
    print(f"exit {result['exit']}  {result['command']}")
    if result["exit"]:
        print("\n".join("  | " + line for line in result["tail"].splitlines()))


def run(root, out, commands):
    tree = tree_hash(root)
    results = []
    for command in commands:
        done = subprocess.run(["bash", "-c", command], cwd=root, text=True, errors="replace",
                              stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        tail = "\n".join(done.stdout.splitlines()[-TAIL_LINES:])
        results.append({"command": command, "exit": done.returncode, "tail": tail})
        show(results[-1])
    ran_at = datetime.now(timezone.utc).isoformat(timespec="seconds")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps({"tree": tree, "ran_at": ran_at, "results": results}, indent=1), encoding="utf-8")
    print(f"saved {out} (tree {tree})")
    if tree_hash(root) != tree:
        print("warning: the commands or somebody else changed files meanwhile, so these results are already stale")
    return 1 if any(r["exit"] for r in results) else 0


def status(root, out):
    if not out.is_file():
        print(f"missing: {out}")
        return 1
    saved = json.loads(out.read_text(encoding="utf-8"))
    current = tree_hash(root)
    if saved["tree"] != current:
        print(f"stale: recorded {saved['tree']}, current {current}")
        return 1
    print(f"fresh: tree {current}, {saved['ran_at']}")
    for result in saved["results"]:
        show(result)
    return 0


def main(argv):
    if argv not in (["tree"],) and not (len(argv) == 2 and argv[0] == "status") \
            and not (len(argv) >= 3 and argv[0] == "run"):
        print(__doc__, file=sys.stderr)
        return 2
    root = git("rev-parse", "--show-toplevel")
    if argv[0] == "tree":
        print(tree_hash(root))
        return 0
    out = Path(argv[1]) if Path(argv[1]).is_absolute() else Path(root) / argv[1]
    return run(root, out, argv[2:]) if argv[0] == "run" else status(root, out)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
