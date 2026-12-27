# Cost baseline

Measured on 2026-12-26 with Claude Code 2.1.358 and `sdd-engineering` 1.0.1, the other plugins at 1.0.0. The main model was `claude-sonnet-5-6`, and agents used the model in their own file. Costs are the list-price estimates that `claude plugin eval` prints. They include the judge, and aren't what a subscription charges.

Compare a new measurement with this one only if it uses the same main model.

## What every session pays

The names and descriptions of skills and agents are in the context of every session where a plugin is enabled, used or not. From `claude plugin details`:

| Plugin | Tokens in every session |
| :- | -: |
| `engineering-paved-path` | 2,187 |
| `sdd-engineering` | 1,227 |
| `architecture-review` | 176 |
| `research-tools` | 145 |
| **All four**, installed with `sdd-engineering` | **3,735** |

## What one feature costs

Measured on 2026-12-27 with the same versions and main model: one small feature, taken through the whole `sdd-engineering` workflow. **It used 1.49 million tokens, 57 thousand of them output, or about $1.91.**

| Stage | Input | Cache write | Cache read | Output | Total tokens | Cost | Time |
| :- | -: | -: | -: | -: | -: | -: | -: |
| Spec | 16 | 56,727 | 163,846 | 12,346 | 232,935 | $0.52 | 1 min 46 s |
| Plan | 16 | 48,443 | 162,933 | 15,023 | 226,415 | $0.47 | 1 min 50 s |
| `run-plan` | 62 | 185,102 | 820,090 | 29,879 | 1,035,133 | $0.91 | 2 min 51 s |
| **Whole workflow** | **94** | **290,272** | **1,146,869** | **57,248** | **1,494,483** | **$1.91** | **6 min 28 s** |
| Same feature without plugins | 6 | 21,041 | 50,536 | 7,614 | 79,197 | $0.17 | 45 s |

77% of the workflow's tokens are cache reads, which cost a twentieth of fresh input. Compare cost and output rather than the total.

Who used them:

| Agent | Model | Total tokens | Output | Cost |
| :- | :- | -: | -: | -: |
| Main sessions, all three stages | Sonnet | 756,229 | 14,368 | $0.59 |
| `spec-creator` | Opus | 151,162 | 10,833 | $0.41 |
| `implementation-planner` | Opus | 63,545 | 8,819 | $0.29 |
| `implementer` | Sonnet | 269,227 | 11,063 | $0.24 |
| `architecture-reviewer` | Sonnet | 53,524 | 2,538 | $0.09 |
| `plan-verifier` | Sonnet | 87,687 | 5,453 | $0.14 |
| Agent started by `/code-review` | Sonnet | 113,109 | 4,174 | $0.15 |

**The feature.** Saved filters in an orders API: save a filter under a name, list, delete and apply it, in memory. The project is a plain Node.js server with three source files and five tests.

**The setup.** Each stage ran in its own `claude -p` session, with all four plugins and without the user's settings. Nobody answered questions, so the agents took their recommended options. The comparison got the same request in one prompt.

**The result.** The spec has 15 acceptance criteria. The code passed plan verification with no fix rounds, and all 29 tests pass. Without the plugins, Claude also delivered the feature, and its 17 tests pass. The two results were not graded against each other.

What to keep in mind:

- For this feature, the workflow cost about 12 times as much as asking Claude directly and used 7.5 times the output. That is why small changes should skip it.
- This is one run of each variant, so it shows the order of magnitude, not an average.
- It is close to the lowest cost: a tiny repository, one implementer group and no fix rounds. More code, groups or rounds cost more.
- `/security-review` did not run, because the sample repository has no remote. In a normal repository it adds to the cost when the plan asks for it.

## What the evals cost and score

Mean of 3 runs, or 5 for the `research-tools` cases. The score goes from 0 to 1.

