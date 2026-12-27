#!/usr/bin/env python3
"""Prepare a plugin release or rollback. Edits files only: never commits, tags or pushes.

Usage:
  release.py bump PLUGIN {major,minor,patch} -m SUMMARY
  release.py bump marketplace {major,minor,patch} -m SUMMARY
  release.py rollback PLUGIN VERSION -m REASON [--level {major,minor,patch}]

bump      raise the version in plugin.json and add a row to docs/releases.md
          and, if the plugin has a CHANGELOG.md, an entry to it. With the name
          "marketplace", raise the version in marketplace.json instead
rollback  restore the plugin's files from the tag PLUGIN--vVERSION, then release
          them under a new, higher version. The level defaults to major if
          VERSION has a different major number, otherwise to patch.
          CHANGELOG.md is not restored: it keeps its entries and gets a new one.
"""
import argparse
import datetime
import json
import re
import subprocess
import sys
from pathlib import Path

from check_marketplace import CATALOG, ROOT, git, json_at, parse_version

HISTORY = ROOT / "docs" / "releases.md"
TABLE_START = "| Date | Plugin | Version | Changes |\n| :- | :- | :- | :- |\n"
CHANGELOG = "CHANGELOG.md"
MARKETPLACE = "marketplace"
LEVELS = ("major", "minor", "patch")


class ReleaseError(Exception):
    pass


def read_version(manifest, label):
    version = parse_version(manifest.get("version"))
    if version is None:
        raise ReleaseError(f"{label}: version must look like 1.2.3")
    return version


def fmt(version):
    return ".".join(map(str, version))


def raise_version(version, level):
    index = LEVELS.index(level)
    return version[:index] + (version[index] + 1,) + (0,) * (2 - index)


def with_version(text, new):
    """Replace the top-level version and keep the file's formatting."""
    expected = {**json.loads(text), "version": new}
    for match in re.finditer(r'("version"\s*:\s*)"[^"]*"', text):
        candidate = f'{text[:match.start()]}{match.group(1)}"{new}"{text[match.end():]}'
        # Dependencies can have a "version" too, so check that the right one changed.
        if json.loads(candidate) == expected:
            return candidate
    raise ReleaseError("can't find the top-level version")


def with_history_row(plugin, version, summary):
    text = HISTORY.read_text(encoding="utf-8")
    if text.count(TABLE_START) != 1:
        raise ReleaseError(f"can't find the release table in {HISTORY.relative_to(ROOT)}")
    summary = " ".join(summary.split()).replace("|", "\\|")
    if not summary:
        raise ReleaseError("the summary is empty")
    today = datetime.date.today().isoformat()
    row = f"| {today} | `{plugin}` | `{version}` | {summary} |\n"
    return text.replace(TABLE_START, TABLE_START + row)


def with_changelog_entry(text, version, summary):
    entry = f"## {version} ({datetime.date.today().isoformat()})\n\n- {' '.join(summary.split())}\n"
    first = re.search(r"^## ", text, re.M)
    if first is None:
        return f"{text.rstrip()}\n\n{entry}"
    return f"{text[:first.start()]}{entry}\n{text[first.start():]}"


def tagged_versions(plugin):
    prefix = f"{plugin}--v"
    tags = git("tag", "--list", f"{prefix}*").split()
    return [v for v in (parse_version(tag[len(prefix):]) for tag in tags) if v]


def bump(args, manifest_path):
    text = manifest_path.read_text(encoding="utf-8")
    old = read_version(json.loads(text), args.plugin)
    new = fmt(raise_version(old, args.level))
    summary = f"**Breaking:** {args.message}" if args.level == "major" else args.message

    manifest = with_version(text, new)
    history = with_history_row(args.plugin, new, summary)
    changelog_path = ROOT / "plugins" / args.plugin / CHANGELOG
    if changelog_path.is_file():
        changelog = with_changelog_entry(changelog_path.read_text(encoding="utf-8"), new, summary)
        changelog_path.write_text(changelog, encoding="utf-8")
    manifest_path.write_text(manifest, encoding="utf-8")
    HISTORY.write_text(history, encoding="utf-8")
    print(f"{args.plugin}: {fmt(old)} -> {new}")


