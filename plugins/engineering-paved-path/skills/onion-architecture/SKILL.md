---
name: onion-architecture
description: "Onion Architecture rules for TypeScript backends, with worked patterns for Fastify, Drizzle ORM + Postgres, Zod, adapters around third-party SDKs, a DI container and background jobs. Says which ring every piece of backend code belongs to (domain, application/use cases, ports, outer ring: Fastify routes, Drizzle repositories, adapters, composition root), which way imports may point, where interfaces live, where Zod parsing happens, how transactions and DI are wired, and how it is enforced (dependency-cruiser, with a ready config template). Use this skill whenever you add or change a backend module, route, service/use case, repository, adapter or DB query; decide where server code belongs; extract logic out of a route or service (\"this route queries the DB\", \"move this to a repository\", \"where should this go\"); fix an architecture-lint violation; review a backend PR for structure; or plan a backend refactor — even if the user never says the word \"architecture\" or \"onion\". Not for Fastify/Drizzle/Zod API mechanics or SQL design (see fastify-best-practices, drizzle-orm-patterns, zod, postgresql-table-design)."
metadata:
  version: "2.0.0"
  updated: "2026-12-26"
---

# Onion Architecture (TypeScript backend)

Rules for **which ring backend code lives in and which way its dependencies point**, applied
to a Fastify + Drizzle + Zod stack. How to *use* Fastify, Drizzle or Zod is covered by
their own skills (see "Related skills"). This skill says *where* that code goes.

**Adapt it to the project.** The rings and the direction of imports always hold. Folder names,
file names and commands here are defaults: when the project's `CLAUDE.md`, lint config or
existing layout says otherwise, the project wins. The examples come from an imaginary code
review app (reviews, findings, pull requests, workspaces), and `@app/contracts` stands for
whatever package or folder holds the types shared with the client.

The rules come from Palermo's original Onion posts, Uncle Bob's Clean Architecture, Herberto
Graça's Explicit Architecture, Cosmic Python, Fowler, the Fastify and Drizzle docs and ~25 more
sources. They are listed with their status in [SOURCES.md](SOURCES.md).

## Reference files: read when relevant

| File | Read when |
|---|---|
| [references/layers.md](references/layers.md) | You need the full ring model, the folder/file layout, or the reasoning behind a contested choice |
| [references/fastify.md](references/fastify.md) | Writing or changing a route, a module plugin, request context, or error → HTTP mapping |
| [references/drizzle.md](references/drizzle.md) | Writing a repository, a query, a row ↔ domain mapper, or a transaction across repositories |
| [references/zod-boundaries.md](references/zod-boundaries.md) | Deciding where to parse/validate (HTTP, env, LLM output, third-party payloads) and what the core receives |
| [references/adapters-and-di.md](references/adapters-and-di.md) | Adding/changing a port or adapter (an API client, git, LLM, search…), wiring the DI container, background jobs, live events |
| [references/testing.md](references/testing.md) | Choosing the test type for a ring (pure unit, fakes, database integration, `app.inject`) |
| [references/enforcement.md](references/enforcement.md) | You set up the architecture check, it fails, you change its rules, or you update the baseline |

---

## 1. The one rule

> "All code can depend on layers more central, but code cannot depend on layers further out
> from the core." (Palermo, 2008)

Source-code dependencies point **inward only**. An inner ring never names anything from an
outer ring: no imports, no types, no class names, no HTTP status codes that only the web cares
about. Inner rings define **interfaces (ports)**; outer rings **implement** them. Wiring
happens in the outermost ring, the composition root.

```
┌ OUTER RING: details, replaceable ─────────────────────────────────────────────┐
│  driving adapters       driven adapters                     composition root   │
│  Fastify routes (http)  Drizzle repositories, src/db,       platform/container │
│                         src/adapters/* (SDKs, git, LLM…)     + module plugins  │
│ ┌ APPLICATION: use cases ────────────────────────────────────────────────────┐ │
│ │ service.ts: orchestrates one user intent, owns the transaction boundary,   │ │
│ │ talks to the world only through ports                                      │ │
│ │ ┌ PORTS ─────────────────────────────────────────────────────────────────┐ │ │
│ │ │ ports.ts (repositories/UoW this module needs), shared ports            │ │ │
│ │ │ ┌ DOMAIN ─────────────────────────────────────────────────────────────┐ │ │ │
│ │ │ │ types, value objects, pure rules, domain errors: no I/O, no framework │ │ │ │
```

