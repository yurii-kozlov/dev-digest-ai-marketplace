# Ports, adapters, DI and background work

## Typical ports and adapters

| Port (interface) | Adapter(s) | Test double |
|---|---|---|
| `LLMProvider` | `adapters/llm/<vendor>.ts` | scripted responses |
| `GitHubClient` | `adapters/github/octokit.ts` | in-memory fake |
| `GitClient` | `adapters/git/simple-git.ts` | in-memory fake |
| `SecretsProvider`, `AuthProvider` | `adapters/secrets/local.ts`, `adapters/auth/local.ts` | container override |

Before adding a port, look for an existing one that covers the capability.

## Adding a new external tool

1. **Design the port from the use case's needs**, not from the SDK's surface. "Ports should be
   created to fit the Domain needs, not simply mimic the tools APIs." Keep it small, with
   one port per capability.
2. Put the port in the module's `ports.ts`. When several modules or packages need it, move it to
   the project's shared ports file.
3. Implement it in `src/adapters/<tool>/<vendor>.ts`. SDK types (`Octokit`, `OpenAI.ChatCompletion`)
   never appear in the port signature. Map them inside the adapter.
4. Parse or narrow the third-party response in the adapter (see [zod-boundaries.md](zod-boundaries.md)),
   and translate SDK errors into `ExternalServiceError` or another taxonomy error.
5. Add a lazy getter in `platform/container.ts` and an override field in `ContainerOverrides`.
6. Add a double to `src/adapters/mocks.ts` and test the adapter's mapping in a unit test.

Adapters must not import feature modules or the container (`adapters-do-not-know-modules`).
If an adapter needs a constant that lives in a module, move the constant into the adapter or the port, or pass it
in as constructor config from the composition root.

## Composition root

- `platform/container.ts` is the only place that constructs shared adapters and repositories.
  It resolves secrets lazily through `SecretsProvider` and honours `ContainerOverrides`.
- A module's Fastify plugin composes **its** services from the container, passing narrow
  ports: `new AgentsService({ agents: container.agentsRepo, llm: (p) => container.llm(p) })`.
- Services, use cases and domain code **never** see `Container`. Passing the container is the
  service-locator anti-pattern: dependencies become invisible, tests need the whole world, and
  the dependency rule can't be checked (`application-depends-on-ports-only` flags it).
- No DI library. The hand-written container is explicit and typed, and Palermo's own sample
  "works just fine without" one.

## Background work, events, logging, time

| Concern | Typical infrastructure | Port the core should see |
|---|---|---|
| Background jobs | `platform/jobs.ts` (a queue) | `JobScheduler { enqueue(kind, payload) }`, or the use case is itself the job body and the route/plugin schedules it |
| Live run events (SSE) | `platform/sse.ts` (an event bus) | `RunEvents { emit(runId, event) }` |
| Run logging | `platform/run-logger.ts` | same `RunEvents` port, or a `RunLog` port |
| Time | `new Date()` | `Clock = () => Date`, passed in so rules are deterministic |
| Request logger | Fastify `req.log` | a `Logger` interface (`{ info, warn, error }`) |

Background work goes through the project's job runner, never bare promises, and a failed
fire-and-forget job must not crash the API.
