# architecture-review

A read-only `architecture-reviewer` agent. It checks whether a change keeps your project's architectural boundaries, and reports each problem with its severity, the rule it breaks and the line that proves it.

It looks only at structure. Use `/code-review` for bugs and `/security-review` for security.

## Install

```bash
claude plugin install architecture-review@dev-digest-ai
```

This also installs [engineering-paved-path](../engineering-paved-path/README.md), whose architecture skills the agent uses. There is nothing to configure.

## How to use it

Ask for it after you write the code and before you open a pull request:

> Use the architecture-reviewer agent on my changes.

> Use the architecture-reviewer agent on `src/modules/billing`, compared with `develop`.

Or mention it with `@` and pick `architecture-review:architecture-reviewer`. Without a scope, it reviews everything that differs from the default branch, including uncommitted files.

**After you fix the findings,** ask for a re-check and pass the open findings. It then checks only those and the lines you changed.

## Where the rules come from

1. **Your project:** `CLAUDE.md` files, architecture documents and ADRs they link to, and lint rules such as dependency-cruiser or ESLint boundaries.
2. **Skills that match the changed files:**

| Changed files | Skill |
| :- | :- |
| Backend services, routes, repositories, adapters | `engineering-paved-path:onion-architecture` |
| React or Next.js code | `engineering-paved-path:frontend-ui-architecture` |
| Next.js `app/` directory | `engineering-paved-path:next-best-practices` |
| Type-level design of a TypeScript API | `engineering-paved-path:typescript-expert` |

When the two disagree, your project wins. For other languages, the agent works from your project's documents and the boundaries it sees in the code. So the best way to improve a review is to write your rules in `CLAUDE.md`, for example:

```markdown
## Architecture
- `src/domain` imports nothing from `src/infra` or any framework.
- Modules use each other only through `modules/<name>/index.ts`.
```

## What you get

A verdict (`clean`, `findings` or `blocked-by-checks`), the checks it ran, and a table of findings:

| Severity | Meaning |
| :- | :- |
| critical | Breaks behavior, a contract, CI or a boundary your project calls mandatory |
| major | Works, but the code is in the wrong place |
| minor | A small structural improvement |

The findings are also given as JSON, so that another agent or script can use them. Known violations in a lint baseline and lines you didn't touch are not reported.

## Contents

| Type | Name | What it does |
| :- | :- | :- |
| Agent | `architecture-review:architecture-reviewer` | Reviews a diff, branch or path for architectural boundaries |

## Safety

The agent has no Write or Edit tools. Its rules allow Bash only for reading and for your project's own checks, such as typecheck and lint. That limit is an instruction, not a sandbox: your permission settings still apply.

## More

- [Changelog](CHANGELOG.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md)