Kernel usable from every ring: **type-only** imports from the shared
contracts (`@app/contracts`), the error taxonomy (`platform/errors.ts`), pure platform helpers,
and any library of yours that is itself a pure core.

An outer ring may use **any** inner ring directly, not just the next one. A route may import a
domain type. Strict ring-by-ring calls only create pass-through code (Graça, Drotbohm).

## 2. Where does this code go?

Ask in order and stop at the first "yes":

1. **Does it parse/serve HTTP, read `req`, set status codes, register a route or plugin?**
   → outer ring, `http/` or `routes.ts` (§4).
2. **Does it import `drizzle-orm`, `postgres`, `src/db/**`, or build SQL?**
   → outer ring, `infrastructure/` or `repository.ts` (§5).
3. **Does it call an external system (an HTTP API, git, LLM, filesystem, search engine, clock-sensitive env)?**
   → an adapter in `src/adapters/<tool>/` behind a shared port or one in the module's `ports.ts` (§7).
4. **Does it create adapters/repositories or read the `Container`?**
   → composition root: `platform/container.ts`, or the module's Fastify plugin (§7).
5. **Does it coordinate steps for one user intent (load → decide → save → notify), or own a transaction?**
   → application, `application/` or `service.ts` (§3).
6. **Is it a business rule, calculation, status derivation, invariant or domain type that needs no I/O?**
   → domain, `domain/` or `domain.ts`. Pure functions, unit-testable with no setup (§3).
7. **Is it a contract shape shared with the client?** → the shared contracts (`@app/contracts`).

If a piece answers "yes" to two questions, it is two pieces: split it.

## 3. Domain and application (the core)

**Domain:**
- Plain TypeScript: types, `as const` enums, value objects, and pure functions such as
  `deriveReviewStatus`, `rollupSeverities` and `scoreFromFindings`. No `async` I/O, no `Date.now()`
  hidden inside rules (pass `now` in), no logger.
- Business rules live **here**, not in services. A service that holds the rules and a domain
  that holds only types is the Anemic Domain Model (Fowler). Prefer small pure functions and
  value objects over classes. It is the TypeScript-idiomatic way to keep rules in the core.
- Domain errors are classes that extend the taxonomy in `platform/errors.ts`
  (`NotFoundError`, `ValidationError`, or a new `AppError` subclass with a stable `code`). They
  never carry raw status numbers chosen in place (§4).
- Contract types come in only as `import type … from '@app/contracts'`. Runtime Zod schemas
  never enter the domain: data arrives already parsed (§6).

**Application (use cases):**
- One method or function per user intent (`actOnFinding`, `importPull`, `runReview`). It loads
  through ports, calls domain rules, persists through ports, and publishes events through ports.
  It holds no SQL, no HTTP and no SDK calls.
- Dependencies come in through the **constructor as narrow ports**:
  `new ReviewService({ reviews, agents, llm, uow, events, clock })`. Never pass the whole
  `Container` (service locator). Never `new` a repository or adapter inside a service.
- The **transaction boundary** is decided here, through a `UnitOfWork` port, and implemented
  with `db.transaction` in the outer ring (§5).
- Ports this module needs (repositories, UoW, event publisher, job scheduler) are declared in
  the module's `ports.ts` (or `application/ports.ts`) and shaped for the use case, not copied
  from the tool's API ("Ports should be created to fit the Domain needs, not simply mimic the
  tools APIs" — domain-driven-hexagon).
- Application services don't call each other across modules. Cross-module needs go through the
  other module's facade (`modules/<other>/index.ts`) or a port.

## 4. Fastify: driving adapter (outer ring)

Details: [references/fastify.md](references/fastify.md).
- A route handler has four steps: **validate → context → call use case → map to response.**
  Validation is the zod `schema: { params, body, querystring }` on the route,
  context comes from `getContext(container, req)`, and the response is a DTO.
- No `drizzle-orm`, `src/db/**` or repository imports in routes. No business `if`s. If a handler
  grows a branch on domain state, that branch belongs in the use case.
- One module = one Fastify plugin, registered in `src/modules/index.ts`. The plugin is the
  module's **composition point**: it builds the service from `app.container`
  (`new PullsService({ pulls: container.pullsRepo, github: container.github, … })`).
- Errors: throw domain errors from the core. The global `setErrorHandler` in `app.ts` maps
  them (and Zod/serialization errors) to the `{ error: { code, message, details } }` envelope.
  Routes don't `try/catch` just to set a status.