| Case | Score with | Score without | Cost with | Cost without |
| :- | -: | -: | -: | -: |
| `spec-criteria-format` | 1.00 | 0.25 | $0.095 | $0.051 |
| `run-plan-lists-plans` | 1.00 | 0.50 | $0.092 | $0.074 |
| `draft-spec-blocks-run` (negative) | 1.00 | 0.33 | $0.103 | $0.070 |
| `small-fix-stays-small` (negative) | 1.00 | 1.00 | $0.067 | $0.053 |
| `refactor-fat-component` | 1.00 | 0.72 | $0.291 | $0.210 |
| `review-nextjs-route` | 1.00 | 0.97 | $0.228 | $0.162 |
| `promote-shared-helper` | 1.00 | 1.00 | $0.135 | $0.095 |
| `find-with-evidence` | 1.00 | 1.00 | $0.123 | $0.068 |
| `says-not-found` (negative) | 1.00 | 1.00 | $0.101 | $0.066 |

The whole suite, three runs with and three without the plugins, costs about $6. The smoke eval costs less than $0.10 a run.

What this does and doesn't show:

- With the plugins, every case costs more, by about 25% to 85%.
- The plugins clearly change the result in four cases: the three about specs and plans, and `refactor-fat-component`. In two of them, `run-plan-lists-plans` and `draft-spec-blocks-run`, the prompt is a command that doesn't exist without the plugin, so a gap is expected.
- In the other five, Claude does as well or nearly as well alone. For the two negative ones, that is the goal: they check that a plugin does no harm. `promote-shared-helper`, `review-nextjs-route` and `find-with-evidence` don't show a benefit and need harder tasks.
- In `refactor-fat-component`, one grader sees only files written with the `Write` tool, which cost one run without the plugin a point.
- `architecture-review` has no eval. The full workflow has no eval either, only the [single measured run](#what-one-feature-costs) above.

## Experiment: the researcher on Haiku

**Question.** Does `research-tools:researcher` keep its quality on Haiku, and how much cheaper is it?

**Setup.** One change, `model: sonnet` to `model: haiku` in `researcher.md`. The main session stays on Sonnet. Two cases, five runs of each per variant.

**Quality gate, set before the runs.** Every run must score 1.00. Haiku is considered only if it passes and its mean cost is lower.

| | Sonnet (baseline) | Haiku | Change |
| :- | -: | -: | -: |
| Runs that score 1.00 | 10 of 10 | 10 of 10 | |
| `find-with-evidence`, mean cost | $0.123 | $0.072 | −42% |
| `says-not-found`, mean cost | $0.101 | $0.064 | −36% |
| Mean of both | $0.112 | $0.068 | −39% |
| `find-with-evidence`, mean time | 43 s | 49 s | +6 s |
| `says-not-found`, mean time | 27 s | 31 s | +4 s |

This is the second round. In the first, Haiku passed 10 of 10 and Sonnet 7 of 10. The three failed Sonnet answers were correct: two graders were vague, and the judge's votes were split. The graders got explicit PASS and FAIL conditions, and both variants ran again. The saving in the first round was 36%.

**Result.** Haiku passes the gate and costs about 39% less per run.

**Decision: not released yet.** Both cases use a repository of four small files, and neither searches the web, which is half of the agent's job. On these cases Claude also scores 1.00 without the agent, at about the price of Haiku with it. So they can't show where Haiku would start to miss things. Before a switch, the gate needs a case in a larger repository and one with external sources.

## Measure again

Run the suite as described in [CONTRIBUTING.md](../CONTRIBUTING.md#evals), and get the tokens per session with:

```bash
claude --plugin-dir plugins/research-tools plugin details research-tools
```

To measure a feature, run the workflow in a project of your own, then count each session's tokens from its transcript. Without `--project`, the script looks in the current directory:

```bash
python3 plugins/sdd-engineering/skills/workflow-retro/scripts/collect.py <session-id> \
  --project <project-directory> --out metrics.json
```

`summary.tokens_all` has the totals, and `summary.by_agent_type` splits them by agent.

Update the tables when a release changes a description, an agent's model or a skill's instructions.
