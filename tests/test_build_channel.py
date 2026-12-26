"""python3 -m unittest discover tests: the stable channel, in a throwaway repository."""
import hashlib
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent


class ChannelTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        shutil.copytree(REPO / "scripts", self.root / "scripts", ignore=shutil.ignore_patterns("__pycache__"))
        self.write(".claude-plugin/marketplace.json", json.dumps(
            {"$schema": "s", "name": "m", "description": "d", "owner": {"name": "o"}, "plugins": []}))
        self.git("init", "-q")
        self.release("lib", "1.0.0")
        self.release("app", "1.0.0", [{"name": "lib", "version": "^1.0.0"}])

    def write(self, path, text):
        target = self.root / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(text, encoding="utf-8")

    def git(self, *args):
        subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false",
                        "-c", "tag.gpgsign=false", *args], cwd=self.root, check=True, capture_output=True)

    def release(self, name, version, dependencies=()):
        self.write(f"plugins/{name}/.claude-plugin/plugin.json", json.dumps(
            {"name": name, "version": version, "description": name, "dependencies": list(dependencies)}))
        self.write(f"plugins/{name}/scripts/run.sh", f"echo {version}\n")
        (self.root / f"plugins/{name}/scripts/run.sh").chmod(0o755)
        self.git("add", ".")
        self.git("commit", "-qm", version)
        self.git("tag", "-a", f"{name}--v{version}", "-m", version)

    def build(self, versions, out="out"):
        self.write("channels/stable.json", json.dumps(versions))
        return subprocess.run([sys.executable, "scripts/build_channel.py", out, "--url", "https://x.test/stable"],
                              cwd=self.root, capture_output=True, text=True)

    def test_ships_the_released_files_and_not_newer_ones(self):
        self.release("lib", "1.1.0")
        done = self.build({"app": "1.0.0", "lib": "1.0.0"})
        self.assertEqual(done.returncode, 0, done.stderr)
        catalog = json.loads((self.root / "out/marketplace.json").read_text())
        self.assertEqual(catalog["name"], "m-stable")
        source = {p["name"]: p["source"] for p in catalog["plugins"]}["lib"]
        self.assertEqual(source["url"], "https://x.test/stable/lib-1.0.0.zip")
        data = (self.root / "out/lib-1.0.0.zip").read_bytes()
        self.assertEqual(source["sha256"], hashlib.sha256(data).hexdigest())
        with zipfile.ZipFile(self.root / "out/lib-1.0.0.zip") as archive:
            self.assertEqual(archive.read("lib/scripts/run.sh"), b"echo 1.0.0\n")
            self.assertTrue(archive.getinfo("lib/scripts/run.sh").external_attr >> 16 & 0o100)
            self.assertIn("lib/.claude-plugin/plugin.json", archive.namelist())

    def test_rebuild_gives_the_same_bytes(self):
        self.build({"lib": "1.0.0"}, "one")
        self.build({"lib": "1.0.0"}, "two")
        self.assertEqual((self.root / "one/lib-1.0.0.zip").read_bytes(), (self.root / "two/lib-1.0.0.zip").read_bytes())

    def test_rejects_versions_that_cannot_work(self):
        self.release("lib", "2.0.0")
        for versions, message in (
            ({"lib": "1.5.0"}, "no tag lib--v1.5.0"),
            ({"app": "1.0.0"}, "needs lib, which isn't in the channel"),
            ({"app": "1.0.0", "lib": "2.0.0"}, "needs lib ^1.0.0, the channel has 2.0.0"),
        ):
            with self.subTest(message):
                done = self.build(versions)
                self.assertEqual(done.returncode, 1)
                self.assertIn(message, done.stderr)


if __name__ == "__main__":
    unittest.main()
