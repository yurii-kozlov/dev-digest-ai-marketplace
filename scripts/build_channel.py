#!/usr/bin/env python3
"""Build the stable channel: a marketplace.json and one zip per plugin, from release tags.

Usage: build_channel.py OUT_DIR [--url URL]

Reads channels/stable.json, which maps each plugin to a released version. Every zip has the files of
the tag PLUGIN--vVERSION, so the channel can't contain anything that wasn't released.

The plugins are zips and not git sources on purpose. Claude Code resolves a dependency with a git
source to the newest matching tag, even when the catalog pins a ref or sha, so a git-based channel
would mix newer dependencies in.
"""
import argparse
import hashlib
import io
import json
import subprocess
import sys
import tarfile
import zipfile
from pathlib import Path

from check_marketplace import CATALOG, ROOT, git, json_at, parse_version

CHANNEL = ROOT / "channels" / "stable.json"
URL = "https://yurii-kozlov.github.io/dev-digest-ai-marketplace/stable"


class ChannelError(Exception):
    pass


def satisfies(version, wanted):
    """Support the two forms used here: an exact 1.2.3 and ^1.2.3 with a major above 0."""
    low = parse_version(wanted.removeprefix("^"))
    if low is None or (wanted.startswith("^") and low[0] == 0):
        raise ChannelError(f'unsupported version range "{wanted}"')
    return low <= version < (low[0] + 1, 0, 0) if wanted.startswith("^") else version == low


def read_manifests(versions):
    manifests = {}
    for name, version in versions.items():
        tag = f"{name}--v{version}"
        if parse_version(version) is None or not git("tag", "--list", tag).strip():
            raise ChannelError(f"no tag {tag}. Release the version first, then run `git fetch --tags`")
        manifest = json_at(tag, f"plugins/{name}/.claude-plugin/plugin.json")
        if manifest is None or manifest.get("version") != version:
            raise ChannelError(f"{tag}: plugin.json doesn't have version {version}")
        manifests[name] = manifest
    for name, manifest in manifests.items():
        for dependency in manifest.get("dependencies", []):
            needed, wanted = dependency["name"], dependency["version"]
            if needed not in versions:
                raise ChannelError(f"{name} needs {needed}, which isn't in the channel")
            if not satisfies(parse_version(versions[needed]), wanted):
                raise ChannelError(f"{name} needs {needed} {wanted}, the channel has {versions[needed]}")
    return manifests


def zip_of_tag(name, version):
    """The same tag always gives the same bytes, so a rebuild doesn't change the sha256."""
    tar = subprocess.run(["git", "archive", "--format=tar", f"{name}--v{version}", f"plugins/{name}"],
                         cwd=ROOT, check=True, capture_output=True).stdout
    out = io.BytesIO()
    with tarfile.open(fileobj=io.BytesIO(tar)) as source, zipfile.ZipFile(out, "w") as target:
        for member in source:
            if not member.isfile():
                continue
            info = zipfile.ZipInfo(member.name.removeprefix("plugins/"))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.create_system = 3  # Unix, so that the mode below is used on every platform
            info.external_attr = (0o100755 if member.mode & 0o100 else 0o100644) << 16
            target.writestr(info, source.extractfile(member).read())
    return out.getvalue()


def build(out, url):
    versions = json.loads(CHANNEL.read_text(encoding="utf-8"))
    manifests = read_manifests(versions)
    catalog = json.loads((ROOT / CATALOG).read_text(encoding="utf-8"))
    out.mkdir(parents=True, exist_ok=True)
    plugins = []
    for name, manifest in manifests.items():
        file = f"{name}-{versions[name]}.zip"
        data = zip_of_tag(name, versions[name])
        (out / file).write_bytes(data)
        plugins.append({
            "name": name,
            "source": {"source": "archive", "url": f"{url}/{file}", "sha256": hashlib.sha256(data).hexdigest()},
            "description": manifest["description"],
        })
    stable = {
        "$schema": catalog["$schema"],
        "name": f"{catalog['name']}-stable",
        "description": f"{catalog['description']}: verified versions only",
        "owner": catalog["owner"],
        "plugins": plugins,
    }
    (out / "marketplace.json").write_text(json.dumps(stable, indent=2) + "\n", encoding="utf-8")
    return versions


def main():
    parser = argparse.ArgumentParser(description="Build the stable channel from release tags")
    parser.add_argument("out", type=Path)
    parser.add_argument("--url", default=URL, help="where OUT_DIR will be served")
    args = parser.parse_args()
    try:
        versions = build(args.out, args.url)
    except ChannelError as error:
        print(f"ERROR: {error}", file=sys.stderr)
        return 1
    print("Stable: " + ", ".join(f"{name} {version}" for name, version in versions.items()))
    return 0


if __name__ == "__main__":
    sys.exit(main())
