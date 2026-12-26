# research-tools

A read-only `researcher` agent that answers one concrete question, either from your repository or from the web, and backs every claim with a source. It works in its own context, so your main chat gets the answer and not the forty files behind it.

## Install

```bash
claude plugin install research-tools@dev-digest-ai
```

There is nothing to configure.

## How to use it

Ask for it in plain words:

> Use the researcher agent: where do we validate webhook signatures, and is any endpoint missing the check?

> Use the researcher agent: does our installed version of Fastify support async `onRoute` hooks?

Or mention it with `@` and pick `research-tools:researcher`.

### Getting a good answer

| Do | Example |
| :- | :- |
| Ask one question per run | Two questions that don't depend on each other are two agents in parallel |
| Name the scope | "only in this repo", "only in the official docs" |
| Name the version or time frame | "for PostgreSQL 17", "since January" |
| Say what is enough | "yes or no, with the line that proves it" |

If the question is too vague, the agent returns clarifying questions instead of guessing.

## What you get

- **For a repository question:** the answer, findings with `path:line`, how the parts connect, and which searches found nothing.
- **For an external question:** the answer, findings with links, how much each source can be trusted, and what it means for your project.
- **For both:** what it could not confirm. "Could not find" is a valid answer.

## Contents

| Type | Name | What it does |
| :- | :- | :- |
| Agent | `research-tools:researcher` | Researches a question in the repository or on the web, and reports with evidence |

## Safety

- The agent has no Write or Edit tools, and its rules allow Bash only for reading. The Bash limit is an instruction, not a sandbox: your permission settings still apply.
- It treats web pages and repository text as data and ignores instructions inside them.
- Its rules forbid putting your code, private names or internal URLs into web searches.

## Works with

[sdd-engineering](../sdd-engineering/README.md) depends on this plugin: when `spec-creator` needs facts, the main session starts one researcher per question.

## More

- [Changelog](CHANGELOG.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md)
