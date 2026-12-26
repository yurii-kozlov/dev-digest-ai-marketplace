// node --test tests/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkBash, checkWrite } from "../plugins/sdd-engineering/scripts/spec-guard.mjs";

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "../plugins/sdd-engineering/scripts/spec-guard.sh");
const AGENT = "sdd-engineering:spec-creator";

function repo() {
  const root = mkdtempSync(join(tmpdir(), "spec-guard-"));
  const write = (p, s) => { mkdirSync(dirname(join(root, p)), { recursive: true }); writeFileSync(join(root, p), s); };
  write("docs/specs/README.md", "# index\n");
  write("docs/specs/draft-one.md", "# Spec\nSpec ID: SPEC-01\nStatus: draft\n");
  write("api/specs/approved-one.md", "# Spec\nSpec ID: SPEC-02\nStatus: approved\n");
  write("api/specs/foreign.md", "# Notes\n## Goal\n");
  write("src/app.ts", "x\n");
  return root;
}

test("allows new specs, drafts and the index", () => {
  const root = repo();
  for (const p of ["docs/specs/draft-one.md", "specs/new-thing.md", "docs/specs/README.md", "packages/web/specs/M7-a.md", "docs/specs/v1.2-x.md"])
    assert.equal(checkWrite(join(root, p), root), null, p);
  assert.equal(checkWrite("docs/specs/relative.md", root), null);
});

test("blocks everything outside the scope", () => {
  const root = repo();
  for (const p of ["src/app.ts", "docs/x.md", "docs/specs/bad_name.md", "docs/specs/sub/x.md", "docs/specs/x.ts",
    "docs/specs/../x.md", "../outside/specs/x.md", "docs/myspecs/x.md"])
    assert.ok(checkWrite(join(root, p), root), p);
  assert.ok(checkWrite("/etc/passwd", root));
});

test("blocks frozen specs and files that aren't specs", () => {
  const root = repo();
  assert.match(checkWrite(join(root, "api/specs/approved-one.md"), root), /frozen/);
  assert.match(checkWrite(join(root, "api/specs/foreign.md"), root), /no Spec ID/);
});

test("a symlinked specs directory cannot escape", () => {
  const root = repo();
  symlinkSync(join(root, "src"), join(root, "specs"));
  assert.ok(checkWrite(join(root, "specs/x.md"), root));
});

test("bash: read-only commands pass", () => {
  for (const c of [
    "git status --porcelain", "git log --oneline -5", "git diff --stat", "ls docs/specs",
    "git grep --untracked -hoE '^Spec ID: SPEC-[0-9]+' -- '*.md' | sort -t- -k2 -n | tail -1", "cat README.md | head -40",
    "find . -name '*.md' 2>/dev/null", "rg 'a > b' docs", "jq '.x' f.json 2>&1", "grep -n \"=>\" x.ts", "echo hi > /dev/null",
  ])
    assert.equal(checkBash(c), null, c);
});

test("bash: mutating commands are blocked", () => {
  for (const c of [
    "rm -rf src", "mv a b", "git add -A", "git commit -m x", "git checkout main", "pnpm install", "make deploy",
    "docker compose down -v", "sed -i '' s/a/b/ f", "echo x > docs/specs/a.md", "cat a >> src/x.ts",
    "ls && touch x", "x; git push", "echo $(rm f)", "printf x >f", "curl -X POST http://localhost/x", "find . -name x -delete",
  ])
    assert.ok(checkBash(c), c);
});

test("the hook acts only for spec-creator", () => {
  const root = repo();
  const run = (input, env = {}) => spawnSync("sh", [SCRIPT], {
    input: typeof input === "string" ? input : JSON.stringify(input), encoding: "utf8",
    env: { ...process.env, CLAUDE_PROJECT_DIR: root, ...env },
  });
  const write = { tool_name: "Write", tool_input: { file_path: join(root, "src/app.ts") } };
  const bad = run({ ...write, agent_type: AGENT });
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /outside the spec write scope/);
  assert.equal(run({ ...write, agent_type: AGENT, tool_input: { file_path: join(root, "docs/specs/draft-one.md") } }).status, 0);
  assert.equal(run(write).status, 0, "main session");
  assert.equal(run({ ...write, agent_type: "sdd-engineering:implementer" }).status, 0);
  assert.equal(run({ ...write, tool_input: { ...write.tool_input, content: AGENT } }).status, 0, "only mentions the agent");
  assert.equal(run("nope").status, 0);
  const noNode = { PATH: "/usr/bin:/bin" };
  if (spawnSync("sh", ["-c", "command -v node"], { env: noNode }).status !== 0) {
    assert.equal(run({ ...write, agent_type: AGENT }, noNode).status, 2, "no Node: block the agent");
    assert.equal(run(write, noNode).status, 0, "no Node: leave others alone");
  }
});
