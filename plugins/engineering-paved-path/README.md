# engineering-paved-path

Thirteen engineering skills for TypeScript web apps: React and Next.js on the front, Fastify, Drizzle and PostgreSQL on the back, plus architecture, testing, security and UX review. "Paved path" means the well-tested way to do common work, so that you don't decide it again in every task.

The skills are general: they describe practices, not a particular project. Your project's own rules in `CLAUDE.md` always win.

## Install

```bash
claude plugin install engineering-paved-path@dev-digest-ai
```

It contains only skills. There is nothing to configure, and it adds no hooks or MCP servers. `typescript-expert` includes an optional diagnostic script, which runs only when Claude uses it.

## How to use it

**Just work.** Claude picks a skill when your task matches its description:

> Add a `POST /invoices` endpoint with validation and tests.

**Call a skill yourself** when you want it for sure:

> /engineering-paved-path:onion-architecture review the imports in `src/modules/billing`

**Use a skill in your own agent.** Refer to it by its full name, in the agent's text or in its frontmatter:

```yaml
---
name: frontend-reviewer
description: Reviews React changes
skills:
  - engineering-paved-path:react-best-practices
---
```

A plugin that does this should list `engineering-paved-path` in its `dependencies`, as [architecture-review](../architecture-review/README.md) and [sdd-engineering](../sdd-engineering/README.md) do.

## Skills

### Frontend

| Skill | Use it for |
| :- | :- |
| `/engineering-paved-path:react-best-practices` | Components, hooks, state and performance, with a catalog of anti-patterns |
| `/engineering-paved-path:next-best-practices` | App Router rules, and how to find the docs that match your Next.js version |
| `/engineering-paved-path:frontend-ui-architecture` | Where components, hooks, types and data access live, and which way imports point |
| `/engineering-paved-path:react-testing-library` | Component and hook tests with Vitest |
| `/engineering-paved-path:ux-design-review` | Missing states, corner cases, usability and WCAG 2.2 AA in a design or screen |

### Backend and data

| Skill | Use it for |
| :- | :- |
| `/engineering-paved-path:onion-architecture` | Layers, ports and adapters, dependency injection. Includes a dependency-cruiser config template |
| `/engineering-paved-path:fastify-best-practices` | Routes, plugins, hooks, validation, errors, logging and deployment |
| `/engineering-paved-path:drizzle-orm-patterns` | Schemas, queries, relations, transactions and migrations |
| `/engineering-paved-path:postgresql-table-design` | Data types, constraints, indexes and partitioning |

### Across the stack

| Skill | Use it for |
| :- | :- |
| `/engineering-paved-path:typescript-expert` | Type-level code, compiler performance and migrations |
| `/engineering-paved-path:zod` | Schemas, parsing, error handling and type inference |
| `/engineering-paved-path:security` | OWASP Top 10:2025, authentication, user input, uploads and secrets |
| `/engineering-paved-path:mermaid-diagram` | Flowcharts, sequence, class, ER and state diagrams in Markdown |

## Which skill for which question

| Question | Skill |
| :- | :- |
| Where should this code live? | `onion-architecture` for a backend, `frontend-ui-architecture` for a UI |
| How do I write it well? | the skill of the library: `react-best-practices`, `fastify-best-practices`, `zod`… |
| Is it safe? | `security` |
| Did the design miss something? | `ux-design-review` |

## Evals

`evals/` holds three test cases for `frontend-ui-architecture`. To run them from a clone of this repository:

```bash
claude plugin eval plugins/engineering-paved-path --scaffold --no-publish --allow-tools Write Edit Bash
```

The cases edit files, so without `--allow-tools` they fail. This runs real model sessions, so it costs tokens.

## More

- [Changelog](CHANGELOG.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md): several skills come from other MIT-licensed projects
