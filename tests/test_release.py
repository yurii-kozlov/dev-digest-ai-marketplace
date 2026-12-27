"""python3 -m unittest discover tests: release scripts, in a throwaway repository."""
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent


class ReleaseTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        shutil.copytree(REPO / "scripts", self.root / "scripts", ignore=shutil.ignore_patterns("__pycache__"))
        self.write("docs/releases.md", "| Date | Plugin | Version | Changes |\n| :- | :- | :- | :- |\n")
        self.write("README.md", "plugins/demo/README.md\n")
        self.write(".claude-plugin/marketplace.json", json.dumps(
            {"name": "m", "version": "1.0.0", "plugins": [{"name": "demo", "source": "./plugins/demo"}]}))
        self.write("plugins/demo/README.md", "# demo\n")
        self.write("plugins/demo/.claude-plugin/plugin.json", json.dumps(
            {"name": "demo", "version": "1.0.0", "dependencies": [{"name": "x", "version": "^1.0.0"}]}))
        self.write("plugins/demo/CHANGELOG.md", "# Changelog\n\n## 1.0.0 (2026-01-01)\n\n- First version\n")
        self.git("init", "-q")
        self.commit_and_tag("1.0.0")

    def write(self, path, text):
        target = self.root / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(text, encoding="utf-8")

    def read(self, path):
        return (self.root / path).read_text(encoding="utf-8")

    def git(self, *args):
        subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false",
                        "-c", "tag.gpgsign=false", *args], cwd=self.root, check=True, capture_output=True)

    def commit_and_tag(self, version):
        self.git("add", "-A")
        self.git("commit", "-qm", version)
        self.git("tag", f"demo--v{version}")

    def run_script(self, name, *args):
        return subprocess.run([sys.executable, f"scripts/{name}", *args], cwd=self.root, capture_output=True, text=True)

    def test_bump_updates_manifest_history_and_changelog(self):
        done = self.run_script("release.py", "bump", "demo", "minor", "-m", "Add a skill")
        self.assertEqual(done.returncode, 0, done.stderr)
        manifest = json.loads(self.read("plugins/demo/.claude-plugin/plugin.json"))
        self.assertEqual((manifest["version"], manifest["dependencies"][0]["version"]), ("1.1.0", "^1.0.0"))
        changelog = self.read("plugins/demo/CHANGELOG.md")
        self.assertLess(changelog.index("## 1.1.0"), changelog.index("## 1.0.0"))
        self.assertIn("- Add a skill\n", changelog)
        self.assertIn("| `demo` | `1.1.0` | Add a skill |", self.read("docs/releases.md"))
        self.assertEqual(self.run_script("check_marketplace.py").returncode, 0)

    def test_bump_marketplace_changes_only_the_catalog_version(self):
        done = self.run_script("release.py", "bump", "marketplace", "minor", "-m", "Release demo 1.1.0")
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertEqual(json.loads(self.read(".claude-plugin/marketplace.json"))["version"], "1.1.0")
        self.assertIn('"version": "1.0.0"', self.read("plugins/demo/.claude-plugin/plugin.json"))
        self.assertIn("| `marketplace` | `1.1.0` | Release demo 1.1.0 |", self.read("docs/releases.md"))

    def test_a_plugin_release_needs_a_marketplace_release(self):
        self.run_script("release.py", "bump", "demo", "minor", "-m", "Add a skill")
        self.commit_and_tag("1.1.0")
        done = self.run_script("check_marketplace.py", "--base", "demo--v1.0.0")
        self.assertEqual(done.returncode, 1)
        self.assertIn("raise the marketplace version above 1.0.0", done.stderr)
        self.run_script("release.py", "bump", "marketplace", "minor", "-m", "Release demo 1.1.0")
        done = self.run_script("check_marketplace.py", "--base", "demo--v1.0.0")
        self.assertEqual(done.returncode, 0, done.stderr)

    def test_check_needs_a_marketplace_version(self):
        catalog = self.read(".claude-plugin/marketplace.json").replace('"version": "1.0.0", ', "")
        self.write(".claude-plugin/marketplace.json", catalog)
        done = self.run_script("check_marketplace.py")
        self.assertEqual(done.returncode, 1)
        self.assertIn("version must look like 1.2.3", done.stderr)

    def test_bump_works_without_a_changelog(self):
        (self.root / "plugins/demo/CHANGELOG.md").unlink()
        self.assertEqual(self.run_script("release.py", "bump", "demo", "patch", "-m", "Fix").returncode, 0)
        self.assertFalse((self.root / "plugins/demo/CHANGELOG.md").exists())

    def test_rollback_restores_files_but_keeps_the_changelog(self):
        self.run_script("release.py", "bump", "demo", "minor", "-m", "Add a skill")
        self.write("plugins/demo/README.md", "# broken\n")
        self.commit_and_tag("1.1.0")
        done = self.run_script("release.py", "rollback", "demo", "1.0.0", "-m", "It broke")
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertEqual(self.read("plugins/demo/README.md"), "# demo\n")
        changelog = self.read("plugins/demo/CHANGELOG.md")
        positions = [changelog.index(f"## {v}") for v in ("1.1.1", "1.1.0", "1.0.0")]
        self.assertEqual(positions, sorted(positions))
        self.assertIn("Rolled back to `1.0.0`: It broke", changelog)
        self.assertEqual(self.run_script("check_marketplace.py").returncode, 0)

    def test_check_fails_when_the_changelog_is_behind(self):
        manifest = self.read("plugins/demo/.claude-plugin/plugin.json").replace('"1.0.0"', '"1.0.1"')
        self.write("plugins/demo/.claude-plugin/plugin.json", manifest)
        done = self.run_script("check_marketplace.py")
        self.assertEqual(done.returncode, 1)
        self.assertIn("CHANGELOG.md entry must be 1.0.1", done.stderr)


if __name__ == "__main__":
    unittest.main()
