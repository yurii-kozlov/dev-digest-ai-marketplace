"""python3 -m unittest discover tests: the scripts bundled with sdd-engineering."""
import importlib.util
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

PLUGIN = Path(__file__).resolve().parent.parent / "plugins" / "sdd-engineering"
CHECKS = PLUGIN / "skills" / "run-plan" / "scripts" / "checks.py"
COLLECT = PLUGIN / "skills" / "workflow-retro" / "scripts" / "collect.py"


class ChecksTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        subprocess.run(["git", "init", "-q"], cwd=self.root, check=True)
        (self.root / "a.txt").write_text("a\n")
        (self.root / ".sdd").mkdir()
        (self.root / ".sdd" / ".gitignore").write_text("*\n")

    def run_checks(self, *args):
        return subprocess.run([sys.executable, str(CHECKS), *args], cwd=self.root, capture_output=True, text=True)

    def test_results_are_fresh_until_a_file_changes(self):
        done = self.run_checks("run", ".sdd/full.json", "echo ok", "test -f a.txt")
        self.assertEqual(done.returncode, 0, done.stdout + done.stderr)
        self.assertEqual(self.run_checks("status", ".sdd/full.json").returncode, 0)
        (self.root / "new.txt").write_text("untracked files count too\n")
        stale = self.run_checks("status", ".sdd/full.json")
        self.assertEqual(stale.returncode, 1)
        self.assertIn("stale", stale.stdout)

    def test_a_failure_is_recorded_and_the_rest_still_runs(self):
        done = self.run_checks("run", ".sdd/q.json", "echo broken; exit 3", "echo later")
        self.assertEqual(done.returncode, 1)
        results = json.loads((self.root / ".sdd/q.json").read_text())["results"]
        self.assertEqual([r["exit"] for r in results], [3, 0])
        self.assertIn("broken", results[0]["tail"])

    def test_the_real_index_is_not_touched(self):
        self.run_checks("tree")
        staged = subprocess.run(["git", "diff", "--cached", "--name-only"], cwd=self.root, capture_output=True, text=True)
        self.assertEqual(staged.stdout, "")

    def test_wrong_usage(self):
        for args in ([], ["run", "x.json"], ["status"], ["nope"]):
            self.assertEqual(self.run_checks(*args).returncode, 2, args)

    def test_missing_results(self):
        self.assertEqual(self.run_checks("status", ".sdd/none.json").returncode, 1)


class CollectTest(unittest.TestCase):
    def setUp(self):
        spec = importlib.util.spec_from_file_location("collect", COLLECT)
        self.collect = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.collect)

    def test_versions_name_plugins_and_hash_project_files(self):
        with tempfile.TemporaryDirectory() as tmp:
            agents_dir = Path(tmp) / ".claude" / "agents"
            agents_dir.mkdir(parents=True)
            (agents_dir / "local.md").write_text("x")
            self.collect.installed_plugins = lambda project: {"other": "2.1.0"}
            agents = [{"agent_type": t, "skills_loaded": []} for t in ("other:x", "local", "Explore")]
            got = self.collect.versions(Path(tmp), agents, [{"skills_loaded": ["missing:skill"]}])
        own = json.loads((PLUGIN / ".claude-plugin" / "plugin.json").read_text())["version"]
        self.assertEqual(got["plugins"], {"missing": None, "other": "2.1.0", "sdd-engineering": own})
        self.assertEqual(list(got["project_agents"]), ["local"])

    def test_retro_section_is_found(self):
        report = "# R\n## Handoff\nx\n\n## Retro (read by workflow-retro)\n- Friction: none\n"
        self.assertEqual(self.collect.extract_retro(report), "- Friction: none")


if __name__ == "__main__":
    unittest.main()