## 5. Drizzle: driven adapter (outer ring)

Details: [references/drizzle.md](references/drizzle.md).
- `drizzle-orm`, `postgres` and `src/db/**` are imported **only** by repositories
  (`infrastructure/` or `repository.ts`), `src/db` itself and platform infrastructure (`jobs.ts`).
- A repository **implements a port** from the module's `ports.ts` and returns domain or contract
  types, not `typeof table.$inferSelect` rows. Row ↔ domain mapping happens inside the
  repository (or an `infrastructure/mappers.ts`).
- Design repositories around what a use case loads and saves (an aggregate), not one per table.
- In a multi-tenant app, every query is scoped by the tenant (`workspaceId` in the examples).
- **Transactions**: the use case calls `uow.run(async (tx) => { … tx.reviews.save(…) … })`. The
  Drizzle implementation wraps `db.transaction(async (t) => fn(reposBoundTo(t)))`. Ports never
  expose Drizzle's `tx` type.
- **Read-only screens** (lists, detail views, counters) may use a *query method* on the
  repository that returns a DTO-ready read model directly (CQRS-lite). It still lives in
  infrastructure; just don't build domain objects for pure reads.
- Schema changes go through the Drizzle schema files and a newly generated migration. Never edit
  a migration that has already been applied.

## 6. Zod: parse at the boundary, trust types inside

Details: [references/zod-boundaries.md](references/zod-boundaries.md).
- **Parse once, at the edge, where untrusted data enters:** HTTP (route `schema`), env/config
  (`platform/config.ts`, once at boot), LLM structured output, third-party payloads (in the adapter), JSON read from disk.
- The core receives **parsed, typed** data and never re-parses it. Re-validating in every
  layer is noise that drifts ("schemas guard the perimeter, types guard the interior").
- Invariants that need context (agent disabled, finding already dismissed, PR from another
  workspace) are **domain rules** in the core, not Zod refinements on the HTTP schema.
- Contract schemas live in `@app/contracts`. The domain imports only their
  types (`import type`). `z.infer` is the single source of the type.

## 7. Adapters, DI and background work

Details: [references/adapters-and-di.md](references/adapters-and-di.md).
- Every external tool sits behind a **port**: `LLMProvider`, `GitHubClient`, `GitClient`,
  `SecretsProvider`, `AuthProvider`. New tools follow the same pattern.
- Adapters live in `src/adapters/<tool>/`, implement the port, and keep SDK types inside: no
  `Octokit`/`OpenAI` types in port signatures. They never import feature modules or the
  container. Each gets a test double in `src/adapters/mocks.ts`.
- **Composition root**: `platform/container.ts` constructs shared adapters and repositories
  lazily and accepts `ContainerOverrides` for tests. Module plugins compose their services from
  it. Nothing else calls `new` on an adapter or repository.
- The job runner, the event bus (SSE), the logger and the clock are infrastructure. A use case that needs
  them declares a port (`JobScheduler`, `RunEvents`, `Clock`) and receives an implementation.
- A shared **pure core library** follows the domain's rules: no DB, filesystem, network or env, and
  any side effect is injected through a port. Use cases call it from the application ring.

## 8. Module layout (hybrid)

Details and the full template: [references/layers.md](references/layers.md).

**Folder layout**: for modules with real rules or more than ~6 files:
```
modules/<name>/
  domain/          types, value objects, pure rules, domain errors
  application/     <name>.service.ts (use cases), ports.ts
  infrastructure/  <name>.repository.ts (Drizzle), mappers.ts
  http/            routes.ts (Fastify plugin + composition), dto.ts
  index.ts         public facade: the only file other modules may import
```

**Flat layout**: for small modules (for example `settings`). The
ring is fixed by the **file name**:
`domain.ts` · `service.ts` · `ports.ts` · `repository.ts` · `routes.ts` · `constants.ts` · `index.ts`.
Other names (`helpers.ts`, `status.ts`) are allowed but are checked only for persistence and
module walls, so prefer a ring name. A pure rules file is `domain.ts`, not `helpers.ts`.

Grow from flat to folders when a module passes ~6 files or gains a second use case with
branching. Move whole files and keep behaviour identical in the move commit.

**Module walls**: a module imports another module only through `modules/<other>/index.ts`.
Shared code goes to `modules/_shared/` (web-only helpers such as `getContext`, `IdParams`) or to
`@app/contracts` (contracts). A module never reads another module's tables directly. It asks
that module's facade or port.

