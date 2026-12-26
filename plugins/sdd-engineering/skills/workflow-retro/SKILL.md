---
name: workflow-retro
description: "Retrospective of a multi-agent workflow run (run-plan, spec-creator → planner chains, any session that started subagents): hard metrics from the session transcripts (tokens and API-equivalent cost per agent and in total, agents launched, launch order, parallelism, duration, tool errors, files and commands duplicated across agents, reviewer precision, cheaper-model candidates, plugin versions) plus a qualitative review of each agent from its own Retro section (what was hard, easy, duplicated, missed) and concrete proposals for the agents, skills and prompts. Use when the user types /sdd-engineering:workflow-retro, or asks how a workflow/agents run went, what it cost, or what to improve in the agents."
disable-model-invocation: true
argument-hint: "[latest | <session-id> ...] [--since <ISO>] [--until <ISO>] [--slug <name>]"
---

# How did the workflow run go?

Two layers, never mixed up:
- **Facts** come only from `scripts/collect.py` (transcripts on disk). Never estimate a
  number yourself; if the script cannot give it, write "n/a".
- **Judgements** (difficulties, misses, proposals) come from you and must cite evidence:
  agent `#N`, a tool error, a finding id, a file path. Mark guesses as *inferred*.

## Arguments (`$ARGUMENTS`)

| Token | Meaning |
|---|---|
| none / `latest` | the current session (the newest transcript of this project) |
| `<session-id> …` | one or more sessions (a workflow resumed in a new chat = several ids) |
| `--since` / `--until <ISO>` | limit to the workflow's time window (a long chat holds more than one run) |
| `--slug <name>` | a `run-plan` slug: sessions, `--since` and `--state` come from `.sdd/runs/<slug>/state.json`. Otherwise the report name; default `session-<id8>` |

Run right after the workflow, in the same chat, so the session is still `latest` and you
remember what the user corrected.

## Steps

### 1. Collect

```bash
mkdir -p .sdd && printf '*\n' > .sdd/.gitignore   # keeps the reports out of git
OUT=.sdd/retros/$(date +%F)-<slug>
python3 "${CLAUDE_SKILL_DIR}/scripts/collect.py" <sessions> [--since …] [--until …] \
  [--state .sdd/runs/<slug>/state.json] --out $OUT/metrics.json \
  [--history .sdd/retros/history.jsonl --slug <slug>]
```

- Pass `--history` only if `history.jsonl` has no line with this slug and these sessions
  yet (`run-plan` already writes one when it closes).
- stdout = `summary` + `timeline`; the full file has per-agent blocks. Read one agent with
  `… --agent N` (same session args). **Do not** read `metrics.json` or raw transcripts
  whole: they are large. To look at one moment, `grep` the agent's transcript (`file` in its block).
- `summary.tokens_*.unpriced_requests > 0`, or `summary.pricing.guessed_models` not empty
  (priced as an older version, so the cost is wrong) → a model is missing from
  `references/pricing.json`. Say so; update the file only from the source page it names.

### 2. Workflow artifacts (if present)

- `run-plan`: `.sdd/runs/<slug>/state.json`: rounds, findings with
  source/status/round, deferred, deviations, log (escalations G).
- The plan and the spec that the state file names, to judge misses against "Done when"/AC.

### 3. Analyse

Go through [references/signals.md](references/signals.md). Minimum per run:
1. **Cost**: tokens and `cost_usd` (total / main / agents / per agent type); the top 3
   agents by cost; cache-read share; `token_outliers`.
2. **Flow**: launch order, what ran in parallel, what was serial but could be parallel
   (or the other way), idle gaps, fix rounds per loop.
3. **Per agent** (every agent with errors, outliers, and one representative per type):
   `--agent N` → `self_retro` first (the agent's own account), then final report, errors,
   repeated/failed commands, files read. Check the self-retro against the facts: an agent
   that says "none" but has repeated failed commands is itself a finding.
   Write down: hard, easy, duplicated, missed (a finding a *later* stage caught that this
   agent's scope covered, a plan item plan-verifier marked FAIL/INCOMPLETE, an
   "Insight candidate" never acted on). `self_retros.missing` = agents that skipped it.
4. **Reviewers** (with `--state`): `summary.reviewers.by_source`: precision (share not
   `dropped`), downgrades, items found only in round ≥ 2. Low precision = noise to cut in
   that reviewer's prompt; items found late = a rule its first pass misses.
5. **Models**: `model_candidates`: list them with the repriced cost. Recommend a cheaper
   model only for a type where most runs qualify **and** the reports were good
   (precision ≥ 0.8, no misses traced to it). Otherwise say why not.
6. **Trend**: earlier lines of the same workflow in `history.jsonl`. When
   `versions` differs between two runs, attribute the change in cost, rounds or precision to
   that plugin release or prompt edit (*inferred* if other things changed too).
7. **The user's corrections** in this chat: each is a gap in an agent or skill prompt.

### 4. Report

Write `$OUT/report.md` from [references/report-template.md](references/report-template.md).
Show the user the TL;DR, the agent table and the proposals; link the file.

### 5. Route the lessons

- **Agent, skill and prompt changes:** list them as proposals with the exact file and the text to
  add or change. **Apply none without the user's OK.** Ask once, as a list.
  - Agents and skills in the project's `.claude/` folder can be edited there.
  - Never edit an installed plugin: the next update overwrites it. A proposal for a plugin is text
    that the user can send to its repository. Until it is released, the same rule can go into the
    project's `CLAUDE.md`.
- **Project learnings** (a quirk in the code or tooling, not in an agent) → propose a
  line for the project's `CLAUDE.md` or its notes on known pitfalls.

## Rules

- Read-only for everything but `.sdd/retros/`, plus the edits the user approves.
- Transcripts can hold secrets (env values, tokens in command output). Never copy raw
  tool output into the report; quote at most one line and redact anything secret-like.
- `tokens.total` includes `cache_read`, which costs far less than fresh input. Lead with
  `cost_usd` and `output`, so a big cached total does not read as waste.
- `cost_usd` is the API-equivalent price from `references/pricing.json` (date and source
  in `summary.pricing`). On a subscription it is not the bill: say so once in the report.
- A hook or permission error (for example "auto mode classifier gave no verdict") is an
  environment problem, not an agent mistake. Report it separately.
