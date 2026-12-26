# Enforcement: dependency-cruiser

The dependency rule is only real if a machine checks it. Folder conventions alone get bypassed
(Allegro). Graça runs Deptrac in CI. For TypeScript, use
**[dependency-cruiser](https://github.com/sverweij/dependency-cruiser)**.

## Setup

First look for an existing check: a `.dependency-cruiser.*` file, an ESLint boundaries plugin, or
a script such as `lint:arch`. If there is one, use it and skip this section.

1. Install `dependency-cruiser` as a dev dependency with the project's package manager.
2. Copy [`assets/dependency-cruiser.cjs`](../assets/dependency-cruiser.cjs) to
   `.dependency-cruiser.cjs` in the backend package and adjust the paths at the top.
3. Add the scripts below to `package.json`, and run `lint:arch` in CI.

| Script | Command | What it does |
|---|---|---|
| `lint:arch` | `depcruise src --config .dependency-cruiser.cjs --ignore-known` | Fails on any **new** violation |
| `lint:arch:baseline` | `depcruise-baseline src --config .dependency-cruiser.cjs` | Rewrites `.dependency-cruiser-known-violations.json` |

To see every violation with its rule comment, including the known ones, run
`depcruise src --config .dependency-cruiser.cjs --no-ignore-known --output-type err-long`.

Adding this tool is the user's decision. Propose it; don't install it on your own.

## Baseline policy

An existing codebase rarely starts clean. The baseline lists the violations that already exist.

- It is a **to-do list, not a permission slip**.
- **Never** regenerate the baseline to make a new violation pass. Fix the design.
- **Do** regenerate it in the same commit as a refactor that removes violations, so the list
  only shrinks. Check the diff: entries should only disappear.
- A baselined edge that changes slightly (file renamed, import moved) shows up as new. Fix it
  properly rather than re-baselining.
- **Generate the baseline from the code you commit.** With unrelated uncommitted changes in the
  working tree, the baseline describes a tree that CI never sees. Use a clean `git worktree`.
- **Stable paths:** with pnpm, `preserveSymlinks: true` keeps the symlink path
  (`node_modules/drizzle-orm/…`) instead of the virtual-store path, which changes with the
  lockfile and turns known violations into "new" ones.

## The rules in the template

| Rule | From | Forbidden to |
|---|---|---|
| `domain-is-pure` | `modules/*/domain/**`, `domain.ts` | application, http, repositories, `src/db`, `src/adapters`, platform I/O, Drizzle/postgres, Fastify, SDKs |
| `domain-uses-shared-types-only` | domain | runtime (non-`import type`) imports of the shared contracts |
| `application-depends-on-ports-only` | `application/**`, `service.ts`, `ports.ts` | http, repositories, `src/db`, `src/adapters`, platform I/O, Drizzle/postgres, Fastify, SDKs |
| `http-does-not-touch-persistence` | `http/**`, `routes.ts` | repositories, `src/db`, Drizzle/postgres |
| `persistence-only-in-infrastructure` | any file in `src/modules/` except repositories | `src/db`, Drizzle/postgres |
| `infrastructure-does-not-import-http` | repositories, `src/db`, `src/adapters` | routes |
| `adapters-do-not-know-modules` | `src/adapters/**` | `src/modules/**`, `platform/container.ts` |
| `no-cross-module-internals` | `src/modules/<a>/**` | `src/modules/<b>/**` except `<b>/index.ts` and `_shared/` |
| `no-circular-at-runtime` | `src/**` | runtime cycles (type-only cycles tolerated) |

All rules are `severity: 'error'`.

## How the config works (and its traps)

- **Rings are recognised by path regex**: folder names (`domain/`, `application/`,
  `infrastructure/`, `http/`) or flat file names (`domain.ts`, `service.ts`, `ports.ts`,
  `repository.ts`, `routes.ts`). Other file names are only covered by the persistence and
  module-wall rules.
- **Module walls use group matching**: `from.path: '^src/modules/([^/]+)/'` and
  `to.pathNot: '^src/modules/$1/'`. `$1` is the source module.
- **Type-only imports are visible** because `tsPreCompilationDeps: true`. That is how
  `import type { Container }` in a service is caught.
- **npm packages are matched both resolved and bare**: `(^|node_modules/)(pkg)(/|$)`.
  ESM-only packages like `octokit` don't resolve in dependency-cruiser and keep the bare
  specifier as their path. A `node_modules/pkg/` pattern alone silently misses them.
- **Don't add `enhancedResolveOptions.conditionNames`**: with a custom list, `drizzle-orm`
  imports vanished from the graph entirely, with no "could not resolve" either, and the
  persistence rules stopped firing.
- **`preserveSymlinks: true`** keeps npm paths free of pnpm version/peer hashes (see Baseline policy).
- When you change a rule, prove it fires. Create a throwaway file that breaks it (e.g.
  `src/modules/zz-archtest/http/routes.ts` importing `drizzle-orm`), run the check, see the
  error, delete the file.

## Adding a rule

1. Write it in `forbidden` with `name`, `severity: 'error'`, and a `comment` that says what to do
   instead. The comment is printed by `err-long` and is the developer's first hint.
2. Prove it fires (above), then run the full check.
3. If it flags existing code, decide: fix now, or regenerate the baseline in the same commit
   and say so in the PR.
4. Update the table above and the rule summary in `SKILL.md` if it changes guidance.