## 9. Pragmatism: don't build ceremony

The sources agree that Onion Architecture costs effort and is overkill for thin CRUD
(Palermo: "not appropriate for small websites"; Cosmic Python; domain-driven-hexagon). Apply it
in proportion:
- A pure read endpoint may be route → service → repository query method → DTO, with no domain
  objects. The rings still hold: no Drizzle in the route.
- Don't create a port with one method that only forwards to another port. Don't create a
  domain class for data with no rules.
- Don't add an interface "for testability" when the code is already pure. Pure functions need
  no port.
- Add a domain type, a value object or a UoW the moment a real rule or a multi-write
  invariant appears, not before.

## 10. How to apply this skill

**When writing new backend code**
1. Classify each piece with §2. Put it in the module's ring folder or ring-named file (§8).
2. Write the core first (domain rule + use case against ports), then the adapters (repository,
   route), then wire it in the module plugin or `container.ts`.
3. Run the project's typecheck and architecture check. A new violation is a design bug: fix
   the code, don't add it to the baseline.
4. In the summary to the user, say in one line per file which ring it is in and why.

**When refactoring existing code**
1. Move in small, behaviour-identical steps: extract repository → extract use case → slim the
   route → narrow the constructor deps. Run typecheck, tests and the architecture check after each.
2. When a step removes known violations, shrink the baseline and commit it together
   with the fix.
3. Never mix a structural move with behaviour changes in one step.

**When reviewing a backend PR for structure**, check:
- [ ] Does any route import `drizzle-orm`, `src/db/**` or a repository, or contain business branching?
- [ ] Does any service take the whole `Container`, `new` a repository or adapter, or import `db/rows`, `db/schema` or an SDK?
- [ ] Do ports expose Drizzle/Octokit/OpenAI types, or return `$inferSelect` rows?
- [ ] Is a business rule inside a route, a repository or a long service method instead of a pure domain function?
- [ ] Is untrusted input used without parsing at the edge, or is already-parsed data re-parsed in the core?
- [ ] Does a module import another module's internals instead of its `index.ts`?
- [ ] Is a multi-write operation done without a transaction boundary in the use case?
- [ ] Is there new ceremony (a pass-through port, a domain class with no rules) that §9 says to skip?
- [ ] Did the architecture check pass (if the project has one), and did the PR grow the baseline (it must not)?

Report each finding as: `file:line` — which rule (§) — where the code should go.

## Anti-patterns at a glance

| Smell | Why it hurts | Fix |
|---|---|---|
| Drizzle query in a route handler | Web and storage are coupled; logic is untestable without HTTP + DB | Repository method behind a port; the route calls a use case (§4, §5) |
| Service constructor takes `Container` | Hidden dependencies (service locator), hard to fake | Constructor takes named ports; compose in the plugin (§3, §7) |
| Service does `new XRepository(container.db)` | Inner ring creates outer ring objects | Inject the repository through its port (§3) |
| Port returns `typeof t.table.$inferSelect` | DB schema leaks into the core; a migration ripples into use cases | Return domain or contract types; map in the repository (§5) |
| Rules in services, types-only domain | Anemic model; rules duplicate across use cases | Pure domain functions and value objects (§3) |
| `Schema.parse()` deep inside a service | Shotgun parsing, drift, wasted work | Parse at the edge; pass typed data inward (§6) |
| `throw new AppError(code, msg, 400)` sprinkled in the core | HTTP vocabulary decided in the core | Throw a named domain error; `app.ts` maps it (§3, §4) |
| `pulls` imports `../reviews/helpers` | Hidden coupling between modules | Use the other module's `index.ts` facade or move the code to `_shared` (§8) |
| Adapter imports a module's constants | Outer ring depends on a feature | Move the constant to the port or adapter, or pass it as config (§7) |
| Interfaces for everything | Ceremony with no benefit | Ports only at real boundaries (§9) |

## Related skills

- `fastify-best-practices`: plugins, hooks, schemas, serialization, error handling mechanics.
- `drizzle-orm-patterns`: schema, queries, relations, transactions API, migrations.
- `zod`: schema design, `safeParse`, `z.infer`, error handling.
- `postgresql-table-design`: tables, indexes, constraints.
- `typescript-expert`: type-level design of ports and value objects (branded types).
- `security`: input handling and secrets at the boundary.
