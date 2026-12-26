# SDD plugins: v1 specification

Status: approved, 2026-12-26

Four plugins that package the Spec Driven Development (SDD) workflow from [dev-digest](https://github.com/yurii-kozlov/dev-digest) so that it works in any repository. Source commit: `a335b3f`.

## Goals

- One install, `sdd-engineering`, gives the whole chain: spec → plan → implement → review → verify → retro.
- The shared parts (skills, research, architecture review) also work on their own.
- Nothing in the plugins assumes DevDigest's folders, packages or commands.

## Not carried over

- Product specs, plans, `INSIGHTS.md`, secrets, caches and `.devdigest/` data.
- The DevDigest-only skills `pr-self-review` and `engineering-insights`.
- The agents `test-writer` and `doc-writer` (see [decision 1](#decisions)).

## Plugins and dependencies

```mermaid
flowchart BT
    P[engineering-paved-path<br/>13 skills]
    R[research-tools<br/>researcher]
    A[architecture-review<br/>architecture-reviewer] --> P
    S[sdd-engineering<br/>4 agents, 3 skills, 1 hook] --> P
    S --> R
    S --> A
```

An arrow means "depends on". Every dependency uses the range `^1.0.0`, and all four plugins start at `1.0.0`.

| Plugin | Contents | Dependencies |
| :- | :- | :- |
| `engineering-paved-path` | Skills only | None |
| `research-tools` | Agent `researcher` (read-only) | None |
| `architecture-review` | Agent `architecture-reviewer` (read-only), which includes its severity rubric and finding format | `engineering-paved-path` |
| `sdd-engineering` | Agents `spec-creator`, `implementation-planner`, `implementer`, `plan-verifier`. Skills `run-plan`, `workflow-retro`, `spec-writing`. Spec guard hook | All three above |

`architecture-review` needs its own dependency because its reviewer applies the architecture skills. Without it, installing that plugin alone would give a reviewer with no rules.

## Where each skill goes

Rule: a skill that is useful without SDD goes in `engineering-paved-path`. A skill that defines the SDD process goes in `sdd-engineering`. No skill is copied into two plugins.

| Skill | Plugin | Used by | Work needed |
| :- | :- | :- | :- |
| `onion-architecture` | paved-path | planner, implementer, reviewer | Rewrite DevDigest paths and names, drop `references/devdigest.md`, ship the import rules as a config template |
| `frontend-ui-architecture` | paved-path | planner, implementer, reviewer | Drop `references/devdigest.md`, move its 3 evals to the plugin |
| `ux-design-review` | paved-path | spec-creator | Replace DevDigest examples |
| `next-best-practices` | paved-path | planner, implementer, reviewer | Write our own (see [decision 2](#decisions)) |
| `react-best-practices` | paved-path | planner, implementer | None |
| `react-testing-library` | paved-path | implementer | None |
| `fastify-best-practices` | paved-path | planner, implementer | Drop `tile.json` |
| `drizzle-orm-patterns` | paved-path | planner, implementer | Drop `allowed-tools`, which pre-approves every Bash command |
| `postgresql-table-design` | paved-path | planner, implementer | None |
| `zod` | paved-path | spec-creator, planner, implementer | None |
| `typescript-expert` | paved-path | implementer, reviewer | None |
| `security` | paved-path | spec-creator, planner | None |
| `mermaid-diagram` | paved-path | spec-creator, planner | Remove the link to a missing `references.md` |
| `spec-writing` | sdd-engineering | spec-creator, planner, plan-verifier | Generalize paths, system names and thresholds |
| `run-plan` | sdd-engineering | User | Rename from `implement`, generalize |
| `workflow-retro` | sdd-engineering | User | Generalize paths and version tracking |

`researcher` uses no skills.

## How it works together

| Step | Who | Result |
| :- | :- | :- |
| 1. Spec | `spec-creator` drafts and returns questions. The main session asks the user, then resumes it | Approved spec with testable criteria `AC-n` |
| 2. Plan | `implementation-planner`, same question loop | Plan with steps, skills and check commands |
| 3. Run | User types `/sdd-engineering:run-plan <plan>` | |
| 3a. Implement | One fresh `implementer` per step group | Code and tests |
| 3b. Review | `architecture-reviewer`, up to 3 fix rounds | No open critical or major findings, or debt the user accepted |
| 3c. Verify | Full checks, then `plan-verifier` and `/code-review` in parallel, up to 3 fix rounds | PASS, FAIL or INCOMPLETE with evidence per item |
| 4. Retro | User types `/sdd-engineering:workflow-retro` | Cost, errors and proposed prompt changes |

`researcher` joins when `spec-creator` returns research requests. Agents never start each other: the main session does. `run-plan` never commits or pushes, and it can resume from its state file in a new chat.

## Making it project-independent

**Inputs replace hard-coded paths.** The plan is the single source for a run, so there is no extra config file.

| Input | Default | Replaces |
| :- | :- | :- |
| Specs directory | `docs/specs/` | `<pkg>/specs/M<N>-<slug>.md` |
| Plan path | `docs/plans/<slug>.md` | `.claude/plans/<slug>.md` |
| Base branch | The remote's default branch | `origin/main` |
| Quick and full check commands | None: the planner finds them in the repository, or asks | `scripts/verify-all.sh` |
| Skills per step | None: the planner picks them from the files and stack | `skill-map.json` |
| Project rules | `CLAUDE.md` files | Rules copied into the agents |
| Run state and retros | `.sdd/`, which ignores itself through its own `.gitignore` | `.devdigest/` |

The planner writes the base branch, check commands and skills into the plan.

**Names and paths**

- Refer to skills and agents by full name, such as `engineering-paved-path:react-best-practices` or `architecture-review:architecture-reviewer`.
- Load stack skills on demand, only when a step names them. The source agents preload Fastify- and React-specific rules, which would be wrong in other projects. `spec-creator` still preloads `spec-writing`.
- Find bundled files through `${CLAUDE_SKILL_DIR}` in skills and `${CLAUDE_PLUGIN_ROOT}` in agents and hooks. Never reach into another plugin's directory.
- `run-plan` bundles the working-tree snapshot script that it took from `verify-all.sh`, so old check results are never reused.

**What plugin agents can't do.** Claude Code ignores `hooks` and `permissionMode` in a plugin's agents, so two behaviors change:

- **Spec guard.** The hook that keeps `spec-creator` inside the specs directory moves to `hooks/hooks.json`. It then runs in every session, so it must act only when `agent_type` is `sdd-engineering:spec-creator`, and allow the call when it can't tell. It permits writes only to `.md` files under a directory named `specs`, and blocks edits to approved specs. It needs Node.
- **Edit prompts.** `implementer` no longer accepts edits by itself. The README tells users to turn on accept-edits mode before `run-plan`.

`workflow-retro` currently hashes files in `.claude/agents/` and `.claude/skills/` to compare runs. It will record plugin versions instead.

## Files

```text
plugins/<plugin>/
├── .claude-plugin/plugin.json
├── README.md
├── CHANGELOG.md
├── THIRD_PARTY_NOTICES.md
├── agents/  skills/  hooks/     # only what the plugin has
└── evals/                       # engineering-paved-path, research-tools
```

**README.** Each one covers install, contents and requirements. The `sdd-engineering` README also has the workflow diagram, a full example from idea to retro, the inputs table, what each agent may write, where files go, how to resume a run, and what the hook does.

**Versions and releases.** Each new plugin gets a `CHANGELOG.md`, which is installed with it. `docs/releases.md` stays the history of the whole marketplace. `release.py` writes to both, so nobody maintains them by hand:

- `bump` adds the entry to `CHANGELOG.md` if the plugin has one.
- `rollback` keeps the current changelog and adds an entry, instead of restoring the old file.
- `check_marketplace.py` fails when the newest changelog version differs from `plugin.json`.

**Registration.** Add four entries to `marketplace.json` and the root `README.md`. As now, `version` stays only in `plugin.json`, and `owner` belongs to the marketplace, so each plugin names its `author` instead.

**Licenses.** This repository is public. dev-digest is MIT, copyright Ivan Lapa, so every plugin keeps that notice. The Fastify, Drizzle, PostgreSQL, TypeScript and Zod skills come from other MIT repositories, and their notices go in `engineering-paved-path`.

## Releasing dependencies

- Ranges resolve against tags such as `engineering-paved-path--v1.0.0`, which the `Tag releases` workflow creates after merge. Before a matching tag exists, Claude Code uses the copy in the marketplace, so all four plugins can ship in one pull request.
- When `sdd-engineering` starts using something new in a dependency, raise the lower bound too, such as `^1.1.0`. Otherwise users can keep an older copy without it.
- Renaming or removing a shared skill or agent is a MAJOR release of its plugin.

## Checks before release

1. `python3 scripts/check_marketplace.py`, then `claude plugin validate --strict` for the marketplace and each plugin.
2. A new `scripts/smoke_plugins.sh` loads all four directories with `--plugin-dir` and checks that every skill and agent is listed under its full name.
3. `claude plugin eval` for `engineering-paved-path` and `research-tools`. Eval runs don't load other installed plugins, so the two plugins with dependencies are tested by checks 2 and 4.
4. One small feature goes through the whole chain in a sample project that isn't DevDigest.
5. Unit tests in `tests/` for the spec guard, the bundled scripts and the `release.py` changes. CI runs them.

Checks 2 to 4 call a model, so they run by hand before a release, not in CI.

## Acceptance criteria

1. On a clean machine, `claude plugin install sdd-engineering@dev-digest-ai` also installs the other three plugins, and `claude plugin list` shows no errors.
2. `research-tools` and `architecture-review` each work when installed without `sdd-engineering`.
3. A search of the four plugins for `devdigest`, `dev-digest`, `reviewer-core` and `.claude/skills/` finds only license notices, source links and marketplace names.
4. The sample feature reaches a PASS verdict, and `run-plan` resumes correctly after being stopped once.
5. `spec-creator` can't write outside a `specs` directory. The hook never blocks the main session or another agent.
6. The site build passes and lists all four plugins with their skills, agents and hook.

## Decisions

1. **`implementer` writes the tests.** In dev-digest that is the job of `test-writer`, which isn't in v1. Each step's tests are written in the same step, and documentation changes are ordinary plan steps. `run-plan` therefore loses its separate test and docs stages and the `--tests` option.
2. **We write our own `next-best-practices`.** Its source, `vercel-labs/next-skills`, shows no license and has retired the skill in favor of docs bundled with Next.js 16.2+. Ours is short and points to those docs. No text is copied from the source.

## Delivery order

1. `release.py` and `check_marketplace.py` support for `CHANGELOG.md`.
2. `engineering-paved-path` and `research-tools`.
3. `architecture-review`.
4. `sdd-engineering`: agents and `spec-writing`, then the hook, `run-plan` and `workflow-retro`.
5. READMEs, registration, smoke script and the full-chain check.
