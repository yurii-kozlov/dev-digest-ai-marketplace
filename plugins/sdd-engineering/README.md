# sdd-engineering

Spec Driven Development for Claude Code. Instead of asking for code straight away, you first agree on **what** to build (a spec), then on **how** (a plan). Separate agents then write the code, review it and check it against both.

```mermaid
flowchart LR
    idea([Idea]) --> SC[spec-creator]
    SC -->|spec| you1{{You approve}}
    you1 --> IP[implementation-planner]
    IP -->|plan| you2{{You approve}}
    you2 --> RP

    subgraph RP["/sdd-engineering:run-plan"]
        direction LR
        I[implementer] --> AR[architecture-reviewer]
        AR -->|findings| I
        AR --> C[Full checks]
        C --> V[plan-verifier and /code-review]
        V -->|gaps| I
    end

    RP --> you3{{You review and commit}}
    you3 -.-> WR[workflow-retro]
```

Use it for features that take more than one sitting or touch several parts of the code. For a small fix, just ask Claude.

## Install

```bash
claude plugin install sdd-engineering@dev-digest-ai
```

This also installs the three plugins it depends on:

| Plugin | What it is used for |
| :- | :- |
| [engineering-paved-path](../engineering-paved-path/README.md) | Skills that the planner assigns to steps and the implementer follows |
| [research-tools](../research-tools/README.md) | The `researcher` agent, for facts that a spec needs |
| [architecture-review](../architecture-review/README.md) | The `architecture-reviewer` agent, used by `run-plan` |

You need a git repository, Python 3.9 or later for the bundled scripts, and Node.js for the hook that limits what `spec-creator` can write. They work on macOS and Linux. On Windows, use WSL.

## Walkthrough

### 1. Write the spec

> Use the spec-creator agent to write a spec for saved filters on the orders page. The design is in `designs/saved-filters.png`.

The agent studies your code and the design, writes a draft to `docs/specs/saved-filters.md`, and returns questions with options. Claude asks you those questions and passes your answers back. If a fact is missing, Claude starts `researcher` agents for it.

Read the spec. When it says what you want:

> I approve the spec, finalize it.

Its header now says `Status: approved`, and it is frozen. A later change is a new spec that supersedes it.

### 2. Make the plan

> Use the implementation-planner agent on `docs/specs/saved-filters.md` and save the plan to `docs/plans/saved-filters.md`.

The planner checks the spec against the code, asks what is still unclear, and returns ordered steps. Each has files, tests, skills and a "Done when". It also finds the commands your project uses for typecheck, lint and tests.

Read the plan too, above all its Decisions, Assumptions and Checks. It is the cheapest place to change your mind.

### 3. Run it

Turn on accept-edits mode (`Shift+Tab`), so that the agents don't stop at each file, then type:

```text
/sdd-engineering:run-plan docs/plans/saved-filters.md
```

Claude starts the agents, sends real findings back to be fixed, and asks you only when a decision is yours. Each loop has at most three rounds. It ends with a summary: the verdict, the checks, what was accepted or put off, and what could not be verified.

It never commits or pushes. Review the diff and commit it yourself.

**If it stops halfway,** or you want a fresh chat:

```text
/sdd-engineering:run-plan --resume saved-filters
```

### 4. Look back (optional)

```text
/sdd-engineering:workflow-retro --slug saved-filters
```

It reports what the run cost, which agents repeated work or missed something, and what to change.

## Contents

### Agents

| Agent | What it does | Can write | Model |
| :- | :- | :- | :- |
| `sdd-engineering:spec-creator` | Turns an idea, issue or design into a spec with testable acceptance criteria | Only Markdown in a `specs/` directory | Opus |
| `sdd-engineering:implementation-planner` | Turns a spec or request into a step-by-step plan | Nothing | Opus |
| `sdd-engineering:implementer` | Carries out plan steps with their tests, or a list of fixes | Code and tests | Sonnet |
| `sdd-engineering:plan-verifier` | Checks the code against every plan item and acceptance criterion | Nothing | Sonnet |

