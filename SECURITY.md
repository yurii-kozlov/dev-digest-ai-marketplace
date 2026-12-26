# Security policy

## Report a vulnerability

Please don't open a public issue. [Report it privately on GitHub](https://github.com/yurii-kozlov/dev-digest-ai-marketplace/security/advisories/new) and include:

- the plugin and its version, from `claude plugin list`;
- what an attacker can do, and what they need for it;
- the steps to reproduce it.

This is a small project without a guaranteed response time. After a fix is released, the advisory is published and credits you, unless you ask otherwise.

**In scope:** the plugins' hooks, scripts, agents and skills, including prompts that make Claude go beyond what the plugin describes; the release scripts, workflows and the catalog site. Report a problem in Claude Code itself [to Anthropic](https://code.claude.com/docs/en/security).

## Supported versions

Fixes go into a new release of the latest version of each plugin. If the version in the [stable channel](docs/releases.md#stable-channel) is affected, the channel moves to the fixed version too. Older versions get no fixes.

## What the plugins can do

Plugins run with your user privileges. Claude Code doesn't sandbox their hooks.

| Plugin | Runs code by itself | Tools of its agents |
| :- | :- | :- |
| `sdd-engineering` | A `PreToolUse` hook, `scripts/spec-guard.sh`, before each file edit and Bash command. It blocks `spec-creator` from writing outside a `specs/` directory and lets everything else through | `implementer` can edit files and run Bash. `spec-creator` can write specs, run Bash and read the web. The other two can't edit files, but can run Bash |
| `architecture-review` | Nothing | Read files and run Bash, no edit tools |
| `research-tools` | Nothing | Read files, run Bash and read the web, no edit tools |
| `engineering-paved-path` | Nothing | No agents |

- "Read-only" agents have no edit tools and are told to run only commands that change nothing. That is an instruction, not a sandbox: Claude Code's permission prompts are what stops an unwanted command.
- The plugins contain no MCP servers and send no telemetry. `workflow-retro` reads the session transcripts on your machine and writes its report to your project.
- The workflow never commits, pushes or publishes.

## How releases are protected

- A merge to `main` is a release, and [CODEOWNERS](.github/CODEOWNERS) names who reviews each plugin.
- Actions in the workflows are pinned to a commit, and each job has only the permissions it needs.
- Published tags are never moved. The stable channel is built from tags, and Claude Code checks the SHA-256 of each file it downloads from it.

To check a plugin before you install it, read the "What this plugin can run" section of its [catalog page](https://yurii-kozlov.github.io/dev-digest-ai-marketplace/) and the files it links to.
