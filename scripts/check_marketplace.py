#!/usr/bin/env python3
"""Check marketplace rules that `claude plugin validate` doesn't cover.

Usage: check_marketplace.py [--base REF] [--allow-no-bump]

--base REF        also compare with REF: changed plugins need a higher version,
                  removed plugins need an entry in `renames`, and a changed
                  catalog or plugin version needs a higher marketplace version
--allow-no-bump   skip the version comparison
"""
import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CATALOG = ".claude-plugin/marketplace.json"
CHANGELOG_VERSION = re.compile(r"^## (\S+)", re.M)
SEMVER = re.compile(r"(\d+)\.(\d+)\.(\d+)")


def git(*args):
    return subprocess.run(
        ["git", *args], cwd=ROOT, check=True, capture_output=True, text=True
    ).stdout


def json_at(ref, path):
    """Return the parsed file at ref, or None if it doesn't exist there."""
    if not git("ls-tree", "--name-only", ref, "--", path).strip():
        return None
    return json.loads(git("show", f"{ref}:{path}"))


def parse_version(value):
    match = SEMVER.fullmatch(value) if isinstance(value, str) else None
    return tuple(map(int, match.groups())) if match else None


def check_files(catalog):
    errors = []
    root_readme = (ROOT / "README.md").read_text(encoding="utf-8")
    listed = set()
    if parse_version(catalog.get("version")) is None:
        errors.append(f"{CATALOG}: version must look like 1.2.3")

    for entry in catalog["plugins"]:
        name, source = entry["name"], entry["source"]
        if not isinstance(source, str):
            if source.get("source") in ("github", "url", "git-subdir") and not source.get("sha"):
                errors.append(f"{name}: pin the external source with a full commit `sha`")
            continue

        listed.add(name)
        if source != f"./plugins/{name}":
            errors.append(f'{name}: source must be "./plugins/{name}", got "{source}"')
            continue
        plugin = ROOT / "plugins" / name
        manifest_path = plugin / ".claude-plugin" / "plugin.json"
        if not manifest_path.is_file():
            errors.append(f"{name}: missing {manifest_path.relative_to(ROOT)}")
            continue

        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        if manifest.get("name") != name:
            errors.append(f'{name}: plugin.json name is "{manifest.get("name")}"')
        if parse_version(manifest.get("version")) is None:
            errors.append(f"{name}: plugin.json version must look like 1.2.3")
        if "version" in entry:
            errors.append(f"{name}: set version in plugin.json only, not in {CATALOG}")
        if not (plugin / "README.md").is_file():
            errors.append(f"{name}: missing README.md")
        changelog = plugin / "CHANGELOG.md"
        if changelog.is_file():
            newest = CHANGELOG_VERSION.search(changelog.read_text(encoding="utf-8"))
            if newest is None or newest.group(1) != manifest.get("version"):
                errors.append(f"{name}: the newest CHANGELOG.md entry must be {manifest.get('version')}, as in plugin.json")
        if f"plugins/{name}/README.md" not in root_readme:
            errors.append(f"{name}: not linked from the root README.md")
        if (plugin / "bin").exists():
            errors.append(f"{name}: move bin/ to scripts/, claude.ai and Cowork reject bin/")

    for directory in sorted((ROOT / "plugins").iterdir()):
        if directory.is_dir() and directory.name not in listed:
            errors.append(f"{directory.name}: directory exists but {CATALOG} doesn't list it")
    return errors


def check_against(base, catalog, allow_no_bump):
    errors = []
    old_catalog = json_at(base, CATALOG)
    if old_catalog is None:
        return errors

    current = {entry["name"] for entry in catalog["plugins"]}
    renames = catalog.get("renames", {})
    for entry in old_catalog["plugins"]:
        if entry["name"] not in current and entry["name"] not in renames:
            errors.append(f"{entry['name']}: removed or renamed without an entry in `renames`")
    for old_name in old_catalog.get("renames", {}):
        if old_name not in renames:
            errors.append(f"{old_name}: keep old entries in `renames`")

    if allow_no_bump:
        return errors
    released = catalog != old_catalog
    for name in sorted(current):
        path = f"plugins/{name}/.claude-plugin/plugin.json"
        if not (ROOT / path).is_file():
            continue
        old_manifest = json_at(base, path)
        if old_manifest is None or not git("diff", "--name-only", f"{base}...HEAD", "--", f"plugins/{name}"):
            continue
        old = parse_version(old_manifest.get("version"))
        new = parse_version(json.loads((ROOT / path).read_text(encoding="utf-8")).get("version"))
        if old and new and new <= old:
            errors.append(f"{name}: plugin changed, raise its version above {'.'.join(map(str, old))}")
        released = released or new != old
    old = parse_version(old_catalog.get("version"))
    new = parse_version(catalog.get("version"))
    if released and old and new and new <= old:
        errors.append(f"marketplace: the catalog or a plugin version changed, raise the marketplace version above {'.'.join(map(str, old))}")
    return errors


def main():
    parser = argparse.ArgumentParser(description="Check marketplace rules")
    parser.add_argument("--base", help="git ref to compare with")
    parser.add_argument("--allow-no-bump", action="store_true")
    args = parser.parse_args()

    catalog = json.loads((ROOT / CATALOG).read_text(encoding="utf-8"))
    errors = check_files(catalog)
    if args.base:
        errors += check_against(args.base, catalog, args.allow_no_bump)

    for error in errors:
        print(f"ERROR: {error}", file=sys.stderr)
    if errors:
        return 1
    print(f"OK: {len(catalog['plugins'])} plugin(s) checked")
    return 0


if __name__ == "__main__":
    sys.exit(main())