You can use each one on its own. For example, ask `plan-verifier` to check work you did by hand against a plan.

### Skills

| Skill | What it does | Who starts it |
| :- | :- | :- |
| `/sdd-engineering:run-plan` | Runs an approved plan from start to summary | You |
| `/sdd-engineering:workflow-retro` | Measures a finished run and suggests improvements | You |
| `/sdd-engineering:spec-writing` | The spec format: template, criteria patterns and checklists | `spec-creator`, or Claude when you work on a spec |

`run-plan` options:

| Option | Meaning |
| :- | :- |
| `--resume <slug>` | Continue an earlier run. The slug is the plan's file name without `.md` |
| `--from <stage>` | With `--resume`: restart at `implement`, `arch-review`, `checks`, `verify` or `close` |
| `--design <path>` | An image or mockup for UI steps |
| any other text | Notes for the implementer about how to do it |

### Hook

A `PreToolUse` hook checks the file edits and Bash commands of `spec-creator`. It blocks writes outside `specs/` directories, changes to approved specs, and commands that change things. It ignores your own session and all other agents. It guards against mistakes and is not a sandbox.

## How the parts fit together

- **Files carry the work between agents.** Each agent starts with an empty context. The spec and the plan hold everything the next one needs, which also lets you stop and continue in another chat.
- **IDs connect the documents.** A criterion such as `AC-3` in the spec appears in the plan's steps, in test names, and in the verifier's table. So you can see whether each requirement was built and tested.
- **The one who writes doesn't judge.** Reviewers can't edit, and the implementer can't approve its own work.
- **Only the main session talks to you.** Agents return questions, and Claude asks them.
- **Evidence belongs to a state of the code.** Check results are saved with a hash of the working tree. After any edit they count as stale and are run again.

## Files in your project

| Path | What it is | In git? |
| :- | :- | :- |
| `docs/specs/<slug>.md` | Specs | Yes |
| `docs/plans/<slug>.md` | Plans | Your choice |
| `.sdd/runs/<slug>/` | State and check results of a run | No, it ignores itself |
| `.sdd/retros/` | Metrics and retro reports | No, it ignores itself |

## Adapt it to your project

There is no config file. The agents read your `CLAUDE.md`, and the plan records the rest.

- **Another specs directory:** name it in your request or in `CLAUDE.md`. Its last part must be `specs`, because the hook checks it.
- **Your rules:** put architecture rules, forbidden commands and known pitfalls in `CLAUDE.md`, or link to them from there. Every agent reads it.
- **Check commands:** the planner finds them in your scripts and CI. If it picks wrong ones, correct the plan's "Checks" section.
- **Another stack:** the workflow doesn't depend on a language, but the skills cover TypeScript web apps. For other stacks, the planner uses your project's own skills, or none.

## Cost

A run starts several agents and can take a while. To spend less:

- Give small changes to Claude directly, without a spec.
- Run `/sdd-engineering:run-plan` with `/model sonnet`: the main session only coordinates.
- Keep specs small. The format suggests splitting a feature above 15 acceptance criteria.

## Troubleshooting

| Problem | What to do |
| :- | :- |
| "run the implementation-planner agent first" | `run-plan` needs a saved plan that starts with `# Development Plan:` |
| An agent is reported as missing | Run `claude plugin list` and check that all four plugins are enabled |
| `spec-guard: blocked` | `spec-creator` tried to write outside `specs/`, or to change an approved spec. For a change, ask for a new spec |
| `spec-guard: … Node.js is required` | Install Node.js, or make sure it is in your `PATH` |
| The implementer waits for permission | Turn on accept-edits mode and allow your check commands |
| `cost` looks wrong in a retro | A new model may be missing from the price list. The report says so |

## More

- [Changelog](CHANGELOG.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md)