def rollback(args, manifest_path):
    target = parse_version(args.version)
    if target is None:
        raise ReleaseError("VERSION must look like 1.2.3")
    directory = f"plugins/{args.plugin}"
    tag = f"{args.plugin}--v{args.version}"
    if target not in tagged_versions(args.plugin):
        raise ReleaseError(f"no tag {tag}. Run `git fetch --tags`, then `git tag --list '{args.plugin}--v*'`")
    if git("status", "--porcelain", "--", directory).strip():
        raise ReleaseError(f"{directory} has uncommitted changes. Commit or stash them first")

    current = read_version(json.loads(manifest_path.read_text(encoding="utf-8")), args.plugin)
    if target >= current:
        raise ReleaseError(f"{args.version} is not older than the current version {fmt(current)}")
    manifest_file = f"{directory}/.claude-plugin/plugin.json"
    if json_at(tag, manifest_file) is None:
        raise ReleaseError(f"{tag} has no {manifest_file}")

    level = args.level or ("major" if target[0] != current[0] else "patch")
    # A newer tag may exist if this checkout is behind, and a version is never reused.
    new = fmt(raise_version(max([current, *tagged_versions(args.plugin)]), level))
    summary = f"Rolled back to `{args.version}`: {args.message}"
    if level == "major":
        summary = f"**Breaking:** {summary}"

    manifest = with_version(git("show", f"{tag}:{manifest_file}"), new)
    history = with_history_row(args.plugin, new, summary)
    changelog_path = ROOT / directory / CHANGELOG
    changelog = changelog_path.read_text(encoding="utf-8") if changelog_path.is_file() else None
    # Also deletes tracked files that didn't exist at the tag.
    git("restore", f"--source={tag}", "--staged", "--worktree", "--", directory)
    if changelog is None and changelog_path.is_file():
        changelog = changelog_path.read_text(encoding="utf-8")
    if changelog is not None:
        changelog_path.write_text(with_changelog_entry(changelog, new, summary), encoding="utf-8")
    manifest_path.write_text(manifest, encoding="utf-8")
    HISTORY.write_text(history, encoding="utf-8")
    print(f"{args.plugin}: {fmt(current)} -> {new}, with the files from {args.version}")
    print("Not rolled back: marketplace.json and the root README.md. Check that they still match.")


def main():
    parser = argparse.ArgumentParser(description="Prepare a plugin release or rollback")
    commands = parser.add_subparsers(dest="command", required=True)

    command = commands.add_parser("bump", help="raise the version of a plugin or of the marketplace")
    command.add_argument("plugin", help=f'plugin name, or "{MARKETPLACE}"')
    command.add_argument("level", choices=LEVELS)
    command.add_argument("-m", "--message", required=True, help="summary for the release history")
    command.set_defaults(run=bump)

    command = commands.add_parser("rollback", help="release an earlier version's files again")
    command.add_argument("plugin")
    command.add_argument("version", help="tagged version to go back to")
    command.add_argument("-m", "--message", required=True, help="reason for the rollback")
    command.add_argument("--level", choices=LEVELS)
    command.set_defaults(run=rollback)

    args = parser.parse_args()
    manifest_path = ROOT / "plugins" / args.plugin / ".claude-plugin" / "plugin.json"
    if args.plugin == MARKETPLACE and args.command == "bump":
        manifest_path = ROOT / CATALOG
    try:
        if not manifest_path.is_file():
            raise ReleaseError(f"no plugin named {args.plugin}")
        args.run(args, manifest_path)
    except ReleaseError as error:
        print(f"ERROR: {error}", file=sys.stderr)
        return 1
    except subprocess.CalledProcessError as error:
        print(f"ERROR: {error.stderr.strip()}", file=sys.stderr)
        return 1
    print("Review with `git diff HEAD`, then commit and open a pull request.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
